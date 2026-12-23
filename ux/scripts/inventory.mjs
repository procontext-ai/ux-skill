// Where a project's UX inventory lives, and whether it uses Product Context Analyzer (PCA).
//
// Both are declared in an optional settings file committed in the product repository:
//
//   .claude/ux.json   { "repo": "https://github.com/<owner>/<product>-ux.git", "path": "ux", "share": "auto",
//                       "pca": { "host": "https://<pca host>" }, "engagement": "advisor" }
//
// repo   the inventory has a repository of its own, cloned into `path` (default "ux"), which the product's git ignores;
//        without it, ux.md and ux-research/ stay at the project root
// share  "auto" - a confirmed change is committed and pushed at once (default); "ask" - the user is asked first
// pca    research with PCA: the public PCA by default; { "host": ... } for another host; false switches it off.
//        A person switches it off for themselves: "research": "off" in ~/.claude/ux-engagement.json (/ux:research off)
// engagement  the team's default role of the skill: "note-taker", "advisor" (default) or "coach";
//        each person can choose their own, which holds over this default
// budget  estimated tokens the plugin may add: { "session": 2500, "request": 600, "globalShare": 0.25 } (these are the defaults).
//        A session start splits its budget into the global layer (globalShare) and the branch-specific context;
//        what one layer does not use, the other may.
// scopeLimit  how many tasks or profiles outside the focus a branch may serve before the skill suggests splitting (default 2)

export const ROLES = ['note-taker', 'advisor', 'coach'];

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

// The skill's voice: one recognizable partner in the conversation, whatever it says and whenever.
// Session start, requests and commits share this wording, so a role sounds the same at every moment.
export const ROLE_TITLES = { 'note-taker': 'Note Taker', advisor: 'Advisor', coach: 'Coach' };
// "UX skill" is only the name in the question about the role; from then on the role speaks
export const speaker = (role) => `UX ${ROLE_TITLES[role]}`;
export const signature = (role) => `**${speaker(role)}**`;
export const VOICE_RULES =
  'Plain words: say what an item means. Never show an ID (such as TK-1 or UP-2) to the person, neither in text nor in questions; IDs are for commands and for editing ux.md. Only when the person uses an ID or asks for it, answer with it. Give the name of a task as a name, in quotes, and never bend it into the grammar of your sentence. Short sentences, one thought each; no internal words of the skill, such as focus, scope or inventory. Say only what the ux.md entry says; your own conclusion follows after "So". A question comes last, on its own, ends with a question mark and says what a yes does. Everything you say in this role stands in one quote block (every line starts with ">"), starting with your name, so the person sees where it begins and ends. The rest of the answer stands outside, without your name, and is Claude\'s own work: never mix the two. Reading ux.md is no step for a task list; what you found is told here.';

// What the person sees while something is planned: whom it is for, what matters for the design, and how that shaped the result
export function planningShape(role) {
  const lines = [
    'Open the answer with this quote block; after it, a blank line, then the answer itself outside the block:',
    `  > ${signature(role)}`,
    '  >',
    role === 'note-taker'
      ? '  > **Who this is for** (assumed, from your ux.md): <the users>. Task: "<task name>"'
      : '  > **Who this is for** (from your ux.md): <the users>. Task: "<task name>"',
  ];
  if (role !== 'note-taker')
    lines.push(
      '  >',
      '  > **What matters for the design**',
      '  > - <what these users need, run into or must respect>. So <what this means for the design>',
      ...(role === 'coach' ? ['  >', '  > **Why it matters:** <one sentence on the UX idea behind it, for someone new to it>'] : []),
      '  >',
      '  > <only if needed: one question>',
    );
  lines.push(
    `After a design or change, close with one more quote block: "> **${speaker(role)} · How your users shaped this:** <what it changed and why>${role === 'coach' ? ' <one way to check it with users>' : ''}".`,
    `${role === 'note-taker' ? 'Ask no questions. ' : 'One to three points. '}Once per topic, not in every answer; only what makes a difference to the decision, and leave a part out rather than fill it. ${VOICE_RULES}`,
  );
  return lines.join('\n');
}

export const DEFAULT_PCA = 'https://context-analyzer.com';
export const engagementFile = () => path.join(os.homedir(), '.claude', 'ux-engagement.json');

export function locate(projectDir) {
  const project = path.resolve(projectDir);
  let config = {};
  try {
    config = JSON.parse(fs.readFileSync(path.join(project, '.claude', 'ux.json'), 'utf8').replace(/^﻿/, '')) ?? {};
  } catch {}
  const isSeparate = !!config.repo;
  const root = isSeparate ? path.join(project, config.path || 'ux') : project;
  return {
    project,
    root,
    uxFile: path.join(root, 'ux.md'),
    researchDir: path.join(root, 'ux-research'),
    repo: config.repo ?? null,
    share: config.share === 'ask' ? 'ask' : 'auto',
    isSeparate,
    isCloned: isSeparate && fs.existsSync(path.join(root, '.git')),
    teamRole: ROLES.includes(config.engagement) ? config.engagement : null,
    scopeLimit: Number.isInteger(config.scopeLimit) && config.scopeLimit >= 0 ? config.scopeLimit : null,
    budget: {
      session: Number.isInteger(config.budget?.session) && config.budget.session >= 0 ? config.budget.session : 2500,
      request: Number.isInteger(config.budget?.request) && config.budget.request >= 0 ? config.budget.request : 600,
      globalShare: typeof config.budget?.globalShare === 'number' && config.budget.globalShare >= 0 && config.budget.globalShare <= 1 ? config.budget.globalShare : 0.25,
    },
    ...pca(config),
  };
}

// Where research goes, and who decided it: the team's setting, the person's opt-out, or the default
function pca(config) {
  let personal = {};
  try {
    personal = JSON.parse(fs.readFileSync(engagementFile(), 'utf8').replace(/^\uFEFF/, '')) ?? {};
  } catch {}
  if (config.pca === false) return { pcaHost: null, pcaFrom: 'team-off' };
  if (personal.research === 'off') return { pcaHost: null, pcaFrom: 'personal-off' };
  const host = typeof config.pca?.host === 'string' && config.pca.host.trim() ? config.pca.host.trim().replace(/\/$/, '') : null;
  return host ? { pcaHost: host, pcaFrom: 'team' } : { pcaHost: DEFAULT_PCA, pcaFrom: 'default' };
}

// --- the team's own sections in ux.md ---
// The skill's sections have fixed names; every other "## " section belongs to the team. The skill reads it and never
// changes it. Inside, entries are written the common way: a kebab-case identifier, then text -
//   "- **appointment-slot** - a 15-minute unit"  or a heading "### appointment-slot" with the text below it.
// Everything else in a team section is prose.
export const SKILL_SECTIONS = ['overview', 'user profiles', 'journeys', 'tasks', 'task objects', 'goals', 'ux objectives',
  'pain points', 'context of use', 'open questions', 'research log', 'use errors'];
export const isSkillSection = (heading) => SKILL_SECTIONS.includes(heading.trim().toLowerCase());
const KEBAB = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const ITEM_ID = /\b[A-Z]{2}-\d+\b/g;
export const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function teamSections(text) {
  const sections = [];
  let sec = null;
  let entry = null;
  for (const line of text.replace(/^﻿/, '').split(/\r?\n/)) {
    const h2 = line.match(/^##\s+(.+?)\s*$/);
    if (h2) {
      entry = null;
      sec = isSkillSection(h2[1]) ? null : { name: h2[1], slug: slug(h2[1]), entries: [], prose: [], lines: 0 };
      if (sec) sections.push(sec);
      continue;
    }
    if (/^#\s/.test(line)) { sec = null; entry = null; continue; }
    if (!sec) continue;
    if (line.trim()) sec.lines++;
    const h3 = line.match(/^###\s+(.+?)\s*$/);
    const bullet = line.match(/^- \*\*([^*]+?)\*\*\s*[:\-–]?\s*(.*)$/);
    if (h3) {
      // "### appointment-slot": an entry, its text below it until the next heading or entry
      entry = KEBAB.test(h3[1]) ? { id: h3[1], text: [], heading: true } : null;
      if (entry) sec.entries.push(entry);
      else sec.prose.push(h3[1]);
    } else if (bullet && KEBAB.test(bullet[1])) {
      entry = { id: bullet[1], text: bullet[2] ? [bullet[2]] : [], heading: false };
      sec.entries.push(entry);
    } else if (!line.trim()) {
      continue;
    } else if (entry && (entry.heading || /^\s+\S/.test(line))) {
      entry.text.push(line.trim().replace(/^- /, ''));
    } else {
      entry = null;
      sec.prose.push(line.trim());
    }
  }
  for (const s of sections) {
    for (const e of s.entries) {
      e.text = e.text.join(e.heading ? ' ' : '; ').trim();
      e.refs = [...new Set(e.text.match(ITEM_ID) ?? [])];
      delete e.heading;
    }
    s.prose = s.prose.join(' ').trim();
    s.refs = [...new Set(s.prose.match(ITEM_ID) ?? [])];
  }
  return sections;
}
