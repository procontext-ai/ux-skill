---
name: ux-inventory
description: UX inventory and design environment kept in a shared ux.md file - user profiles, journeys, tasks, task objects, goals, UX objectives, pain points, context of use and open questions. Reference this when the user asks about users, tasks, goals, pain points or context of use of the project, wants to add, change or remove an inventory item, when project docs or code reveal new context-of-use information, and before designing a UI or coding anything users experience in a project that has ux.md.
user-invocable: false
---

# UX Inventory

The context of use of the project is tracked in a `ux.md` file that both you and the user can edit.

## File Location

The inventory - `ux.md` and `ux-research/` - lives in one of two places. The session-start context says which:

- **At the project root** (the default, no setup): `ux.md` and `ux-research/` in the current working directory
- **In a repository of its own**, when the project has `.claude/ux.json` (`{ "repo": ..., "path": "ux", "share": "auto" }`): `ux.md` and `ux-research/` inside that folder, e.g. `ux/ux.md`. If the folder isn't cloned yet, offer once to clone it: `node ${CLAUDE_PLUGIN_ROOT}/scripts/ux-sync.mjs clone`

Every path to `ux.md` or `ux-research/` in these skills means the inventory folder. Evidence paths (`path:line`) stay relative to the project root, since they point to the product's code and docs.

- If ux.md exists, read/write to it
- If it doesn't exist, create it with the template below and tell the user: "I've created ux.md. Run `/ux:start` to fill it from the project docs and code."

### Sharing changes with the team

When the inventory has a repository of its own, every change the user confirmed is shared right away - the inventory is only useful if the whole team works on the same facts:

- After writing confirmed changes to ux.md or `ux-research/`, run `node ${CLAUDE_PLUGIN_ROOT}/scripts/ux-sync.mjs share "<message>"`. Write the message from the change, about items, not people: `Add TK-24 Share an analysis output; evidence for PP-10 (chat 2026-11-10)`
- With `"share": "auto"` (the default), don't ask again: the user's confirmation of the change is the approval to share it. With `"share": "ask"`, ask once before sharing
- Report the result in one line ("Shared with the team: ...")
- Exit code 3: an item ID was added by a teammate too. Renumber your unshared item to the next free ID (update its links and the focus if it points to it), then share again
- Exit code 2: a real conflict - the same item changed on both sides. Show both versions and let the user decide; nothing was lost
- The session start already takes the team's changes; mention new items from teammates when they matter for the current work

Without a separate repository, ux.md changes are ordinary project changes: they are committed with the user's normal commits, not by this skill.

## Format & Template

When creating a new ux.md, use this exact template (without example items):

```markdown
# UX Inventory

Last scan: never

## Overview

## User Profiles

## Journeys

## Tasks

## Task Objects

## Goals

## UX Objectives

## Pain Points

## Context of Use

### Environments

### Devices & Tools

### Constraints

## Open Questions

## Research Log
```

Item format:
- `- **UP-1 Travel Agent** - one-line description · explicit · README.md:12`
- Sub-bullets for details and links to other items: `- performs: TK-2, TK-5`
- Last segment is the evidence: `path:line` for docs and code, `user` for things the user told you in the current conversation, `chat <date> <session id>` for things the user said in an earlier session, `PCA <project>` for imported research
- Paraphrase conversations, never copy them: transcripts can contain passwords, keys or personal data. See "Writing for the team" below
- Removed items: `- ~~**PP-3 Slow export**~~ (removed 2026-10-31: fixed in v2)` - keep them, so IDs are never reused

### The overview and the global layer

`## Overview` holds a few lines of prose, no IDs: what the product is, for whom, what it promises them, and the stance its design takes. Below it, `- source: <path or document>` for each document it was condensed from.

Every session gets the **global layer**: the overview, plus each UX objective, context-of-use item and goal that names no profile or task - it applies to the whole product. As soon as such an item links to what it concerns, it is selected by affinity instead. Keep the global layer small: it shares the session budget with the branch-specific context (`budget` in `.claude/ux.json`, see the dashboard).

**Registering global context** - when the user names or pastes a document that describes the product as a whole (a vision or product brief, a persona or research summary, a training template, a summary from PCA):
1. Read it where it is; don't copy it into the project
2. Condense it into the overview (at most about 120 words) and into UX objectives with checkable targets; propose context-of-use items for conditions that hold everywhere
3. Show the result and apply what the user confirms. Cite the document as `- source:` under the overview, and as evidence on new items
4. If ux.md has no overview yet, offer to draft one from the README and product docs the first time the dashboard or a scan shows it is missing

Don't suggest importing ux.md into CLAUDE.md (`@ux.md`): the session-start hook already injects the global layer and the selection, and an import would add the whole file to every session. A one-line pointer to ux.md in CLAUDE.md is fine.

### The team's own sections

ux.md belongs to the team, and the skill keeps only its own sections: Overview, User Profiles, Journeys, Tasks, Task Objects, Goals, UX Objectives, Pain Points, Context of Use, Open Questions, Research Log, Use Errors. Every other `## ` section is the team's - a "World model", "Domain terms", "Tone of voice", whatever they wrote, anywhere in the file.

- **Never** rewrite, reorder, rename, merge or remove anything in a team section, and never move content into or out of it. Add the skill's items only to the skill's sections
- **Read them**: entries written as a kebab-case identifier with text (`- **walk-in** - a patient without a booking`, or a `### walk-in` heading with text below) are items like the skill's own: they come into sessions by affinity, by their name or when a request names them. Entries and short prose that link to nothing hold for the whole product and join the global layer, within its share of the budget. A team entry links to an item by naming its ID (`see TK-6`)
- **Offer, never take over**: when a team entry clearly is one of the skill's kinds, offer once to add a matching item (evidence `ux.md:<line>`, naming the team entry). The team's entry stays; a declined offer is not repeated
- When a team member asks to change a team entry, do it as asked - it is their text; the rule is that the skill never changes it on its own

### Writing for the team

ux.md and the research briefs are shared with the whole team, often automatically. Everything written into them - names, descriptions, evidence notes - is written so anyone may read it:
- **About users, not about speakers** - describe what users experience, do or need. Leave out who said it, personal opinions and internal positions ("I think", "my priority is", "the boss wants")
- **Nothing personal** - no names, email addresses or other details of people, customers or companies, unless they are part of the product itself (a partner listed on the website, a role in the code)
- **Respectful and neutral** - no judgments of people, teams, customers or competitors, no sarcasm, no frustration carried over from a conversation. "Users get a generic failure message", not "the error handling is a mess"
- **Quotes only from the product** - UI text, docs and code may be quoted; conversations are always paraphrased
- **No secrets** - nothing from pasted logs, configs or credentials, even paraphrased
- When a statement can't be written this way, it doesn't go into ux.md; mention it to the user instead

### Only what users can experience

Every item must describe something a user can perceive, do, want or suffer. Under-the-hood facts (architecture, queues, APIs, security gaps, code quality) are never items of their own:
- They may appear as **evidence** (`path:line`) or as the **cause** of an experienced item: "Long waits for results" (item), caused by a 4-job queue limit (evidence)
- Phrase items and Open Questions from the user's point of view: "Generate Details may end in an error", not "the worker has no handler"
- Technical findings with no visible effect (e.g. an unverified webhook) don't go into ux.md; mention them to the user instead

### Product use, not work context

ux.md describes how people use *this product*. Deeper research lives in briefs under `ux-research/` (see the research skill):
- **Profile briefs** - a profile's responsibilities, core tasks and PCA's syntheses; linked with `- work context: ux-research/<UP-ID>/brief.md`
- **Task briefs** - user needs, subtasks and task objects with attributes, for design and build work; linked with `- design brief: ux-research/<TK-ID>/brief.md`
- **Object briefs** - a task object's lifecycle and error states, attributes, aspects per task and relationships, for data-model, API, form and list design; linked with `- object brief: ux-research/<TO-ID>/brief.md`
- **Requirements sets** - flat, curated lists of user needs, user requirements and user stories (later use errors) per task, for requirements engineering; linked with `- requirements: ux-research/<ID>/requirements/<task>.md`

Only gaps, confirmed themes and open questions from a brief are promoted into ux.md, with evidence `PCA <ID> brief, <section>`.

### Before designing or building

ux.md is the design environment of the project: user and task context belongs in every activity that changes what users experience - designing a UI, changing a flow or wording, writing scenarios or UX prompts, coding a user-facing function. A session-start hook puts a compact index of ux.md into context for this.

0. **Focus** - the session-start context shows the branch's focus. If it is set, it is the starting point for mapping. If it is not set, get it as the skill's role says - the note taker infers it as an assumption, the advisor asks with two lists (first the user, then the task) - and store it (see the focus skill). A profile or task that isn't in ux.md yet is offered for adding, then becomes the focus.
1. **Map** the request to the profiles and tasks it affects. Read their ux.md entries and links: task objects, pain points, UX objectives, constraints, open questions.
2. **Read research** when the item links a design brief, object brief, work context or requirements set; follow its structure, needs and task objects. For a data model, API, form or list, map the request to task objects first and read their object briefs.
3. **Ask, then proceed** when context is missing:
   - The request maps to no task or profile → ask who it is for and what they are trying to do; offer to add the answer to ux.md
   - The context is unclear, contradicts ux.md, or an open question applies → ask that one question
   - A central task has no brief or requirements set → say so and offer task research, without blocking (only when PCA is configured, see "Offering research")
   Ask at most one short question, and the focus question counts as it. If the user says go ahead, proceed and state the assumptions you made.
4. **Speak in your role** - not while the person is still thinking something through, but in the answer that starts the work: open with whom it is for and what matters for the design, close with how the users shaped the result. The hook brings the form for the role with the request:

   ```
   > **UX Advisor · Before building: moving an appointment**
   >
   > **Who this is for** (from your records): patients. Task: "Move an appointment"
   >
   > **What matters for the design**
   > - They have to cancel and book again today, and often lose their slot. So hold the old time until the new one is confirmed

   > **UX Advisor · After building: moving an appointment**
   > The old slot stays reserved until the new one is confirmed, so nobody ends up without an appointment
   ```

   - **Verb, kind, name**: the person must see at once whether they have to do something, and what. A question always comes as a dialog (AskUserQuestion, header "UX <role>") with a verb for what the person does: `UX <role>: Confirm Task: "Move an appointment"?`. The question holds nothing else; explanations stand at the choices. What needs no answer is one quote block with one line per thing that happened, with a verb for what the skill did: `> **UX <role>:** Captured Task: "Move an appointment"`. What stands outside is Claude's own work; never mix the two
   - **When it asks**: at the end of an answer or before the work starts, never while work is running; one request per answer, and none in an answer in which you ask something yourself - then it waits for the next one
   - **No IDs** in what people read, neither in text nor in questions: names in quotes and plain words. IDs are for commands and for editing ux.md; use them with the person only when they do. Say only what the entry says; your own conclusion follows after "So"
   - The question about adding something to ux.md: `UX Advisor: Confirm Task: "<what users can do now>"?` with Yes and No. The person reads "confirm", "captured" and "your records", not the file name
   - The note taker says only whom it assumes the work is for, without a question
   - Name only what makes a difference to the decision; when nothing in ux.md does, leave the part out - filling it teaches people to skip it
   - Reading ux.md is no step for a task list; what you found is told in this block

Skip all of this for refactoring, infrastructure, tests, dependencies and other work users don't experience.

### No project or release management

ux.md describes the context of use as users experience it today, plus what they need. It is not a backlog:
- No statuses like planned, in progress, shipped, or priorities, owners, versions and dates for features
- A feature that doesn't exist yet is not a task; capture the need behind it as a pain point, goal or UX objective
- A feature that was removed or is switched off is described by its effect on users ("users can't check the result before the full run"), not by its roadmap

### IDs per section

| Section | Prefix | Section | Prefix |
|---|---|---|---|
| User Profiles | UP | UX Objectives | UO |
| Journeys | JR | Pain Points | PP |
| Tasks | TK | Context of Use | CU |
| Task Objects | TO | Open Questions | OQ |
| Goals | GL | | |

IDs are stable: number new items after the highest ID with that prefix, counting struck-through items too, and never renumber or reuse an ID.

### Explicit vs implicit

Mark every item:
- **explicit** - stated in a source ("As a travel agent I want...", a persona doc, a role enum)
- **implicit** - inferred (a `/approvals` route implies an approver profile and an "approve request" task)

Implicit items that matter and have weak evidence also get an Open Question (`- **OQ-4** Is there a separate approver role, or do managers approve? · re: UP-3`).

## What goes in each section

- **User Profiles** - roles, personas, job roles, stakeholders, user groups. Sub-bullets: `performs:` tasks, `goals:`, `pain points:`.
- **Journeys** - end-to-end flows spanning several tasks, with phases as sub-bullets.
- **Tasks** - what users do, phrased verb + object ("Submit travel expenses"). Sub-bullets: `by:` profiles, `uses:` task objects, `trigger:`, `done when:`, and `also called:` with the other words people use for it, such as a screen name (comma-separated; requests then find the item by them, which works for every item).
- **Task Objects** - the things tasks act on (expense report, project, invoice), with key states as sub-bullets.
- **Goals** - what a profile wants to achieve, from their point of view. Sub-bullet `for:` profiles.
- **UX Objectives** - measurable or checkable quality targets (effectiveness, efficiency, satisfaction, learnability, accessibility), e.g. "First project analyzed within 5 minutes of sign-up".
- **Pain Points** - problems, frictions, workarounds and complaints. Sub-bullets `affects:` profiles and tasks.
- **Context of Use** - Environments (physical, social, organizational), Devices & Tools (hardware, software, integrations), Constraints (time, regulation, skills, language, accessibility).
- **Open Questions** - assumptions and gaps to verify with research.
- **Research Log** - one line per handoff to or import from Product Context Analyzer (see `/ux:research`).

## How to Interact

### Where answers come from

Every answer about users, tasks, needs, pain points or coverage makes its sources visible, so people can see what the project knows, what PCA contributed, and what the skill made of it. Label statements inline wherever the source isn't obvious:

| Label | Means | Comes from |
|---|---|---|
| **[project]** | a fact about this product and its users | ux.md items with code, doc, `user` or `chat` evidence; the code itself |
| **[PCA]** | a fact from PCA research, generated and not reviewed | briefs, requirements sets, PCA exports - counts and nodes as PCA delivered them |
| **[PCA reviewed]** | the same, checked by a researcher in PCA | once PCA has review states |
| **[derived]** | what the skill made of those facts: groupings, counts across sources, ratings, comparisons, conclusions, recommendations | Claude, from the facts it cites - never from general knowledge alone |

Rules:
- Label at the level of a statement or a table, not every word: "32 core tasks across 6 responsibilities [PCA]. PCA supports interview analysis and CSV export [project]. Rated against each other: 2 supported, 13 partly, 17 not [derived]."
- Counts computed by a script from PCA data are [PCA]; a judgment applied to them - "supported", "quickest win" - is [derived]
- A [derived] statement names what it rests on, so it can be checked
- General domain knowledge that isn't in the project or PCA (a standard, a common practice) is said as such ("per IEC 62366-1"), not labeled as a project or PCA fact
- Longer answers end with one source line: `Sources: UP-10 profile brief (PCA, 2026-10-31) · ux.md. Ratings and recommendations are derived.`
- When an answer has no PCA facts at all and PCA is configured, say so in the source line - it shows where research would add something. Without PCA, leave research out of answers entirely

**When user asks "who are our users" / "what tasks do we support":**
- Read ux.md
- Summarize the relevant section, separating explicit and implicit items
- Point out related Open Questions

**When user says "add a profile / task / pain point ...":**
- Look for close matches first: the same verb and object, the same profile or task objects, or a description that overlaps. Name them and offer to reuse one; add a new item only when it is really different, and link the neighbor in a sub-bullet (`- related: TK-13`)
- Add it to the right section with the next free ID
- Mark it `· user` as evidence; `/ux:update` later looks for code or doc evidence for it
- Add cross-links to existing items when obvious
- For a new profile or task: offer research once, right after adding it, when PCA is configured (see "Offering research")

### Offering research

**On by default**, with the public PCA; the session-start context names the host. A team switches it off with `"pca": false` in `.claude/ux.json`, a person for themselves with `/ux:research off`. When it is off, never offer, suggest or mention research, PCA or handoffs; the plugin works from ux.md and the project alone, and briefs that already exist are still read and used.

A profile or task without a brief or requirements set is guided only by its ux.md entry. Offer research at three moments, once per item, in the role's way - the note taker collects offers for the PR, the advisor offers once:
- **Right after adding** a profile or task: `UX Advisor: Research Task: "Move an appointment"?` with the answers "Prepare research", "Not now" and "Not for me" (AskUserQuestion when available)
- **Before designing or building** for a central task without research (step 3 of "Before designing or building"), without blocking
- **At a coverage gap**: after a commit, the hook names branch tasks without code and without research

On "Prepare research", run the research skill's handoff for that item (`/ux:research <ID>`): the research statement, where to enter it in PCA, and what to bring back. PCA analyses cost credits, so never start one yourself; the user starts it in PCA. On "Not now", don't offer again in this session. On "Not for me", switch research off for the person (`/ux:research off`) and say how to switch it on again.

**When user says "X is wrong" / "remove X":**
- Strike it through with the date and reason, never delete it

**When you notice context-of-use information while working** (in docs, code, or the conversation):
- **The person states it** - a user, task, goal or problem, or what users need: write it to ux.md right away, in the forms below, with evidence `user, chat <date>`, share it as usual, and end the answer with one line per entry: `> **UX Advisor:** Captured Pain Point: "<name>"`, or `Added Detail to Task "<name>": <the need or requirement, in a few words>`. The person's own words are the confirmation; if they say the line is wrong, correct it. Look for the item it belongs to before adding a new one. Not for ideas they are only weighing
- **Needs and requirements, not statements** - what is said about a user, task or goal becomes a line under its entry in one of two forms, as the UXQB defines them (CPUX-UR curriculum, 4.1 and 5.1):
  - `- user need: The <user> needs to know <information> | needs to have <resource> | needs to have the skill to <skill>, in order to <decide or do something>`. It names neither the product nor a feature, and does not just repeat the task
  - `- user requirement: With the system, the user must be able to <recognize | select | input | decide> <what> <in which situation>`. It is derived from a need and says what people do with the solution, not what the solution looks like. "Decide" is our addition to the three verbs of the UXQB
  - **Convert wishes and actions.** "Wants an export button" or "runs a report" is neither, but a need stands behind it: what must this user know, have or be skilled in, and what does it let them decide or do? The need must still be true if the wish were met in a completely different way. Take the outcome from what is known about the user and the task, and add the wish it comes from, so that the person can correct the conclusion: `- user need: The analyst needs to have the results available in the monthly report, in order to explain them to the management (behind the wish for an export button)`. When several needs are equally likely and the answer matters for the work, ask which one, once
- **Never recorded**: prices, plans, credits and what a plan includes; a wish about them only if a need for the work with the product stands behind it. Names, layouts and how something works only if a need or requirement can be stated. Leave the rest out without a comment
- **You found or concluded it** - in docs, code, or from what was said: offer to add it, don't add it without confirmation
- A background agent, `ux:reader`, follows the conversation for new users and tasks. Start it when the hook asks for it, with exactly the prompt the hook gives, and leave its findings to the hook: it brings the lines and the dialog. It does not replace noting what the person states
- For the description of a pull request, `ux:coverage` compares the recorded tasks and those talked about with the branch, once: start it only when the `coverage users` command asks for it, never after a commit
- As note taker, collect such offers and make them together at the next commit or PR instead of interrupting the work

### The role of the skill

The skill takes one of two roles, the user's personal choice or the team default (`/ux:focus mode`): **note taker** (takes the notes, marks assumptions, asks only when it can't infer), **advisor** (the default: an expert at the table who listens while a concept is open and speaks up before something is built). The role sets how many dialogues the skill starts; it never changes what has to be captured - noted facts, offers, confirmations before writing your own conclusions to ux.md, and the obligations of the focus skill hold in every role. Work that reaches profiles beyond the focus - computed from ux.md's links, no item is marked specially - always gets one line naming them, in every role.

### Context by affinity

ux.md describes the problem space; what of it matters right now is decided by affinity, one score per item for the current branch: the focus and its links, changed files ux.md cites, words in the branch name and commits, items added during the branch, and the words or IDs of the request at hand. The session start puts the focus and the items of highest affinity into the context in detail, with the coverage of their tasks; the rest stays an index. Each request adds the items it points to that aren't in the context yet, who performs the task, and the pain points, open questions and goals linked to it or to these people. Pasted text, everyday words and the product's own name don't count as pointing to an item. Use those details before designing or building; read the ux.md entry of any other item a request touches.

## Conventions

- **Bold** the ID and name for scannability
- One line per item; details in sub-bullets
- Keep names short and in the users' language, not the code's (`Travel Agent`, not `ROLE_AGENT`)
- Merge duplicates: when two items describe the same thing, keep the older ID and add the other's evidence to it
- Update `Last scan:` with date and sources whenever you scan
