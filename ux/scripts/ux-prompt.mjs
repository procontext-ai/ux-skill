#!/usr/bin/env node
// UserPromptSubmit hook: adds the ux.md items a request points to - by affinity to its words or IDs - that
// aren't in this session's context yet. Silent when nothing new matches or on backend branches. Without ux.md, it says
// once per project how to create one, then stays silent.

import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { locate } from './inventory.mjs';
import { startHint } from './start-hint.mjs';

let raw = '';
try {
  raw = fs.readFileSync(0, 'utf8');
} catch {
  process.exit(0);
}
let input = {};
try {
  input = JSON.parse(raw.replace(/^﻿/, '') || '{}');
} catch {
  process.exit(0);
}
// Slash commands and empty prompts carry no request to match
if (!input.prompt || /^\s*\//.test(input.prompt)) process.exit(0);

const dir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
let text = '';
try {
  text = startHint(locate(dir), String(input.prompt));
} catch {}
if (!text) try {
  text = execFileSync(process.execPath, [fileURLToPath(new URL('./ux-focus.mjs', import.meta.url)), 'prompt', '--project', dir], {
    input: raw,
    encoding: 'utf8',
    timeout: 8000,
    stdio: ['pipe', 'pipe', 'ignore'],
  }).trim();
} catch {
  process.exit(0);
}
if (!text) process.exit(0);

process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: text } }) + '\n');
