#!/usr/bin/env node
// PostToolUse hook: after a git commit - a cut point - hands the UX skill what is still open on the
// branch, worded for its role. Silent when nothing is open, without ux.md, or for anything but a commit.
// Never blocks: it only adds context for the next turn.

import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let input = {};
try {
  input = JSON.parse(fs.readFileSync(0, 'utf8').replace(/^﻿/, '') || '{}');
} catch {
  process.exit(0);
}

const command = String(input.tool_input?.command ?? '');
// A commit, not a commit-related query such as "git log" or "git commit --help"
const runs = (what) => new RegExp(`\\bgit\\b(?:\\s+-[cC]\\s+\\S+)*[^|;&]*?\\b${what}\\b(?![-\\w])`).test(command);
const cut = /--(help|dry-run)\b/.test(command) ? '' : runs('commit') ? 'commit' : runs('push') ? 'push' : '';
if (!cut) process.exit(0);

const dir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
let text = '';
try {
  text = execFileSync(process.execPath, [fileURLToPath(new URL('./ux-focus.mjs', import.meta.url)), 'cutpoint', cut, '--project', dir, ...(input.session_id ? ['--session', input.session_id] : []), ...(input.transcript_path ? ['--transcript', input.transcript_path] : [])], {
    encoding: 'utf8',
    timeout: 8000,
  }).trim();
} catch {
  process.exit(0);
}
if (!text) process.exit(0);

process.stdout.write(
  JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: text } }) + '\n',
);
