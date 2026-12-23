---
name: start
description: Create ux.md and fill it with a first scan of the project's docs and code for context-of-use information - user profiles, journeys, tasks, task objects, goals, UX objectives, pain points, environments, devices and constraints. Use when setting up the UX inventory for a project for the first time.
---

# Start Command

Create the UX inventory and fill it from the project.

## Instructions

### 1. Check What Exists

Check the working directory for `ux.md`.

Run `node ${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs sections`: it lists the skill's sections, the team's own sections with their entries, and whether ux.md has items of the skill.

**If it exists and has items of the skill:** don't rescan. Summarize it (item count per section, open questions, the team's sections) and tell the user to run `/ux:update` to refresh it.

**If it exists without items of the skill** (`"adopt": true`) - a ux.md the team wrote itself, for example the way a training teaches it: adopt it, never replace it.
- Every existing line stays exactly as it is, where it is. Its sections are the team's from now on (see "The team's own sections" in the ux-inventory skill)
- The skill's sections are added after the existing content, from the template, without the template's `# UX Inventory` title when the file has a title of its own
- Before writing, say what happens: "Your ux.md stays as it is - <n> sections, <m> entries. I'll add the skill's sections after it: Overview, User Profiles, …" and write only on a yes
- In the scan, don't extract again what a team entry already says. Where a team entry clearly is one of the skill's kinds - a persona in a "Users" section, say - offer once to add it as an item (with evidence `ux.md:<line>`, and the team entry named in its description); the team's entry stays. A declined offer is not repeated

**If it doesn't exist:** create it with the template from the ux-inventory skill.

### 2. Find the Sources

List what you will scan before scanning, and confirm with the user if the project is large:

**Project docs** - README, `docs/`, CLAUDE.md, `.github/*instructions*`, specs, briefs, ADRs, changelogs, issue templates, and other markdown or text outside `node_modules`, build output and vendored code.

**Code and UI** - look where context of use shows up:

| Look at | To find |
|---|---|
| Routes, pages, screens, navigation, menus | Tasks, journeys (multi-step flows, wizards) |
| Forms, buttons, actions, intents, commands | Tasks (verb + object) |
| Data models, schemas, DB tables, enums of types | Task objects and their states |
| Roles, permissions, auth claims, user types, plans | User profiles |
| UI copy, onboarding, empty states, help text, marketing pages | Goals, UX objectives, profiles |
| Error and validation messages, retries, limits, TODO/FIXME/HACK comments | Pain points, constraints |
| Integrations, file formats, devices, i18n, a11y settings | Devices & Tools, Constraints |

Skip tests, generated code and lock files except to confirm something.

**Conversations** - the user's Claude Code sessions in this project. Informal remarks often hold context and known issues that were never documented, especially in sessions about UI design.

1. List the sessions: `node ${CLAUDE_PLUGIN_ROOT}/scripts/extract-chat.mjs --list`
2. Show the list (id, dates, message count, first message) and ask which sessions to include
3. Extract them: `node ${CLAUDE_PLUGIN_ROOT}/scripts/extract-chat.mjs --session <id> [--session <id>...]`

The script returns only what the user said: typed messages, messages sent mid-turn, and answers to Claude's questions. Claude's replies are left out on purpose - they are never evidence. Look for:

| User says | To find |
|---|---|
| Who uses the product, who it's for, customer or market remarks | User profiles, environments |
| How something should work, what users try to do | Tasks, journeys, goals |
| Complaints, "users get confused", "this takes too long", workarounds, known issues | Pain points |
| Design feedback on screens, layouts, wording, flows | Pain points, UX objectives |
| Corrections of Claude's assumptions about users | Strengthens or replaces items |

Skip remarks about the development work itself (dependencies, deployments, tooling) unless they describe what users experience.

### 3. Extract

For each source, note candidate items with evidence (`path:line`). Then consolidate:
- Merge duplicates across sources
- Mark each item explicit or implicit
- Translate code names into user language
- Keep only what users can experience (see the ux-inventory skill); report purely technical findings separately to the user
- Link items (profiles ↔ tasks ↔ task objects ↔ goals ↔ pain points)
- Turn weak implicit items and contradictions into Open Questions

### 4. Confirm, then Write

Present findings grouped by confidence, like this:

```
Found 34 candidates in 18 files.

Ready to add (explicit or strongly implied): 22
- UP-1 Product Manager - README.md:4 (explicit)
- TK-1 Analyze a task's context of use - routes/v2.project.all.tsx:120 (implicit)
...

Needs your judgement: 7
- Is "Admin" a user profile or only an operator role? (prisma/schema.prisma:170)
...

Low evidence, parked as Open Questions: 5
```

Write the confirmed items to ux.md. Set `Last scan:` to today's date and the scanned sources.

### 5. Report Results

```
UX inventory ready: ux.md
- 4 user profiles, 2 journeys, 11 tasks, 6 task objects
- 5 goals, 2 UX objectives, 7 pain points, 5 context-of-use items
- 6 open questions

Next:
- /ux:research TK-3 to research a task or profile in Product Context Analyzer
- /ux:update after the docs or code change
- Just ask for something your users will notice: the skill asks who it is for
```

If changes to ux.md asked for approval during the scan, add in one sentence that this is the person's setting and that they can allow ux.md for good, and show the rule from "What asks for your approval" in the plugin README, with the path of this project's inventory. Show it only; never write a permission rule yourself.

## Notes

- Evidence is mandatory - never add an item without a source or `user`
- Prefer fewer, well-evidenced items over a long speculative list
- UX objectives are rarely explicit in code; propose some from goals and pain points, mark them implicit, and say so

## The overview

After the scan, draft `## Overview`: a few lines on what the product is, for whom, what it promises them, and the stance its design takes, from the README and product docs, with `- source:` lines. It goes into every session, so keep it short (about 120 words). Ask the user whether a product brief, vision or persona summary exists that it should be condensed from instead (see "The overview and the global layer" in the ux-inventory skill).
