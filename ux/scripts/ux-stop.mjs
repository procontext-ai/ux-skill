#!/usr/bin/env node
// Stop hook: after an answer, checks what the skill promised the person - independent of the model. When ux.md changed
// and the answer didn't say so, or something users experience was built without saying who it is for, the person sees one
// line about it. A shift the answer named is saved for the branch. Never blocks and never makes the model go on.

import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let raw = '';
let input = {};
try {
  raw = fs.readFileSync(0, 'utf8').replace(/^\uFEFF/, '');
  input = JSON.parse(raw || '{}');
} catch {
  process.exit(0);
}
if (!input.session_id || input.stop_hook_active) process.exit(0);

const dir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
let text = '';
try {
  text = execFileSync(process.execPath, [fileURLToPath(new URL('./ux-focus.mjs', import.meta.url)), 'turn-end', '--project', dir, '--session', input.session_id], {
    input: raw,
    encoding: 'utf8',
    timeout: 8000,
    stdio: ['pipe', 'pipe', 'ignore'],
  }).trim();
} catch {
  process.exit(0);
}
if (text) process.stdout.write(JSON.stringify({ systemMessage: text }) + '\n');
