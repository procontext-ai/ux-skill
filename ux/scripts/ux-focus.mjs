#!/usr/bin/env node
// User and task focus per git branch: which profiles and tasks of ux.md the current work serves.
// The focus is personal working state, so it lives next to the Claude Code transcripts,
// outside the repository: ~/.claude/projects/<project key>/ux-focus.json
//
//   node ux-focus.mjs [status]            focus of the current branch, or candidates when it isn't set
//   node ux-focus.mjs line                one short line for a status line (reads Claude Code's JSON on stdin)
//   node ux-focus.mjs json                focus with names and research links, or the candidates, for a pane
//   node ux-focus.mjs dashboard           json plus inventory counts, freshness and researched items
//   node ux-focus.mjs candidates          candidates inferred from changed files, branch name and commits
//   node ux-focus.mjs set UP-10 TK-12 ... set the focus to ux.md items (profiles, tasks, task objects)
//        --inferred                       the skill inferred it: an assumption until the user confirms it
//        --unprompted                     the user named the focus without being asked
//   node ux-focus.mjs set backend         mark the branch as work users don't experience
//   node ux-focus.mjs confirm             the user confirms an inferred focus
//   node ux-focus.mjs clear               forget the focus of the current branch
//   node ux-focus.mjs mode [role|team]    the role of the skill: note-taker or advisor; "team" follows the team default;
//                                         with --session <id> for that session only, also "off"
//   node ux-focus.mjs obligations         what still has to be captured on this branch, and what was declined
//   node ux-focus.mjs decline <id> <why>  record that the user declines an obligation (focus, confirm), with the reason
//   node ux-focus.mjs reflect             at a moment of reflection: does the role fit, or offer another (once per branch)
//   node ux-focus.mjs cutpoint commit     the guidance for a commit, for the cut-point hook (empty when nothing is open)
//   node ux-focus.mjs context [json]      the global layer and the branch context for a session start (--session <id>)
//                                         --fresh: the session's context was summarized or cleared, so start over
//   node ux-focus.mjs prompt              the items a request points to, and what to say while planning, by role
//                                         (reads the hook's JSON on stdin)
//   node ux-focus.mjs turn-end            what the last answer left out: a line for the person (reads the stop hook's JSON on stdin)
//   node ux-focus.mjs log start ...       record what a session start added (--global, --branch, --frame, --ids)
//   node ux-focus.mjs choose users|tasks  the questions to get started: whom the work is for, then the tasks of <UP>
//   node ux-focus.mjs cover add|switch|no <ID>  the answer about a detected user or task
//   node ux-focus.mjs answer              save the answers to the skill's own questions (reads the dialog hook's JSON on stdin)
//   node ux-focus.mjs scope | extend      what the branch reaches beyond its focus; extend the focus with it
//   node ux-focus.mjs reader [on|off]     the reader that follows the conversation, for this person: show, switch off or on
//   node ux-focus.mjs found               what the reader found on this branch and ux.md does not hold yet
//   node ux-focus.mjs coverage            which of the tasks talked about are in this branch, with the places in the code
//        coverage later|back "<task>"     leave a task to later work, or take it back; coverage on|off for this person
//        coverage users                   for a pull request: the recorded tasks of the users this branch is for, and those talked about
//   node ux-focus.mjs cover-end           save the result of a coverage check (reads the subagent hook's JSON on stdin)
//   node ux-focus.mjs read-end            save what the reader found (reads the subagent hook's JSON on stdin)
//   node ux-focus.mjs research [on|off]   research with PCA for this person: show, switch off or on
//   node ux-focus.mjs sections            JSON: the skill's sections and the team's own sections of ux.md, for /ux:start
//   --project <dir>                       project directory (default: CLAUDE_PROJECT_DIR or cwd)
//
// The role is personal and holds in all projects: ~/.claude/ux-engagement.json, with the recent signals
// for role reflection. Open obligations per branch: ~/.claude/projects/<project key>/ux-obligations.json

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { ADDED_DETAIL, asRole, BLOCKS, CAPTURED, confirm, detectedDialog, dialog, HOW_TO_ASK, inform, KIND_NAMES, locate, planningShape, questionKind, QUESTIONS, ROLES, speaker, teamSections, title as headline, VOICE_RULES } from './inventory.mjs';
import { createReader, isNotification } from './reader.mjs';
import { createCoverage } from './coverage.mjs';

const args = process.argv.slice(2);
const projectArg = args.indexOf('--project');
let dir = projectArg >= 0 ? args.splice(projectArg, 2)[1] : process.env.CLAUDE_PROJECT_DIR || process.cwd();
const flag = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return false;
  args.splice(i, 1);
  return true;
};
const sessionArg = args.indexOf('--session');
let session = sessionArg >= 0 ? args.splice(sessionArg, 2)[1] : null;
const transcriptArg = args.indexOf('--transcript');
let transcript = transcriptArg >= 0 ? args.splice(transcriptArg, 2)[1] : null;
const inferred = flag('--inferred');
const unprompted = flag('--unprompted');
const freshContext = flag('--fresh');
const [mode = 'status', ...rest] = args;

// A status line passes the session as JSON on stdin, with the working directory in it
if (mode === 'line' && !process.stdin.isTTY) {
  try {
    const input = JSON.parse(fs.readFileSync(0, 'utf8').replace(/^﻿/, '') || '{}');
    dir = input.workspace?.project_dir || input.workspace?.current_dir || input.cwd || dir;
  } catch {}
}
dir = path.resolve(dir);

// The project directory is where the user started Claude Code, so trust it for this read-only git call
const git = (...a) => {
  try {
    return execFileSync('git', ['-c', `safe.directory=${dir.replace(/\\/g, '/')}`, '-C', dir, ...a], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
};

// ux.md sits at the project root, or in the inventory's own repository (.claude/ux.json)
const inv = locate(dir);
const uxFile = inv.uxFile;
// Sync state of a separate inventory repository, from local refs only (the session start fetched)
function syncState() {
  if (!inv.isSeparate) return null;
  if (!inv.isCloned) return { cloned: false, share: inv.share };
  const run = (...a) => {
    try {
      return execFileSync('git', ['-c', `safe.directory=${inv.root.replace(/\\/g, '/')}`, '-C', inv.root, ...a], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
    } catch {
      return '';
    }
  };
  const [ahead = 0, behind = 0] = (run('rev-list', '--left-right', '--count', 'HEAD...@{upstream}') || '0 0').split(/\s+/).map(Number);
  return { cloned: true, share: inv.share, ahead, behind, uncommitted: run('status', '--porcelain').split('\n').filter(Boolean).length };
}
const branch = git('branch', '--show-current') || '(no branch)';
if (!fs.existsSync(uxFile)) {
  if (['line', 'cutpoint', 'context', 'prompt', 'turn-end', 'read-end', 'cover-end'].includes(mode)) process.exit(0);
  // A dashboard still shows something without ux.md: the offer to scan
  if (mode === 'dashboard') console.log(JSON.stringify({ branch, focus: null, candidates: null, inventory: null, research: [], sync: syncState(), pca: inv.pcaHost }));
  else console.log('No ux.md in this project. Run /ux:start first.');
  process.exit(0);
}

// --- ux.md items with their evidence paths and links ---
const items = new Map();
// Places in an evidence note: "user, src/a.tsx, src/b.ts:12" names two, with or without a line
const placesIn = (text) => [...text.matchAll(/(?:^|[\s,(])((?:[\w.$@()-]+\/)+[\w.$@()-]+\.[a-z]{1,8}|[\w.$@-]+\.[a-z]{1,8}(?=:\d))(?=[:\s,)]|$)/gi)].map((m) => m[1]);
let current = null;
let lastScan = null;
// The overview: a few lines of prose under "## Overview", with the documents it was condensed from
const overview = { text: [], sources: [] };
let section = '';
for (const line of fs.readFileSync(uxFile, 'utf8').replace(/^﻿/, '').split(/\r?\n/)) {
  const scan = line.match(/^Last scan:\s*(\d{4}-\d{2}-\d{2})/);
  if (scan) lastScan = scan[1];
  const heading = line.match(/^##\s+(.+?)\s*$/);
  if (heading) section = heading[1].toLowerCase();
  else if (section === 'overview' && line.trim()) {
    const source = line.match(/^\s*- source:\s*(.+)$/);
    if (source) overview.sources.push(source[1].trim());
    else overview.text.push(line.trim());
  }
  const item = line.match(/^- \*\*([A-Z]{2}-\d+)\s*(.*?)\*\*(.*)$/);
  if (item) {
    const kind = item[3].match(/·\s*(explicit|implicit)\s*·/)?.[1] ?? null;
    const parts = item[3].split('·').map((p) => p.trim());
    // "- **TK-7 Name** - description · explicit · path:line": the text before the first "·"
    const desc = parts[0].replace(/^-\s*/, '').trim();
    current = { id: item[1], name: item[2], desc, kind, paths: [], links: {}, refs: new Set(), block: [] };
    items.set(current.id, current);
    current.paths.push(...placesIn(parts[parts.length - 1]));
    for (const id of desc.match(/\b[A-Z]{2}-\d+\b/g) ?? []) current.refs.add(id);
    continue;
  }
  if (/^- ~~/.test(line) || /^#/.test(line)) { current = null; continue; }
  if (!current) continue;
  const also = line.match(/^\s+- also:\s*(.+)$/);
  if (also) current.paths.push(...placesIn(also[1]));
  else if (/^\s+- /.test(line)) {
    // Any ID an item mentions is a link: ux.md's own links, whatever they are called
    for (const id of line.match(/\b[A-Z]{2}-\d+\b/g) ?? []) if (id !== current.id) current.refs.add(id);
    current.block.push(line.trim().replace(/^- /, ''));
  }
  const link = line.match(/^\s+- (by|performs|uses|tasks):\s*(.*)$/);
  if (link) current.links[link[1]] = link[2].match(/[A-Z]{2}-\d+/g) ?? [];
  // "also called: stakeholder map, market segment": the words people use for the item besides its name
  const called = line.match(/^\s+- also called:\s*(.+)$/);
  if (called) (current.called ??= []).push(...called[1].split(',').map((c) => c.trim()).filter(Boolean));
  const research = line.match(/^\s+- (work context|design brief|object brief|requirements):\s*(\S+)/);
  if (research) (current.research ??= []).push({ kind: research[1], path: research[2] });
}
// The team's own sections: kebab-case entries become items too, and a section's prose one item under its name.
// The skill reads them and never changes them; they take part in affinity like every other item.
const tokens = (text) => Math.ceil((text ?? '').length / 4);
const SHORT_PROSE = 150;
const team = teamSections(fs.readFileSync(uxFile, 'utf8'));
const teamItem = (id, name, desc, refs, section, prose = false) => {
  if (items.has(id)) return;
  items.set(id, { id, name, desc, kind: null, paths: [], links: {}, refs: new Set(refs), block: [], team: section, prose, long: prose && tokens(desc) > SHORT_PROSE });
};
for (const sec of team) {
  if (sec.prose) teamItem(sec.slug, sec.name, sec.prose, sec.refs, sec.name, true);
  for (const e of sec.entries) teamItem(e.id, e.id.replace(/-/g, ' '), e.text, e.refs, sec.name);
}
// A team entry may name another by its identifier
const teamIds = [...items.values()].filter((it) => it.team && !it.prose).map((it) => it.id);
const mentions = (text, id) => id.length >= 4 && new RegExp(`(^|[^a-z0-9-])${id.replace(/[-]/g, '\\-')}($|[^a-z0-9-])`, 'i').test(text);
for (const it of items.values()) if (it.team) for (const id of teamIds) if (id !== it.id && mentions(it.desc, id)) it.refs.add(id);
const title = (it) => (it.team ? (it.prose ? `"${it.name}" (team section)` : `${it.id} (team section "${it.team}")`) : `${it.id} ${it.name}`);
const label = (id) => (items.has(id) ? title(items.get(id)) : `${id} (not in ux.md)`);

// --- stored focus ---
const key = dir.replace(/[^a-zA-Z0-9]/g, '-');
const store = path.join(os.homedir(), '.claude', 'projects', key, 'ux-focus.json');
const readStore = () => {
  try { return JSON.parse(fs.readFileSync(store, 'utf8')); } catch { return {}; }
};
const writeStore = (data) => {
  fs.mkdirSync(path.dirname(store), { recursive: true });
  fs.writeFileSync(store, JSON.stringify(data, null, 2) + '\n');
};
const readJson = (file) => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; }
};
const writeJson = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
};
const today = () => new Date().toISOString().slice(0, 10);

// --- the role of the skill: personal, in all projects, over the team default ---
const engagementFile = path.join(os.homedir(), '.claude', 'ux-engagement.json');
const ROLE_NAMES = { 'note-taker': 'note taker', advisor: 'advisor' };
// A role for this session only, chosen when the skill introduced itself
const sessionsFile = path.join(os.homedir(), '.claude', 'projects', key, 'ux-sessions.json');
// "None": the skill says nothing in this session. The context of ux.md still reaches Claude, silently
const isOff = () => !!session && readJson(sessionsFile)[session]?.role === 'off';
function role() {
  const here = session ? asRole(readJson(sessionsFile)[session]?.role) : null;
  if (here) return { role: here, from: 'chosen for this session' };
  const personal = asRole(readJson(engagementFile).role);
  if (personal) return { role: personal, from: 'personal choice' };
  if (inv.teamRole) return { role: inv.teamRole, from: 'team default' };
  return { role: 'advisor', from: 'default' };
}
// Signals for role reflection, across projects; only the last 60 days count
const SIGNAL_DAYS = 60;
function addSignal(type) {
  const data = readJson(engagementFile);
  const since = new Date(Date.now() - SIGNAL_DAYS * 864e5).toISOString().slice(0, 10);
  data.signals = [...(data.signals ?? []).filter((s) => s.date >= since), { type, date: today(), branch }].slice(-200);
  writeJson(engagementFile, data);
}
function signalCounts() {
  const since = new Date(Date.now() - SIGNAL_DAYS * 864e5).toISOString().slice(0, 10);
  const counts = {};
  for (const s of readJson(engagementFile).signals ?? []) if (s.date >= since) counts[s.type] = (counts[s.type] ?? 0) + 1;
  return counts;
}

// --- open obligations per branch: what has to be captured, what was declined, how often it was raised ---
const obligationsFile = path.join(os.homedir(), '.claude', 'projects', key, 'ux-obligations.json');
const OBLIGATIONS = {
  focus: 'the branch has commits, but no user or no task is set',
  confirm: 'the UX focus is inferred, not confirmed by a person',
};

// --- candidates: changed files that ux.md cites as evidence, then words in branch name and commits ---
const STOP = new Set(['fix', 'fixes', 'bug', 'bugfix', 'misc', 'minor', 'small', 'update', 'updated', 'improve',
  'improved', 'improvement', 'improvements', 'better', 'new', 'more', 'wip', 'temp', 'the', 'and', 'for', 'with',
  'add', 'added', 'remove', 'are', 'can', 'has', 'have', 'its', 'that', 'this', 'only', 'from', 'into', 'not', 'use', 'when', 'all', 'one', 'two', 'step',
  // Function words: they carry no subject, in a request as little as in an item's name
  'about', 'after', 'again', 'also', 'and', 'any', 'because', 'before', 'behind', 'between', 'both', 'but', 'could', 'did', 'does',
  'don', 'each', 'even', 'every', 'had', 'her', 'here', 'him', 'his', 'how', 'just', 'like', 'may', 'might', 'most', 'much', 'must',
  'now', 'off', 'once', 'other', 'our', 'out', 'over', 'per', 'same', 'she', 'should', 'some', 'such', 'than', 'their', 'them', 'then',
  'there', 'these', 'they', 'those', 'through', 'too', 'under', 'until', 'very', 'was', 'were', 'what', 'where', 'which', 'while', 'who',
  'why', 'will', 'within', 'without', 'would', 'you', 'your']);
// One form per word, so "move", "moved" and "moving" are the same: the ending goes, then a doubled consonant and a final e
const stem = (w) => {
  const base = w.replace(/(ings?|ed|es|s)$/, '');
  const kept = base.length > 2 ? base : w;
  return kept.replace(/([bdglmnprt])\1$/, '$1').replace(/(.{2,})e$/, '$1');
};
// A shared branch is named after its place in the workflow, not after the work: its name points to no item
const SHARED_BRANCH = /^(main|master|trunk|dev|devel|develop|development|staging|stage|test|testing|qa|uat|preview|production|prod|next|release([/-].*)?)$/i;
const wordsOfBranch = () => new Set(SHARED_BRANCH.test(branch) ? [] : words(branch));
const STOP_STEMS = new Set([...STOP].map(stem));
const words = (text) =>
  text
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length > 2 && !STOP.has(w))
    .map(stem)
    .filter((w) => w.length > 1 && !STOP_STEMS.has(w));

// Where the branch started: from the remote's default branch, or a local main branch when there is no remote.
// A shared branch holds everybody's work, so there only what isn't pushed yet is this person's
function baseCommit() {
  const refs = [...(SHARED_BRANCH.test(branch) ? [`origin/${branch}`] : []), git('symbolic-ref', '--short', 'refs/remotes/origin/HEAD'), 'origin/main', 'origin/master', 'main', 'master'];
  for (const ref of refs) {
    if (!ref || ref === branch || !git('rev-parse', '--verify', '--quiet', ref)) continue;
    return git('merge-base', 'HEAD', ref);
  }
  return git('rev-parse', 'HEAD');
}

function candidates() {
  const base = baseCommit();
  const changed = new Set(
    [git('diff', '--name-only', base || 'HEAD'), git('diff', '--name-only', '--cached'), git('ls-files', '--others', '--exclude-standard')]
      .join('\n').split('\n').filter(Boolean),
  );
  const commits = base ? git('log', '--format=%s', `${base}..HEAD`) : '';
  const branchWords = wordsOfBranch();
  const commitWords = new Set(words(commits));
  const scores = new Map();
  const add = (id, points, why) => {
    const s = scores.get(id) ?? { id, points: 0, why: new Set() };
    s.points += points;
    s.why.add(why);
    scores.set(id, s);
  };
  for (const item of items.values()) {
    if (!/^(TK|TO)-/.test(item.id)) continue;
    for (const p of item.paths) if (changed.has(p)) add(item.id, 3, `changes ${p}`);
    for (const w of words(item.name)) {
      if (branchWords.has(w)) add(item.id, 2, `branch name "${w}"`);
      else if (commitWords.has(w)) add(item.id, 1, `commits "${w}"`);
    }
  }
  // A word in a commit message alone is too weak: it only adds to a file or branch-name match
  const strong = [...scores.values()].filter((s) => s.points >= 2).sort((a, b) => b.points - a.points);
  const tasks = strong.filter((s) => s.id.startsWith('TK-')).slice(0, 3);
  const objects = strong.filter((s) => s.id.startsWith('TO-')).slice(0, 2);
  // Profiles follow from the tasks: a task's "by:" or a profile's "performs:"
  const profiles = new Set();
  for (const t of tasks) {
    for (const p of items.get(t.id).links.by ?? []) profiles.add(p);
    for (const p of items.values()) if (p.id.startsWith('UP-') && (p.links.performs ?? []).includes(t.id)) profiles.add(p.id);
  }
  return { changed: changed.size, tasks, objects, profiles: [...profiles] };
}

// --- affinity: one score per item for this branch, behind context injection, scope and coverage ---
// ux.md describes the problem space; no item is special. What matters to a branch shows in the work.

// Links in both directions: an item's own mentions and the items that mention it
const backrefs = new Map();
for (const it of items.values()) for (const ref of it.refs) {
  if (!backrefs.has(ref)) backrefs.set(ref, new Set());
  backrefs.get(ref).add(it.id);
}
const neighbors = (id) => new Set([...(items.get(id)?.refs ?? []), ...(backrefs.get(id) ?? [])].filter((n) => items.has(n) && n !== id));

// A word that occurs in many item names says little about any one of them
const nameWordCount = new Map();
for (const it of items.values()) for (const w of new Set(words(it.name))) nameWordCount.set(w, (nameWordCount.get(w) ?? 0) + 1);
// Common means: in more than 5 names, or 5% of them in a large ux.md
const COMMON = Math.max(5, Math.round(items.size * 0.05));
const wordWeight = (w) => {
  const n = nameWordCount.get(w) ?? 0;
  return n === 0 ? 0 : n <= 2 ? 1 : n <= COMMON ? 0.5 : 0;
};

// What a request says itself: pasted logs and code are material, not the subject
const ownWords = (prompt) =>
  prompt
    .replace(/<([a-z_-]+)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ');
// Words every project conversation uses: they count only together with another word of the item's name
const EVERYDAY = new Set(words(`first last next long short hard easy good right start stop run open close wait take make get give keep need want see show look work try change check
  test code file data content text name type model group list view page plan request result interface option thing time day hour minute
  week part point case way idea problem reason`));
// The product's own name says nothing about which of its items is meant: the project folder's name, or its initials
const folder = path.basename(dir).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const PRODUCT = new Set(words([folder.join(''), folder.length > 1 ? folder.map((p) => p[0]).join('') : ''].join(' ')));
// Does the match name the item? It takes a word that isn't everyday, and more than the verb a task starts with
function namesItem(it, matched) {
  const telling = matched.filter((w) => !PRODUCT.has(w));
  const own = telling.filter((w) => !EVERYDAY.has(w));
  if (telling.length !== 1) return own.length > 0;
  return own.length === 1 && !(it.id.startsWith('TK-') && own[0] === words(it.name)[0]);
}

let signalsCache = null;
function branchSignals() {
  if (signalsCache) return signalsCache;
  const base = baseCommit();
  const lines = (...a) => git(...a).split('\n').filter(Boolean);
  const changed = new Set([...lines('diff', '--name-only', base || 'HEAD'), ...lines('diff', '--name-only', '--cached'), ...lines('ls-files', '--others', '--exclude-standard')]);
  const added = new Set([...lines('diff', '--name-only', '--diff-filter=A', base || 'HEAD'), ...lines('ls-files', '--others', '--exclude-standard')]);
  const commits = base ? git('log', '--format=%s', `${base}..HEAD`) : '';
  signalsCache = { base, changed, added, branchWords: wordsOfBranch(), commitWords: new Set(words(commits)) };
  return signalsCache;
}

const FOCUS_SCORE = 10;
// From here on, a request points to an item clearly enough to bring it into the context
const PROMPT_MIN = 1.5;
// A changed file points to an item only when it is code few tasks share; a file behind many tasks says nothing about one
const TELLING_TASKS = 2;
const isTelling = (p) => !/\.(md|mdx|txt)$/i.test(p) && [...items.values()].filter((it) => it.id.startsWith('TK-') && it.paths.includes(p)).length <= TELLING_TASKS;
// Scores, with the reasons behind them; "work" marks signals from the branch itself (not just links), "evidence" those that
// are more than a word: changed files and items added on the branch. "named" says that the request names the item.
function affinity({ prompt = '' } = {}) {
  const s = branchSignals();
  const scores = new Map();
  const add = (id, points, why, work = false) => {
    if (!items.has(id) || points <= 0) return;
    const e = scores.get(id) ?? { id, score: 0, work: 0, prompt: 0, why: [] };
    e.score += points;
    if (work === true || work === 'evidence') e.work += points;
    if (work === 'evidence') e.evidence = true;
    if (work === 'prompt') e.prompt += points;
    if (!e.why.includes(why)) e.why.push(why);
    scores.set(id, e);
  };
  const focusIds = focus?.ids ?? [];
  for (const id of focusIds) add(id, FOCUS_SCORE, 'focus');
  // A link says more the fewer links its item has: a task's few links are specific, a profile's many are broad
  for (const id of focusIds) {
    const ns = neighbors(id);
    for (const n of ns) add(n, Math.min(3, 18 / ns.size), `linked to ${id}`);
  }
  const known = focus?.known && !SHARED_BRANCH.test(branch) ? new Set(focus.known) : null;
  const promptWords = new Set(words(ownWords(prompt)));
  const promptIds = new Set(prompt.match(/\b[A-Z]{2}-\d+\b/g) ?? []);
  // Items the request names, not only touches with one word
  const isNamed = new Set();
  // Words the focus already names explain the branch name and commits; they don't point to other items
  const focusWords = new Set(focusIds.filter((id) => items.has(id)).flatMap((id) => words(items.get(id).name)));
  for (const it of items.values()) {
    for (const p of it.paths) if (s.changed.has(p)) add(it.id, 4, `changes ${p}`, isTelling(p) ? 'evidence' : true);
    const shown = (w) => it.name.split(/[^A-Za-z]+/).find((t) => words(t)[0] === w)?.toLowerCase() ?? w;
    for (const w of new Set(words(it.name))) {
      const ownWord = focusWords.has(w) && !focusIds.includes(it.id);
      if (!ownWord && s.branchWords.has(w)) add(it.id, 2 * wordWeight(w), `branch name "${shown(w)}"`, true);
      else if (!ownWord && s.commitWords.has(w)) add(it.id, wordWeight(w), `commits "${shown(w)}"`, true);
    }
    // A request points to an item by how much of its name it covers; words in most names say nothing
    if (promptWords.size) {
      const nameWords = [...new Set(words(it.name))].filter((w) => (nameWordCount.get(w) ?? 0) <= COMMON);
      const matched = nameWords.filter((w) => promptWords.has(w));
      // Pain points and objectives are sentences: two telling words are enough, however long the rest is
      const telling = matched.filter((w) => !EVERYDAY.has(w) && !PRODUCT.has(w)).length;
      const points = Math.max((3 * matched.length) / nameWords.length, telling >= 2 ? PROMPT_MIN : 0);
      // The whole name in the request is clear, even when each of its words is common in this ux.md
      const all = [...new Set(words(it.name))];
      const whole = all.length >= 2 && all.every((w) => promptWords.has(w)) && !all.every((w) => EVERYDAY.has(w));
      if (whole || telling >= 2 || (it.id.startsWith('UP-') && all.length && all.every((w) => promptWords.has(w)))) isNamed.add(it.id);
      if (whole) add(it.id, 3, `request "${it.name}"`, 'prompt');
      else if (namesItem(it, matched)) add(it.id, points, `request "${matched.map(shown).join('", "')}"`, 'prompt');
    }
    // A name people also use for it points to it when the request holds all its words; the longer, the clearer
    if (promptWords.size)
      for (const c of it.called ?? []) {
        const cw = [...new Set(words(c))];
        if (!cw.length || !cw.every((w) => promptWords.has(w))) continue;
        add(it.id, PROMPT_MIN * cw.length, `request "${c}"`, 'prompt');
        if (cw.length >= 2 || it.id.startsWith('UP-')) isNamed.add(it.id);
      }
    if (known && !known.has(it.id)) add(it.id, 5, ADDED, 'evidence');
    if (promptIds.has(it.id) || (it.team && !it.prose && mentions(prompt, it.id))) {
      add(it.id, FOCUS_SCORE, 'named in the request', 'prompt');
      isNamed.add(it.id);
    }
  }
  for (const e of scores.values()) e.named = isNamed.has(e.id);
  return [...scores.values()].sort((a, b) => b.score - a.score);
}

// Profiles an item reaches: directly, or through the tasks and objects it links to
function reach(id) {
  // A profile reaches itself; other items reach the profiles they link to, directly or through one item
  if (id.startsWith('UP-')) return new Set([id]);
  const out = new Set();
  for (const n of neighbors(id)) {
    if (n.startsWith('UP-')) out.add(n);
    else for (const m of neighbors(n)) if (m.startsWith('UP-')) out.add(m);
  }
  return out;
}
const focusReach = () => {
  const out = new Set();
  for (const id of focus?.ids ?? []) for (const p of reach(id)) out.add(p);
  return out;
};

// The scope: items outside the focus that the work itself points to - by changed files, never by a word in a name alone
// More tasks or profiles outside the focus than one piece of work should carry (setting: "scopeLimit")
const SCOPE_LIMIT = inv.scopeLimit ?? 2;
// What the work is about shows in the conversation, never in the files: unrelated tasks share a page. Changed files
// only help to choose the context (affinity)
const ADDED = 'added to ux.md on this branch';
function scope() {
  if (!focus || focus.backend) return [];
  const inFocus = new Set(focus.ids ?? []);
  const fr = focusReach();
  return affinity()
    .filter((e) => !inFocus.has(e.id) && e.why.includes(ADDED))
    .map((e) => ({ ...e, beyond: [...reach(e.id)].filter((p) => !fr.has(p)) }));
}

// Gaps: new files in places ux.md cites as evidence, that no item cites - a screen, route or object it doesn't know
function gaps() {
  const cited = new Set([...items.values()].flatMap((it) => it.paths));
  const citedDirs = new Set([...cited].map((p) => path.posix.dirname(p)));
  return [...branchSignals().added].filter(
    (f) => !cited.has(f) && citedDirs.has(path.posix.dirname(f)) && !/\.(test|spec)\.|__tests__|\.d\.ts$/.test(f),
  );
}

// Coverage, tier 1: a task with evidence in code is supported; one known only from docs, conversations or the team isn't yet
const codePaths = (it) => it.paths.filter((p) => !/\.(md|mdx|txt)$/i.test(p));
const taskCoverage = (id) => {
  const it = items.get(id);
  const code = codePaths(it);
  return code.length ? { id, supported: true, evidence: code[0] } : { id, supported: false, evidence: it.paths[0] ?? null };
};
function profileCoverage() {
  return [...items.values()]
    .filter((it) => it.id.startsWith('UP-'))
    .map((p) => {
      const tasks = [...neighbors(p.id)].filter((n) => n.startsWith('TK-'));
      return { id: p.id, name: p.name, tasks: tasks.length, supported: tasks.filter((t) => taskCoverage(t).supported).length };
    })
    .filter((p) => p.tasks > 0);
}
// Coverage, tier 2: the "Coverage by this product" table of each profile brief
function briefCoverage() {
  let folders = [];
  try { folders = fs.readdirSync(inv.researchDir).filter((f) => /^UP-\d+$/.test(f)); } catch {}
  return folders.flatMap((id) => {
    let text = '';
    try { text = fs.readFileSync(path.join(inv.researchDir, id, 'brief.md'), 'utf8'); } catch { return []; }
    const section = text.split(/\r?\n## /).find((s) => /^Coverage by this product/i.test(s));
    if (!section) return [];
    const counts = { supported: 0, partly: 0, not: 0 };
    for (const row of section.split(/\r?\n/).filter((l) => /^\|/.test(l) && !/^\|\s*[-:]/.test(l)).slice(1)) {
      const last = row.split('|').map((c) => c.trim()).filter(Boolean).pop()?.toLowerCase() ?? '';
      if (/^not|^no\b|^none/.test(last)) counts.not++;
      else if (/^partly|^partial/.test(last)) counts.partly++;
      else if (/^supported|^yes|^full/.test(last)) counts.supported++;
    }
    return counts.supported + counts.partly + counts.not ? [{ id, name: items.get(id)?.name ?? null, ...counts }] : [];
  });
}

// An item in detail, for the model's context: description, links and notes, and its research
function detail(id, why) {
  const it = items.get(id);
  const desc = it.desc && it.desc.length > 600 ? it.desc.slice(0, 597) + '...' : it.desc;
  const lines = [`- ${title(it)}${desc ? ` - ${desc}` : ''}${why ? ` [${why}]` : ''}`];
  for (const b of it.block.slice(0, 6)) lines.push(`  - ${b.length > 220 ? b.slice(0, 217) + '...' : b}`);
  if (id.startsWith('TK-')) {
    const c = taskCoverage(id);
    lines.push(`  - coverage: ${c.supported ? `supported in code (${c.evidence})` : `no code evidence yet${c.evidence ? ` (known from ${c.evidence})` : ''}`}`);
  }
  for (const r of it.research ?? []) lines.push(`  - ${r.kind}: ${r.path} - read it before designing or building for this item`);
  return lines.join('\n');
}

// --- the global layer: what holds for every piece of work, on every branch ---
// The overview, and every UX objective, context-of-use item and goal that names nothing in particular
const GLOBAL_KINDS = ['UO', 'CU', 'GL'];
// Team entries and short team prose that name nothing in particular hold for the whole product too
const isGlobal = (it) => it.refs.size === 0 && (it.team ? !it.long : GLOBAL_KINDS.includes(it.id.slice(0, 2)));
function globalLayer(budget) {
  const out = [];
  const ids = [];
  const dropped = [];
  if (overview.text.length) out.push('Overview: ' + overview.text.join(' '));
  const groups = [
    ['UX objectives - the quality every change should keep or improve:', 'UO'],
    ['Context of use for the whole product:', 'CU'],
    ['Goals for the whole product:', 'GL'],
  ];
  const teamGroup = ["From the team's own sections of ux.md:", null];
  for (const [heading, prefix] of [...groups, teamGroup]) {
    const list = [...items.values()].filter((it) => (prefix ? it.id.startsWith(prefix + '-') : it.team) && isGlobal(it));
    let titled = false;
    for (const it of list) {
      const line = it.prose ? `- ${it.name}: ${it.desc}` : `- ${title(it)} - ${it.desc}`;
      if (tokens([...out, heading, line].join('\n')) > budget) { dropped.push(it.id); continue; }
      if (!titled) { out.push(heading); titled = true; }
      out.push(line);
      ids.push(it.id);
    }
  }
  if (dropped.length) out.push(`Also for the whole product, beyond the context budget - read them in ux.md when relevant: ${dropped.map(label).join('; ')}`);
  return { text: out.length ? ['UX context for the whole product:', ...out].join('\n') : '', ids, dropped };
}

// One budget per session start, split by the global share; what one layer leaves unused, the other may use.
// Without research or a focus, the inventory's global layer is what there is, so it gets the room.
function sessionLayers() {
  const total = inv.budget.session;
  const globalPart = Math.round(total * inv.budget.globalShare);
  let g = globalLayer(globalPart);
  const c = contextText(total - tokens(g.text)) || { text: '', ids: [] };
  if (g.dropped.length && tokens(c.text) < total - globalPart) g = globalLayer(total - tokens(c.text));
  return { g, c, total, globalPart };
}

// Safety caps on top of the token budgets
const CONTEXT_CAP = 8;
const PROMPT_CAP = 5;
// What the model should know on this branch: the focus at the core, then the rest by affinity
function contextText(budget) {
  if (focus?.backend) return '';
  const ranked = affinity();
  const inFocus = new Set(focus?.ids ?? []);
  const global = new Set([...items.values()].filter(isGlobal).map((it) => it.id));
  const out = [];
  if (inFocus.size) out.push('UX context for this branch - the focus in detail:', ...[...inFocus].filter((id) => items.has(id)).map((id) => detail(id)));
  // The focus is the core; related items follow by affinity while the session budget lasts
  const related = [];
  // A direct link to a focused task or task object always counts: those have few links, each of them specific
  const specific = (e) => e.why.some((w) => /^linked to (?!UP-)/.test(w));
  for (const e of ranked.filter((e) => !inFocus.has(e.id) && !global.has(e.id) && (e.score >= 3 || specific(e)))) {
    if (related.length >= CONTEXT_CAP) break;
    if (tokens([...out, ...related.map((r) => detail(r.id, r.why.slice(0, 2).join(', '))), detail(e.id, e.why.slice(0, 2).join(', '))].join('\n')) > budget) break;
    related.push(e);
  }
  if (related.length) out.push('', 'Related by affinity to this branch (focus links, changed files, branch name, commits):', ...related.map((e) => detail(e.id, e.why.slice(0, 2).join(', '))));
  const tasks = [...inFocus, ...related.map((e) => e.id)].filter((id) => id.startsWith('TK-'));
  if (tasks.length) {
    const cov = tasks.map(taskCoverage);
    out.push('', `Coverage of these tasks: ${cov.filter((c) => c.supported).length} of ${cov.length} supported in code${cov.some((c) => !c.supported) ? `; no code evidence yet: ${cov.filter((c) => !c.supported).map((c) => label(c.id)).join(', ')}` : ''}.`);
  }
  return { text: out.join('\n'), ids: [...inFocus, ...related.map((e) => e.id)] };
}

// The items a request points to that aren't in the context yet
function promptText(prompt, already) {
  const fresh = [];
  for (const e of affinity({ prompt }).filter((e) => e.prompt >= PROMPT_MIN && !already.has(e.id)).sort((a, b) => b.prompt - a.prompt)) {
    if (fresh.length >= PROMPT_CAP) break;
    const lines = [...fresh, e].map((x) => detail(x.id, x.why.filter((w) => /request/.test(w)).join(', ')));
    if (tokens(lines.join('\n')) > inv.budget.request) break;
    fresh.push(e);
  }
  if (!fresh.length) return { text: '', ids: [] };
  return {
    text: ['UX context for this request, from ux.md by affinity:', ...fresh.map((e) => detail(e.id, e.why.filter((w) => /request/.test(w)).join(', ')))].join('\n'),
    ids: fresh.map((e) => e.id),
  };
}

// While planning, not only at a commit: what the skill says about a request, by role. The script can't tell a plan from a
// question, so each line names its condition; what it raises, it raises once per topic and session, until it is answered.
const FOCUS_REMINDERS = 2;
const INTRO_REMINDERS = 3;
// The dialog's answer is saved by the hook (ux-answer.mjs); the command is for an answer the hook didn't see
const SAVED = 'The answer in the dialog is saved by itself, and the result says how to go on: run no command for it. Only when the result doesn\'t say so, or the answer comes as plain text:';
// The introduction: who is speaking, and in which role it should work in this session. Not for a person who chose a role
// for good, and not again once the role is answered; until then a technical session never sees it.
function introduction(already) {
  const r = role();
  const shown = [...already].filter((id) => id.startsWith('p:intro')).length;
  if (!session || ['personal choice', 'chosen for this session'].includes(r.from) || shown >= INTRO_REMINDERS) return null;
  const script = `node "${process.argv[1]}"`;
  return {
    id: `p:intro${shown + 1}`,
    text: [
      '- Before you build something, unless you did so in this conversation: ask for the role of the UX skill, before any other question. The person may not know that the skill exists, and sees only the dialog, not text written before it: so the question itself introduces the skill. Ask this question alone, with AskUserQuestion when available, header "UX skill", in these words:',
      `  "UX skill: Choose a role. This project has a UX skill installed. It helps you keep your users and their tasks in focus while you plan and build. Which role should it take in this session, if any?"`,
      `  - "Advisor${r.role === 'advisor' ? ' (Recommended)' : ''}" - Says who the work is for and what matters for the design, and asks when something is unclear`,
      `  - "Note taker${r.role === 'note-taker' ? ' (Recommended)' : ''}" - Notes who the work is for, without asking questions`,
      `  - "None" - The skill stays silent in this session`,
      `  ${SAVED} ${script} mode <advisor|note-taker|off> --session ${session}\n  If the question is skipped, go on as ${ROLE_NAMES[r.role]}. Then ask for user and task, if they are open (below).`,
    ].join('\n'),
  };
}
// What ux.md links to a task that can shape its design: pain points, open questions, objectives, constraints, goals.
// Direct links first, then what the profiles performing it care about - the more of them share it, the earlier.
const MIND_KINDS = ['PP', 'OQ', 'UO', 'CU', 'GL'];
const MIND_CAP = 5;
const performers = (id) => [...neighbors(id)].filter((n) => n.startsWith('UP-'));
const isSolved = (it) => it.block.some((b) => /^solved\b/i.test(b));
function keepInMind(id, already) {
  const found = new Map();
  const collect = (from, points) => {
    for (const n of neighbors(from)) {
      if (!MIND_KINDS.includes(n.slice(0, 2)) || already.has(n) || isSolved(items.get(n))) continue;
      const e = found.get(n) ?? { id: n, points: 0, via: from };
      e.points += points;
      found.set(n, e);
    }
  };
  collect(id, 10);
  for (const p of performers(id)) collect(p, 1);
  const kind = (e) => MIND_KINDS.indexOf(e.id.slice(0, 2));
  return [...found.values()].sort((a, b) => b.points - a.points || kind(a) - kind(b)).slice(0, MIND_CAP);
}
// --- getting started: whom the work is for, then what they want to do - two plain lists, best match first ---
const LIST = 4; // a question dialog shows up to four choices, next to a free answer
const self = () => `node "${process.argv[1]}"`;
const tasksOf = (up) => [...neighbors(up)].filter((n) => n.startsWith('TK-') && (items.get(up).links.performs?.includes(n) || items.get(n).links.by?.includes(up)));
// The tasks a request or the branch's work points to, clearest first
function likelyTasks(prompt = '') {
  const list = affinity({ prompt }).filter((e) => e.id.startsWith('TK-'));
  const asked = list.filter((e) => e.prompt >= PROMPT_MIN).sort((a, b) => b.prompt - a.prompt);
  const worked = list.filter((e) => e.evidence && !asked.includes(e));
  return [...new Set([...asked, ...worked].map((e) => e.id))];
}
// The next question of the start: what is still missing for the branch. A branch without anything set is a new branch
const NOT_NOW = ['Not now', 'Goes on without it; the question comes back with the next commit'];
const setOf = (kind) => (focus?.ids ?? []).filter((id) => id.startsWith(kind) && items.has(id));
const isComplete = () => setOf('UP-').length > 0 && setOf('TK-').length > 0;
const quoted = (ids, max = 3) => ids.slice(0, max).map((id) => (id.startsWith('TK-') ? `"${items.get(id).name}"` : items.get(id).name)).join(', ') + (ids.length > max ? ` and ${ids.length - max} more` : '');
function userQuestion(hints, prompt = '') {
  const tasks = setOf('TK-');
  const named = new Map(affinity({ prompt }).filter((e) => e.id.startsWith('UP-')).map((e) => [e.id, e.prompt]));
  // Whom the person's last branches were for: the best guess when nothing else points to a user
  const recent = Object.values(readStore()).filter((f) => f.ids).sort((a, b) => String(b.set).localeCompare(String(a.set))).slice(0, 10);
  const usual = (up) => (recent.length ? (3 * recent.filter((f) => f.ids.includes(up)).length) / recent.length : 0);
  // A word of the branch name is no evidence, but good enough to suggest a user of that name
  const hinted = (up) => (words(items.get(up).name).some((w) => wordsOfBranch().has(w) && wordWeight(w) > 0) ? 3 : 0);
  // Named in the request, then performing the task of the branch and the likely tasks (the first counts most), then the profiles with most tasks
  const points = (up) => (named.get(up) ?? 0) * 4 + [...tasks, ...hints].reduce((sum, t, i) => sum + (performers(t).includes(up) ? 6 / (i + 1) : 0), 0) + usual(up) + hinted(up) + Math.min(tasksOf(up).length, 10) / 10;
  const users = [...items.keys()].filter((id) => id.startsWith('UP-')).sort((a, b) => points(b) - points(a)).slice(0, LIST - 2);
  // The list of tasks follows the answer, when the request is no longer at hand
  updateObligations((s) => ({ ...s, likely: hints.slice(0, 3) }));
  return [
    dialog(
      role().role,
      QUESTIONS.user,
      tasks.length ? `who does "${items.get(tasks[0]).name}"?` : 'who is this for?',
      [
        ...users.map((id) => [items.get(id).name, (items.get(id).desc || 'user profile in ux.md').slice(0, 110)]),
        ['No users, technical work', 'The skill stays silent on this branch'],
        NOT_NOW,
      ],
    ),
    `  ${SAVED} ${self()} choose tasks <ID> (${users.map((id) => `${id} ${items.get(id).name}`).join(', ')}), or: set backend`,
    '  The free answer names another or a new user: look for a close match in ux.md first, otherwise offer to add it (ux-inventory skill), then run "choose tasks" with its ID.',
  ].join('\n');
}
function taskQuestion(ups, hints) {
  const own = [...new Set(ups.flatMap(tasksOf))];
  const rank = (id) => (hints.includes(id) ? hints.indexOf(id) : hints.length + own.indexOf(id));
  const list = own.sort((a, b) => rank(a) - rank(b)).slice(0, LIST - 1);
  // Too few to choose from: fill up with what the request points to
  for (const id of [...hints, ...[...items.keys()].filter((k) => k.startsWith('TK-'))]) if (list.length < 2 && items.has(id) && !list.includes(id)) list.push(id);
  return [
    dialog(role().role, QUESTIONS.task, `what ${ups.length > 1 ? 'do' : 'does'} ${quoted(ups)} want to do?`, [
      ...list.map((id) => [items.get(id).name, (items.get(id).desc || 'task in ux.md').slice(0, 110)]),
      NOT_NOW,
    ]),
    `  ${SAVED} ${self()} set ${ups.join(' ')} <ID> (${list.map((id) => `${id} ${items.get(id).name}`).join(', ')})`,
    '  The free answer names another or a new task: look for a close match in ux.md first, otherwise offer to add it (ux-inventory skill), then set it together with the user.',
  ].join('\n');
}
const missingQuestion = (hints, prompt = '') => (setOf('UP-').length ? taskQuestion(setOf('UP-'), hints) : userQuestion(hints, prompt));
const ask = () => `header "${speaker(role().role)}", names without IDs, the first choice marked "(Recommended)" only if it clearly fits the request. ${HOW_TO_ASK}`;

// --- a user or task the branch isn't set for: found in the request or added during the work, answered once ---
const eventOf = (id) => (id.startsWith('UP-') ? 'newUser' : 'newTask');
const isAnswered = (id) => (focus?.ids ?? []).includes(id) || (readJson(obligationsFile)[branch]?.kept ?? []).includes(id);
function detectedText(id) {
  const strangers = id.startsWith('TK-') ? performers(id).filter((p) => !setOf('UP-').includes(p)) : [];
  const reaches = strangers.length > 0 && strangers.length === performers(id).length;
  return `${detectedDialog(role().role, eventOf(id), items.get(id).name, reaches ? quoted(strangers) : '')}\n  ${SAVED} ${self()} cover <add|switch|no> ${id}`;
}
// Found at a commit, one question at a time; an unanswered one is offered twice, then it stays in the listing only
const OFFERS = 2;
const JUST_NOW = 300; // seconds
const waiting = () => (readJson(obligationsFile)[branch]?.waiting ?? []).filter((w) => w.why === 'added' && items.has(w.id) && !isAnswered(w.id) && (w.offered ?? 0) < OFFERS);
function offerWaiting() {
  const next = waiting()[0];
  if (!next) return '';
  updateObligations((s) => ({ ...s, waiting: s.waiting.map((w) => (w.id === next.id ? { ...w, offered: (w.offered ?? 0) + 1 } : w)) }));
  return detectedText(next.id);
}
// After a switch the branch can lack a task: then it is asked next
function missingAfter(id) {
  const ids = readStore()[branch]?.ids ?? [];
  if (!id.startsWith('UP-') || ids.some((x) => x.startsWith('TK-'))) return '';
  return `Saved. Ask next, ${ask()}\n${taskQuestion(ids.filter((x) => x.startsWith('UP-')), readJson(obligationsFile)[branch]?.likely ?? [])}`;
}
// The answer: Add takes it in, Switch replaces the items of its kind, No is final for the branch.
// A task nobody on the branch does brings its users along, so no second question is needed for them.
function cover(how, id) {
  const label = items.get(id).name;
  if (how === 'no') {
    updateObligations((s) => ({ ...s, kept: [...new Set([...(s.kept ?? []), id])] }));
    return `The branch stays as it is; "${label}" doesn't come up again on it.`;
  }
  const data = readStore();
  const before = data[branch]?.ids ?? [];
  const kind = id.slice(0, 3);
  let ids = how === 'add' ? [...before, id] : [id, ...before.filter((x) => !x.startsWith(kind) && neighbors(id).has(x))];
  if (kind === 'TK-' && !performers(id).some((p) => ids.includes(p))) ids = [...ids, ...performers(id)];
  data[branch] = { known: [...items.keys()], ...data[branch], ids: [...new Set(ids)], set: today() };
  delete data[branch].backend;
  writeStore(data);
  return `UX focus on branch ${branch}: ${describe(data[branch])}`;
}

function planningText(prompt, already, hasItems) {
  const state = readJson(obligationsFile)[branch] ?? {};
  const { role: current } = role();
  const script = `node "${process.argv[1]}"`;
  const lines = [];
  const ids = [];
  const substantial = words(ownWords(prompt)).length >= 4;
  const asked = [...already].filter((id) => id.startsWith('p:focus')).length;
  const intro = substantial ? introduction(already) : null;
  if (intro) ids.push(intro.id);
  const inFocus = new Set(focus?.ids ?? []);
  // Only an answer ends a question, not that it was asked: "No" records that the branch stays as it is
  const kept = new Set(state.kept ?? []);
  const likely = likelyTasks(prompt);
  const pointed = affinity({ prompt }).filter((e) => e.prompt >= PROMPT_MIN).sort((a, b) => b.prompt - a.prompt);
  const topic = pointed.find((e) => e.id.startsWith('TK-'));
  // Another user or task counts only when the request names it - one matching word is no evidence. A task says more than a user
  const isOther = (e) => e.named && !inFocus.has(e.id) && !already.has(`p:${e.id}`) && !kept.has(e.id);
  const other = focus && (pointed.find((e) => e.id.startsWith('TK-') && isOther(e)) ?? pointed.find((e) => e.id.startsWith('UP-') && isOther(e)));
  // Set means a user and a task; with one of them missing, start from the beginning
  const complete = isComplete();
  // "Not now" holds for the session, until a commit
  const start = !complete && !state.declined?.focus && !(session && state.later === session);
  if (start && substantial && asked < FOCUS_REMINDERS) {
    lines.push(
      current === 'note-taker'
        ? `- User and task aren't set for this branch${focus ? ' completely' : ''}: infer them now, before planning, and store them as an assumption (${self()} set <IDs> --inferred). Say in the block below what you assumed.`
        : `- User and task aren't set for this branch${focus ? ' completely' : ''}. After the role is clear and before you build, unless you did so in this conversation, ask, ${ask()} The answer brings what to ask next. If a question is skipped, go on with your best assumption and say so.\n${missingQuestion(likely, prompt)}`,
    );
    ids.push(`p:focus${asked + 1}`);
    if (other) ids.push(`p:${other.id}`);
  } else if (other && complete) {
    // The request points to another task than the branch: say it now, while the direction is still open
    lines.push(
      current === 'note-taker'
        ? `- The request names ${label(other.id)}, which the branch is not set for (${describe(focus)}). If only the words match, ignore this. If the work itself goes there, end with the block that it was added to the branch.`
        : `- The request names ${label(other.id)}, which the branch is not set for (${describe(focus)}). If only the words match, ignore this without a comment. If the work itself goes there, ask${intro ? ' - in the next answer, when you ask for the role in this one' : ''}, ${ask()}\n${detectedText(other.id)}`,
    );
    ids.push(`p:${other.id}`);
  } else if (complete && substantial && !already.has('p:open')) {
    lines.push(`- User and task are set for this branch (${describe(focus)}): don't ask again. Add "Tell me if that changes." after them in the block, once in this conversation.`);
  }
  // What a commit found and nobody answered yet; never next to another question
  if (complete && !other && !intro && current !== 'note-taker') {
    const open = offerWaiting();
    if (open) lines.push(`- Still open since the last commit, unless you asked it in this conversation. Ask, ${ask()}\n${open}`);
  }
  const subjects = topic ? [topic.id] : (focus?.ids ?? []).filter((id) => id.startsWith('TK-') && items.has(id));
  const fresh = [];
  for (const id of subjects) for (const e of keepInMind(id, already)) if (fresh.length < MIND_CAP && !fresh.some((x) => x.id === e.id)) fresh.push(e);
  // The go-ahead to build is often short ("yes, build it"), so what is due stays in sight until it was given
  const isDue = !advised(turnState(session)) && !state.declined?.focus;
  if (!lines.length && !intro && !hasItems && (already.has('p:open') || !substantial))
    return already.has('p:open') && isDue
      ? { text: `${speaker(current)}: not said yet whom this work is for. If you build something users experience now, open the answer with the block.`, ids: [] }
      : { text: '', ids: [] };
  // The full wording once; later it is in the conversation already
  const how = already.has('p:open')
    ? `- For a new topic, the same block again, starting with "${headline(current, 'before', '<name>')}", and "${BLOCKS.after}" at the end.`
    : planningShape(current);
  if (!already.has('p:open')) ids.push('p:open');
  // Who performs a task stands in ux.md; the answer should name them instead of guessing
  const who = subjects.filter((id) => performers(id).length && !already.has(`p:who:${id}`));
  for (const id of who) lines.push(`- ${label(id)} is performed by ${performers(id).map(label).join(', ')}.`);
  ids.push(...who.map((id) => `p:who:${id}`));
  if (fresh.length) {
    lines.push('- From ux.md, to choose from for what matters for the design - use only what bears on this request:', ...fresh.map((e) => {
      const it = items.get(e.id);
      const text = [it.name, it.desc].filter(Boolean).join(' - ');
      return `  - ${e.id} ${text.length > 200 ? text.slice(0, 197) + '...' : text} (via ${e.via})`;
    }));
    ids.push(...fresh.map((e) => e.id));
  }
  return {
    text: [`${speaker(current)} - when to speak stands in the rules of the session start; the person decides it, by the role:`, ...(intro ? [intro.text] : []), how, ...lines].join('\n'),
    ids,
  };
}

// What was injected in which session, so a request adds only what is new
const injectedFile = path.join(os.homedir(), '.claude', 'projects', key, 'ux-injected.json');
const injected = (session) => new Set(readJson(injectedFile)[session] ?? []);
function remember(session, ids, startOver = false) {
  if (!session || (!ids.length && !startOver)) return;
  const data = readJson(injectedFile);
  data[session] = [...new Set([...(startOver ? [] : data[session] ?? []), ...ids])];
  const keep = Object.keys(data).slice(-30);
  writeJson(injectedFile, Object.fromEntries(keep.map((k) => [k, data[k]])));
}

// --- one turn: the state of ux.md and the time at the request, to see after the answer what happened in between ---
const turnsFile = path.join(os.homedir(), '.claude', 'projects', key, 'ux-turns.json');
const turnState = (sid) => (sid ? readJson(turnsFile)[sid] ?? {} : {});
const saveTurn = (sid, data) => writeJson(turnsFile, Object.fromEntries(Object.entries({ ...readJson(turnsFile), [sid]: data }).slice(-30)));
const contentOf = (it) => createHash('sha1').update(JSON.stringify([it.name, it.desc, it.block])).digest('hex').slice(0, 12);
const contents = () => Object.fromEntries([...items.values()].map((it) => [it.id, contentOf(it)]));
// Whom the work is for is said once for the users and tasks of a branch; a shift makes it due again
const topicKey = () => `${branch}|${[...(focus?.ids ?? [])].sort().join()}`;
const advised = (turn) => (turn.advised ?? []).includes(topicKey());
function startTurn(sid) {
  const { advised = [], warned = [], owed = '' } = turnState(sid);
  saveTurn(sid, { at: Date.now(), items: contents(), advised, warned });
  return owed;
}
// Everything the model wrote since the last request; the hook itself brings only the last message
const TRANSCRIPT_TAIL = 4e6;
function answerOf({ transcript_path: file, last_assistant_message: last = '' }) {
  const texts = [];
  try {
    const { size } = fs.statSync(file);
    const from = Math.max(0, size - TRANSCRIPT_TAIL);
    const buffer = Buffer.alloc(size - from);
    const fd = fs.openSync(file, 'r');
    fs.readSync(fd, buffer, 0, buffer.length, from);
    fs.closeSync(fd);
    const since = turnState(session).at ?? 0;
    for (const line of buffer.toString('utf8').split('\n')) {
      if (!line.includes('"assistant"')) continue;
      try {
        const e = JSON.parse(line);
        if (e.type !== 'assistant' || e.isSidechain || Date.parse(e.timestamp) < since) continue;
        for (const c of e.message?.content ?? []) if (c.type === 'text') texts.push(c.text);
      } catch {}
    }
  } catch {}
  return [...texts, last].join('\n');
}
// Files of this turn in places ux.md cites as evidence: what users experience, as far as the skill knows it
function builtFor(since) {
  const cited = new Set([...items.values()].flatMap((it) => codePaths(it)));
  const dirs = new Set([...cited].map((p) => path.posix.dirname(p)));
  const changed = [git('diff', '--name-only', 'HEAD'), git('ls-files', '--others', '--exclude-standard'), git('log', `--since=${Math.floor(since / 1000)}`, '--name-only', '--format=')];
  return [...new Set(changed.join('\n').split('\n').filter(Boolean))].filter((f) => {
    if (!(cited.has(f) || dirs.has(path.posix.dirname(f))) || /\.(test|spec)\.|__tests__|\.d\.ts$|\.(md|mdx|txt)$/i.test(f)) return false;
    try { return fs.statSync(path.join(dir, f)).mtimeMs >= since; } catch { return false; }
  });
}
const NOTED_LIST = 4;
// A line of the skill's block that says what was written
const SHOWN = /^>.*\b(?:Captured|Changed|Removed|Added (?:Detail|User|Task|Goal|Pain Point|Requirement))\b/im;
function endTurn(answer) {
  const turn = turnState(session);
  if (!turn.at || isOff() || focus?.backend) return '';
  const name = speaker(role().role);
  const out = [];
  let owed = '';
  const noted = Object.entries(contents()).filter(([id, content]) => turn.items[id] !== content).map(([id]) => id);
  if (noted.length) {
    const list = noted.slice(0, NOTED_LIST).map((id) => `"${items.get(id).name}"${turn.items[id] ? '' : ' (new)'}`).join(', ');
    if (!SHOWN.test(answer)) owed = `${list}${noted.length > NOTED_LIST ? ` and ${noted.length - NOTED_LIST} more` : ''}`;
    if (owed) out.push(`${name}: Captured without telling you: ${owed}`);
  }
  const key = topicKey();
  const isAdvised = advised(turn) || (/UX (Note Taker|Advisor|Coach)/i.test(answer) && /Who this is for/i.test(answer));
  const isMissing = !isAdvised && !!focus?.ids?.length && !(turn.warned ?? []).includes(key) && builtFor(turn.at).length > 0;
  if (isMissing) out.push(`${name}: User not named. Something your users see was changed, but the answer did not say whom it is for. You can ask: "What does the ${name} say?"`);
  // What the note taker added to the branch; only names ux.md knows, and only what the branch doesn't have yet. The other roles ask
  const inFocus = new Set(focus?.ids ?? []);
  const names = new Set([...answer.matchAll(/Added (?:User|Task) to Branch: ["“„](.+?)["”“]/gi)].map((m) => m[1].trim().toLowerCase()));
  const shifted = !focus?.ids ? [] : [...items.values()].filter((it) => /^(UP|TK)-/.test(it.id) && names.has(it.name.toLowerCase()) && !inFocus.has(it.id)).map((it) => it.id);
  if (shifted.length) {
    const data = readStore();
    data[branch].ids = [...data[branch].ids, ...shifted];
    writeStore(data);
  }
  if (noted.length || shifted.length)
    updateObligations((s) => ({ ...s, noted: [...new Set([...(s.noted ?? []), ...noted])], shifted: [...new Set([...(s.shifted ?? []), ...shifted])] }));
  saveTurn(session, {
    ...turn,
    owed,
    items: contents(),
    advised: [...(turn.advised ?? []), ...(isAdvised && !advised(turn) ? [key] : [])].slice(-20),
    warned: [...(turn.warned ?? []), ...(isMissing ? [key] : [])].slice(-20),
  });
  return out.join('\n');
}

// --- the context log: what the plugin added, when, on which branch - local, never committed, 90 days ---
const contextLog = path.join(os.homedir(), '.claude', 'projects', key, 'ux-context-log.jsonl');
const LOG_DAYS = 90;
function readLog() {
  try {
    return fs.readFileSync(contextLog, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
}
function logInjection(entry) {
  if (!entry.session) return;
  const cutoff = Date.now() - LOG_DAYS * 864e5;
  const kept = readLog().filter((e) => Date.parse(e.t) >= cutoff);
  kept.push({ t: new Date().toISOString(), branch, ...entry });
  fs.mkdirSync(path.dirname(contextLog), { recursive: true });
  fs.writeFileSync(contextLog, kept.map((e) => JSON.stringify(e)).join('\n') + '\n');
}

// The dashboard's view of the plugin's own cost, and one observation from its pattern
function contextCost() {
  const log = readLog();
  const layers = sessionLayers();
  const g = layers.g;
  const since = (days) => log.filter((e) => Date.parse(e.t) >= Date.now() - days * 864e5);
  const sum = (list, k) => list.reduce((n, e) => n + (e[k] ?? 0), 0);
  const period = (days) => {
    const list = since(days);
    const sessions = new Set(list.map((e) => e.session)).size;
    const requests = list.filter((e) => e.kind === 'request');
    return {
      sessions,
      global: sum(list, 'global'),
      branch: sum(list, 'branchTokens'),
      frame: sum(list, 'frame'),
      perSession: sessions ? Math.round((sum(list, 'global') + sum(list, 'branchTokens') + sum(list, 'frame')) / sessions) : 0,
      requests: requests.length,
      perRequest: requests.length ? Math.round(sum(requests, 'branchTokens') / requests.length) : 0,
      largestRequest: Math.max(0, ...requests.map((e) => e.branchTokens ?? 0)),
    };
  };
  const last30 = since(30);
  const branches = [...new Set(last30.map((e) => e.branch))].map((b) => {
    const list = last30.filter((e) => e.branch === b);
    const sessions = new Set(list.map((e) => e.session)).size;
    const counts = {};
    for (const e of list) for (const id of e.ids ?? []) if (!(items.has(id) && isGlobal(items.get(id)))) counts[id] = (counts[id] ?? 0) + 1;
    return {
      branch: b,
      sessions,
      branchTokens: sum(list, 'branchTokens'),
      perSession: sessions ? Math.round(sum(list, 'branchTokens') / sessions) : 0,
      topItems: Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, n]) => ({ id, name: items.get(id)?.name ?? null, times: n })),
    };
  }).sort((a, b) => b.branchTokens - a.branchTokens);
  const fullUxMd = tokens(fs.readFileSync(uxFile, 'utf8'));
  const p30 = period(30);
  return {
    estimate: 'tokens estimated as characters / 4',
    budgets: inv.budget,
    now: {
      global: tokens(g.text),
      globalItems: g.ids,
      dropped: g.dropped,
      branch: tokens(layers.c.text),
      branchItems: layers.c.ids ?? [],
      globalPart: layers.globalPart,
      overview: overview.text.length > 0,
      overviewSources: overview.sources,
    },
    last7: period(7),
    last30: p30,
    branches,
    wholeUxMdPerSession: fullUxMd,
    wholeUxMdLast30: fullUxMd * p30.sessions,
    observation: costObservation(g, p30, branches, last30),
  };
}
function costObservation(g, p30, branches, last30) {
  if (!overview.text.length) return { what: 'ux.md has no overview yet, so no session knows what the product is and for whom', step: 'add an overview (ux-inventory skill: import a product brief, or draft it from the README)' };
  if (g.dropped.length) return { what: `the global layer is over its share of the session budget; ${g.dropped.length} item(s) went to the index`, step: 'shorten the overview, or link objectives and constraints to the profiles and tasks they concern' };
  if (p30.sessions < 3) return null;
  const total = p30.global + p30.branch;
  if (total && p30.global / total > 0.6 && p30.branch > 0) return { what: `the global layer takes ${Math.round((100 * p30.global) / total)}% of the context the plugin adds`, step: 'shorten the overview, or link objectives and constraints so affinity selects them - or raise globalShare if the inventory is what the team relies on' };
  const per = branches.filter((b) => b.sessions >= 2).map((b) => b.perSession).sort((a, b) => a - b);
  const median = per.length ? per[Math.floor(per.length / 2)] : 0;
  const heavy = branches.find((b) => b.sessions >= 2 && median && b.perSession > 2 * median && per.length >= 2);
  if (heavy) return { what: `branch ${heavy.branch} draws ${heavy.perSession} tokens per session, more than twice the usual ${median}`, step: 'its scope may be too wide: /ux:focus scope' };
  const sessions = new Set(last30.map((e) => e.session));
  const inSessions = {};
  for (const s of sessions) for (const id of new Set(last30.filter((e) => e.session === s).flatMap((e) => e.ids ?? []).filter((id) => !(items.has(id) && isGlobal(items.get(id)))))) inSessions[id] = (inSessions[id] ?? 0) + 1;
  const always = Object.entries(inSessions).find(([id, n]) => sessions.size >= 5 && n / sessions.size >= 0.8 && !(focus?.ids ?? []).includes(id));
  if (always) return { what: `${label(always[0])} comes up in almost every session`, step: 'it may belong in the overview' };
  return null;
}

const describe = (focus) =>
  focus.backend
    ? 'backend - no user focus'
    : (focus.ids ?? []).map(label).join(' · ') + (focus.inferred ? ' (inferred, not confirmed)' : '');

const focus = readStore()[branch];

// Obligations of this branch: open ones, and the ones the user declined with a reason
function obligations() {
  const state = readJson(obligationsFile)[branch] ?? {};
  const declined = state.declined ?? {};
  const open = [];
  if (!focus || (!focus.backend && !isComplete())) {
    const base = baseCommit();
    const commits = base ? Number(git('rev-list', '--count', `${base}..HEAD`) || 0) : 0;
    if (commits > 0) open.push('focus');
  }
  if (focus?.inferred) open.push('confirm');
  return {
    open: open.filter((id) => !declined[id]),
    declined: Object.entries(declined).map(([id, d]) => ({ id, ...d })),
    raised: state.raised ?? {},
  };
}
const updateObligations = (change) => {
  const data = readJson(obligationsFile);
  data[branch] = change(data[branch] ?? {});
  writeJson(obligationsFile, data);
};

// --- the reader: a small model that follows the conversation and collects what ux.md doesn't know yet (reader.mjs) ---
const reader = createReader({ file: path.join(os.homedir(), '.claude', 'projects', key, 'ux-reader.json'), items, branch });
const isReading = () => readJson(engagementFile).reader !== 'off' && !isOff() && !focus?.backend;
const coverage = createCoverage({ reader, items, dir, git, base: baseCommit, focusTasks: () => setOf('TK-') });
const coverageFile = path.join(os.homedir(), '.claude', 'projects', key, 'ux-transcripts.json');
// Coverage by user belongs into the description of a pull request, and only there: when one is due, not at each commit
function prHint(sid) {
  if (!isCovering() || !setOf('UP-').length || SHARED_BRANCH.test(branch) || !transcript) return '';
  const head = git('rev-parse', 'HEAD');
  if (!head || baseCommit() === head || reader.view().prHint === head) return '';
  reader.edit((l) => { l.prHint = head; });
  writeJson(coverageFile, Object.fromEntries(Object.entries({ ...readJson(coverageFile), [sid ?? 'last']: transcript, last: transcript }).slice(-30)));
  return `UX coverage: when you write the description of a pull request for this branch, now or later, it gets a section "Coverage by user". Run for it: ${self()} coverage users --project "${dir}" --session ${sid ?? 'last'}`;
}
const isCovering = () => isReading() && readJson(engagementFile).coverage !== 'off';
const LIST_AT = 5; // new users and tasks that make the list due before a commit
const PER_QUESTION = 3;
const NONE = 'None of these';
// What the reader found: one line per new user or task, and the list with everything as one dialog the person picks from
function readerText({ mayAsk = true, isReply = false } = {}) {
  const current = role().role;
  const out = [];
  const told = isReply ? reader.takeAnnounced() : [];
  if (told.length) out.push(`The person was told that these go to the records. If their message says no to one, leave it out, and if it changes one, write it their way. ${toWrite(told, false)}`);
  const fresh = reader.untold();
  if (fresh.length) {
    const block = inform(current, fresh.slice(0, NOTED_LIST).map((f) => `Noticed ${KIND_NAMES[f.kind]}: "${f.name}"${f.open ? ' (not built yet)' : ''}`), 'Nothing to do now. I ask you later to confirm it.');
    out.push(`The UX reader found something new in the conversation. End this answer with this quote block, in these words; if an entry is plainly wrong, leave it out. Write nothing to ux.md for them yet${fresh.length > NOTED_LIST ? `; ${fresh.length - NOTED_LIST} more are on the list` : ''}:\n${block}`);
  }
  const offer = mayAsk ? reader.toOffer(session, { many: LIST_AT, offers: OFFERS }) : [];
  if (!offer.length) return out.join('\n\n');
  const short = (t) => (t.length > 200 ? `${t.slice(0, 197).replace(/\s+\S*$/, '')}...` : t);
  if (current === 'note-taker') {
    reader.take(offer.map((f) => f.name));
    out.push(`${toWrite(offer)} Mark them implicit, as assumptions. Then end the answer with one block: \n${inform(current, `${CAPTURED} (assumed)`)}`);
    return out.join('\n\n');
  }
  // A detail of an entry that exists is no decision, so it needs no question; a new entry is one
  const sure = offer.filter((f) => f.existing);
  if (sure.length) {
    reader.announce(sure.map((f) => f.name));
    out.push(`End this answer with this quote block, in these words, before any dialog. Do not write them to ux.md yet, that comes with the next message:\n${inform(current, sure.map((f) => `Will Add Detail to ${entry(f.existing)}: ${short(f.evidence)}`), 'This happens with your next message. Say no to leave something out.')}`);
  }
  const chunks = [];
  for (const kind of Object.keys(KIND_NAMES)) {
    const own = offer.filter((f) => !f.existing && f.kind === kind);
    for (let i = 0; i < own.length; i += PER_QUESTION) chunks.push({ kind, part: own.length > PER_QUESTION ? ` (${i / PER_QUESTION + 1} of ${Math.ceil(own.length / PER_QUESTION)})` : '', own: own.slice(i, i + PER_QUESTION) });
  }
  const asked = chunks.slice(0, 4);
  if (!asked.length) return out.join('\n\n');
  reader.markOffered(asked.flatMap((c) => c.own.map((f) => f.name)));
  out.push(`The list for ux.md is due. Ask it as the last step of this answer, in one AskUserQuestion with ${asked.length} question${asked.length > 1 ? 's' : ''}, multiSelect for those that start with "Select", header "${speaker(current)}", in exactly these words and with these choices. If you ask the person something yourself in this answer, leave this out:\n${asked
    .map(({ kind, part, own }) =>
      own.length === 1
        ? dialog(current, `${confirm(kind)}${part}`, `"${own[0].name}"?`, [['Yes', short(own[0].evidence)], ['No', "I leave it out and won't ask again on this branch"]])
        : dialog(current, `${confirm(kind, true)}${part}`, 'which ones do you want to keep?', [...own.map((f) => [f.name, short(f.evidence)]), [NONE, "I leave them out and won't ask again on this branch"]]),
    )
    .join('\n')}\nThe answer is saved by itself, and the result says what to write.`);
  return out.join('\n\n');
}
// An entry as the person reads it: its kind and its name
const ENTRY_KINDS = { UP: 'User', TK: 'Task', GL: 'Goal', PP: 'Pain Point', JR: 'Journey', TO: 'Task Object' };
const entry = (id) => `${ENTRY_KINDS[id.slice(0, 2)] ?? 'Entry'} "${items.get(id).name}"`;
const toWrite = (list, isTold = true) => `Write these to ux.md now (ux-inventory skill: look for a close match first, evidence "user, chat ${today()}", in the language of the users). What adds to an entry becomes a line under it, "- user need: ..." or "- user requirement: ...":\n${list.map((f) => `- ${f.kind}: ${f.name} - ${f.evidence}${f.existing ? ` (adds to ${label(f.existing)})` : ''}`).join('\n')}\n${isTold ? '' : `Then end the answer with this block, without what they refused:\n${inform(role().role, list.map((f) => (f.existing ? `Added Detail to ${entry(f.existing)}` : `Captured ${KIND_NAMES[f.kind]}: "${f.name}"`)))}`}`;

// Role reflection: does the role fit the person's recent answers, or is another one worth offering?
function reflection() {
  const { role: current } = role();
  const n = signalCounts();
  const offer = (to, why) => ({ current, to, why });
  if (current === 'note-taker') {
    if ((n['inferred-corrected'] ?? 0) >= 2) return offer('advisor', 'your corrections show that my inferences miss often - asking costs less than guessing wrong');
    if (focus?.inferred) return offer('advisor', 'the focus of this branch is still my assumption - decisions like this need a person');
  }
  if (current === 'advisor') {
    if ((n.declined ?? 0) >= 3) return offer('note-taker', 'you declined several questions lately - I could take the notes and you confirm them at the PR');
  }
  return { current, to: null, why: null };
}

switch (mode) {
  case 'sections': {
    // Which sections of ux.md are the skill's and which the team's - /ux:start adopts a ux.md without skill items
    const text = fs.readFileSync(uxFile, 'utf8');
    const headings = [...text.matchAll(/^##\s+(.+?)\s*$/gm)].map((m) => m[1]);
    const skillItems = [...items.values()].filter((it) => !it.team).length;
    console.log(JSON.stringify({
      skillItems,
      skillSections: headings.filter((h) => !team.some((s) => s.name === h)),
      teamSections: team.map((s) => ({ name: s.name, entries: s.entries.map((e) => e.id), prose: !!s.prose, lines: s.lines, tokens: tokens([s.prose, ...s.entries.map((e) => e.id + ' ' + e.text)].join('\n')) })),
      adopt: skillItems === 0 && headings.length > 0,
    }, null, 2));
    break;
  }
  case 'status': {
    const r = role();
    const roleLine = isOff() ? 'Role of the UX skill: off for this session.' : `Role of the UX skill: ${ROLE_NAMES[r.role]} (${r.from}).`;
    const ob = obligations();
    const obLine = ob.open.length ? `Open obligations: ${ob.open.map((id) => OBLIGATIONS[id]).join('; ')}.` : '';
    if (focus) {
      console.log(`UX focus on branch ${branch}: ${describe(focus)} (set ${focus.set})`);
      const missing = (focus.ids ?? []).filter((id) => !items.has(id));
      if (missing.length) console.log(`Not in ux.md anymore: ${missing.join(', ')} - ask the user to update the focus.`);
      console.log(roleLine);
      if (obLine) console.log(obLine);
      break;
    }
    console.log(roleLine);
    if (obLine) console.log(obLine);
    const c = candidates();
    console.log(`UX focus on branch ${branch}: not set.`);
    if (c.tasks.length) {
      console.log(`Candidates: ${c.tasks.map((t) => `${label(t.id)} (${[...t.why].join(', ')})`).join('; ')}`);
      if (c.objects.length) console.log(`Task objects: ${c.objects.map((o) => label(o.id)).join('; ')}`);
      if (c.profiles.length) console.log(`Profiles performing them: ${c.profiles.map(label).join('; ')}`);
    } else {
      console.log(`No candidates: none of the ${c.changed} changed files is cited in ux.md, and the branch name matches no task or task object.`);
    }
    break;
  }
  case 'line': {
    if (!focus) { console.log('UX · focus?'); break; }
    if (focus.backend) { console.log('UX · backend'); break; }
    const short = (focus.ids ?? []).map((id) => (items.has(id) ? `${id} ${items.get(id).name}` : id));
    console.log(`UX · ${short.join(' · ')}${focus.inferred ? ' (inferred)' : ''}`);
    break;
  }
  case 'candidates':
    console.log(JSON.stringify({ branch, ...candidates() }, (k, v) => (v instanceof Set ? [...v] : v), 2));
    break;
  case 'json':
  case 'dashboard': {
    // Everything a pane needs: the focus with names and research links, or the candidates
    const item = (id) => ({ id, name: items.get(id)?.name ?? null, research: items.get(id)?.research ?? [] });
    const c = focus ? null : candidates();
    const out = {
      branch,
      focus: focus ? { backend: !!focus.backend, inferred: !!focus.inferred, set: focus.set, items: (focus.ids ?? []).map(item) } : null,
      engagement: { ...role(), name: ROLE_NAMES[role().role] },
      obligations: (({ open, declined }) => ({ open: open.map((id) => ({ id, text: OBLIGATIONS[id] })), declined }))(obligations()),
      candidates: c && {
        changed: c.changed,
        tasks: c.tasks.map((t) => ({ ...item(t.id), why: [...t.why], by: items.get(t.id).links.by ?? [] })),
        objects: c.objects.map((o) => item(o.id)),
        profiles: c.profiles.map(item),
      },
    };
    if (mode === 'dashboard') {
      // Inventory size, how solid it is, and how fresh: commits and conversations since the last scan
      const all = [...items.values()];
      const count = (prefix) => all.filter((i) => i.id.startsWith(prefix + '-')).length;
      const marked = all.filter((i) => i.kind);
      const since = lastScan ? new Date(`${lastScan}T23:59:59`) : null;
      const transcripts = path.join(os.homedir(), '.claude', 'projects', key);
      let conversations = 0;
      try {
        if (since) conversations = fs.readdirSync(transcripts).filter((f) => f.endsWith('.jsonl') && fs.statSync(path.join(transcripts, f)).mtime > since).length;
      } catch {}
      out.inventory = {
        profiles: count('UP'), journeys: count('JR'), tasks: count('TK'), objects: count('TO'), goals: count('GL'),
        objectives: count('UO'), painPoints: count('PP'), openQuestions: count('OQ'),
        teamSections: team.map((s) => ({ name: s.name, entries: s.entries.length, global: s.entries.filter((e) => isGlobal(items.get(e.id) ?? { refs: new Set([1]) })).length })),
        explicitShare: marked.length ? Math.round((100 * marked.filter((i) => i.kind === 'explicit').length) / marked.length) : null,
        lastScan,
        commitsSince: since ? Number(git('rev-list', '--count', `--since=${lastScan}T23:59:59`, 'HEAD') || 0) : null,
        conversationsSince: since ? conversations : null,
      };
      // What PCA has contributed: one entry per researched item in ux-research/, with its brief and requirements sets
      out.sync = syncState();
      out.pca = inv.pcaHost;
      const researchDir = inv.researchDir;
      let folders = [];
      try { folders = fs.readdirSync(researchDir).filter((f) => /^[A-Z]{2}-\d+$/.test(f)); } catch {}
      out.research = folders.map((id) => {
        let sets = 0;
        try { sets = fs.readdirSync(path.join(researchDir, id, 'requirements')).filter((f) => f.endsWith('.md') && !f.endsWith('.trace.md')).length; } catch {}
        return { id, name: items.get(id)?.name ?? null, brief: fs.existsSync(path.join(researchDir, id, 'brief.md')), requirementSets: sets };
      });
      // Coverage: per profile from ux.md (tier 1), from profile briefs (tier 2), and for the tasks this branch is about
      const branchTasks = focus?.backend
        ? []
        : affinity().filter((e) => e.id.startsWith('TK-') && (e.score >= FOCUS_SCORE || e.evidence)).slice(0, 8);
      out.coverage = {
        profiles: profileCoverage(),
        briefs: briefCoverage(),
        branchTasks: branchTasks.map((e) => ({ ...taskCoverage(e.id), name: items.get(e.id).name, focus: (focus?.ids ?? []).includes(e.id) })),
      };
      out.scope = {
        items: scope().map((e) => ({ id: e.id, name: items.get(e.id).name, why: e.why.filter((w) => !/^linked/.test(w)), beyond: e.beyond })),
        gaps: gaps(),
        limit: SCOPE_LIMIT,
      };
    }
    out.contextCost = contextCost();
    console.log(JSON.stringify(out));
    break;
  }
  case 'set': {
    if (!rest.length) { console.error('Usage: set <UP-n TK-n TO-n ...> | set backend'); process.exit(1); }
    const data = readStore();
    const previous = data[branch];
    if (rest[0] === 'backend') data[branch] = { backend: true, set: today() };
    else {
      const ids = rest.map((r) => r.toUpperCase());
      const unknown = ids.filter((id) => !items.has(id));
      if (unknown.length) { console.error(`Not in ux.md: ${unknown.join(', ')}. Add them to ux.md first.`); process.exit(1); }
      // The IDs ux.md has now: anything added later was found during this branch
      const known = previous?.known ?? [...items.keys()];
      data[branch] = { ids, set: today(), known, ...(inferred ? { inferred: true } : {}) };
    }
    writeStore(data);
    // Signals for role reflection: a person correcting an inference, or naming the focus unasked
    if (previous?.inferred && !inferred) {
      const same = !data[branch].backend && [...(previous.ids ?? [])].sort().join() === [...data[branch].ids].sort().join();
      addSignal(same ? 'inferred-confirmed' : 'inferred-corrected');
    }
    if (unprompted) addSignal('named-unprompted');
    console.log(`UX focus on branch ${branch}: ${describe(data[branch])}`);
    break;
  }
  case 'extend': {
    // Scope items the user takes into the focus
    const data = readStore();
    if (!data[branch] || data[branch].backend) { console.error('No focus to extend on this branch; set one first.'); process.exit(1); }
    const ids = rest.map((r) => r.toUpperCase());
    const unknown = ids.filter((id) => !items.has(id));
    if (!ids.length || unknown.length) { console.error(`Usage: extend <IDs in ux.md>${unknown.length ? ` - not in ux.md: ${unknown.join(', ')}` : ''}`); process.exit(1); }
    data[branch].ids = [...new Set([...data[branch].ids, ...ids])];
    writeStore(data);
    console.log(`UX focus on branch ${branch}: ${describe(data[branch])}`);
    break;
  }
  case 'answer': {
    // The dialog's answers to the skill's own questions, recognized by their wording: each is saved like its command would
    let input = {};
    try { input = JSON.parse(fs.readFileSync(0, 'utf8').replace(/^﻿/, '') || '{}'); } catch {}
    const sid = input.session_id;
    session = session ?? sid ?? null;
    const answers = input.tool_response?.answers ?? input.tool_input?.answers ?? {};
    const plain = (s) => String(s ?? '').replace(/\s*\(recommended\)\s*$/i, '').trim().toLowerCase();
    // The whole name, or one side of a name with a slash, such as "Product Owner" of "Product Owner / Product Manager", if only one item has it
    const named = (kind, name) => {
      const own = [...items.values()].filter((it) => it.id.startsWith(kind));
      // Hyphens and other signs make no difference
      const same = (a) => plain(a).replace(/[^\p{L}\p{N}]+/gu, ' ').trim() === plain(name).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
      const parts = own.filter((it) => it.name.split(/\s+\/\s+/).some(same));
      return (own.find((it) => same(it.name)) ?? (parts.length === 1 ? parts[0] : null))?.id;
    };
    const run = (...a) => {
      try {
        return execFileSync(process.execPath, [process.argv[1], ...a, '--project', dir, ...(sid && !a.includes('--session') ? ['--session', sid] : [])], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      } catch { return ''; }
    };
    const saved = 'Saved, no command needed. Confirm it in half a sentence at most, without IDs, and go on with the request.';
    const open = (what) => `Nothing is saved yet: "${what}" is none of the choices. Look for a close match in ux.md, otherwise add it in the person's own words, as they named it themselves (ux-inventory skill); then go on with its ID.`;
    const captured = (taken) => `Then end the answer with this block:\n${inform(role().role, taken.map((f) => `Captured ${KIND_NAMES[f.kind]}: "${f.name}"`))}`;
    const out = [];
    for (const q of input.tool_input?.questions ?? []) {
      const answer = answers[q.question];
      if (!answer || typeof answer !== 'string') continue;
      const a = plain(answer);
      // Recognized by its first words
      const told = q.question.trim().replace(/^UX (?:skill|Advisor|Coach|Note Taker)\s*:\s*/i, '').replace(/[“”„]/g, '"');
      const kind = questionKind(told);
      const rest = kind ? told.slice(told.indexOf(':') + 1) : '';
      const is = (...keys) => keys.includes(kind);
      // The first item named in quotes
      const about = (prefix) => [...items.values()].filter((it) => it.id.startsWith(prefix) && rest.toLowerCase().includes(`"${it.name.toLowerCase()}"`)).sort((x, y) => rest.toLowerCase().indexOf(`"${x.name.toLowerCase()}"`) - rest.toLowerCase().indexOf(`"${y.name.toLowerCase()}"`))[0]?.id;
      const later = () => {
        updateObligations((s) => ({ ...s, later: sid }));
        return 'Not now: nothing is set, and the question comes back with the next commit. Go on with the request without a comment; name your best assumption in the block.';
      };
      if (/which role should it take in this session/i.test(q.question)) {
        const wanted = { advisor: 'advisor', coach: 'advisor', 'note taker': 'note-taker', none: 'off' }[a.replace(/^ux /, '')];
        if (wanted && input.session_id) out.push(run('mode', wanted, '--session', input.session_id));
      } else if (is('branch', 'user')) {
        const up = named('UP-', a);
        const hints = (readJson(obligationsFile)[branch]?.likely ?? []).join(',');
        if (a === 'not now') out.push(later());
        else if (a === 'no users, technical work') out.push(run('set', 'backend') && `The branch is set as technical work: the UX skill stays silent on it. ${saved}`);
        else if (up) out.push(run('choose', 'tasks', up, ...(hints ? ['--hint', hints] : [])));
        else out.push(open(answer));
      } else if (is('task')) {
        const ups = setOf('UP-');
        const tk = named('TK-', a);
        if (a === 'not now') out.push(later());
        else if (ups.length && tk) out.push(run('set', ...ups, tk) && `User and task are set for this branch. ${saved}`);
        else out.push(open(answer) + (ups.length ? ` Set it together with the user (${ups.join(' ')}).` : ''));
      } else if (is('newUser', 'newTask')) {
        const id = about(is('newUser') ? 'UP-' : 'TK-');
        const how = { 'add it too': 'add', 'switch to it': 'switch', neither: 'no', 'yes, too': 'add', 'yes, only this one': 'switch', no: 'no' }[a];
        if (id && how) {
          const result = cover(how, id);
          const missing = how !== 'no' && missingAfter(id);
          out.push(missing || `${result} ${saved}`);
        } else if (id) out.push(`Nothing is saved yet: the person answered in their own words, "${answer}". Do what they say with: ${self()} cover <add|switch|no> ${id}`);
        else out.push(open(/"([^"]+)"/.exec(rest)?.[1] ?? ''));
      } else if (is('assumed')) {
        if (a === 'yes') out.push(run('confirm') && `The assumption is confirmed. ${saved}`);
        else if (a === 'no') {
          run('clear');
          out.push(run('choose', 'users'));
        } else out.push(`Nothing is saved yet: the person answered in their own words, "${answer}". Set what they say with: ${self()} set <IDs>`);
      } else if (is('research')) {
        const id = about('TK-');
        if (a === 'prepare research' && id) out.push(`Go on with the handoff for ${label(id)}: the research skill (/ux:research ${id}).`);
        else if (a === 'not for me') out.push(run('research', 'off') && `Research is switched off for this person. ${saved} Say how to switch it on again: /ux:research on.`);
        else if (a === 'not now') out.push('Not now: do not offer it again in this session. Go on without a comment.');
      } else if (is('list')) {
        // Picked goes to ux.md, the rest of what was offered in this question stays out for good
        const offered = (q.options ?? []).map((o) => o.label).filter((l) => l !== NONE);
        const left = [];
        let given = answer;
        // The longest names first, as a name can be part of another
        const picked = [...offered].sort((x, y) => y.length - x.length).filter((l) => given.includes(l) && ((given = given.replace(l, '')), true));
        if (!picked.length && a !== plain(NONE)) { out.push(`Nothing is saved yet: the person answered in their own words, "${answer}". Do what they say.`); continue; }
        for (const l of offered) if (!picked.includes(l)) left.push(l);
        reader.refuse(left);
        const taken = reader.take(picked);
        out.push(taken.length ? `${toWrite(taken)}${captured(taken)}${given.replace(NONE, '').replace(/[,\s]/g, '') ? ` The person also said: "${answer}".` : ''}` : 'They stay out of ux.md and do not come up again. Go on without a comment.');
      } else if (is('entry')) {
        // One entry: from the reader's list, or what a commit brought, which only the question names
        const name = /"([^"]+)"/.exec(rest)?.[1] ?? '';
        if (a === 'yes') {
          const taken = reader.take([name]);
          out.push(taken.length ? `${toWrite(taken)}${captured(taken)}` : `Add "${name}" to ux.md now (ux-inventory skill), and end the answer with this block:\n${inform(role().role, CAPTURED)}`);
        } else if (a === 'no') {
          reader.refuse([name]);
          out.push('It stays out of ux.md and does not come up again. Go on without a comment.');
        } else out.push(`Nothing is saved yet: the person answered in their own words, "${answer}". Do what they say.`);
      } else if (is('role')) {
        const to = Object.keys(ROLE_NAMES).find((r) => plain(rest).includes(`"${ROLE_NAMES[r].toLowerCase()}"`));
        if (a === 'yes' && to) out.push(run('mode', to));
        else if (a === 'no') out.push('The role stays as it is. Go on without a comment.');
      }
    }
    const text = out.filter(Boolean).join('\n');
    if (text) console.log(text);
    break;
  }
  case 'cover': {
    // The answer about a detected user or task, when it came as plain text
    const [how, id] = [rest[0]?.toLowerCase(), rest[1]?.toUpperCase()];
    if (!['add', 'switch', 'no'].includes(how) || !/^(UP|TK)-/.test(id ?? '') || !items.has(id)) { console.error('Usage: cover add|switch|no <UP-n | TK-n>'); process.exit(1); }
    console.log(cover(how, id));
    const missing = how !== 'no' && missingAfter(id);
    if (missing) console.log(missing);
    break;
  }
  case 'keep': {
    // The person corrected a shift: this task isn't raised again here
    const ids = rest.filter((id) => items.has(id));
    if (!ids.length) { console.error('Usage: keep <TK-n>'); process.exit(1); }
    updateObligations((s) => ({ ...s, kept: [...new Set([...(s.kept ?? []), ...ids])] }));
    console.log(`The branch stays as it is: ${focus ? describe(focus) : 'not set'}. ${ids.join(', ')} won't be raised again on it.`);
    break;
  }
  case 'context': {
    // Session start: the focus in detail, the rest by affinity, coverage of those tasks
    const { g, c } = sessionLayers();
    if (rest[0] === 'json') console.log(JSON.stringify({ global: g.text, globalIds: g.ids, branch: c.text, branchIds: c.ids ?? [] }));
    else console.log([g.text, c.text].filter(Boolean).join('\n\n'));
    remember(session, [...g.ids, ...(c.ids ?? [])], freshContext);
    break;
  }
  case 'log': {
    // The session-start hook reports what it injected: log start --global <tokens> --branch <tokens> --ids a,b
    const opt = (name) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : null; };
    logInjection({ session, kind: rest[0] ?? 'start', global: Number(opt('--global') ?? 0), branchTokens: Number(opt('--branch') ?? 0), frame: Number(opt('--frame') ?? 0), ids: (opt('--ids') ?? '').split(',').filter(Boolean) });
    break;
  }
  case 'prompt': {
    // A request: items it points to that aren't in this session's context yet. Reads the hook's JSON on stdin
    let text = rest.join(' ');
    let sid = session;
    if (!text && !process.stdin.isTTY) {
      try {
        const input = JSON.parse(fs.readFileSync(0, 'utf8').replace(/^﻿/, '') || '{}');
        text = input.prompt ?? '';
        sid = sid ?? input.session_id ?? null;
        session = sid;
        transcript = input.transcript_path ?? null;
      } catch {}
    }
    // A report of a background task is no request of the person: only the reader has something to say then
    if (isNotification(text)) {
      const found = isReading() ? readerText() : '';
      if (found) console.log(found);
      break;
    }
    const owed = sid ? startTurn(sid) : '';
    if (!text.trim() || focus?.backend) break;
    const already = sid ? injected(sid) : new Set(focus?.ids ?? []);
    const p = promptText(text, already);
    const silent = { text: '', ids: [] };
    const plan = isOff() ? silent : planningText(text, already, p.ids.length > 0);
    // Not every app shows a hook's message, so what the last answer left out is made up for in the next one
    const late = owed && !isOff() ? `You changed the records of ${owed} in the last turn. If your answer did not say what you recorded, end the next one with this quote block:\n${inform(role().role, CAPTURED)}\nor, for an entry that exists: ${ADDED_DETAIL}` : '';
    const isAsking = /^  "UX /m.test(plan.text);
    const read = isReading() ? [readerText({ mayAsk: !isAsking, isReply: true }), reader.due(sid, transcript)] : [];
    if (/\b(pr|prs|pull request|merge request)\b/i.test(ownWords(text))) read.push(prHint(sid));
    const body = [p.text, late, plan.text, ...read].filter(Boolean).join('\n\n');
    if (body) {
      console.log(`UX context for this request, ~${tokens(body)} tokens (estimate):\n${body}`);
      logInjection({ session: sid, kind: 'request', global: 0, branchTokens: tokens(body), ids: p.ids });
    }
    remember(sid, [...p.ids, ...plan.ids]);
    break;
  }
  case 'read-end': {
    let input = {};
    try { input = JSON.parse(fs.readFileSync(0, 'utf8').replace(/^\uFEFF/, '') || '{}'); } catch {}
    if (isReading()) console.log(reader.finish(session, String(input.last_assistant_message ?? '')) ? 'saved' : 'not usable, it is read again');
    break;
  }
  case 'cover-end': {
    let input = {};
    try { input = JSON.parse(fs.readFileSync(0, 'utf8').replace(/^\uFEFF/, '') || '{}'); } catch {}
    if (isCovering()) console.log(coverage.finish(String(input.last_assistant_message ?? '')) ? 'saved' : 'not usable, it is checked again');
    break;
  }
  case 'coverage': {
    const [what = '', ...name] = rest;
    if (what === 'on' || what === 'off') {
      const data = readJson(engagementFile);
      if (what === 'off') data.coverage = 'off';
      else delete data.coverage;
      writeJson(engagementFile, data);
      console.log(what === 'off' ? 'The coverage check for pull requests is off, in all projects.' : 'The coverage check for pull requests is on.');
    } else if ((what === 'later' || what === 'back') && name.length) {
      const hit = coverage.setLater(name.join(' '), what === 'later');
      console.log(hit ? `"${hit}" ${what === 'later' ? 'is left to later work and no longer counts for this branch' : 'counts for this branch again'}.` : `No task of that name on the list of branch ${branch}.`);
    } else if (what === 'users') {
      const ups = setOf('UP-');
      if (!ups.length) { console.log('No user is set for this branch, so there is no coverage by user. Leave it out of the PR description, or set the user first (/ux:focus).'); break; }
      const sessionLog = transcript ?? readJson(coverageFile)[session ?? 'last'] ?? null;
      const u = coverage.users(ups, tasksOf, codePaths, sessionLog);
      if (u.missing) console.log('No conversation is known here. Pass its transcript: --transcript <file>');
      else if (u.isRunning) console.log('The check is still running. Go on with the rest of the PR description, and run this command again when it is through.');
      else if (u.input) console.log(`Some tasks have to be judged first. Start the Agent tool with subagent_type "ux:coverage", description "UX coverage by user", and as prompt exactly: Read ${u.input}\nWhen it is through, run this command again and use its text; until then, go on with the rest of the PR description.`);
      else console.log(`Put this into the PR description as it stands, only translated if the description is in another language:\n\n${u.text}`);
    } else if (what) { console.error('Usage: coverage [users | later|back "<task>" | on | off]'); process.exit(1); }
    else {
      const c = coverage.show();
      console.log(c.proofs.length ? `${c.count ? `${c.title}\n${c.list.join('\n')}\n\n` : ''}${c.proofs.join('\n')}` : `Branch ${branch}: no tasks on the list yet.`);
    }
    break;
  }
  case 'found': {
    const found = reader.list();
    console.log(found.length ? found.map((f) => `- ${f.kind}: ${f.name} - ${f.evidence}${f.existing ? ` (adds to ${label(f.existing)})` : ''}`).join('\n') : `Branch ${branch}: the reader has nothing on its list.`);
    break;
  }
  case 'reader': {
    const want = (rest[0] ?? '').toLowerCase();
    const data = readJson(engagementFile);
    if (want === 'off') data.reader = 'off';
    else if (want === 'on') delete data.reader;
    else if (want) { console.error('Usage: reader [on|off]'); process.exit(1); }
    if (want) writeJson(engagementFile, data);
    console.log(data.reader === 'off' ? 'The reader is off, in all projects: new users and tasks are only noticed by Claude itself.' : 'The reader is on: a small model reads the conversation every few messages and at commits, and collects what ux.md does not know yet.');
    break;
  }
  case 'turn-end': {
    let input = {};
    try { input = JSON.parse(fs.readFileSync(0, 'utf8').replace(/^\uFEFF/, '') || '{}'); } catch {}
    const message = endTurn(answerOf(input));
    if (message) console.log(message);
    break;
  }
  case 'scope': {
    const sc = scope();
    const gp = gaps();
    if (rest[0] === 'json') { console.log(JSON.stringify({ branch, focus: focus?.ids ?? [], scope: sc, gaps: gp })); break; }
    if (!focus || focus.backend) { console.log(`Branch ${branch}: ${focus ? 'backend - no scope' : 'no focus yet, so no scope; set one with /ux:focus'}.`); break; }
    console.log(`Scope of branch ${branch}`);
    console.log(`Focus: ${describe(focus)}`);
    if (!sc.length) console.log('Nothing outside the focus so far.');
    for (const e of sc) {
      console.log(`- ${label(e.id)} - ${e.why.filter((w) => !/^linked/.test(w)).join(', ')}${e.id.startsWith('UP-') ? (e.beyond.length ? ' · a profile beyond the focus' : '') : e.beyond.length ? ` · reaches beyond the focus: ${e.beyond.map(label).join(', ')}` : ''}`);
    }
    if (gp.length) console.log(`Gaps - new files no ux.md item cites: ${gp.join(', ')}`);
    const t = sc.filter((e) => e.id.startsWith('TK-')).length;
    const p = sc.filter((e) => e.id.startsWith('UP-')).length;
    if (t > SCOPE_LIMIT || p > SCOPE_LIMIT) console.log(`More than ${SCOPE_LIMIT} tasks or profiles outside the focus: consider splitting them into their own branch or PR.`);
    break;
  }
  case 'confirm': {
    const data = readStore();
    if (!data[branch]?.inferred) { console.log(`UX focus on branch ${branch}: nothing to confirm (${data[branch] ? describe(data[branch]) : 'not set'})`); break; }
    delete data[branch].inferred;
    data[branch].confirmed = today();
    writeStore(data);
    addSignal('inferred-confirmed');
    console.log(`UX focus on branch ${branch}: ${describe(data[branch])} - confirmed`);
    break;
  }
  case 'research': {
    // Research with PCA, for this person in all projects: on (the team's setting or the default) or off
    const want = (rest[0] ?? '').toLowerCase();
    const data = readJson(engagementFile);
    if (want === 'off') data.research = 'off';
    else if (want === 'on') delete data.research;
    else if (want) { console.error('Usage: research [on|off]'); process.exit(1); }
    if (want) writeJson(engagementFile, data);
    const now = locate(dir);
    const why = { default: 'the default', team: "the team's setting", 'team-off': "switched off by the team's setting", 'personal-off': 'switched off by you, in all projects' }[now.pcaFrom];
    console.log(now.pcaHost ? `Research with PCA: on (${now.pcaHost}, ${why}).` : `Research with PCA: off (${why}).`);
    break;
  }
  case 'choose': {
    // The lists to get started: choose users | choose tasks <UP> [--hint TK-1,TK-2]
    const h = rest.indexOf('--hint');
    const hints = h >= 0 ? (rest.splice(h, 2)[1] ?? '').split(',').filter((id) => items.has(id)) : likelyTasks().length ? likelyTasks() : (readJson(obligationsFile)[branch]?.likely ?? []).filter((id) => items.has(id));
    if (rest[0] === 'tasks' && rest[1]?.startsWith('UP-') && items.has(rest[1])) {
      // The user is saved right away, so nothing is lost when the task stays open; with a task set, the start is complete
      const data = readStore();
      const tasks = setOf('TK-');
      data[branch] = { known: [...items.keys()], ...data[branch], ids: [...new Set([rest[1], ...(focus?.ids ?? [])])], set: today() };
      delete data[branch].backend;
      writeStore(data);
      console.log(tasks.length ? `User and task are set for this branch: ${describe(data[branch])}. Saved, no command needed. Confirm it in half a sentence at most, without IDs, and go on with the request.` : `The user is saved. Ask next, ${ask()}\n${taskQuestion([rest[1]], hints)}`);
    } else if (!rest.length || rest[0] === 'users') console.log(`Ask, ${ask()}\n${userQuestion(hints)}`);
    else { console.error('Usage: choose users | choose tasks <UP-n> [--hint TK-1,TK-2]'); process.exit(1); }
    break;
  }
  case 'mode': {
    if (!rest.length) {
      const r = role();
      console.log(`Role of the UX skill: ${ROLE_NAMES[r.role]} (${r.from})`);
      break;
    }
    const wanted = rest[0].toLowerCase().replace(/\s+/g, '-').replace(/^coach$/, 'advisor');
    if (/^coach$/i.test(rest[0])) console.log('There is no coach at the moment; the advisor takes over. Say so in one short line.');
    // For this session only: the answer to the introduction
    if (session) {
      if (![...ROLES, 'off'].includes(wanted)) { console.error(`Unknown role "${rest[0]}". Use note-taker, advisor or off.`); process.exit(1); }
      const all = { ...readJson(sessionsFile), [session]: { role: wanted, date: today() } };
      writeJson(sessionsFile, Object.fromEntries(Object.entries(all).slice(-50)));
      if (wanted === 'off') {
        console.log('The UX skill is off for this session: say nothing as the UX skill, ask none of its questions, and go on with the request. Confirm in one short line that it stays silent and that /ux:focus mode brings it back.');
        break;
      }
      console.log(`Role of the UX skill: ${ROLE_NAMES[wanted]} (chosen for this session). Mention once, in one short line, that "/ux:focus mode ${wanted}" keeps this role for all sessions, so the question doesn't come again.\n${planningShape(wanted)}`);
      break;
    }
    const data = readJson(engagementFile);
    if (wanted === 'team' || wanted === 'default') delete data.role;
    else if (ROLES.includes(wanted)) data.role = wanted;
    else { console.error(`Unknown role "${rest[0]}". Use note-taker, advisor or team.`); process.exit(1); }
    data.set = today();
    writeJson(engagementFile, data);
    // The latest choice wins, also over a role chosen for a running session
    if (fs.existsSync(sessionsFile)) writeJson(sessionsFile, {});
    const r = role();
    console.log(
      data.role
        ? `Role of the UX skill: ${ROLE_NAMES[r.role]} (personal choice, in all projects).\n${planningShape(r.role)}`
        : `Role of the UX skill: ${ROLE_NAMES[r.role]} (${r.from}; your personal choice is removed, each project's default applies)`,
    );
    break;
  }
  case 'obligations': {
    const ob = obligations();
    if (!ob.open.length && !ob.declined.length) { console.log(`Branch ${branch}: no open UX obligations.`); break; }
    for (const id of ob.open) console.log(`open: ${id} - ${OBLIGATIONS[id]}`);
    for (const d of ob.declined) console.log(`declined: ${d.id} - ${OBLIGATIONS[d.id] ?? ''} (${d.date}: ${d.reason})`);
    break;
  }
  case 'decline': {
    const [id, ...why] = rest;
    if (!OBLIGATIONS[id] || !why.length) { console.error(`Usage: decline <${Object.keys(OBLIGATIONS).join('|')}> <reason>`); process.exit(1); }
    updateObligations((s) => ({ ...s, declined: { ...(s.declined ?? {}), [id]: { reason: why.join(' '), date: today() } } }));
    addSignal('declined');
    console.log(`Branch ${branch}: "${id}" declined - ${why.join(' ')}. It will be named in the PR description.`);
    break;
  }
  case 'reflect': {
    // Offered once per branch; the person decides, the skill never switches by itself
    const r = reflection();
    const data = readJson(engagementFile);
    const offerKey = `${key}|${branch}`;
    if (!r.to) { console.log(`The role ${ROLE_NAMES[r.current]} fits your recent answers; nothing to offer.`); break; }
    if (data.offers?.[offerKey]) { console.log(`A change to ${ROLE_NAMES[r.to]} was already offered on this branch; don't offer it again.`); break; }
    data.offers = { ...(data.offers ?? {}), [offerKey]: today() };
    writeJson(engagementFile, data);
    console.log(`Offer this once. Ask, ${ask()}\n${dialog(r.current, QUESTIONS.role, `"${ROLE_NAMES[r.to]}"?`, [['Yes', `${r.why[0].toUpperCase()}${r.why.slice(1)}. Holds in all your projects`], ['No', 'The role stays as it is']])}\n  ${SAVED} ${self()} mode ${r.to}`);
    break;
  }
  case 'cutpoint': {
    if (rest[0] === 'push') {
      const hint = isOff() ? '' : prHint(session);
      if (hint) console.log(hint);
      break;
    }
    // A commit is a cut point: one note about what happened since the last one, and at most one request - the most
    // basic one first. What has to wait stays open for a later answer or commit.
    if (focus?.backend || isOff()) break;
    // Only a commit that was just made: a command can merely contain the words, fail, or run in another repository
    const [head, at] = git('log', '-1', '--format=%H %ct').split(' ');
    if (!head || Date.now() / 1000 - Number(at) > JUST_NOW || readJson(obligationsFile)[branch]?.head === head) break;
    const { role: current } = role();
    updateObligations(({ later, ...s }) => ({ ...s, head }));
    const { notes, requests } = commitFindings(current);
    let request = '';
    for (const r of requests) if ((request = r())) break;
    // The reader catches up first; its list comes when it is through, or right away when nothing was said since
    const catchUp = isReading() ? reader.due(session, transcript, { commit: true, newFiles: gaps() }) : '';
    const list = isReading() && !catchUp ? readerText({ mayAsk: !request }) : '';
    if (!notes.length && !request) {
      if (catchUp || list) console.log([catchUp, list].filter(Boolean).join('\n\n'));
      break;
    }
    const out = [`${speaker(current)}, a commit on branch ${branch}. It doesn't interrupt the work: what follows comes at the end of the answer, once, also after several commits. ${VOICE_RULES}`];
    if (notes.length) out.push(`Only if there is something the person needs to know, one line each:\n${inform(current, '<verb in the past tense> <kind>: "<name>"')}\nTo choose from:\n${notes.join('\n')}`);
    if (request) out.push(`As the one request, ask, ${ask()}\n${request}`);
    out.push(...[catchUp, list].filter(Boolean));
    console.log(out.join('\n'));
    break;
  }
  case 'clear': {
    const data = readStore();
    delete data[branch];
    writeStore(data);
    console.log(`UX focus on branch ${branch}: cleared`);
    break;
  }
  default:
    console.error(`Unknown command "${mode}". Use status, line, json, dashboard, candidates, set, confirm, clear, mode, obligations, decline, reflect, reader, found, coverage or cutpoint.`);
    process.exit(1);
}

// What a commit brings up, by role: notes for the person, and requests in their order of importance - each a function,
// because only the one that is asked counts as raised.
function commitFindings(current) {
  const script = self();
  const notes = [];
  const requests = [];
  const taker = current === 'note-taker';
  const ob = obligations();
  const raise = (id) => updateObligations((s) => ({ ...s, raised: { ...(s.raised ?? {}), [id]: (s.raised?.[id] ?? 0) + 1 } }));

  // The start: asked once, then only named, then silent until the PR description
  if (ob.open.includes('focus')) {
    const times = ob.raised.focus ?? 0;
    if (taker && times === 0) {
      notes.push(`- User or task isn't set. Infer it from the candidates (${script} status), store it as an assumption: ${script} set <IDs> --inferred, and say whom you assumed. Ask only if there is no candidate. Never infer backend - ask for that.`);
      raise('focus');
    } else if (!taker && times === 0)
      requests.push(() => {
        raise('focus');
        return `${missingQuestion(likelyTasks())}\n  Only if this work is something users experience. If they decline for good, record it: ${script} decline focus "<reason>".`;
      });
    else if (!taker && times === 1) {
      notes.push("- It is still open whom the branch is for. Name it, without asking again; it will be noted in the PR description.");
      raise('focus');
    }
  } else if (ob.open.includes('confirm') && !taker && !ob.raised.confirm)
    requests.push(() => {
      raise('confirm');
      return `${dialog(current, QUESTIONS.assumed, `${quoted(focus.ids, 4)}?`, [['Yes', 'My assumption from the work holds for this branch'], ['No', 'Brings the question whom it is for instead']])}\n  ${SAVED} ${script} confirm, or set the right one.`;
    });

  // Noted, and added by the note taker, since the last commit: in one place, for the person to correct
  const state = readJson(obligationsFile)[branch] ?? {};
  const names = (ids) => ids.filter((id) => items.has(id)).map((id) => `"${items.get(id).name}"`).join(', ');
  const [noted, shifted] = [names(state.noted ?? []), names(state.shifted ?? [])];
  if (noted) notes.push(`- Since the last commit noted in ux.md under ${noted}.`);
  if (shifted) notes.push(`- Since the last commit the branch also covers ${shifted}.`);
  if (noted || shifted) updateObligations(({ noted: _, shifted: __, ...s }) => s);
  // What was added to ux.md beyond the branch: each item and file comes up once. Without a focus there is no
  // scope, but new files ux.md doesn't cover count all the more
  const named = new Set(state.named ?? []);
  const sc = scope();
  const fresh = sc.filter((e) => !named.has(e.id) && !isAnswered(e.id));
  const isPerson = (e) => /^(UP|TK)-/.test(e.id);
  if (taker && fresh.length) notes.push(`- New in the records during this work: ${fresh.map((e) => label(e.id)).join('; ')}. Record it for the PR description.`);
  const add = taker ? [] : fresh.filter((e) => isPerson(e)).map((e) => ({ id: e.id, why: 'added' }));
  if (add.length) {
    updateObligations((s) => ({ ...s, waiting: [...(s.waiting ?? []).filter((w) => !add.some((x) => x.id === w.id)), ...add] }));
  }
  if (!taker && isComplete()) requests.push(offerWaiting);
  // The floor, in every role: the work reaches users the branch isn't set for. A detected task names its users itself
  const beyond = [...new Set(fresh.filter((e) => taker || !isPerson(e)).flatMap((e) => e.beyond))];
  if (beyond.length) notes.push(`- This work also reaches ${quoted(beyond)}, whom the branch isn't set for (through ${fresh.filter((e) => e.beyond.length && (taker || !isPerson(e))).map((e) => label(e.id)).join(', ')}). Say so, whatever the role.`);
  const t = sc.filter((e) => e.id.startsWith('TK-')).length;
  const p = sc.filter((e) => e.id.startsWith('UP-')).length;
  const tooBig = (t > SCOPE_LIMIT || p > SCOPE_LIMIT) && !state.warned;
  if (tooBig) notes.push(`- This work brought up ${t} task${t === 1 ? '' : 's'} and ${p} user${p === 1 ? '' : 's'} beyond what the branch is set for, more than one piece of work should carry (limit ${SCOPE_LIMIT}). ${taker ? 'Note it for the PR description.' : 'Suggest splitting them into their own branch or PR, and name /ux:focus scope for the list.'}`);
  updateObligations((s) => ({ ...s, named: [...new Set([...(s.named ?? []), ...fresh.map((e) => e.id)])], ...(tooBig ? { warned: true } : {}) }));

  // New files no item cites: something ux.md may not know yet
  const mark = (ids) => updateObligations((s) => ({ ...s, named: [...new Set([...(s.named ?? []), ...ids])] }));
  const gp = gaps().filter((g) => !named.has(g));
  if (gp.length && taker) {
    notes.push(`- New files that no item of ux.md covers: ${gp.join(', ')}. Draft the items they suggest as assumptions and offer them together at the PR.`);
    mark(gp);
  } else if (gp.length && !(isReading() && transcript))
    // With the reader on, it gets these files and finds out what they mean for users
    requests.push(() => {
      mark(gp);
      return `${dialog(current, confirm('task'), '"<what users can do now, as verb and object>"?', [['Yes', '<what it lets them do, in one sentence>'], ['No', "I leave it out and won't ask again"]])}\n  Only if these new files bring something users experience, otherwise say nothing about them: ${gp.join(', ')}.`;
    });

  // A task of this branch without code and without research - once per task
  const offers = inv.pcaHost
    ? [...(focus?.ids ?? []), ...sc.map((e) => e.id)].filter((id) => id.startsWith('TK-') && items.has(id) && !named.has(`research:${id}`) && !taskCoverage(id).supported && !(items.get(id).research ?? []).length)
    : [];
  if (offers.length && taker) {
    notes.push(`- No code and no research yet for: ${offers.map(label).join(', ')}. Note it for the PR, with the offer to research it in PCA (/ux:research <ID>).`);
    mark(offers.map((id) => `research:${id}`));
  } else if (offers.length)
    requests.push(() => {
      const [id] = offers;
      mark([`research:${id}`]);
      return `${dialog(current, QUESTIONS.research, `"${items.get(id).name}"?`, [['Prepare research', 'Nothing is known yet about what users need for it. I write what to enter in PCA and what to bring back'], ['Not now', 'Goes on without it'], ['Not for me', 'Switches research with PCA off for you']])}`;
    });
  return { notes, requests };
}
