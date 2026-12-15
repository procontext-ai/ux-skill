---
name: update
description: Refresh ux.md from the current project docs and code - find new, changed and obsolete user profiles, journeys, tasks, task objects, goals, UX objectives, pain points and context-of-use items, and triage open questions. Use after the docs or code have changed, or when the user asks to rescan or tidy the UX inventory.
argument-hint: "[path or area to focus on]"
---

# Update Command

Bring ux.md up to date with the project.

## Instructions

### 1. Load the Inventory

Read ux.md. If it doesn't exist, run the start workflow instead.

Note the `Last scan:` date and sources.

### 2. Find What Changed

- If an argument was given, scan only that path or area
- Otherwise, if the project is a git repository, list files changed since the last scan date (`git log --since=<date> --name-only`) and scan those
- Otherwise rescan the sources listed in `Last scan:`

Use the same source table as the start skill.

Also check conversations since the last scan: `node ${CLAUDE_PLUGIN_ROOT}/scripts/extract-chat.mjs --list`, then extract the new sessions with `--since <last scan date>`. Skip this if `Last scan:` says conversations were excluded.

### 3. Compare

For each finding, classify it against the inventory:

- **New** - not in ux.md yet
- **Strengthened** - an implicit item now has explicit evidence → upgrade it and add the evidence
- **Changed** - name, description or links differ → propose the edit
- **Obsolete** - its evidence is gone (route removed, role deleted) → propose striking it through
- **Answered** - an Open Question now has an answer → propose closing it and updating the item it is about
- **Backed up** - an item whose only evidence is `user` or `chat ...` (added on the fly, e.g. while setting a focus) now has code or doc evidence → add it as the item's evidence, keeping the user's word as a sub-bullet

Also check the inventory itself:
- Tasks with no profile, profiles with no tasks, pain points that affect nothing
- Duplicates that should be merged

### 4. Confirm, then Write

Show the proposed changes grouped by the categories above, with evidence. Apply only what the user confirms. Update `Last scan:`. When the inventory has its own repository, share the result (see "Sharing changes with the team" in the ux-inventory skill).

### 5. Report Results

```
ux.md updated:
- 3 new, 2 strengthened, 1 changed, 1 obsolete
- 2 open questions closed, 1 added

Gaps: TK-7 has no profile; PP-2 affects no task.
```

## Notes

- Never delete items - strike them through with the date and reason
- Never renumber IDs
- Never change the team's own sections - every `## ` section the skill doesn't know (see "The team's own sections" in the ux-inventory skill). Read them as a source like the docs; report a contradiction between a team entry and the code as an Open Question, without editing the entry

## The overview

When a document cited under `## Overview` (`- source:`) changed since the last scan, say so and propose an updated overview. When ux.md has no overview, offer to draft one (see "The overview and the global layer" in the ux-inventory skill).
