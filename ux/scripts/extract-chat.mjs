#!/usr/bin/env node
// Extracts what the user said in Claude Code sessions of a project:
// typed messages, messages sent mid-turn, and answers to Claude's questions.
// Claude's own replies and tool output are left out - they are not evidence.
//
// Usage:
//   node extract-chat.mjs [--project <dir>] [--since <YYYY-MM-DD>] [--list] [--session <id-prefix>]...
//
// --project  project working directory (default: current directory)
// --since    only messages on or after this date
// --list     only list sessions (id, dates, message count, first message)
// --session  only these sessions (repeatable, prefix match)

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = { project: process.cwd(), since: null, list: false, sessions: [] };
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--project') opt.project = args[++i];
  else if (args[i] === '--since') opt.since = args[++i];
  else if (args[i] === '--list') opt.list = true;
  else if (args[i] === '--session') opt.sessions.push(args[++i]);
}

// Claude Code stores transcripts under ~/.claude/projects/<cwd with every non-alphanumeric char as '-'>
const key = path.resolve(opt.project).replace(/[^a-zA-Z0-9]/g, '-');
const dir = path.join(os.homedir(), '.claude', 'projects', key);
if (!fs.existsSync(dir)) {
  console.error(`No transcripts found for ${opt.project} (looked in ${dir})`);
  process.exit(1);
}

// Wrappers the harness puts around non-human content
const NOT_TYPED = /^\s*<(command-|local-command|system-reminder|task-notification|bash-|user-memory)/;

function textOf(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  }
  return '';
}

function extract(file) {
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    if (e.isSidechain || e.isMeta) continue;
    const ts = e.timestamp ?? e.attachment?.timestamp;
    let text = null;
    let kind = 'said';

    if (e.type === 'user' && e.message?.role === 'user') {
      const c = e.message.content;
      const answer = Array.isArray(c) && c.find((b) => b.type === 'tool_result'
        && typeof b.content === 'string' && b.content.startsWith('Your questions have been answered'));
      if (answer) {
        text = answer.content.replace(/^Your questions have been answered: /, '').replace(/ You can now continue.*$/s, '');
        kind = 'answered';
      } else if (!(Array.isArray(c) && c.some((b) => b.type === 'tool_result'))) {
        text = textOf(c);
      }
    } else if (e.type === 'attachment' && e.attachment?.type === 'queued_command'
      && e.attachment.origin?.kind === 'human') {
      text = e.attachment.prompt;
    }

    if (!text || !text.trim() || NOT_TYPED.test(text)) continue;
    // Pasted logs and documents are not the user's own words, and often carry secrets
    text = text.replace(/<pasted_content[^>]*>([\s\S]*?)<\/pasted_content[^>]*>/g,
      (_, body) => `[pasted ${body.trim().split('\n').length} lines]`);
    if (opt.since && ts && ts.slice(0, 10) < opt.since) continue;
    out.push({ ts, kind, text: text.trim() });
  }
  return out;
}

const files = fs.readdirSync(dir)
  .filter((f) => f.endsWith('.jsonl'))
  .filter((f) => !opt.sessions.length || opt.sessions.some((s) => f.startsWith(s)));

for (const f of files) {
  const id = f.slice(0, 8);
  const msgs = extract(path.join(dir, f));
  if (!msgs.length) continue;
  const from = msgs[0].ts?.slice(0, 10);
  const to = msgs[msgs.length - 1].ts?.slice(0, 10);
  if (opt.list) {
    console.log(`${id}  ${from}..${to}  ${msgs.length} messages  ${msgs[0].text.slice(0, 90).replace(/\s+/g, ' ')}`);
    continue;
  }
  console.log(`\n=== session ${id} (${from}..${to}) ===`);
  for (const m of msgs) {
    console.log(`[${m.ts?.slice(0, 10)} ${m.kind}] ${m.text}`);
  }
}
