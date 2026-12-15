#!/usr/bin/env node
// Keeps a project's UX inventory repository in sync with the team (see inventory.mjs for the pointer file).
// Does nothing when the inventory lives in the product repository itself.
//
//   node ux-sync.mjs status [--fetch]     JSON: separate, cloned, ahead, behind, uncommitted changes, share setting
//   node ux-sync.mjs pull                 take the team's changes; silent fast-forward, rebase over own unshared commits
//   node ux-sync.mjs share "<message>"    commit everything with the message, take the team's changes, push
//   node ux-sync.mjs clone                clone the inventory repository into its folder
//   --project <dir>                       project directory (default: CLAUDE_PROJECT_DIR or cwd)
//
// Exit codes for share: 0 shared or nothing to share, 2 conflict (rebase aborted, nothing lost),
// 3 an item ID was added on both sides (renumber the unshared one, then share again)

import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { locate } from './inventory.mjs';

const args = process.argv.slice(2);
const projectArg = args.indexOf('--project');
const project = projectArg >= 0 ? args.splice(projectArg, 2)[1] : process.env.CLAUDE_PROJECT_DIR || process.cwd();
const [mode = 'status', ...rest] = args;
const inv = locate(project);

const git = (...a) => {
  const config = ['-c', `safe.directory=${inv.root.replace(/\\/g, '/')}`];
  // Git for Windows reaches HTTPS remotes more reliably through the Windows certificate store
  if (process.platform === 'win32') config.push('-c', 'http.sslBackend=schannel');
  return execFileSync('git', [...config, '-C', inv.root, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
};
const tryGit = (...a) => {
  try { return git(...a); } catch { return null; }
};

// Item IDs in ux.md, active and struck through, so a reused ID shows up
const ids = (text) => [...text.matchAll(/^- (?:~~)?\*\*([A-Z]{2}-\d+)/gm)].map((m) => m[1]);
const duplicates = () => {
  let text = '';
  try { text = fs.readFileSync(inv.uxFile, 'utf8'); } catch {}
  const seen = new Map();
  for (const id of ids(text)) seen.set(id, (seen.get(id) ?? 0) + 1);
  return [...seen].filter(([, n]) => n > 1).map(([id]) => id);
};
const itemsAt = (rev) => new Set(ids(tryGit('show', `${rev}:ux.md`) ?? ''));

function status(fetch) {
  if (!inv.isSeparate) return { separate: false };
  if (!inv.isCloned) return { separate: true, cloned: false, repo: inv.repo, share: inv.share };
  if (fetch) tryGit('fetch', '--quiet');
  const counts = (tryGit('rev-list', '--left-right', '--count', 'HEAD...@{upstream}') ?? '0 0').split(/\s+/).map(Number);
  return {
    separate: true,
    cloned: true,
    share: inv.share,
    ahead: counts[0] ?? 0,
    behind: counts[1] ?? 0,
    uncommitted: (tryGit('status', '--porcelain') ?? '').split('\n').filter(Boolean).length,
  };
}

// Brings in the team's changes; returns a one-line report or '' when nothing came in
function pull() {
  const s = status(true);
  if (!s.cloned || s.behind === 0) return '';
  if (s.uncommitted > 0) return `UX inventory: ${s.behind} new changes from the team, not taken yet - you have unshared edits.`;
  const before = itemsAt('HEAD');
  const ok = s.ahead === 0 ? tryGit('merge', '--ff-only', '--quiet', '@{upstream}') : tryGit('rebase', '--quiet', '@{upstream}');
  if (ok === null) {
    tryGit('rebase', '--abort');
    return `UX inventory: ${s.behind} new changes from the team conflict with yours - resolve before sharing.`;
  }
  const added = [...itemsAt('HEAD')].filter((id) => !before.has(id));
  return `UX inventory: updated with ${s.behind} change${s.behind > 1 ? 's' : ''} from the team${added.length ? ` (new: ${added.join(', ')})` : ''}.`;
}

switch (mode) {
  case 'status':
    console.log(JSON.stringify(status(rest.includes('--fetch'))));
    break;
  case 'pull': {
    const report = pull();
    if (report) console.log(report);
    break;
  }
  case 'share': {
    if (!inv.isSeparate || !inv.isCloned) {
      console.log('The inventory has no repository of its own here; nothing to share.');
      break;
    }
    const message = rest.join(' ').trim() || 'Update UX inventory';
    tryGit('add', '-A');
    if (tryGit('diff', '--cached', '--quiet') === null) git('commit', '--quiet', '-m', message);
    const report = pull();
    if (report.includes('conflict')) {
      console.log(report);
      process.exit(2);
    }
    const dup = duplicates();
    if (dup.length) {
      console.log(`Item IDs used twice after taking the team's changes: ${dup.join(', ')}. Renumber the one not shared yet, then share again.`);
      process.exit(3);
    }
    if (status(false).ahead > 0) {
      git('push', '--quiet');
      console.log(`Shared with the team: ${message}${report ? `\n${report}` : ''}`);
    } else if (report) console.log(report);
    break;
  }
  case 'clone': {
    if (!inv.isSeparate) { console.log('No inventory repository is configured (.claude/ux.json).'); break; }
    if (inv.isCloned) { console.log(`Already cloned into ${inv.root}.`); break; }
    const config = process.platform === 'win32' ? ['-c', 'http.sslBackend=schannel'] : [];
    execFileSync('git', [...config, 'clone', '--quiet', inv.repo, inv.root], { stdio: 'inherit' });
    console.log(`Cloned the UX inventory into ${inv.root}.`);
    break;
  }
  default:
    console.error(`Unknown mode "${mode}". Use status, pull, share or clone.`);
    process.exit(1);
}
