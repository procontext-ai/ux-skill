#!/usr/bin/env node
// Digests a PCA node-list CSV export, so a brief can be written without reading thousands of rows.
//
// Usage: node pca-digest.mjs <csv> <mode> [args]
//   summary              row counts per node type
//   outline              responsibilities > tasks, with counts of what hangs below each task
//   task "<title>"       one task: subtasks, user needs, task objects, pain points (all matches if the title repeats)
//   types <Type> [n]     most frequent titles of one node type, e.g. Painpoint, Taskobject, Actor
//   grep "<regex>" [n]   nodes whose title or description match, by type, with their parent
//   reqset "<title>"     requirements set for one task, as markdown: needs, requirements and stories
//                        paired by subtask + title, numbered so UN-n, UR-n and US-n belong together
//   reqcsv <set.md>      exports a requirements set (only kept items) as CSV for RE tools
//   outcomes "<title>" [host]
//                        desired outcomes of one task and its subtasks, each with its source (the goal,
//                        decision or pain point it belongs to) and a link to the source's task context in PCA;
//                        host (e.g. https://app.example.com) replaces the host of the exported links

import fs from 'node:fs';

const [file, mode = 'summary', arg, limit] = process.argv.slice(2);
if (!file) {
  console.error('Usage: node pca-digest.mjs <csv> <summary|outline|task|types|grep> [args]');
  process.exit(1);
}
if (mode === 'reqcsv') {
  exportSet(file);
  process.exit(0);
}

const src = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');

function parse(s) {
  const sep = s.slice(0, s.indexOf('\n')).includes(';') && !s.slice(0, s.indexOf('\n')).includes(',') ? ';' : ',';
  const rows = []; let row = []; let f = ''; let q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"' && s[i + 1] === '"') { f += '"'; i++; }
      else if (c === '"') q = false;
      else f += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}

const [head, ...data] = parse(src);
const nodes = data.filter((r) => r.length >= head.length)
  .map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
const byId = new Map(nodes.map((n) => [n.ID, n]));
const kids = new Map();
for (const n of nodes) {
  if (!kids.has(n.RelatedId)) kids.set(n.RelatedId, []);
  kids.get(n.RelatedId).push(n);
}
const childrenOf = (id, type) => (kids.get(id) ?? [])
  .filter((n) => !type || n.Type === type)
  .sort((a, b) => Number(a.Order) - Number(b.Order));
const countTypes = (list) => {
  const c = {};
  for (const n of list) c[n.Type] = (c[n.Type] ?? 0) + 1;
  return c;
};
const descendants = (id) => {
  const out = [];
  const walk = (i) => { for (const k of kids.get(i) ?? []) { out.push(k); walk(k.ID); } };
  walk(id);
  return out;
};
function short(s, n = 160) {
  return (s ?? '').replace(/\s+/g, ' ').slice(0, n);
}

// Reads a requirements set written by the reqset mode and prints kept items as CSV:
// one row per need, requirement and story, linked by their shared number.
function exportSet(setFile) {
  const lines = fs.readFileSync(setFile, 'utf8').replace(/^﻿/, '').split(/\r?\n/);
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const set = (lines.find((l) => l.startsWith('# ')) ?? '').replace(/^# | - requirements set$/g, '');
  console.log(['Set', 'Group', 'ID', 'Type', 'Title', 'Text', 'Linked', 'PCA ID'].join(','));
  let group = ''; let item = null;
  const flush = () => {
    if (!item || !item.keep) return;
    const types = { UN: 'User Need', UR: 'User Requirement', US: 'User Story', UE: 'Use Error' };
    item.rows.forEach(([id, text], i) => {
      const linked = item.rows.filter(([other]) => other !== id).map(([other]) => other).join(' ');
      console.log([set, group, id, types[id.slice(0, 2)], item.title, text, linked, item.pca[i] ?? ''].map(q).join(','));
    });
  };
  for (const l of lines) {
    let m;
    if ((m = l.match(/^## (.*)/))) { flush(); item = null; group = m[1]; }
    else if ((m = l.match(/^- \*\*(\d+) (.*?)\*\* · (.*)/))) {
      flush();
      item = { title: m[2], keep: m[3].trim().startsWith('keep'), rows: [], pca: [] };
    } else if (item && (m = l.match(/^\s+- (U[NRSE]-\d+): (.*)/))) item.rows.push([m[1], m[2]]);
    else if (item && (m = l.match(/^\s+- pca: (.*)/))) item.pca = m[1].split(/\s+/);
  }
  flush();
}

if (mode === 'summary') {
  console.log(`${nodes.length} nodes`);
  Object.entries(countTypes(nodes)).sort((a, b) => b[1] - a[1]).forEach(([t, c]) => console.log(`${c}\t${t}`));
}

if (mode === 'outline') {
  const root = nodes.find((n) => n.Type === 'Persona') ?? nodes.find((n) => n.Type === 'Project');
  console.log(`${root.Type} ${root.Title} - ${short(root.Description, 300)}`);
  for (const r of childrenOf(root.ID, 'Responsibility')) {
    console.log(`R ${r.Title} - ${short(r.Description)}`);
    for (const t of childrenOf(r.ID, 'Task')) {
      const c = countTypes(kids.get(t.ID) ?? []);
      console.log(`  T ${t.Title} (${Object.entries(c).map(([k, v]) => `${k}:${v}`).join(' ')})`);
    }
  }
  for (const t of childrenOf(root.ID, 'Task')) console.log(`T ${t.Title}`);
}

if (mode === 'task') {
  const matches = nodes.filter((n) => n.Type === 'Task' && n.Title.toLowerCase() === (arg ?? '').toLowerCase());
  if (!matches.length) {
    console.error(`No task titled "${arg}". Run the outline mode to see task titles.`);
    process.exit(1);
  }
  for (const t of matches) {
    const parent = byId.get(t.RelatedId);
    console.log(`\n=== TASK ${t.Title} (in ${parent?.Type} ${parent?.Title})\n${t.Description}`);
    for (const s of childrenOf(t.ID, 'Subtask')) console.log(`  subtask ${s.Order}. ${s.Title} - ${short(s.Description)}`);
    const all = [t, ...descendants(t.ID)];
    const list = (type, label) => {
      const seen = new Set();
      const items = all.filter((n) => n.Type === type && !seen.has(n.Title) && seen.add(n.Title));
      if (!items.length) return;
      console.log(`\n${label} (${items.length})`);
      for (const n of items) console.log(`- ${n.Title}: ${short(n.Description)}`);
    };
    list('User Need', 'USER NEEDS');
    list('Taskobject', 'TASK OBJECTS');
    list('Painpoint', 'PAIN POINTS');
    list('Goal', 'GOALS');
    list('Decision', 'DECISIONS');
    list('As-is Scenario', 'AS-IS SCENARIO');
  }
}

if (mode === 'types') {
  const freq = {};
  for (const n of nodes.filter((n) => n.Type === arg)) freq[n.Title] = (freq[n.Title] ?? 0) + 1;
  Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, Number(limit ?? 40))
    .forEach(([t, c]) => console.log(`${c}\t${t}`));
}

if (mode === 'reqset') {
  const task = nodes.find((n) => n.Type === 'Task' && n.Title.toLowerCase() === (arg ?? '').toLowerCase());
  if (!task) {
    console.error(`No task titled "${arg}". Run the outline mode to see task titles.`);
    process.exit(1);
  }
  const kinds = { 'User Need': 'UN', 'User Requirement': 'UR', 'User Story': 'US' };
  const groups = [{ title: `Task: ${task.Title}`, node: task }, ...childrenOf(task.ID, 'Subtask')
    .map((s) => ({ title: `${s.Order}. ${s.Title}`, node: s }))];
  const resp = byId.get(task.RelatedId);
  const project = nodes.find((n) => n.Type === 'Project');
  console.log(`# ${task.Title} - requirements set\n`);
  console.log(`Source: PCA node list${resp ? ` · responsibility "${resp.Title}"` : ''}`);
  console.log(`PCA: ${project?.ID ?? '?'}/node/${task.ID} · revision n/a · fetched ${new Date().toISOString().slice(0, 10)}`);
  console.log('All items are generated by PCA. Mark each item `keep` or `drop - <reason>`; only kept items are exported.');
  console.log('UN-n, UR-n and US-n with the same number belong together. Use errors (UE) will be added in their own section.\n');
  let num = 0;
  for (const g of groups) {
    const items = new Map();
    for (const k of kids.get(g.node.ID) ?? []) {
      if (!kinds[k.Type]) continue;
      const key = k.Title.trim().toLowerCase();
      if (!items.has(key)) items.set(key, { title: k.Title.trim() });
      const it = items.get(key);
      (it[kinds[k.Type]] ??= []).push(k);
    }
    if (!items.size) continue;
    console.log(`## ${g.title}\n`);
    for (const it of items.values()) {
      num++;
      console.log(`- **${num} ${it.title}** · keep`);
      for (const p of ['UN', 'UR', 'US']) {
        for (const k of it[p] ?? []) console.log(`  - ${p}-${num}: ${short(k.Description, 400)}`);
      }
      const ids = ['UN', 'UR', 'US'].flatMap((p) => (it[p] ?? []).map((k) => k.ID));
      console.log(`  - pca: ${ids.join(' ')}`);
    }
    console.log('');
  }
}

if (mode === 'outcomes') {
  const task = nodes.find((n) => n.Type === 'Task' && n.Title.toLowerCase() === (arg ?? '').toLowerCase());
  if (!task) {
    console.error(`No task titled "${arg}". Run the outline mode to see task titles.`);
    process.exit(1);
  }
  const host = limit ? limit.replace(/\/$/, '') : null;
  const link = (n) => {
    const url = /^https?:\/\//.test(n.HyperLink) ? n.HyperLink : `http://${n.HyperLink}`;
    return host ? url.replace(/^https?:\/\/[^/]+/, host) : url;
  };
  const kinds = { Goal: 'goal', Decision: 'decision', Painpoint: 'pain point' };
  console.log(`Desired outcomes of "${task.Title}" (task ${task.ID})`);
  console.log('id\tcontext\tsource kind\tsource title\tsource link\toutcome');
  for (const ctx of [task, ...childrenOf(task.ID, 'Subtask')]) {
    for (const o of childrenOf(ctx.ID, 'Desired Outcome')) {
      // A source shares the outcome's context and title
      const src = (kids.get(ctx.ID) ?? []).find((n) => kinds[n.Type] && n.Title.trim() === o.Title.trim());
      console.log([o.ID.slice(0, 8), ctx.Type === 'Task' ? 'task' : `${ctx.Order}. ${ctx.Title}`,
        src ? kinds[src.Type] : '-', src?.Title ?? '-', src ? link(src) : '-', short(o.Description, 300)].join('\t'));
    }
  }
}

if (mode === 'grep') {
  const re = new RegExp(arg, 'i');
  const hits = nodes.filter((n) => re.test(n.Title) || re.test(n.Description));
  console.log(`${hits.length} hits`, countTypes(hits));
  for (const n of hits.slice(0, Number(limit ?? 30))) {
    const p = byId.get(n.RelatedId);
    console.log(`- [${n.Type}] ${n.Title}: ${short(n.Description)}  <- ${p?.Type} ${p?.Title}`);
  }
}
