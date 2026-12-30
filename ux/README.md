# ux.md for Claude Code

The plugin is named `ux`; its commands are `/ux:...`. Website: [ux.md](https://ux.md).

Keeps a UX inventory of a project in `ux.md`: user profiles, journeys, tasks, task objects, goals, UX objectives, pain points, context of use (environments, devices and tools, constraints) and open questions. The inventory is extracted from the project's docs and code, and deepened with research in Product Context Analyzer (PCA).

Modeled on the `productivity` plugin from anthropics/knowledge-work-plugins (TASKS.md).


## Design environment

The plugin's goal is to bring user and task context into every design and coding activity. A session-start hook (`hooks/hooks.json` → `scripts/ux-context.mjs`) injects the focus of the branch and the items of highest affinity in detail, plus a compact index of the rest of `ux.md`, into each session of a project that has `ux.md` (about 1,000-2,000 tokens; silent elsewhere). Before user-facing design or code, Claude maps the request to profiles and tasks, reads their context, and asks one short question when context is missing, then proceeds.

## The role of the skill

The skill works with you in one of two roles, which give you a model of what to expect from it:

| Role | Relationship | What it does |
|---|---|---|
| **note taker** | takes the notes for you | says in one line whom it assumes the work is for, marks it as an assumption, asks only when it can't infer; you confirm at the PR |
| **advisor** (default) | an expert at the table | listens while you develop a concept and shows what it noted; speaks up before something is built: whom the work is for, what to keep in mind from ux.md, one question when user or task is unclear |

Before the first work of a session that builds something for users, the skill introduces itself and asks which role it should take **for this session**, or none: then it stays silent. A role chosen with `/ux:focus mode` holds for good, and the skill doesn't ask anymore. Purely technical sessions never see the introduction.

You see at once whether you have to do something:

- **A question** opens as a dialog and says in a few words what it wants: a verb, the kind of entry, its name - `UX <role>: Confirm Task: "Move an appointment"?`. The choices explain themselves. Your answer goes to the skill and never mixes with what you tell Claude. It comes at the end of an answer or before the work starts, never while work is running, and waits when Claude asks you something itself
- **Information** needs no answer and says what the skill did: `UX <role>: Captured Task: "Move an appointment"`
- **Before building, After building** are the blocks around work that users experience

What is clear is not asked. A new detail for something you already have in your records is announced and written with your next message, unless you say no or change it. New entries and what the branch is for stay your decision.

| Question | When | Choices |
|---|---|---|
| Choose or Enter User: who is this for? | the branch has no user | likely users · No users, technical work · Not now |
| Choose or Enter Task: what does the user want to do? | it has a user, but no task | likely tasks · Not now |
| Confirm User and Task | the note taker assumed them | Yes · No |
| Add or Switch User, Add or Switch Task | your request names one the branch isn't set for - never because a single word matches or a changed file is shared | Add it too · Switch to it · Neither |
| Confirm User, Task, Goal or Pain Point; Select Users, Tasks, ... | something new came up; after a commit, or when five have come together | Yes · No, or pick from the list |
| Research Task | a task has no code and no research | Prepare research · Not now · Not for me |
| Switch Role | your recent answers suggest it | Yes · No |

| Information | When |
|---|---|
| Captured ... | you said something lasting about your users |
| Added Detail to ... | the same, for an entry you have |
| Will Add Detail to ... | it comes with your next message, unless you say no |
| Noticed ... | the reader found a new user or task and asks later |

"Not now" stands only where something is still missing: the question comes back with the next commit. "No" and "Neither" are final for the branch. For example:

> **UX Advisor: Add or Switch User: "Front desk staff"?**  
> Add it too · Switch to it · Neither

**Needs and requirements, not statements.** What you say about your users is recorded in one of two forms:

- **User need**: The patient needs to know when the appointment will really begin, in order to use the time until then
- **User requirement**: With the system, the user must be able to recognize how long an appointment is delayed

A wish for a solution ("wants a reminder button") or an action ("prints the plan") is converted into the need behind it, and shown with the wish, so that you can correct the conclusion: "The patient needs to know when the next appointment is, in order to be there on time (behind the wish: reminder button)". Prices, plans and what a plan includes stay out: they are about buying the product, not about using it.

Before something is built (`UserPromptSubmit` hook → `scripts/ux-prompt.mjs`):

> **UX Advisor · Before building: moving an appointment**  
> **Who this is for** (from your records): patients. Task: "Move an appointment"  
> **What matters for the design**  
> - They have to cancel and book again today, and often lose their slot. So hold the old time until the new one is confirmed

And after the design or change:

> **UX Advisor · After building: moving an appointment**  
> The old slot stays reserved until the new one is confirmed, so nobody ends up without an appointment

On a new branch, two lists set who the work is for and what they want to do - or "No users, technical work", or "Not now". The answer is kept for the branch. Each topic comes up once per session, at most one question at a time, and never on backend branches.

While you think something through, the skill gives no advice. It only shows that it listens, at the end of an answer:

> **UX Advisor:** Captured Pain Point: "Forgotten insurance card"

What you state is written to ux.md right away; if it is wrong, just say so. The next commit lists what was noted again in one place. When the work moves to another user or task, it asks whether to add it, switch to it, or leave the branch as it is; the note taker adds it and says so.

**A reader follows the conversation.** While Claude builds, it easily overlooks that the talk just described a new user or task. So a second, small model (`agents/reader.md`, Haiku) reads along in the background: after every ten of your messages, and after a commit. It gets what you and Claude said - no code, no command output - and compares it by meaning with ux.md. A new user or task shows up as noticed; the full list, with goals and problems, comes as one dialog:

> **UX Advisor:** Noticed User: "Relative of a patient"  
> Nothing to do now. I ask you later to confirm it.

What you pick is written to ux.md, the rest does not come up again on the branch; the note taker writes it as assumptions, without asking. The reader itself changes nothing. A reading takes about half a minute in the background and counts toward your Claude usage, about 55,000 tokens, most of them the fixed start of every background agent. It is off on technical branches and with the role "None"; `/ux:focus reader off` switches it off in all projects, and `/ux:focus found` shows its list.

**Coverage for a pull request.** The tasks come from the conversation and from ux.md, the answer from the code. When Claude writes the description of a pull request, another background agent (`agents/coverage.md`) compares the two once, and you get a section for the description:

> ### Coverage by user
> - **Patient**: 5 of 6 tasks
>   - New with this PR: Move an appointment
>   - Open: See past visits
>
> **Talked about, but not in this PR:** Get a reminder

"Covered" needs a place in the code. Say that a task is for later, and it stays named as left out. Commits start no check. The section says whether a task is there, not whether it meets what users need - that takes requirements, such as from PCA. `/ux:focus coverage` shows the list with the places in the code, `/ux:focus coverage off` switches the check off.

**You decide how much it says, not Claude.** After each answer a script checks that you saw what was noted, and that something your users see wasn't changed without saying whom it is for (`Stop` hook → `scripts/ux-stop.mjs`). If something is missing, you get a message, and the next answer makes up for a missing note. Only the role "None" silences the skill.

The role sets how much initiative the skill takes, never what it makes sure is captured. A question you skip stays an open obligation and comes back at the next commit (a `PostToolUse` hook after `git commit` → `scripts/ux-cutpoint.mjs`); it escalates in visibility, not frequency, and ends as a note in the PR description. When you draft a PR, the skill reflects on whether the role fits your recent answers and may offer another one, once. It never blocks work and never switches the role by itself.

Choose for good with `/ux:focus mode note-taker | advisor`; your choice holds in all projects (`~/.claude/ux-engagement.json`). A team sets its default in `.claude/ux.json` (`"engagement": "advisor"`); `/ux:focus mode team` follows it again.

### In a project without ux.md

The skill needs ux.md to say anything useful. In a git repository without one, it adds one short hint at the end of the first answer: `/ux:start` drafts it from your docs and code. The hint appears once per project (remembered in `~/.claude/ux-hints.json`), then the skill stays silent there.

### What asks for your approval

The skill never changes your permission settings and approves nothing by itself.

- **Your answers to its questions** (role, user, task) need no approval: a `PostToolUse` hook on the question dialog (`scripts/ux-answer.mjs`) saves them in the skill's own notes under `~/.claude`, never in your project
- **ux.md and ux-research/** are team documents, so Claude Code asks before each change, like for any file. To allow these changes without asking, add this to `.claude/settings.local.json` (only for you) in your project; if the inventory has a folder of its own, put it in front, such as `/ux/ux.md`:

  ```json
  { "permissions": { "allow": ["Edit(/ux.md)", "Edit(/ux-research/**)"] } }
  ```

- **Code, commits and everything else** follow your settings as before

## Global context and footprint

Every session gets the **global layer** - the `## Overview` of ux.md, and the UX objectives, context-of-use items and goals that link to no profile or task - plus the branch-specific selection. Both share one budget (`"budget": { "session": 2500, "request": 600, "globalShare": 0.25 }` in `.claude/ux.json`); what one leaves unused, the other may use. Each injection states its size, every injection is logged locally (`~/.claude/projects/<project>/ux-context-log.jsonl`, 90 days), and `/ux:dashboard` shows the footprint over time, global vs branch-specific, with one observation.

## The team's own sections

ux.md belongs to the team. The skill keeps its own sections (profiles, tasks, task objects, ...); every other `## ` section is the team's, and the skill never changes it. Entries written as a kebab-case identifier with text (`- **walk-in** - a patient without a booking`) come into sessions like the skill's items; those that link to nothing join the global layer. A ux.md the team wrote before installing the plugin is adopted by `/ux:start`: every line stays, the skill's sections are added after it, and team entries become items only where the team accepts an offer. See [FORMAT.md](FORMAT.md#the-teams-own-sections).

## Research and vocabulary

Research in Product Context Analyzer is on by default: the skill offers it when a task has no research yet - right after adding it, before designing it, or when a commit shows it has no code yet - and hands it off in three steps: the research statement, where to enter it in PCA, what to bring back (an export and copied outputs, such as the task factsheet or the UX Prompt). `/ux:research off` switches it off for you in all projects; `"pca": false` in `.claude/ux.json` for a team.

The skill uses the terms of [ProContext's glossary of human-centered design](knowledge/glossary.md), aligned with CPUX-F. Ask what a term means, and it answers from there.

## Context by affinity, scope and coverage

ux.md describes the problem space; what matters to a branch shows in the work. One score - the **affinity** of each item to the branch, from the focus and its links, changed files ux.md cites, the branch name and commits, items added during the branch, and the words of each request - drives three things:

- **Context injection**: the session start brings the focus and the highest-affinity items into the context in detail; a `UserPromptSubmit` hook (`scripts/ux-prompt.mjs`) adds the items a request points to that aren't in context yet. The rest of ux.md stays a short index
- **Branch scope**: `/ux:focus scope` lists what the branch serves beyond its focus, whom it reaches (computed from ux.md's links), and gaps - new files ux.md doesn't cover. After each commit the skill names what entered the scope, once, by its role, and warns when the scope outgrows one piece of work (`"scopeLimit"` in `.claude/ux.json`, default 2)
- **Coverage**: `/ux:dashboard` shows which of the branch's tasks have code evidence, per profile how many tasks the product supports in code, and - with profile briefs from PCA - supported / partly / not per core task

## Sources

- Project docs
- Code and UI
- Conversations: the user's own messages in this project's Claude Code sessions, read with `scripts/extract-chat.mjs` (needs Node). Claude Code deletes transcripts after `cleanupPeriodDays` (default 30).

## Skills

| Skill | How it runs | What it does |
|---|---|---|
| `ux-inventory` | automatically | Owns the ux.md format, IDs and merge rules; adds and edits items in conversation |
| `/ux:start` | command | Creates ux.md and fills it with a first scan of docs and code |
| `/ux:update [path]` | command | Rescans what changed and proposes new, changed and obsolete items |
| `/ux:dashboard` | command | Shows the focus, scope and coverage of the branch, coverage per profile, the inventory's size and freshness, the research behind it and the sync state, each with the next step |
| `/ux:focus [IDs \| backend \| confirm \| clear \| scope \| extend \| mode \| obligations]` | command | Shows or sets which profiles, tasks and task objects the current branch serves (stored per branch outside the repository), its scope beyond the focus, the role of the skill, and what is still open on the branch |
| `/ux:research <ID>` | command | Prepares a PCA input for a profile (UP) or task (TK) |
| `/ux:research import <csv>` | command | Digests PCA output into a profile brief or task brief under ux-research/, and promotes only gaps and themes to ux.md |

## Research briefs

- **Profile brief** (`ux-research/UP-x/brief.md`) - profile, responsibilities, core tasks, PCA's syntheses, coverage by this product. A lasting investment; subtasks are left out.
- **Task brief** (`ux-research/TK-x/brief.md`) - flat user needs, subtasks, task objects with attributes. Read before designing a UI or coding the task.

- **Requirements set** (`ux-research/<ID>/requirements/<task>.md`) - user needs, user requirements and user stories per task, numbered so UN-n, UR-n and US-n belong together, with PCA node IDs; curated with keep/drop marks and exported as CSV for RE tools. Use errors (UE) get their own section later.

`scripts/pca-digest.mjs` condenses PCA's node-list CSV (summary, outline, one task, frequent titles, concept search), builds requirements sets (`reqset`) and exports them (`reqcsv`).

## Install

```
claude plugin marketplace add procontext-ai/ux-skill
claude plugin install ux@procontext
```

Needs Node.js 18 or later on the PATH. To develop the plugin, clone the repository and start Claude with `--plugin-dir <clone>/ux`, or add the clone as a marketplace (`claude plugin marketplace add <clone>`) and run `claude plugin marketplace update procontext` after each change.

The ux.md format and settings: [FORMAT.md](FORMAT.md). Team setups with git, step by step: [docs/git-setup.md](../docs/git-setup.md).
