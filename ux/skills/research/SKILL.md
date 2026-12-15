---
name: research
description: Research a user profile, task or task object from ux.md in Product Context Analyzer (PCA) - object briefs hold states, error states, attributes, aspects per task and relationships for data-model, API and form design - and keep requirements sets (user needs, user requirements, user stories, later use errors) per task for requirements engineering and export to RE tools. Also turns a task's desired outcomes into design guidance - value dimensions, what good means, design opportunities - citing PCA sources. Profile research builds a lasting profile brief (profile, responsibilities, core tasks, PCA's syntheses, coverage by this product); task research builds a design brief (user needs, subtasks, task objects and attributes) to read right before designing a UI or coding a task-related function. Prepares the PCA input, then digests PCA's CSV and pasted syntheses into ux-research/, promoting only gaps and themes to ux.md. Use when the user wants deeper research on a profile or task, brings PCA output back, or asks to design or build something for a researched profile or task.
argument-hint: "<item ID, e.g. UP-10 or TK-3> | import [path to PCA csv] | task <work task> | requirements <task> | outcomes <task> | on | off"
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" research *)
---

# Research Command

Product Context Analyzer is asked for two kinds of research: a **user profile** (PCA's persona analysis), which gives the profile and its responsibilities with their tasks as leaves, and a **single task**, which gives its subtasks with needs, goals, pain points, stakeholders and task objects, plus synthesized views. Responsibilities exist only under user profiles; task objects are researched through the tasks that use them. Every analysis is independent and has its own PCA project. PCA has no API for outside callers yet, so research is a handoff: you prepare the input, the user runs it in PCA, and you import the result.

**On by default, with an opt-out.** Research goes to the public PCA unless the project's `.claude/ux.json` names another host (`"pca": { "host": "https://..." }`) or switches it off (`"pca": false`); the session-start context names the host, or says that research is off. A person switches it off for themselves, in all projects, with `/ux:research off` - offer that when they answer a research offer with "not for me" - and on again with `/ux:research on`:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/ux-focus.mjs" research off
```

When research is off, don't prepare handoffs or imports: say in one line that research is switched off and how to switch it on, and continue with what ux.md and the project offer. Briefs and requirements sets that already exist in `ux-research/` are still read when designing or building (see "Using briefs" below).

**The handoff is three steps, nothing more:** the research statement to enter, where to enter it, and what to bring back. No account, connection or setup is needed in the project; the user runs the analysis in PCA and pastes or exports the results. Label what comes from PCA as `[PCA]` wherever you say what you used.

## Two requests, three briefs

| | Profile research | Task research | Object research |
|---|---|---|---|
| For | a user profile (UP) | a product task (TK) or a work task from a profile brief | a product task object (TO) or a work object from a profile brief |
| Purpose | a good, lasting user profile - an investment | a design brief, read right before designing a UI or coding the task | an object brief, read before designing a data model, API, form or list for the object |
| Keep | profile, responsibilities, core tasks, PCA's syntheses, coverage by this product | situation, stakeholders, goals, subtasks, decisions, objects with their aspect, resources, pain points; needs go to a requirements set | definition, lifecycle and error states, attributes, aspects per task, relationships, direct users, coverage in this product |
| Cut | subtasks and everything attached to them | everything about other tasks | per-task detail beyond the aspect |
| Source in PCA | persona syntheses + node list | task factsheet + node list | task object factsheet |
| Lifetime | long; refreshed rarely | short; refreshed when the task changes | medium; refreshed when tasks using it change |
| Lives in | `ux-research/<UP-ID>/brief.md` | `ux-research/<TK-ID>/brief.md`, or `ux-research/<UP-ID>/tasks/<slug>.md` | `ux-research/<TO-ID>/brief.md`, or `ux-research/<UP-ID>/objects/<slug>.md` |

`ux-research/` sits next to ux.md - at the project root, or in the inventory's own repository (see "File Location" in the ux-inventory skill) - and holds only results: briefs and requirements sets, versioned with the inventory.

**PCA is the source of truth; the project keeps references, not raw data.** PCA's core analysis (the context-of-use graph) is the only generated artifact. Every output - node list, factsheet, day in the life, empathy map, clusters, requirements - is a projection of one graph revision, and can be fetched again from it. So raw exports are read during import and then left where they came from; they are never copied into the project. Each brief and set records a **PCA reference** instead:

```
PCA: <project ID>/node/<node ID> · revision <revision or "n/a"> · fetched <date>
```

**Addresses** mirror PCA's routes: `<project ID>/node/<node ID>` for every task-related entity, `<project ID>/stakeholder/<name>` and `<project ID>/taskobject/<name>` - stakeholders and task objects are identified by their name. A link is the PCA host plus `/v2/project/` plus the address; never share `localhost` links. Older references written as `project <ID> · node <ID>` mean the same address.

**Two kinds of projection** behave differently when the graph changes - mark each brief section with its kind:

| | Structural | Synthesized |
|---|---|---|
| Examples | node list, hierarchy, needs, requirements, stories, task objects, counts | day in the life, empathy map, key issue and opportunity clusters, factsheet text |
| On a new revision | only changed nodes change; node IDs stay stable | recreated as a whole |
| Propagation | diff by node ID; curation marks survive | replace the section, recheck everything promoted from it |

**ux.md vs briefs:** ux.md describes how people use *this product*. Briefs describe the *work* of a profile or the *detail* of a task. ux.md only gets what links the two: gaps, confirmed themes, open questions - never rows, structures or lists from PCA.

## Mode 1: Prepare a handoff (`/ux:research UP-10`, `/ux:research TK-3`)

1. Read ux.md and find the item. If no ID was given, list the User Profiles and Tasks and ask which one.

2. Pick the PCA analysis focus:

   | Inventory item | PCA focus |
   |---|---|
   | User Profile (UP) | Analyze a persona (PCA's UI label for a job role) |
   | Task (TK) | Analyze a single task |
   | Task object (TO) | no own request: analyze a task that uses the object, then open the object's factsheet |
   | A task that is really an ongoing duty ("Manage a team") | it is a responsibility, and responsibilities exist only under profiles: research the profile that holds it |
   | Journey (JR) | no own request: research the profiles that go through it, or its tasks one at a time |

3. Write the PCA input - one specific item, as PCA expects, in one or two sentences, using only what ux.md and the briefs say:
   - Profile: the job role name plus its domain and what sets it apart
   - Task: verb + object, plus its performer and its task object, and the situation. Reuse the performer's and the object's names exactly as an earlier analysis or ux.md has them, so PCA's name-based IDs line up; describe only a performer or object that is new. Example: "Submit travel expenses as an employee after coming back from a business trip, using the company's mobile expense app"
   - **Detailing a leaf:** when the task is a leaf of a profile analysis (listed in a profile brief), take its name and its responsibility from there, and note the leaf's address for the handoff record

4. Show the handoff, with what to bring back for this kind of research:

   ```
   Research <ID> in Product Context Analyzer

   1. Research statement
      <input>

   2. Enter this in PCA
      Open <the PCA host> → new analysis, set "Classify input" to <focus>, paste the statement and start.
      An analysis uses credits; a new account starts with a free trial.

   3. Bring back, when the analysis is done
      <profile research>
      - copy and paste: the persona factsheet, day in the life, empathy map, key issue areas and key opportunity areas
      - export: the node list CSV of the top node (for responsibilities and core tasks)
      <task research>
      - copy and paste: the task factsheet, or the UX Prompt of the task ("copy all")
      - export: the node list CSV of the task - needs, requirements, stories for the requirements set
      <object research>
      - copy and paste: the task object factsheet - states, attributes, aspects, relationships, users
      Then run /ux:research import <path to the csv>, and paste the rest in the same or the next message.
   ```

5. Add a Research Log line and mark the item: `- 2026-10-31 · TK-3 · handed off · "Submit travel expenses..." (task)` and the sub-bullet `- research: handed off 2026-10-31`. When the task details a leaf of a profile analysis, add the leaf's address: `- research: handed off 2026-10-31 · details <project>/node/<leaf ID>`. This **foreign link** is known now, at handoff; on import it goes into the task brief's header, so the profile's leaf and the task analysis stay connected without matching later.

## Mode 2: Import (`/ux:research import <file>` and/or pasted text)

1. Find which Research Log entry this answers (match on the input text or names); ask if unclear. That decides profile or task research.

2. Read the inputs where they are - the CSV in its download location, pasted outputs from the conversation. Don't copy them into the project. Take the PCA reference from the CSV: the `Project` row's ID and the root node's ID make the address `<project>/node/<root ID>`; its `HyperLink` is the link. Ask the user for the graph revision if PCA shows one; otherwise record `n/a`.

   **Recognize what was pasted**, whatever the user calls it, and say in one line what you recognized. Pasted text usually arrives without its formatting: rebuild the structure from the section titles, never from the layout. **The UX Prompt** of a task - PCA's prompt for design tools, recognizable by "Overall Project Scope:" and sections on the context of use, user requirements, decisions, subtasks, outcomes, user needs, task objects and user stories - stands in for the task factsheet: take situation, profile, goals, pain points, decisions, subtasks and objects into the task brief, and its needs, requirements and stories into the requirements set when no CSV came with it (without PCA node IDs, which only the CSV has). A pasted UX Prompt with no Research Log entry is still welcome: ask which task it belongs to, or offer to add the task.

   **On a task import, join the anchors:** the performer (`Actor` row) and the task objects (`Taskobject` rows) should carry the names the handoff sent. Where PCA uses another name for an obvious match, ask once, showing each option's lineage - "PCA calls it *Report*: is that **Export file**, used in Export results as CSV (Usability engineer), or a new object?" - and record the answer in the brief, so the pair isn't asked again. Two analyses describing an object of the same name are still two addresses; "same object" is recorded on top, never merged. If the handoff recorded a foreign link (`details <address>`), copy it into the brief's header.

3. Digest the CSV with the plugin's script instead of reading it whole - a profile export has thousands of rows:
   - `node ${CLAUDE_PLUGIN_ROOT}/scripts/pca-digest.mjs <csv> summary` - row counts per type
   - `node ${CLAUDE_PLUGIN_ROOT}/scripts/pca-digest.mjs <csv> outline` - responsibilities and tasks
   - `node ${CLAUDE_PLUGIN_ROOT}/scripts/pca-digest.mjs <csv> task "<task title>"` - one task's subtasks, needs, task objects, pain points
   - `node ${CLAUDE_PLUGIN_ROOT}/scripts/pca-digest.mjs <csv> types <Type> [n]` - most frequent titles of one type
   - `node ${CLAUDE_PLUGIN_ROOT}/scripts/pca-digest.mjs <csv> grep "<regex>" [n]` - how often a concept occurs

   The export is PCA's node list: one row per node, `RelatedId` points to the parent.

4. Write the brief (templates below). Use PCA's syntheses as they are - don't re-cluster what PCA already condensed. Only without syntheses, derive themes from the CSV's pain points and goals, and say so.

5. Pick at most ~10 promotion candidates for ux.md:
   - **Gaps:** work the product doesn't support → pain point or goal
   - **Confirmations:** findings that match existing items → evidence on that item
   - **Contradictions or surprises** → open question

   **Prefer structural evidence.** A finding that can point to nodes or counts ("17 of 32 core tasks unsupported") survives revisions; a finding that rests only on a cluster or narrative may not.

6. Show the candidates, apply what the user picks. Promoted items are **implicit**, with evidence `PCA <ID> brief, <section>` - add `(synthesis)` when the evidence rests on a synthesized section, so it is rechecked first on every revision. Link the brief from the item: `- work context: ux-research/UP-10/brief.md` for a profile, `- design brief: ux-research/TK-3/brief.md` for a task, `- object brief: ux-research/TO-7/brief.md` for a task object. List the promoted numbers at the end of the brief.

7. Update the Research Log entry: what was imported, brief written, how many promoted. When the inventory has its own repository, share the brief and the ux.md changes (see "Sharing changes with the team" in the ux-inventory skill).

### Profile brief template

```markdown
# <UP-ID> <name> - profile brief

Source: PCA persona analysis of "<handoff text>"
PCA: <project>/node/<root ID> · revision <rev or n/a> · fetched <date>
All content is generated by PCA - hypotheses until validated with real users.

## Profile (synthesized)
<factsheet: environment, quote, related roles; day in the life and empathy map condensed to a few bullets each>

## Key issues (synthesized)
<PCA's key problem areas>

## Key opportunities (synthesized)
<PCA's key desired outcomes / opportunity areas>

## Responsibilities and core tasks (structural)
<responsibilities with their tasks - no subtasks>

## Coverage by this product (structural)
| Core task | Supported by (ux.md) | Coverage |
<supported / partly / not, per core task; one-line summary below>

## Promotion candidates
```

Add a section on how often concepts that matter for this profile occur in PCA's output, when the user cares about specific concepts (e.g. use errors for regulated industries).

### Task brief template

Written as input for design and code generation - flat, scannable lists:

```markdown
# <ID> <task name> - design brief

Source: PCA task factsheet + node list · profile: <UP-ID> (link its profile brief)
PCA: <project>/node/<task node ID> · revision <rev or n/a> · fetched <date>
Details: <profile project>/node/<leaf ID> (the profile analysis's leaf this task analysis details; omit when there is none)
Performer: <project>/stakeholder/<name> · task objects: <project>/taskobject/<name>, ...
All content is generated by PCA - hypotheses until validated with real users.

## Situation (structural)
- Purpose: <purpose>
- Starts when: <situation> (pre-condition: <pre-condition>)
- Done when: <post-condition>
- Relevance: <core / ...>

## Stakeholders (structural)
| Involvement | Who | How |
|---|---|---|
<performs, authorizes, affected, interested, contributes, receives results - from the factsheet>

## Goals (structural)
- task: <task-related goals>
- business: <business-related goals>

## Structure (structural)
1. <subtask> - <one line>

## Decisions (structural)
- <decision> - <one line>

## Task objects and their aspect here (structural)
- **<object>** - aspect: <the factsheet's situational focus> → object brief: <link, if any>

## Resources (structural)
- <resource> - <one line>

## Pain points (structural)
- <pain point> - <who experiences it>

## User needs
→ requirements set: <link> (needs, requirements and stories from the node list)

## Relevant ux.md items
<pain points, UX objectives, constraints from ux.md that apply to this task>

## Promotion candidates
```

Decisions name the choices a UI has to support - read them first when designing a screen for the task.

A work task from a profile brief can get a task brief without a new analysis: paste its factsheet, and fetch the profile's node list again from its PCA reference for the requirements set (`task` and `reqset` modes of the digest script).

### Object brief template

For designing data models, APIs, forms and lists - one object across all tasks that use it:

```markdown
# <ID> <object> - object brief

Source: PCA task object factsheet · used in <n> tasks / subtasks
PCA: <project>/taskobject/<name> (one line per task analysis that describes it) · revision <rev or n/a> · fetched <date>
All content is generated by PCA - hypotheses until validated with real users.

## Definition
<what the object is, in users' language>

## States (structural)
- Lifecycle: <states in a sensible order; note duplicates or unclear order in PCA's list>
- Error states: <undocumented, misidentified, ...>

## Attributes (structural)
<accumulated across all usages - not traced to tasks>
- <attribute>
Mark attributes that are really other objects (documents, reports, lists of X): they are relationships, not fields.

## Aspects by task (structural)
| Task / subtask | Aspect | Description |
|---|---|---|
<the factsheet's situational aspects, within tasks and within subtasks>

## Relationships (structural)
- <object> <verb> <other object>, e.g. "Compliance gaps are identified through regulatory standards"

## Direct users (structural)
- <stakeholder> - in <tasks>

## Coverage in this product (structural)
| State or attribute | Data model | UI | Gap |
<compare the whole attribute and state lists with the code (schema, models) and screens; don't infer per-task use>

## Promotion candidates
```

**Error states and use errors:** each error state is a failure of the task that produces the object (an *unidentified* gap was missed while identifying gaps). They are the starting point for the `## Use errors` section of that task's requirements set - propose a use error per error state, linked to the subtask that produces the state, for the user to keep or drop.

## Revisions and propagation

When PCA has a newer graph revision for a brief's reference (a researcher trimmed or corrected the analysis), on the user's request or during `/ux:update`:
1. Fetch the new projections for the reference
2. **Structural sections and requirements sets:** diff by PCA node ID - update changed items, add new ones, mark items whose nodes were removed as `drop - removed in PCA revision <rev>`. Keep existing curation marks
3. **Synthesized sections:** replace them as a whole
4. **Recheck promoted ux.md items** that cite this brief, `(synthesis)` evidence first: drop or reword evidence that no longer holds, propose removing items left without evidence
5. Update the reference line and the Research Log; report what changed

## Requirements sets (`/ux:research requirements <task>`)

Flat lists of user needs, user requirements and user stories for one task - the working material for classic requirements engineering. Briefs are for reading; sets are for curating, tracing and exporting.

**Where:** `<brief folder>/requirements/<task-slug>.md`, e.g. `ux-research/UP-10/requirements/analyzing-test-data.md`. One set per task - a profile-wide set (thousands of items) isn't workable.

**Create** from a PCA node list that holds the task (fetched from the reference; not kept afterwards):
`node ${CLAUDE_PLUGIN_ROOT}/scripts/pca-digest.mjs <csv> reqset "<task title>" > <set file>`
The script writes the PCA reference into the set's header; add the revision if known.

**Format** (written by the script - keep it, the export depends on it):

```markdown
## 3. Categorize Findings

- **12 Identify Key Metrics** · keep
  - UN-12: The usability engineer needs to ...
  - UR-12: With the system, the user shall be able to ...
  - US-12: As a usability engineer, I want to ...
  - pca: <PCA node IDs of the three>
```

- Grouped by subtask (`## Task: ...` for items on the task itself)
- One number per item; UN-n, UR-n and US-n with the same number belong together (PCA pairs them by subtask and title)
- IDs are local to the set; refer to them from elsewhere as `<set file>#UR-12`
- PCA node IDs keep the trace back to PCA's analysis
- Use errors get their own section, `## Use errors`, when they become available:
  ```markdown
  - **UE-1 <use error>** · keep
    - in: <subtask>
    - effect: <harm or consequence>
    - mitigated by: UR-12
  ```

**Curate** with the user: mark items `keep` or `drop - <reason>` (duplicates, out of scope, too generic). These are curation marks only - no review workflow statuses (draft, approved, implemented). Never renumber; dropped items stay in the file.

**Export** kept items for RE tools (Polarion, Jira, Excel):
`node ${CLAUDE_PLUGIN_ROOT}/scripts/pca-digest.mjs <set file> reqcsv > <file>.csv`
One row per need, requirement and story, with set, group, ID, type, title, text, linked IDs and PCA ID.

**Link** the set from the task in ux.md or from its brief: `- requirements: ux-research/UP-10/requirements/analyzing-test-data.md`. Gaps found while curating (needs nobody can meet with this product) can be promoted as pain points or open questions; the items themselves never go into ux.md.

## Outcome guidance (`/ux:research outcomes <task>`)

Desired outcomes say what is valuable and in which direction - more, less, avoid. Turned into guidance, they tell a designer what *good* means for a task and where the design opportunity is. PCA delivers the outcomes as plain lists; the skill curates them - deduplicating, clustering and explaining - while every statement stays grounded in PCA's nodes.

**Get the outcomes and their sources** from a PCA node list that holds the task:
`node ${CLAUDE_PLUGIN_ROOT}/scripts/pca-digest.mjs <csv> outcomes "<task title>" [<PCA host>]`
One row per outcome: context (task or subtask), the source it belongs to (goal, decision or pain point), a link to the source's task context in PCA, and the outcome statement. Pass the PCA host the readers use (ask the user if unknown) - never share links to `localhost`.

**Write the guidance:**

```markdown
# What good looks like: designing for <task>

*<profile> · Claude synthesis of <n> PCA desired outcomes, not reviewed · links open the source in PCA*
PCA: <project>/node/<task node ID> · revision <rev or n/a> · fetched <date>

<one or two sentences: what a design achieves when it supports this task well>

**1. <value dimension>** · <direction, e.g. ↑ relevance, ↓ outdated rules>
A good design <what it does for this dimension>. *Opportunity:* <where today's way of working leaves value on the table>.
See **goals:** [<title>](<link>) · **decisions:** [<title>](<link>), ... · **pain points:** [<title>](<link>), ... +<n>

**2. ...**

### Where the opportunity is largest
1. <dimension> - <why: closest to the task's purpose, least supported, specific to this context>

### How to judge a design for this task
- <review question derived from the dimensions>

### Missing from the outcomes
<value dimensions the outcomes don't cover but ux.md suggests matter, e.g. use errors for regulated profiles - point them out, don't invent outcomes>
```

Rules:
- **Value dimensions, not themes** - name what is valued and its direction; describe what a good design does, not which feature to build
- **Opportunity from the source kind** - an outcome from a pain point describes an unmet state; from a decision, what makes the decision good; from a goal, what success is
- **Every outcome used exactly once**, merged where outcomes duplicate each other; usually 5-8 dimensions
- **No new entities** - interpret and group PCA's outcomes, never add outcomes PCA doesn't have
- **Cite sources, not derivations** - "See goals / decisions / pain points" with named links to the closest task context in PCA (the task or subtask factsheet section); shorten long lists with "+n"
- **Provenance** - mark the guidance as *Claude synthesis of PCA nodes, not reviewed*; the narratives are interpretation and the part a researcher should check

**Where it goes:** show it in the conversation, or save it next to the task's other research as `<brief folder>/guidance/<task-slug>-outcomes.md` and link it from the task brief: `- outcome guidance: <path>`.

## Using briefs when designing or building

Before designing a UI, writing scenarios or UX prompts, or coding a function for a task or profile that has a brief: read the brief, follow its structure, needs and task objects, respect the linked ux.md pain points and UX objectives, and say which brief you used - with the source labels [project], [PCA] and [derived] from the ux-inventory skill. If a task has no brief, say so and offer task research first.

## Notes

- PCA results are hypotheses from a language model; keep them implicit until validated with real users, and say so in the report
- Never send ux.md content anywhere yourself; the user pastes the handoff into PCA
- Future: when PCA has a token-authenticated API, this skill can start the analysis and fetch results directly
