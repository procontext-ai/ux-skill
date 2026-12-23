// Without ux.md the skill has nothing to say, and a person who just installed it may think it doesn't work.
// So it speaks once per project: what is missing, and that /ux:start creates it. Afterwards it stays silent there.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const hintsFile = path.join(os.homedir(), '.claude', 'ux-hints.json');

// The repository around a folder: its root, and an identity all of its worktrees share. Null outside a repository -
// a folder of notes or downloads is no product
function repository(dir) {
  for (let d = path.resolve(dir); ; d = path.dirname(d)) {
    const git = path.join(d, '.git');
    if (fs.existsSync(git)) {
      if (fs.statSync(git).isDirectory()) return { root: d, id: git };
      const main = fs.readFileSync(git, 'utf8').match(/^gitdir:\s*(.+?)[\\/]worktrees[\\/]/m);
      return { root: d, id: main ? path.resolve(d, main[1]) : git };
    }
    if (path.dirname(d) === d) return null;
  }
}

export function startHint(inv, prompt) {
  // An inventory of its own that isn't cloned yet has its own offer, at the session start
  if (inv.isSeparate || fs.existsSync(inv.uxFile)) return '';
  // A real request, not "ok, thanks"; and not when the person is already there
  if ((prompt.match(/\p{L}{2,}/gu) ?? []).length < 4 || /\bux:start\b/i.test(prompt)) return '';
  const repo = repository(inv.project);
  if (!repo) return '';
  // Started in a subfolder of a project that has its ux.md further up: nothing is missing
  for (let d = inv.project; d !== repo.root && path.dirname(d) !== d; ) {
    d = path.dirname(d);
    if (fs.existsSync(path.join(d, 'ux.md'))) return '';
  }
  let shown = {};
  try { shown = JSON.parse(fs.readFileSync(hintsFile, 'utf8')); } catch {}
  const id = process.platform === 'win32' ? repo.id.toLowerCase() : repo.id;
  if (shown[id]) return '';
  // Only a hint that is remembered may be shown, otherwise it would come back with every request
  try {
    fs.mkdirSync(path.dirname(hintsFile), { recursive: true });
    fs.writeFileSync(hintsFile, JSON.stringify({ ...shown, [id]: new Date().toISOString().slice(0, 10) }, null, 2) + '\n');
  } catch {
    return '';
  }
  return [
    'The UX skill is installed, but this project has no ux.md yet. Answer the request first, as you would without this note. Then add this block at the very end, once, in the language of the conversation:',
    '  > **UX skill**',
    '  >',
    '  > This project has no `ux.md` yet, so I can\'t tell you who your users are and what they need. Type `/ux:start` and I\'ll draft one from your docs and code. You then check and correct it.',
    '  >',
    '  > I\'ll mention this only once.',
    'Don\'t run it yourself, and don\'t bring it up again.',
  ].join('\n');
}
