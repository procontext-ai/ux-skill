// The reader: a small model that follows the conversation by meaning and collects what ux.md does not know yet.
// A script can't call a model, so the work is shared: this module prepares the new part of the conversation, the hook has
// the reader started (agents/reader.md), and when it ends, a hook saves its findings here. The reader writes nothing.
// Personal working state, next to the Claude Code transcripts: ~/.claude/projects/<project key>/ux-reader.json

import fs from 'node:fs';
import path from 'node:path';

export const READ_EVERY = 10; // messages of the person
const MAX_PART = 45000; // characters per reading
const TAIL = 8e6; // bytes of the transcript
const RETRY_AFTER = 120e3;
const TRIES = 3;
const KINDS = ['user', 'task', 'goal', 'pain point'];
const FORMS = ['need', 'requirement'];
// Another verb makes it an action or a feature: "must be able to print", "needs to export". Other languages pass unchecked
const OTHER_VERB = /\bmust be able to (?!recogni[sz]e\b|select\b|input\b|enter\b|decide\b)|\bneeds? to (?!know\b|have\b)/i;
const PREFIX = { user: 'UP-', task: 'TK-', goal: 'GL-', 'pain point': 'PP-' };

export const isNotification = (prompt) => /<task-notification>|\[SYSTEM NOTIFICATION/.test(prompt);
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const FACTS = 900;
const joined = (old, fresh) => (old.length + fresh.length < FACTS ? `${old.replace(/([^.!?])$/, '$1.')} ${fresh}` : old);
const clean = (s, max) => String(s ?? '').replace(/[\s"*`<>]+/g, ' ').trim().slice(0, max);

// What the person said and what was answered since a point in time - no code, no tool output, no summaries
export function messagesSince(file, since) {
  let text = '';
  try {
    const { size } = fs.statSync(file);
    const from = Math.max(0, size - TAIL);
    const buffer = Buffer.alloc(size - from);
    const fd = fs.openSync(file, 'r');
    try { fs.readSync(fd, buffer, 0, buffer.length, from); } finally { fs.closeSync(fd); }
    text = buffer.toString('utf8');
  } catch { return []; }
  const out = [];
  for (const line of text.split('\n')) {
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    const at = Date.parse(e.timestamp);
    if (!(at > since) || e.isSidechain || e.isMeta || e.isCompactSummary || !['user', 'assistant'].includes(e.type)) continue;
    const answers = e.type === 'user' && e.toolUseResult?.answers;
    if (answers && typeof answers === 'object') {
      const own = Object.entries(answers).filter(([q]) => !/^UX (skill|Advisor|Coach|Note Taker)(?: ·|:)/i.test(q));
      if (own.length) out.push({ at, user: true, text: own.map(([q, a]) => `(asked: ${q}) ${a}`).join('\n').slice(0, 3000) });
      continue;
    }
    const c = e.message?.content;
    const said = (typeof c === 'string' ? c : (c ?? []).filter((x) => x.type === 'text').map((x) => x.text).join('\n'))
      .replace(/<(system-reminder|pasted_content|ide_\w+)[\s\S]*?<\/\1[^>]*>/g, '')
      .trim();
    if (!said || isNotification(said) || /^(This session is being continued|<(command|local-command|bash)|\[Request interrupted)/.test(said)) continue;
    out.push({ at, user: e.type === 'user', text: said.slice(0, e.type === 'user' ? 3000 : 1500) });
  }
  return out;
}

export function createReader({ file, items, branch }) {
  const load = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; } };
  const save = (data) => {
    data.sessions = Object.fromEntries(Object.entries(data.sessions ?? {}).slice(-30));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
  };
  const listOf = (data) => ((data.lists ??= {})[branch] ??= { next: 1, found: [], no: [] });
  const list = () => listOf(load()).found;

  // The request to start the reader, when enough was said since it last read; at a commit, also for less
  function due(session, transcript, { commit = false, newFiles = [] } = {}) {
    if (!session || !transcript) return '';
    const data = load();
    const s = ((data.sessions ??= {})[session] ??= {});
    if (commit) s.offer = true;
    const running = s.pending && Date.now() - s.pending.at < RETRY_AFTER;
    const all = running ? [] : messagesSince(transcript, s.until ?? 0);
    const count = all.filter((m) => m.user).length;
    const isDue = s.pending ? s.pending.tries < TRIES || commit || count >= s.pending.count + READ_EVERY : commit ? count > 0 : count >= READ_EVERY;
    if (running || !isDue) { save(data); return ''; }

    // The oldest part first, so nothing is skipped; a session without a reading yet starts with its latest part
    let part = [];
    let size = 0;
    for (const m of s.until ? all : [...all].reverse()) {
      if (part.length && size + m.text.length > MAX_PART) break;
      part.push(m);
      size += m.text.length;
    }
    if (!s.until) part.reverse();
    const { found, no } = listOf(data);
    const known = [...items.values()].filter((it) => !it.team && /^(UP|TK|GL|PP|JR|TO)-/.test(it.id)).map((it) => `${it.id} ${it.name}${it.desc ? ` - ${it.desc.slice(0, 160)}` : ''}`);
    // In the session's own folder for tool results, where Claude Code lets Claude read
    const input = path.join(transcript.replace(/\.jsonl$/i, ''), 'tool-results', 'ux-reader.txt');
    fs.mkdirSync(path.dirname(input), { recursive: true });
    fs.writeFileSync(input, [
      `<inventory>\n${known.join('\n')}\n</inventory>`,
      `<list>\n${found.map((f) => `${f.n}. ${f.kind}: ${f.name}${f.open ? ' (not built yet)' : ''} - ${f.evidence}`).join('\n') || 'empty'}\n</list>`,
      `<declined>\n${no.join('\n') || 'none'}\n</declined>`,
      ...(newFiles.length ? [`<new-files>\n${newFiles.slice(0, 20).join('\n')}\n</new-files>`] : []),
      `<conversation>\n${part.map((m) => `${m.user ? 'PERSON' : 'ASSISTANT'}: ${m.text}`).join('\n\n')}\n</conversation>`,
    ].join('\n\n'));
    const tries = s.pending && s.pending.tries < TRIES ? s.pending.tries + 1 : 1;
    s.pending = { at: Date.now(), until: part[part.length - 1].at, tries, count };
    save(data);
    return `UX reader: it is time to read what was said lately. The reader is the part of the UX skill that notices new users and tasks; the person has it switched on, so starting it is their standing request and needs no question. Start it in the background, next to your work: the Agent tool with subagent_type "ux:reader", description "UX reader", and as prompt exactly: Read ${input.replace(/\\/g, '/')}\nDon't wait for it, don't do its job yourself and don't mention it to the person. A script saves what it finds, and you get what there is to say.`;
  }

  // A need names its user, so an ID of another user is a slip of the reader: the name counts
  function named(id, text) {
    const has = (it) => norm(text).includes(norm(it.name));
    if (!id.startsWith('UP-') || has(items.get(id))) return id;
    const others = [...items.values()].filter((it) => it.id.startsWith('UP-') && has(it));
    return others.length === 1 ? others[0].id : id;
  }

  // The reader's answer: checked, merged into the list of the branch, and only then does the reading count as done
  function finish(session, answer) {
    const data = load();
    const s = data.sessions?.[session];
    if (!s?.pending) return false;
    let result;
    try { result = JSON.parse(answer.slice(answer.indexOf('{'), answer.lastIndexOf('}') + 1)); } catch { return false; }
    if (!Array.isArray(result?.findings)) return false;
    const l = listOf(data);
    const solved = new Set((Array.isArray(result.solved) ? result.solved : []).map(Number));
    l.found = l.found.filter((f) => !solved.has(f.n));
    l.tasks = (l.tasks ?? []).filter((t) => !solved.has(t.n));
    for (const r of result.findings) {
      const kind = KINDS.includes(r?.kind) ? r.kind : null;
      const [name, said, wish] = [clean(r?.name, 90), clean(r?.evidence, 240), clean(r?.wish, 80)];
      // The person sees what a need was concluded from, and can correct the conclusion
      const evidence = said && wish && r.form === 'need' ? `${said.replace(/\.$/, '')} (behind the wish: ${wish.replace(/\.$/, '')})` : said;
      if (!kind || !name || l.no.some((x) => norm(x) === norm(name))) continue;
      const same = [...items.values()].find((it) => it.id.startsWith(PREFIX[kind]) && norm(it.name) === norm(name))?.id;
      // About a known entry only a need or a requirement counts; an action or a wish says nothing lasting
      const isStated = kind === 'pain point' || (FORMS.includes(r.form) && !OTHER_VERB.test(said));
      const existing = same ?? (items.has(r.existing) ? named(r.existing, said) : '');
      const old = l.found.find((f) => (r.n && f.n === Number(r.n)) || (f.kind === kind && norm(f.name) === norm(name)));
      // The new fact joins the earlier ones: small models tend to replace the whole by the latest detail
      const open = kind === 'task' && !existing.startsWith('TK-') && r.open === true;
      if (old && typeof r.open === 'boolean') { if (open) old.open = true; else delete old.open; }
      if (old) Object.assign(old, { name, evidence: evidence && (isStated || !(existing || old.existing)) && !norm(old.evidence).includes(norm(evidence)) ? joined(old.evidence, evidence) : old.evidence, ...(existing ? { existing } : {}) });
      else if ((isStated || !existing) && (!solved.has(Number(r.n)) || !r.n)) l.found.push({ n: l.next++, kind, name, evidence, existing, ...(open ? { open } : {}), date: new Date().toISOString().slice(0, 10) });
      // Tasks also stay on the list of the branch, for its coverage (coverage.mjs), when they have gone to ux.md
      const entry = kind === 'task' && l.found.find((f) => f === old || norm(f.name) === norm(name));
      const task = entry && l.tasks.find((t) => t.n === entry.n);
      if (!entry && existing.startsWith('TK-') && !l.tasks.some((t) => t.id === existing)) l.tasks.push({ n: l.next++, name: items.get(existing).name, evidence: '', id: existing });
      if (task) Object.assign(task, { name: task.id ? task.name : entry.name, evidence: entry.evidence });
      else if (entry) l.tasks.push({ n: entry.n, name: entry.name, evidence: entry.evidence, ...(existing.startsWith('TK-') ? { id: existing } : {}) });
    }
    s.until = s.pending.until;
    delete s.pending;
    save(data);
    return true;
  }

  // What the person has not been told yet: new users and tasks. The rest waits for the list
  function untold() {
    const data = load();
    const fresh = listOf(data).found.filter((f) => !f.told && !f.existing && ['user', 'task'].includes(f.kind));
    for (const f of fresh) f.told = true;
    if (fresh.length) save(data);
    return fresh;
  }

  // The list is due after a commit once the reader is through, or when much has come together
  function toOffer(session, { many, offers }) {
    const data = load();
    const s = data.sessions?.[session] ?? {};
    const open = listOf(data).found.filter((f) => !f.open && !f.announced && (f.offered ?? 0) < offers);
    const isDue = (s.offer && !s.pending) || open.filter((f) => !f.offered && !f.existing && ['user', 'task'].includes(f.kind)).length >= many;
    if (!isDue) return [];
    delete s.offer;
    const order = (f) => KINDS.indexOf(f.kind);
    const picked = open.sort((a, b) => order(a) - order(b));
    save(data);
    return picked;
  }
  const change = (names, how) => {
    const data = load();
    const l = listOf(data);
    const hit = l.found.filter((f) => names.some((n) => norm(n) === norm(f.name)));
    how(l, hit);
    save(data);
    return hit;
  };
  const markOffered = (names) => change(names, (_, hit) => hit.forEach((f) => (f.offered = (f.offered ?? 0) + 1)));
  // Sure enough to be recorded without a question: told first, written with the person's next message unless they object
  const announce = (names) => change(names, (_, hit) => hit.forEach((f) => (f.announced = true)));
  const takeAnnounced = () => {
    const names = view().found.filter((f) => f.announced).map((f) => f.name);
    return names.length ? take(names) : [];
  };
  const take = (names) => change(names, (l, hit) => (l.found = l.found.filter((f) => !hit.includes(f))));
  const refuse = (names) => change(names, (l, hit) => {
    l.found = l.found.filter((f) => !hit.includes(f));
    l.tasks = (l.tasks ?? []).filter((t) => !hit.some((f) => f.n === t.n));
    l.no = [...new Set([...l.no, ...hit.map((f) => f.name)])].slice(-50);
  });
  // For the coverage of the branch, which shares the list
  const view = () => listOf(load());
  const edit = (how) => { const data = load(); const result = how(listOf(data)); save(data); return result; };
  return { view, edit, due, finish, untold, toOffer, markOffered, announce, takeAnnounced, take, refuse, list };
}
