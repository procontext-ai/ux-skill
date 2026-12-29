#!/usr/bin/env node
// SubagentStop hook: when one of the UX skill's own agents ends - the reader, or the coverage check -, saves its result to the list of the branch. Every other agent
// isn't its business. Never blocks and says nothing; what there is to say comes with the next message.

import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

try {
  const raw = fs.readFileSync(0, 'utf8').replace(/^\uFEFF/, '');
  const input = JSON.parse(raw || '{}');
  const own = /^ux:(reader|coverage)$/.exec(input.agent_type ?? '')?.[1];
  if (own && input.session_id)
    execFileSync(process.execPath, [fileURLToPath(new URL('./ux-focus.mjs', import.meta.url)), own === 'reader' ? 'read-end' : 'cover-end', '--project', process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd(), '--session', input.session_id], {
      input: raw,
      timeout: 8000,
      stdio: ['pipe', 'ignore', 'ignore'],
    });
} catch {}
