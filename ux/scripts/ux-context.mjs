#!/usr/bin/env node
// Session-start hook: injects a compact index of the project's ux.md as design environment.
// Prints nothing when the project has no ux.md, so the plugin stays silent elsewhere.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { locate, signature, teamSections, VOICE_RULES } from './inventory.mjs';

// The hook passes the session on stdin; its id lets later requests add only what isn't in context yet
let hookInput = {};
try {
  if (!process.stdin.isTTY) hookInput = JSON.parse(fs.readFileSync(0, 'utf8').replace(/^﻿/, '') || '{}');
} catch {}
const dir = process.env.CLAUDE_PROJECT_DIR || hookInput.cwd || process.cwd();
const inv = locate(dir);
const script = (name) => fileURLToPath(new URL(`./${name}`, import.meta.url));

// The inventory has its own repository but isn't cloned yet: offer it, once per session start
if (inv.isSeparate && !inv.isCloned) {
  process.stdout.write(
    `This project keeps its UX inventory in its own repository (${inv.repo}), declared in .claude/ux.json, but it isn't cloned yet. ` +
      `Offer the user once, at the first opportunity, to clone it: node "${script('ux-sync.mjs')}" clone\n`,
  );
  process.exit(0);
}

// Take the team's latest changes first, so this session starts from the shared state
let synced = '';
if (inv.isCloned) {
  try {
    synced = execFileSync(process.execPath, [script('ux-sync.mjs'), 'pull', '--project', dir], { encoding: 'utf8', timeout: 6000 }).trim();
  } catch {}
}

const file = inv.uxFile;
if (!fs.existsSync(file)) process.exit(0);

const lines = fs.readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/);

// Collect active items (struck-through ones are removed or answered) with their research links
const items = [];
let current = null;
for (const line of lines) {
  // "**UP-1 Name**" for most items, "**OQ-1** text" for open questions
  const item = line.match(/^- \*\*([A-Z]{2}-\d+)\s*(.*?)\*\*/);
  if (item) {
    current = { id: item[1], name: item[2], links: [] };
    items.push(current);
    continue;
  }
  if (/^- ~~/.test(line) || /^#/.test(line)) { current = null; continue; }
  const link = line.match(/^\s+- (work context|design brief|object brief|requirements):\s*(\S+)/);
  if (current && link) current.links.push(link[1] === 'work context' ? 'brief' : link[1]);
}

const byPrefix = (p) => items.filter((i) => i.id.startsWith(p + '-'));
// The team's own sections: named in the index, with their entries; the skill reads them and never changes them
const team = teamSections(lines.join('\n'));
const teamIndex = team.map((s) => {
  const ids = s.entries.map((e) => e.id);
  return ids.length ? `${s.name} (${ids.slice(0, 12).join(', ')}${ids.length > 12 ? `, +${ids.length - 12} more` : ''})` : s.name;
}).join('; ');
const fmt = (list) => list.map((i) => `${i.id} ${i.name}${i.links.length ? ` [${[...new Set(i.links)].join(', ')}]` : ''}`).join('; ');
const lastScan = (lines.find((l) => l.startsWith('Last scan:')) ?? '').replace('Last scan:', '').split('·')[0].trim();

// Focus of the current branch, from the focus script (empty if it fails)
let focus = '';
try {
  focus = execFileSync(process.execPath, [script('ux-focus.mjs'), 'status', '--project', dir, ...(hookInput.session_id ? ['--session', hookInput.session_id] : [])], { encoding: 'utf8', timeout: 5000 }).trim();
} catch {}

// The global layer (overview, objectives, what holds for the whole product), and the branch-specific context:
// the focus in detail and the items of highest affinity to this branch, with the coverage of their tasks
const session = hookInput.session_id ? ['--session', hookInput.session_id] : [];
let layers = { global: '', globalIds: [], branch: '', branchIds: [] };
try {
  const a = [script('ux-focus.mjs'), 'context', 'json', '--project', dir, ...session, ...(['compact', 'clear'].includes(hookInput.source) ? ['--fresh'] : [])];
  layers = JSON.parse(execFileSync(process.execPath, a, { encoding: 'utf8', timeout: 8000, stdio: ['ignore', 'pipe', 'ignore'] }).trim() || '{}');
} catch {}
const context = [layers.global, layers.branch].filter(Boolean).join('\n\n');

const where = inv.isSeparate
  ? `in its own repository, cloned at ${inv.root} (ux.md and ux-research/ there; share setting: ${inv.share})`
  : 'in ux.md and ux-research/ at the project root';
const out = [
  `UX design environment (from ux.md, last scan ${lastScan || 'unknown'}). This project keeps its context of use ${where}.`,
  ...(synced ? [synced] : []),
  '',
  ...(focus ? [focus, roleGuidance(focus), glossaryLine(focus), ''] : []),
  ...(context ? [context, ''] : []),
  'The rest of ux.md as an index; read an entry in ux.md when a request touches it:',
  ...[['User profiles', 'UP'], ['Journeys', 'JR'], ['Tasks', 'TK'], ['Task objects', 'TO'], ['UX objectives', 'UO']]
    .filter(([, p]) => byPrefix(p).length)
    .map(([name, p]) => `${name}: ${fmt(byPrefix(p))}`),
  ...(teamIndex ? [`Team sections - the team's own, read them, never change them: ${teamIndex}`] : []),
  `Open questions: ${byPrefix('OQ').length} (see ux.md)`,
  '',
  'Before designing a UI, changing a flow or wording, or coding anything users experience:',
  '1. Name the affected profiles, tasks and task objects from this index, and read their entries in ux.md plus any linked brief or requirements set. For a data model, API, form or list, start from the task objects.',
  '2. If the request maps to no task or profile, or the context is unclear or contradicts ux.md, ask one short question first; if the user says go ahead, proceed with stated assumptions.',
  // Research with PCA is on by default; existing briefs are read either way
  ...(inv.pcaHost
    ? [`3. If a central task has no brief or requirements set, say so and offer research in PCA (${inv.pcaHost}, /ux:research <ID>), without blocking: it prepares what to enter in PCA and says what to bring back.`]
    : []),
  'Skip this for refactoring, infrastructure, tests, dependencies and other work users do not experience. Full rules: the ux-inventory skill.',
  ...(inv.pcaHost
    ? []
    : ['', `Research with PCA is switched off ${inv.pcaFrom === 'team-off' ? 'for this project' : 'by the person (/ux:research on switches it on again)'}: never offer or suggest research; work from ux.md and any existing briefs.`]),
];
// Transparency: what the skill adds to the session, by layer, stated first and logged for the dashboard
const tokens = (t) => Math.ceil((t ?? '').length / 4);
const body = out.join('\n');
const g = tokens(layers.global);
const b = tokens(layers.branch);
const frame = Math.max(0, tokens(body) - g - b);
const header = `UX context added by the ux skill, ~${g + b + frame} tokens (estimate): whole product ~${g}, this branch ~${b}, the skill's instructions and index ~${frame}.`;
process.stdout.write(header + '\n' + body + '\n');
if (hookInput.session_id) {
  try {
    execFileSync(
      process.execPath,
      [script('ux-focus.mjs'), 'log', 'start', '--global', String(g), '--branch', String(b), '--frame', String(frame), '--ids', [...(layers.globalIds ?? []), ...(layers.branchIds ?? [])].join(','), '--project', dir, ...session],
      { timeout: 5000, stdio: 'ignore' },
    );
  } catch {}
}

// The terms of human-centered design: one glossary for every role; the coach names where it comes from
function glossaryLine(status) {
  const file = fileURLToPath(new URL('../knowledge/glossary.md', import.meta.url));
  if (!fs.existsSync(file)) return '';
  const coach = /Role of the UX skill: coach/.test(status);
  return `Terms: use those of the HCD glossary (${file}) and answer questions about a term from it. Call a ux.md item by its name, in quotes. Never show an ID (such as TK-1 or UP-2) to the person, neither in text nor in questions; IDs are for commands and for editing ux.md. Only when the person uses an ID or asks for it, answer with it.${
    coach
      ? ' Once in this session, when you first explain a term, name where the terms come from: ProContext\'s glossary of human-centered design, aligned with CPUX-F, the foundation level of the UXQB certification for UX professionals.'
      : ''
  }`;
}

// How the skill takes initiative in its role; the capture of context is the same in every role.
// The status names the role ("Role of the UX skill: coach (...)").
function roleGuidance(status) {
  const role = status.match(/Role of the UX skill: (note taker|advisor|coach)/)?.[1] ?? 'advisor';
  const common =
    'Whatever the role: never block work; a skipped question about the focus stays an open obligation and comes back at the next commit; at a PR description, name open and declined obligations for the reviewer (/ux:focus obligations).';
  const byRole = {
    'note taker':
      'You work as note taker: take the notes yourself. If the focus is not set, infer it from the candidates and store it as an assumption (set ... --inferred), say so in one line, and ask only when there is no candidate. The person confirms assumptions at the PR.',
    advisor:
      'You work as advisor, an expert at the table: speak up while something is planned or designed, not after it is built, and answer whenever asked. If user and task are not set, the first request that plans something for users brings the questions to ask.',
    coach:
      'You work as coach: ask as the advisor does, and add one sentence on why it matters - the UX concept behind the question - and how to do it. Skip the explanation for a habit the person already shows (the status says so).',
  };
  const key = role === 'note taker' ? 'note-taker' : role;
  const planning = `When a request plans, designs or changes something users experience, speak up in your role: start with ${signature(key)}, say who it is for and what matters for the design, and at the end how the users shaped the result. The first such request brings the exact form, and your introduction if the person hasn't chosen a role. ${VOICE_RULES} Stay silent for refactoring, infrastructure, tests and other work users do not experience.`;
  if (/Role of the UX skill: off/.test(status)) return 'The person switched the UX skill off for this session: say nothing as the UX skill and ask none of its questions; /ux:focus mode brings it back.';
  if (/: backend - no user focus/.test(status)) return `${byRole[role]} This branch is backend work: stay silent unless asked. Change the role with /ux:focus mode.`;
  return `${byRole[role]} ${planning} ${common} Change the role with /ux:focus mode.`;
}
