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
// engagement  the team's default role of the skill: "note-taker" or "advisor" (default);
//        each person can choose their own, which holds over this default
// budget  estimated tokens the plugin may add: { "session": 2500, "request": 600, "globalShare": 0.25 } (these are the defaults).
//        A session start splits its budget into the global layer (globalShare) and the branch-specific context;
//        what one layer does not use, the other may.
// scopeLimit  how many tasks or profiles outside the focus a branch may serve before the skill suggests splitting (default 2)

export const ROLES = ['note-taker', 'advisor'];
// An earlier version had a coach; whoever chose it gets the advisor
export const asRole = (name) => (name === 'coach' ? 'advisor' : ROLES.includes(name) ? name : null);

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

// The skill's voice: one recognizable partner in the conversation, whatever it says and whenever.
// Session start, requests and commits share this wording, so a role sounds the same at every moment.
export const ROLE_TITLES = { 'note-taker': 'Note Taker', advisor: 'Advisor' };
// "UX skill" is only the name in the question about the role; from then on the role speaks
export const speaker = (role) => `UX ${ROLE_TITLES[role]}`;

// Every message starts with a verb and what it is about, so the person sees at once whether they have to do something:
// a question names what the person does ("Confirm Task") and opens as a dialog, information says what the skill did
// ("Captured Task"). The two never share a verb.
// The explanations stand at the choices. The words up to the colon also tell the hook which question was answered
export const QUESTIONS = {
  branch: 'Choose or Enter User',
  user: 'Choose or Enter User',
  task: 'Choose or Enter Task',
  assumed: 'Confirm User and Task',
  newUser: 'Add or Switch User',
  newTask: 'Add or Switch Task',
  research: 'Research Task',
  role: 'Switch Role',
};
// What can be confirmed for the records; one entry is a yes or no, several are a list to pick from
export const KIND_NAMES = { user: 'User', task: 'Task', goal: 'Goal', 'pain point': 'Pain Point' };
export const confirm = (kind, isList) => `${isList ? 'Select' : 'Confirm'} ${KIND_NAMES[kind]}${isList ? 's' : ''}`;
export function questionKind(text) {
  const head = text.split(':')[0].replace(/\s*\(.*?\)/g, '').trim().toLowerCase();
  const kind = Object.keys(KIND_NAMES).find((k) => [`confirm ${k}`, `select ${k}s`].includes(head));
  if (kind) return head.endsWith('s') ? 'list' : 'entry';
  return Object.keys(QUESTIONS).find((k) => QUESTIONS[k].toLowerCase() === head);
}
export const BLOCKS = { before: 'Before building', after: 'After building' };
export const title = (role, block, name) => `${speaker(role)} · ${BLOCKS[block]}: ${name}`;
// Nothing to answer: one line per thing that happened, and what follows from it, if anything
export const inform = (role, lines, after = '') => {
  const all = [lines].flat();
  const text = all.length === 1 ? `> **${speaker(role)}:** ${all[0]}` : `> **${speaker(role)}**\n${all.map((l) => `> - ${l}`).join('\n')}`;
  return `${text}${after ? `\n>\n> ${after}` : ''}`;
};
export const CAPTURED = 'Captured <User, Task, Goal or Pain Point>: "<name>"';
export const ADDED_DETAIL = 'Added Detail to <User, Task, Goal or Pain Point> "<name>": <the need or requirement, in a few words>';
// The person may see only the dialog, so its question carries the whole request
export const dialog = (role, head, request, choices) =>
  [`  "${speaker(role)}: ${head}: ${request}"`, ...choices.map(([label, text]) => `  - "${label}" - ${text}`)].join('\n');
export const HOW_TO_ASK =
  'Ask with AskUserQuestion, in exactly these words and with these choices; without that tool, write the same parts in a quote block at the end of the answer. The dialog opens as the last step of an answer, after its text, or before the work starts - never while work is running. One request per answer: when you ask the person something yourself, this one waits for the next answer.';
export const VOICE_RULES =
  'Plain words: say what an item means. Never show an ID (such as TK-1 or UP-2) to the person, neither in text nor in questions; IDs are for commands and for editing ux.md. Only when the person uses an ID or asks for it, answer with it. Give the name of a task as a name, in quotes, and never bend it into the grammar of your sentence. Short sentences, one thought each; no internal words of the skill, such as focus, scope, inventory or ux.md: what stands in ux.md is "your records", and writing to it is "capturing". Say only what the ux.md entry says; your own conclusion follows after "So". The person must see at once whether they have to do something: a question always comes as a dialog, never inside a block or in your text; everything without a question is one quote block (every line starts with ">"), one line per thing that happened: a verb in the past tense, the kind of entry, its name - such as: Captured Task: "<name>". No introduction, no reason, no thanks. The rest of the answer is Claude\'s own work: never mix the two. Reading ux.md is no step for a task list; what you found is told here.';

// What is said about a user or a task is recorded in the forms of the UXQB (CPUX-UR, 4.1 and 5.1); "decide" is our addition
export const NEED_FORMS = [
  'What is said about a user, task or goal is recorded only as a user need or a user requirement, never as it was said:',
  '  - user need: The <user> needs to know <information> | needs to have <resource> | needs to have the skill to <skill>, in order to <decide or do something>. It names neither the product nor a feature, and does not just repeat the task.',
  '  - user requirement: With the system, the user must be able to <recognize | select | input | decide> <what> <in which situation>. It says what people do with the solution, not what the solution looks like.',
  '  An action ("runs a report") or a wish for a solution ("wants a button") is neither: convert it into the need behind it - what must this user know, have or be skilled in, and what does it let them decide or do? It must still be true if the wish were met in a completely different way. Take the outcome from what is known about the user and the task, and add the wish it comes from: "(behind the wish for <wish>)". When several needs are equally likely and the answer matters for the work, ask which one, once. A new user, task or pain point itself is still recorded by its name.',
  '  Prices, plans, credits and what a plan includes are never recorded; a wish about them only if a need for the work with the product stands behind it. Names, layouts and how something works only if a need or requirement can be stated.',
].join('\n');

// When the role speaks. The person sets how much it says, by choosing the role - never the model by its own judgment.
export function speakingRules(role) {
  const detected =
    role === 'note-taker'
      ? `- New user or task detected: when the work itself moves to a user or task the branch is not set for, end the answer with this block; it is saved by itself:\n${inform(role, 'Added Task to Branch: "<name exactly as in ux.md>"')}\n  For a user the same with "Added User to Branch".`
      : [
          `- New user or task detected: when the request shows that the work itself moves to a user or task the branch is not set for - not when only a word matches or a changed file is shared with it, and never for one the person already answered No to - ask once, in this form:`,
          detectedDialog(role, 'newTask', '<name exactly as in ux.md>'),
          `  For a user the same with "${QUESTIONS.newUser}" and "this user". The answer is saved by itself.`,
          `- ${HOW_TO_ASK}`,
        ].join('\n');
  return [
    'The person alone decides how much you say in this role, by choosing the role. Never drop a part because you judge it unneeded, or because a summary or a note of yours says so.',
    '- While the person is still thinking something through - ideas, comparisons, open questions: no advice in this role, only what is listed below.',
    `- ${BLOCKS.before}: before you build or change something users experience, also something small such as a name, an order or a layout, the block with whom it is for, in the answer that starts the work. Not for refactoring, tests, commits and other work users do not experience.`,
    `- Capture: when the person states something lasting about the users, their tasks, goals or problems, write it to ux.md right away (ux-inventory skill), and end the answer with this block, one line per entry:\n${inform(role, CAPTURED)}\n  or, for an entry that exists: ${ADDED_DETAIL}. Only what the person said; your own conclusion stays an offer.`,
    `- ${NEED_FORMS}`,
    detected,
  ].join('\n');
}
// The same request for a user and a task, whether the model or a script detected it
export function detectedDialog(role, question, name, along = '') {
  const what = question === 'newUser' ? 'user' : 'task';
  return dialog(role, QUESTIONS[question], `"${name}"?`, [
    ['Add it too', `The branch covers both${along ? `, and ${along}, who does it` : ''}`],
    ['Switch to it', `The branch moves on to this ${what}`],
    ['Neither', "I won't ask again on this branch"],
  ]);
}

// What the person sees before something is built: whom it is for, what matters for the design, and how that shaped the result
export function planningShape(role) {
  const lines = [
    'Open the answer with this quote block; after it, a blank line, then the answer itself outside the block:',
    `  > **${title(role, 'before', '<what is built, in a few words>')}**`,
    '  >',
    role === 'note-taker'
      ? '  > **Who this is for** (assumed, from your records): <the users>. Task: "<task name>"'
      : '  > **Who this is for** (from your records): <the users>. Task: "<task name>"',
  ];
  if (role !== 'note-taker')
    lines.push(
      '  >',
      '  > **What matters for the design**',
      '  > - <what these users need, run into or must respect>. So <what this means for the design>',
    );
  lines.push(
    `After a design or change, close with one more quote block: "> **${title(role, 'after', '<the same few words>')}**" and, on the next line, "> <how the users shaped the result: what it changed and why>".`,
    `No question in these blocks. ${role === 'note-taker' ? '' : 'One to three points. '}Once per topic, not in every answer; only what makes a difference to the decision, and leave a part out rather than fill it. ${VOICE_RULES}`,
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
    teamRole: asRole(config.engagement),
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
