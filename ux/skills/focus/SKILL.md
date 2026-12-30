---
name: focus
description: Show, set or clear the user and task focus of the current git branch - which user profiles, tasks and task objects from ux.md the work on this branch serves, or that it is backend work users don't experience - and the role the UX skill takes (note taker or advisor). Use when the user asks what the current focus is, names the profile or task they are working for, says the branch is backend work, wants the skill to ask more or less, or when user-facing work starts on a branch without a focus.
argument-hint: "[UP-n TK-n TO-n ... | backend | confirm | clear | scope | extend IDs | mode [note-taker|advisor|team] | obligations | found | reader [on|off] | coverage [later|back TASK | on | off]]"
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" status)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" set *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" confirm)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" clear)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" scope)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" extend *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" mode*)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" obligations)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" decline *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" signal *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" reflect)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" found)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" reader*)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" coverage*)
---

# Focus Command

The focus says which user profiles, tasks and task objects the work on the current branch is for. It is personal working state: it is stored per branch outside the repository (in `~/.claude/projects/<project>/ux-focus.json`), never in ux.md, and is never committed.

All reading and writing goes through the script. Run it with the Bash tool, exactly as written and without a `cd` in front, so it runs without a permission prompt:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" status        # focus, or candidates when not set
node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" set UP-10 TK-12 TO-7
node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" set UP-10 TK-12 --inferred   # the skill's assumption
node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" set UP-10 TK-12 --unprompted # the user named it unasked
node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" set backend
node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" confirm       # the user confirms an inferred focus
node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" clear
node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" scope         # what the branch serves beyond its focus, and gaps
node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" extend TK-3 TO-2   # take scope items into the focus
node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" mode          # the role, or: mode note-taker | advisor | team
node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" obligations   # open and declined obligations of the branch
node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" decline focus "<reason in the user's words>"
node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" reflect       # at a moment of reflection
node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" found         # what the reader found in the conversation, not in ux.md yet
node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" reader off    # or on: the background agent that follows the conversation, for this person
node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" coverage      # tasks talked about, and whether they are in this branch
node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" coverage later "<task>"   # not for this branch; back takes it in again
```

## Instructions

### Without an argument: show the focus

Run `status` and report it in one or two lines. When the focus is set, add what it brings into the work: the task's linked briefs and requirements set, open pain points and open questions for it. When it is not set, show the candidates and ask the user to pick one, name another profile or task, or mark the branch as backend.

### With IDs: set the focus

- Accept profiles (UP), tasks (TK) and task objects (TO); a task alone is fine
- If the user names a profile or task in words, map it to ux.md IDs and confirm the mapping
- If it is not in ux.md yet, look for close matches and offer to reuse one; otherwise offer to add it first (same rules as the ux-inventory skill: next free ID, evidence `user`), then set the focus
- After setting a focus on a task without a brief or requirements set, offer research once when PCA is configured (see "Offering research" in the ux-inventory skill)
- When only a task is given, suggest the profiles that perform it (`by:` in ux.md) and let the user choose; don't add them silently

### `backend`: no user focus

Mark the branch as work users don't experience. From then on, don't ask about the focus on this branch.

### `confirm`

The user confirms a focus the skill inferred. Setting another focus instead corrects it; both are remembered as signals for role reflection.

### `clear`

Forget the focus of the current branch, for example when the branch changes direction.

### `mode`: the role of the skill

The skill introduces itself before the first work of a session that builds something for users, and asks for its role. The hook brings the wording and the commands: `mode <role> --session <id>` holds for that session only, and `mode off --session <id>` keeps the skill silent in it; `mode <role>` holds for good, in all projects, and ends the question. The latest choice wins.

Without a role, report the current one in one line, with where it comes from (personal choice, team default or default). With a role, set it: it is the user's personal choice and holds in all their projects; `team` goes back to the team default. Explain the two roles in one line each when the user asks or seems unsure:

- **note taker** - takes the notes for you: says in one line whom it assumes the work is for, marks it as an assumption, and asks only when it can't infer; you confirm at the PR
- **advisor** (default) - an expert at the table: listens while you develop a concept and shows what it noted, speaks up before something is built - whom the work is for, what to keep in mind - and asks one question when user or task is unclear

The role changes how much initiative the skill takes, never what it makes sure is captured. Only the person sets it: never leave out what the role says because you judge it unneeded. A script checks after each answer (`Stop` hook → `scripts/ux-stop.mjs`).

### `scope`: what the branch actually serves

The focus says what the branch is meant to serve; the scope is what it serves: the items outside the focus that were added to ux.md since it was set. Changed files don't count: unrelated tasks often share a page, and what the work is about shows in the conversation. Report the listing as it comes: each item with how it got there and the profiles it reaches beyond the focus, then the gaps (new files in places ux.md covers that no item cites), then the warning when the scope is above the limit.

Everything comes from one score, the affinity of each ux.md item to the branch. The same score decides what goes into the context at session start and for each request, so the scope, the context and the coverage never disagree.

### `extend`

Take scope items into the focus, when the user says the branch serves them too.

### `obligations`

List what still has to be captured on this branch and what the user declined, with the reason.

## Getting the focus, by role

The session-start context shows the focus of the current branch, or its candidates, and the role. The user may have set it since, in a focus pane or with this command, so run `status` before acting. When the focus is not set and the user asks for the first time for work that users experience (see "Before designing or building" in the ux-inventory skill):

- **note taker**: infer it from the candidates and store it as an assumption (`set ... --inferred`); say in one line what you assumed, without asking. Ask only when there is no candidate, and never infer backend
- **advisor**: ask with two lists, one after the other

**Two lists: first the user, then the task.** The hook brings the first question with the request; `choose users` prints it at any time, and `choose tasks <UP>` the second one with the tasks of the chosen user. Ask them as they come, with AskUserQuestion when it is available. A hook saves the answers given in the dialog and brings the next question, so run no command for them; the command is for an answer in plain text, or when nothing says that it was saved:

> UX Advisor: Choose or Enter User: who is this for?
>
> UX Advisor: Choose or Enter Task: what does Patient want to do?

- The best match for the request comes first. Names only, no IDs
- The free answer names someone or something else: look for a close match in ux.md, otherwise offer to add it (same rules as the ux-inventory skill), then go on with its ID
- "No users, technical work" sets the branch to backend
- "Not now" sets nothing; the question comes back with the next commit
- A skipped question: go on with the best assumption and say so. Never ask for refactoring, infrastructure, tests or dependencies
- The answer is kept for the branch. Later sessions don't ask again; they name user and task once and add "Tell me if that changes."

When the user names the focus without being asked, set it with `--unprompted`.

## A user or task the branch isn't set for

When a request names another user or task, the hook brings the question. It only sees words and files, so judge whether the work itself goes there; if a request merely mentions the words, ignore it without a comment. You can also ask it yourself, in the same form:

> UX Advisor: Add or Switch Task: "See the day list"?
>
> Add it too · Switch to it · Neither

- The answer in the dialog is saved by itself. For an answer in plain text: `cover add|switch|no <ID>`
- **Add it too** (`add`) takes it in; a task nobody on the branch does brings its users along. **Switch to it** (`switch`) replaces the user or the task. **Neither** (`no`) is final for the branch: never raise it again there
- The note taker doesn't ask: it ends the answer with `> **UX Note Taker:** Added Task to Branch: "See the day list"`; the task is added by itself

## Open obligations

A skipped question doesn't disappear: a branch with commits but no focus, or with an inferred focus nobody confirmed, has an open obligation. After each commit, a hook hands you what is open, worded for the role; follow it. It raises each obligation in visibility, not frequency: first a question, then one line, then silence until the PR description.

- "Not now" or no answer: the obligation stays open; don't ask again in this turn
- The user declines with a reason ("it's a spike", "will decide later"): record it with `decline focus "<reason>"`. Declining is a valid answer
- **PR description**: when you draft one on a branch that isn't backend, run `obligations` and name every open or declined obligation in a short "UX" note for the reviewer, such as "UX focus: not set" or "User and task: assumed Patient, “Move an appointment”, not confirmed". Never leave a gap out silently

## The branch scope at a commit

After each commit the hook also hands you what entered the scope, worded for the role. Each item and gap comes only once:

- **One note**, one line per thing that happened, only if there is something the person needs to know, and at most **one request** as a dialog; what has to wait comes with a later answer or commit, on its own
- **Since the last commit**: what was noted in ux.md. Part of the note, so the person can correct it all in one place
- **New user or task detected**: one that was added to ux.md during the work, never by a changed file, a word in the branch name or a commit. The advisor asks whether the branch covers it too, one at a time; the note taker records it for the PR description
- **Reaches users beyond the focus**: say it in the note, in every role - this is the floor
- **Gaps**: new files no ux.md item cites. If they bring something users experience, fill the gap as the role says: the note taker drafts the item as an assumption and offers it at the PR, the advisor offers once to add it (adding follows the ux-inventory skill)
- **Above the limit**: say so once and suggest splitting the items outside the focus into their own branch or PR, with the listing

When you draft a PR description on a branch with a focus, add the section "Coverage by user": the hook gives the command (`coverage users ...`). It belongs only there: no coverage is checked or shown after a commit. The command has the tasks judged once and names what was talked about but isn't in the branch. Run `scope` too and put the listing in a short "UX" section: focus, scope items, reach beyond the focus, gaps - together with the open and declined obligations.

## Role reflection

A role is chosen, but whether it fits shows in the work. At a moment of reflection - when you draft a PR description, or the branch looks finished - run `reflect`. If it suggests another role, offer it once, in one line, with its reason, as a choice ("Switch to note taker" / "Stay advisor"); on yes, run `mode <role>`. Never switch by yourself, and don't offer again on the same branch.

## Working with a focus

When the focus is set, it is the default context for every user-facing request on the branch:
- Read the focused items in ux.md and their linked briefs and requirements set before designing or building
- If a request clearly serves another profile or task, say so in one line and offer to change or extend the focus
- Name the focus when you start user-facing work: "Working on "Export results as CSV" for the Business Analyst"
