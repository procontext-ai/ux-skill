// Coverage of a branch: which of the tasks the team talked about does its code let users do? The tasks come from the
// conversation (reader.mjs) and the branch's focus, the answer from the code - two sources that don't know each other.
// As with the reader, a background agent judges (agents/coverage.md), and scripts prepare, check and keep the result.
// It says whether a task is there, not whether it meets what users need. It runs once, for the description of a pull request.

import fs from 'node:fs';
import path from 'node:path';

const DIFF_PER_FILE = 5000;
const DIFF_TOTAL = 90000;
const RETRY_AFTER = 240e3;
const TRIES = 3;
const STATES = ['covered', 'partly', 'open'];
const NO_CODE = /\.(md|mdx|txt|lock|svg|png|jpe?g|gif|ico|snap)$|(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$|\.(test|spec)\.|__tests__/i;
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const clean = (s, max) => String(s ?? '').replace(/[\s"*`<>]+/g, ' ').trim().slice(0, max);

export function createCoverage({ reader, items, dir, git, base, focusTasks }) {
  const cov = (l) => (l.coverage ??= {});
  // The tasks of the focus join the list once the conversation brought one: alone they would only repeat ux.md
  function sync(l) {
    l.tasks ??= [];
    if (!l.tasks.some((t) => !t.id)) return l.tasks;
    for (const id of focusTasks()) {
      const it = items.get(id);
      const t = l.tasks.find((x) => x.id === id) ?? l.tasks.find((x) => !x.id && norm(x.name) === norm(it.name));
      if (t) Object.assign(t, { id, name: it.name });
      else if (!(cov(l).merged ?? []).includes(id)) l.tasks.push({ n: l.next++, id, name: it.name, evidence: it.desc });
    }
    return l.tasks;
  }

  // What the agent gets: the tasks, and the changes of the branch with the screens first, so a long one loses what lies
  // furthest from the user
  function material(transcript, name, { from, head, files, code, tasks }) {
    const diffs = new Map();
    for (const part of git('diff', '-U1', '--no-renames', from, head).split(/^diff --git /m).slice(1)) {
      const file = /^\+\+\+ b\/(.+)$/m.exec(part)?.[1] ?? /^--- a\/(.+)$/m.exec(part)?.[1];
      if (file) diffs.set(file.trim(), part.slice(Math.max(0, part.indexOf('\n@@') + 1)));
    }
    let left = DIFF_TOTAL;
    const rank = (f) => (/\.(tsx|jsx|vue|svelte|html|razor|cshtml|xaml|swift|kt|dart)$/i.test(f) ? 0 : 1);
    const parts = [...code].sort((a, b) => rank(a) - rank(b)).map((f) => {
      const text = diffs.get(f) ?? '';
      const short = text.length > DIFF_PER_FILE ? `${text.slice(0, DIFF_PER_FILE)}\n[shortened, read the file]` : text;
      if (short.length > left) return `=== ${f}\n[left out, read the file]`;
      left -= short.length;
      return `=== ${f}\n${short}`;
    });
    const input = path.join(transcript.replace(/\.jsonl$/i, ''), 'tool-results', name);
    fs.mkdirSync(path.dirname(input), { recursive: true });
    fs.writeFileSync(input, [
      `<project>${dir.replace(/\\/g, '/')}</project>`,
      `<tasks>\n${tasks.map((t) => `${t.n}. ${t.name}${t.evidence ? ` - ${t.evidence}` : ''}${notes(t.id)}`).join('\n')}\n</tasks>`,
      `<known-tasks>\n${[...items.values()].filter((it) => it.id.startsWith('TK-')).map((it) => it.name).join('\n')}\n</known-tasks>`,
      `<changed-files>\n${files.join('\n')}\n</changed-files>`,
      `<changes>\n${parts.join('\n\n')}\n</changes>`,
    ].join('\n\n'));
    return input.replace(/\\/g, '/');
  }
  // What the team noted about a recorded task: whether it is built, when it is done, and where it lies in the code
  function notes(id) {
    const it = id && items.get(id);
    if (!it) return '';
    const text = it.block.filter((b) => !/^(by|performs|uses|tasks|goals|related|also|also called|pain points|journey|trigger):/.test(b)).slice(0, 6).map((b) => `\n   note: ${b.slice(0, 260)}`);
    return [...text, ...(it.paths.length ? [`\n   place: ${it.paths.slice(0, 4).join(', ')}`] : [])].join('');
  }
  function branchFiles() {
    const [from, head] = [base(), git('rev-parse', 'HEAD')];
    const files = from && head ? git('diff', '--name-status', '--no-renames', from, head).split('\n').filter(Boolean) : [];
    return { from, head, files, code: files.map((f) => f.split('\t').pop()).filter((f) => !NO_CODE.test(f)) };
  }

  // The agent is asked for one place, but may name several, each with a note in parentheses: the first that
  // exists counts, best with its line
  function proven(proof) {
    const places = String(proof ?? '').replace(/\s\([^)]*\)/g, '').split(/;|,\s|\s+and\s+/).map(place).filter(Boolean);
    return places.find((p) => /:\d+$/.test(p)) ?? places[0] ?? '';
  }

  // A place in the code counts only when it exists
  function place(proof) {
    const [, file, line] = /^(.+?)(?::(\d+))?(?:-\d+)?$/.exec(proof.trim().replace(/\\/g, '/').replace(`${dir.replace(/\\/g, '/')}/`, '')) ?? [];
    if (!file) return '';
    const full = path.resolve(dir, file);
    if (!full.startsWith(path.resolve(dir) + path.sep)) return '';
    try {
      const lines = fs.readFileSync(full, 'utf8').split('\n').length;
      // A wrong line in the right file still leads there
      return `${file}${line && Number(line) <= lines ? `:${line}` : ''}`;
    } catch { return ''; }
  }

  // The agent's answer, for the tasks by their place in the question
  function finish(answer) {
    let result = null;
    try { result = JSON.parse(answer.slice(answer.indexOf('{'), answer.lastIndexOf('}') + 1)); } catch {}
    return reader.edit((l) => {
      const c = cov(l);
      const pending = c.usersPending;
      if (!pending) return false;
      // Without a usable answer the next call asks again
      delete c.usersPending;
      const { head, asked } = pending;
      const got = new Map((Array.isArray(result?.tasks) ? result.tasks : []).filter((r) => (STATES.includes(r?.state) || r?.same) && asked[Number(r.n) - 1]).map((r) => [Number(r.n), r]));
      if (!got.size) return false;
      l.tasks ??= [];
      c.users ??= {};
      for (const [n, r] of got) {
        const { id, n: own } = asked[n - 1];
        // The same task under two names counts once; a recorded one stays, with the answer of the other
        const twin = r.same && Number(r.same) !== n && got.get(Number(r.same));
        if (twin && !id) {
          l.tasks = l.tasks.filter((t) => t.n !== own);
          continue;
        }
        const { state: said, proof: where, note, new: isNew } = twin || r;
        if (!STATES.includes(said)) continue;
        const proof = proven(where);
        const state = said === 'covered' && !proof ? 'partly' : said;
        const judged = { state, proof, note: state !== 'partly' ? '' : said === 'covered' ? 'no place in the code shows it' : clean(note, 120), head };
        if (id) c.users[id] = { ...judged, isNew: isNew === true && state !== 'open' };
        for (const t of l.tasks.filter((t) => (id ? t.id === id : t.n === own))) {
          Object.assign(t, judged);
          // Built now, so it may go to ux.md
          const found = l.found.find((f) => f.n === t.n);
          if (found && state !== 'open') delete found.open;
        }
      }
      const has = (name) => [...items.values(), ...l.tasks, ...l.found].some((x) => norm(x.name) === norm(name)) || l.no.some((x) => norm(x) === norm(name));
      for (const u of (Array.isArray(result.unlisted) ? result.unlisted : []).slice(0, 3)) {
        const [name, evidence, proof] = [clean(u?.name, 90), clean(u?.evidence, 240), proven(u?.proof)];
        if (!name || !proof || has(name)) continue;
        const n = l.next++;
        l.tasks.push({ n, name, evidence, state: 'covered', proof, head, extra: true });
        l.found.push({ n, kind: 'task', name, evidence, existing: '', told: true, date: new Date().toISOString().slice(0, 10) });
      }
      c.usersDone = head;
      return true;
    });
  }

  // For a pull request: every recorded task of the users the branch is for, and what was talked about on the branch. Recorded
  // tasks with a place in the code that the branch doesn't touch are taken as they stand; the agent judges the others in one
  // go, once per state of the branch
  function users(ups, tasksOf, codePaths, transcript) {
    return reader.edit((l) => {
      const c = cov(l);
      const { from, head, files, code } = branchFiles();
      const changed = new Set(files.map((f) => f.split('\t').pop()));
      const ids = [...new Set(ups.flatMap(tasksOf))];
      const places = (id) => codePaths(items.get(id)).filter((p) => proven(p));
      const isKnown = (id) => places(id).length > 0 && !places(id).some((p) => changed.has(p));
      const talked = sync(l).filter((t) => !t.later && !t.extra && !ids.includes(t.id));
      const ask = [...ids.filter((id) => !isKnown(id)).map((id) => ({ id })), ...talked.map((t) => ({ n: t.n }))];
      const tries = c.usersAsked?.head === head ? c.usersAsked.tries : 0;
      if (ask.length && c.usersDone !== head) {
        if (c.usersPending?.head === head && Date.now() - c.usersPending.at < RETRY_AFTER) return { isRunning: true };
        if (tries < TRIES) {
          if (!transcript) return { missing: true };
          const tasks = ask.map(({ id, n }, i) => {
            const t = id ? items.get(id) : talked.find((x) => x.n === n);
            return { n: i + 1, id: id ?? t.id, name: t.name, evidence: id ? t.desc : t.evidence };
          });
          const input = material(transcript, 'ux-coverage-users.txt', { from, head, files, code, tasks });
          c.usersPending = { at: Date.now(), head, asked: ask };
          c.usersAsked = { head, tries: tries + 1 };
          return { input };
        }
      }
      const stateOf = (id) => (c.users?.[id]?.head === head ? c.users[id] : isKnown(id) ? { state: 'covered', proof: places(id)[0] } : { state: 'unknown' });
      const name = (id) => items.get(id).name;
      const out = ups.map((up) => {
        const all = tasksOf(up).map((id) => ({ id, ...stateOf(id) }));
        const of = (f) => all.filter(f).map((t) => name(t.id));
        const covered = of((t) => t.state === 'covered');
        const fresh = of((t) => t.isNew);
        const partly = all.filter((t) => t.state === 'partly').map((t) => `${name(t.id)}${t.note ? ` (${t.note})` : ''}`);
        const rest = [
          fresh.length ? `  - New with this PR: ${fresh.join(', ')}` : '',
          partly.length ? `  - Partly: ${partly.join(', ')}` : '',
          of((t) => t.state === 'open').length ? `  - Open: ${of((t) => t.state === 'open').join(', ')}` : '',
          of((t) => t.state === 'unknown').length ? `  - Not checked: ${of((t) => t.state === 'unknown').join(', ')}` : '',
        ].filter(Boolean);
        return all.length ? [`- **${name(up)}**: ${covered.length} of ${all.length} tasks${fresh.length ? '' : ', none new with this PR'}`, ...rest].join('\n') : `- **${name(up)}**: no tasks recorded`;
      });
      const now = l.tasks.filter((t) => t.head === head);
      const missing = [
        ...l.tasks.filter((t) => t.later || (!ids.includes(t.id) && t.head === head && t.state === 'open')).map((t) => t.name),
        ...now.filter((t) => !t.later && !ids.includes(t.id) && t.state === 'partly').map((t) => `${t.name} (only partly${t.note ? `: ${t.note}` : ''})`),
      ];
      const extra = now.filter((t) => t.extra && !ids.includes(t.id)).map((t) => t.name);
      return { text: ['### Coverage by user', out.join('\n'), extra.length ? `**Also new, not recorded yet:** ${extra.join(', ')}` : '', missing.length ? `**Talked about, but not in this PR:** ${missing.join(', ')}` : ''].filter(Boolean).join('\n\n') };
    });
  }

  // The list as lines for the person: what is there, what is missing, what came without being talked about
  function lines(l) {
    const tasks = (l.tasks ?? []).filter((t) => !t.later && t.state);
    const own = tasks.filter((t) => !t.extra);
    const of = (s) => own.filter((t) => t.state === s);
    const later = (l.tasks ?? []).filter((t) => t.later);
    return {
      title: `${of('covered').length} of ${own.length} tasks are in this branch`,
      list: [
        ...of('covered').map((t) => `- ✅ ${t.name}`),
        ...of('partly').map((t) => `- 🟡 ${t.name}${t.note ? `: ${t.note}` : ''}`),
        ...of('open').map((t) => `- ⬜ ${t.name}`),
        ...tasks.filter((t) => t.extra).map((t) => `- ➕ Built, but not on the list: ${t.name}`),
        ...(later.length ? [`- For later: ${later.map((t) => t.name).join(', ')}`] : []),
      ],
      count: own.length,
    };
  }
  const setLater = (name, later) => reader.edit((l) => {
    const t = sync(l).find((x) => norm(x.name) === norm(name)) ?? l.tasks.find((x) => norm(x.name).includes(norm(name)) && norm(name).length > 5);
    if (!t) return null;
    if (later) t.later = true;
    else delete t.later;
    return t.name;
  });
  return { finish, setLater, users, show: () => reader.edit((l) => { sync(l); return { ...lines(l), proofs: l.tasks.map((t) => `${t.name}: ${t.state ?? 'not checked yet'}${t.proof ? ` (${t.proof})` : ''}`) }; }) };
}
