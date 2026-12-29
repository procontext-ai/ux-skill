# The ux.md format

`ux.md` is a plain Markdown file at the root of a product repository (or in a repository of its own, see [Sharing](#sharing)). It holds the context of use of the product: who uses it, what they do with it, what they work on, what they want and what gets in their way. People read and edit it like any document; the plugin reads it to bring the right part of it into each design and coding session.

The [clinic booking sample](../examples/clinic-booking/ux.md) is a complete small example.

## Sections

The plugin keeps these sections, in this order. Every other section belongs to the team - see [The team's own sections](#the-teams-own-sections). Each has an ID prefix; IDs are numbered per prefix and never reused.

| Section | Prefix | What goes in |
|---|---|---|
| User Profiles | UP | roles, personas, user groups, stakeholders |
| Journeys | JR | end-to-end flows across several tasks |
| Tasks | TK | what users do, verb + object: "Cancel an appointment" |
| Task Objects | TO | the things tasks act on, with their states |
| Goals | GL | what a profile wants to achieve, in their words |
| UX Objectives | UO | checkable quality targets: "A returning patient books in under a minute" |
| Pain Points | PP | problems, frictions, workarounds, complaints |
| Context of Use | CU | under `### Environments`, `### Devices & Tools`, `### Constraints` |
| Open Questions | OQ | assumptions and gaps to verify |
| Research Log | - | one line per research handoff or import |

The file starts with `# UX Inventory` and a line `Last scan: <date> (<sources>)`, then `## Overview`.

## Overview and the global layer

```markdown
## Overview

Online booking for a small physiotherapy clinic. Patients book, see and cancel their treatments without calling; ...
- source: docs/front-desk-notes.md
```

A few lines of prose, no IDs: what the product is, for whom, what it promises them, the stance its design takes. Every session gets it, together with each UX objective, context-of-use item and goal that links to no profile or task - those apply to the whole product. That is the **global layer**. Everything else is selected per branch and request. Link an objective or constraint to what it concerns, and it moves from the global layer to the selection.

## The team's own sections

Any `## ` section that isn't one of the above is the team's: a "World model", "Domain terms", "Tone of voice" - whatever a team writes, anywhere in the file, in the common style:

```markdown
## World model

The clinic runs three practices. Front desk handles walk-ins.

- **appointment-slot** - a 15-minute unit; doctors open them weekly
- **walk-in** - a patient without a booking (see TK-2)

### no-show-policy
Two no-shows block online booking for a month.
```

The plugin reads these sections and **never changes them** - neither `/ux:start` nor `/ux:update` nor any later edit. Entries with a kebab-case identifier (a bold bullet or a `###` heading) work like items: they come into sessions by affinity, or when a request names them. Entries and short prose that link to no ID hold for the whole product and join the global layer; mentioning an ID (`see TK-2`) links them. Kebab-case identifiers never collide with the plugin's IDs.

A ux.md written this way before the plugin was installed is adopted, not replaced: `/ux:start` keeps every line and adds its own sections after them, and only offers - entry by entry - to turn a team entry into an item of its own.

## Items

One line per item, details in sub-bullets:

```markdown
- **TK-3 Cancel an appointment** - free the slot at least 24 hours ahead · explicit · src/routes/my-appointments.js:6
  - by: UP-1
  - uses: TO-1
  - also: src/routes/schedule.js:6
```

- **`**ID Name**`** - bold, so the line scans; the name in the users' language, not the code's
- **description** - one line after ` - `
- **explicit or implicit** - stated in a source, or inferred from one. Inferred items that matter get an open question
- **evidence** - the last segment: `path:line` for docs and code, `user` for something a team member said, `chat <date>` for an earlier conversation, `PCA <project>` for imported research
- **`also: path:line`** - more evidence. Evidence in code is what the coverage estimate counts: a task with code evidence counts as supported in the product, one known only from docs or conversations as not yet
- **`user requirement: must be able to ...`** - what users must be able to do or see in a task, in which situation. Decisions about prices, plans or the design are kept only in this form

Removed items are struck through and kept, so their IDs are never reused:

```markdown
- ~~**PP-3 Slow export**~~ (removed 2026-10-31: fixed in v2)
```

## Links

Any ID in an item's sub-bullets is a link to that item. The common ones:

| Sub-bullet | On | Means |
|---|---|---|
| `performs:` | profile | tasks the profile does |
| `by:` | task, journey | profiles who do it |
| `also called:` | any item | other words people use for it, comma-separated, such as a screen name; requests find the item by them |
| `uses:` | task | task objects it acts on |
| `tasks:` | journey | tasks in the journey |
| `goals:` / `for:` | profile / goal | goals and whom they belong to |
| `affects:` | pain point, context | profiles and tasks it affects |
| `states:` | task object | its states, with evidence |
| `re:` | open question | what the question is about |

The plugin doesn't depend on these words: every ID mentioned counts as a link, in both directions. Links are what the plugin uses to find what belongs to a focus, which profiles a change reaches, and which items to bring into a session. An item without links is found only by its name and evidence.

## What doesn't go in

- **Under-the-hood facts** - architecture, APIs, code quality. They may appear as evidence or as the cause of something users experience, never as items
- **Project management** - no statuses, priorities, owners or release dates. A feature that doesn't exist yet is not a task; the need behind it is a pain point, goal or UX objective
- **People** - no names, quotes from conversations, opinions or judgments. Everything is written so anyone on the team may read it

## Research

Deeper research lives in `ux-research/<ID>/` next to `ux.md` and is linked from the item:

```markdown
  - work context: ux-research/UP-1/brief.md
  - design brief: ux-research/TK-3/brief.md
  - object brief: ux-research/TO-1/brief.md
  - requirements: ux-research/TK-3/requirements/cancel.md
```

A profile brief may have a section `## Coverage by this product`: a table of the profile's core tasks whose last column says `supported`, `partly` or `not`. The dashboard sums it per profile.

## Settings

An optional `.claude/ux.json` in the product repository:

```json
{
  "repo": "https://github.com/<owner>/<product>-ux.git",
  "path": "ux",
  "share": "auto",
  "engagement": "advisor",
  "scopeLimit": 2,
  "budget": { "session": 2500, "request": 600, "globalShare": 0.25 },
  "pca": { "host": "https://<pca host>" }
}
```

| Key | Default | Meaning |
|---|---|---|
| `repo`, `path` | none, `ux` | ux.md lives in a repository of its own, cloned into `path` |
| `share` | `auto` | `auto` commits and pushes confirmed changes to that repository at once; `ask` asks first |
| `engagement` | `advisor` | the team's default role of the skill: `note-taker` or `advisor`. Each person can choose their own |
| `scopeLimit` | 2 | how many tasks or profiles outside its focus a branch may serve before the skill suggests splitting it |
| `budget` | `{ "session": 2500, "request": 600, "globalShare": 0.25 }` | estimated tokens the plugin may add at a session start and per request; `globalShare` is the part of a session start reserved for the global layer - what one layer leaves unused, the other may use |
| `pca` | the public PCA | research in Product Context Analyzer: `{ "host": ... }` for another host, `false` to switch it off for the team. A person switches it off for themselves with `/ux:research off` |

## Sharing

Without `repo`, ux.md is an ordinary file of the product repository, reviewed and merged with the code. With `repo`, the inventory has its own history and can be shared by several product repositories; the plugin keeps the clone in sync at session start.
