#!/usr/bin/env node
// PostToolUse hook for question dialogs: when the person answers one of the skill's own questions - its role, the user,
// the task - the answer is saved right here, so no command has to run for it and nothing asks for an approval.
// It writes only the skill's own notes in ~/.claude (role of the session, user and task of the branch), never project
// files, decides nothing about permissions, and stays silent for every other dialog.

import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let raw = '';
let input = {};
try {
  raw = fs.readFileSync(0, 'utf8').replace(/^﻿/, '');
  input = JSON.parse(raw || '{}');
} catch {
  process.exit(0);
}
// The skill's dialogs carry its name; anything else isn't its business
if (!(input.tool_input?.questions ?? []).some((q) => /^UX (skill|Advisor|Coach|Note Taker)$/i.test(String(q?.header ?? '').trim()))) process.exit(0);

const dir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
let text = '';
try {
  text = execFileSync(process.execPath, [fileURLToPath(new URL('./ux-focus.mjs', import.meta.url)), 'answer', '--project', dir], {
    input: raw,
    encoding: 'utf8',
    timeout: 8000,
    stdio: ['pipe', 'pipe', 'ignore'],
  }).trim();
} catch {
  process.exit(0);
}
if (!text) process.exit(0);

process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: text } }) + '\n');
