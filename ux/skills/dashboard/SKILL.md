---
name: dashboard
description: Show the UX dashboard of the project in the conversation - the focus and scope of the current branch, the coverage of its tasks and of each profile, the size, solidity and freshness of the UX inventory, the PCA research behind it, whether the shared inventory is in sync, and what the skill itself adds to each session in tokens, global vs branch-specific, over time - each with the next useful step. Use when the user asks for the UX status, the dashboard, what the plugin knows about the project, or what to do next for UX.
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" dashboard)
---

# Dashboard Command

Show where the project's UX understanding stands, in a few lines, with one next step per section.

## Instructions

1. Get the data with the Bash tool, exactly as written and without a `cd` in front, so it runs without a permission prompt: `node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" dashboard`. It prints JSON with `branch`, `focus` (with `inferred` when it is the skill's assumption), `candidates`, `engagement` (the skill's role and where it comes from), `obligations` (open and declined on this branch), `scope` (items outside the focus that the work points to, with `beyond`: profiles they reach outside the focus; `gaps`: new files no item cites; `limit`), `coverage` (`branchTasks`: the focus and high-affinity tasks, each supported in code or not yet; `profiles`: per profile, tasks supported in code out of its tasks; `briefs`: supported / partly / not from each profile brief), `inventory`, `research`, `sync`, `pca` (the PCA host, or null when research is off) and `contextCost` - what the skill adds to sessions: `now` (tokens of the global layer and the branch-specific context a session start would add now, the global part of the budget, items moved to the index for lack of budget, whether ux.md has an overview), `last7` and `last30` (sessions; tokens of the global layer, the branch-specific context and the skill's own instructions and index; per session; requests with additions, per request and largest), `branches` (per branch: sessions, branch-specific tokens, per session, the items that came up most), `wholeUxMdPerSession` and `wholeUxMdLast30` (what importing all of ux.md would cost), `budgets`, and `observation` (one pattern with its step, or null). All token figures are estimates.

2. Show six short sections, in this order, with plain names and no IDs. Leave out a section that has nothing to say, except Inventory.

```
**Focus of current branch** (<branch>)
<profile name> · <task name>          - "(assumed)" when inferred; or "not set", with the top candidate and why
<research behind the task, or "no research yet">
<open obligations, if any: "still open: focus not confirmed">
Scope: <n items outside the focus, by name, with the profiles they reach beyond it | "nothing outside the focus">; <gaps: n new files ux.md doesn't cover>
Working with the skill as <note taker | advisor | coach>
→ <next step>

**Coverage**
This branch: <task names> - <supported in code | no code evidence yet>
By profile: <name n/m tasks supported in code>, ... (lowest first, at most five)
Researched profiles: <name: n supported · n partly · n not of their core tasks> [PCA]
→ <next step>

**Inventory**
<n> profiles · <n> tasks · <n> task objects · <n> pain points · <n> open questions
<explicit share>% stated in sources · updated <date> · <since then: n commits, n conversations | up to date>
Team sections: <name (n entries)>, ... - the team's own, read by the skill, never changed (leave the line out when there are none)
→ <next step>

**Research**
<per researched item: name - brief, n requirements sets>
→ <next step>

**Shared with the team**
<in sync | n changes not shared | n new from the team>
→ <next step>

**What the skill adds to your sessions**
Now: ~<global> tokens for the whole product · ~<branch> for this branch (of <session budget>, <global share>% reserved for the whole product)
Last 30 days: <sessions> sessions · ~<per session> tokens per session - whole product <n>, branches <n>, instructions and index <n> · <requests> requests added ~<per request> on average
By branch: <branch> ~<per session> per session, mostly <top item names>; ... (at most three)
Importing all of ux.md instead: ~<whole per session> tokens per session
<observation, if any>
→ <next step>
```

3. One next step per section, as the command that does it - a first step when the section is empty, a refresh otherwise:

| Section | Empty or missing | Filled |
|---|---|---|
| Focus | not set: `/ux:focus` (or the candidate to confirm); assumed: `/ux:focus confirm`; scope above the limit or gaps: `/ux:focus scope` | task without research and `pca` set (research is on by default): `/ux:research <task ID>`; otherwise `/ux:focus` to change it |
| Coverage | no tasks in ux.md: `/ux:update` | a branch task without code evidence: name it as what this branch can change; a profile with low coverage: `/ux:focus` on one of its tasks; profile briefs exist: no step |
| Inventory | no ux.md: `/ux:start` | commits or conversations since the update: `/ux:update`; up to date: no step |
| Research | none: `/ux:research` with the most central profile or task - only when `pca` is set (on by default); when research is switched off, leave the section out | `/ux:research` to add more when `pca` is set; when research is off, list the existing research without a step |
| Shared | inventory not cloned: offer the clone; not a separate repository: leave the section out | unshared changes: offer to share them; behind: the next session start takes them, or pull now |
| What the skill adds | no sessions logged yet: show only "Now" and the comparison | the observation's step; none: no step |

4. Label the figures by source as the ux-inventory skill describes - counts from ux.md are [project], research entries and brief coverage are [PCA], coverage from code evidence is [derived] (a task with code evidence counts as supported; it says nothing about how well) - only where it isn't obvious, and keep the whole answer short enough to read at a glance. Token figures are estimates (characters / 4); say so once, with "~".

The last section is the skill being open about itself: what it costs, and where the line between the whole product and the branch sits. Settings: `"budget": { "session": 2500, "request": 600, "globalShare": 0.25 }` in `.claude/ux.json`; what one layer leaves unused, the other may use, so a project without research gets more of its inventory.

In the desktop app, a dashboard pane may also be available; this command works everywhere, including the terminal.
