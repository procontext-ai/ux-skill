# ux.md for Claude Code

[ux.md](https://ux.md) · by ProContext Inc.

AI writes code fast, but it doesn't know who the code is for. This plugin gives Claude Code the context of use of your product - user profiles, tasks, task objects, journeys, goals, pain points, constraints - kept in a `ux.md` next to the code, and brings the right part of it into every session:

- **Focus per branch** - which profiles and tasks a branch serves. Set it, or let the skill infer it from the branch name and changed files
- **Your own sections stay yours** - a ux.md you already write, say the way a training teaches it, is adopted, never overwritten. Every section the skill doesn't know is the team's: it reads them and brings their entries in, and never changes them
- **Global and selected context** - every session gets the overview of the product and what holds for all of it (UX objectives, constraints); then the branch's focus and the items closest to the work, and with each request the items it points to. The rest of ux.md stays a short index
- **Branch scope monitor** - after each commit: what the work touches beyond its focus, which users it reaches, and new screens ux.md doesn't know yet
- **Coverage** - which tasks of each profile the product supports in code, and which of the branch's tasks have no code yet
- **Open about its footprint** - every session states what the skill added, for the whole product and for the branch, in tokens; the dashboard shows it over time, against a budget you set and against importing all of ux.md
- **A partner, in the role you choose** - UX Advisor (default) or UX Note Taker, or none for a session. It listens while you develop a concept, shows what it noted, and speaks up before something is built: who this is for, what matters for the design, and how your users shaped the result. What it says stands in a frame of its own

- **Research in [Product Context Analyzer](https://context-analyzer.com)** - when a task has no research yet, the skill writes the research statement, tells you where to enter it in PCA and what to bring back, and turns PCA's results into design briefs. On by default; `/ux:research off` switches it off for you, `"pca": false` in `.claude/ux.json` for a team. Everything else works from ux.md alone
- **The vocabulary of the profession** - the skill speaks the terms of ProContext's glossary of human-centered design, aligned with CPUX-F, the foundation level of the UXQB certification, and explains them when you ask

## Install

Requirements: [Claude Code](https://claude.com/claude-code), git, and [Node.js](https://nodejs.org) 18 or later on the PATH (the hooks are small Node scripts).

In a terminal:

```
claude plugin marketplace add procontext-ai/ux-skill
claude plugin install ux@procontext
```

Or inside a Claude Code session: `/plugin marketplace add procontext-ai/ux-skill`, then `/plugin install ux@procontext`. Start a new session afterwards. Step by step, including the team setups: [Setting it up with git](docs/git-setup.md).

## Quickstart

**Try it on the sample** - [examples/clinic-booking](examples/clinic-booking) is a small booking app with a filled-in ux.md and a step-by-step walkthrough of focus, scope, gaps, coverage and roles. About 15 minutes.

**Use it on your product**

1. Open Claude Code in your repository and run `/ux:start`. It scans docs and code and drafts ux.md, marking what it inferred. Read it, correct it, commit it - it is a team document
2. On a feature branch, run `/ux:dashboard`: the focus it proposes, the scope, coverage, and the next step
3. Ask for something your users will notice. The skill introduces itself, asks for its role, and then who the work is for and what they want to do. Your answers are kept for the branch. Then work as usual
4. After a while, `/ux:update` rescans what changed

| Command | What it does |
|---|---|
| `/ux:start` | Creates ux.md from a first scan of docs and code |
| `/ux:update` | Rescans and proposes new, changed and obsolete items |
| `/ux:dashboard` | Focus, scope and coverage of the branch, the inventory's state, the next step |
| `/ux:focus` | Shows or sets the focus; `scope`, `extend`, `mode`, `obligations` |
| `/ux:research` | Prepares research in Product Context Analyzer and digests what you bring back; `on` / `off` |

## Learn more

- [Setting it up with git](docs/git-setup.md) - step by step: publish, install, ux.md in the product repository or in one of its own
- [ux.md format](ux/FORMAT.md) - sections, items, links, settings
- [Plugin README](ux/README.md) - roles, hooks, sources, research briefs
- [Glossary of human-centered design](ux/knowledge/glossary.md) - the terms the skill uses

## Privacy

Everything stays in your repository and your Claude folder. The hooks run locally and send nothing anywhere, except git pull and push of a shared inventory repository if you configure one; ux.md reaches the model only as part of your Claude Code session. Conversations are never quoted into ux.md, only paraphrased about users.

## License

The code is under the [MIT license](LICENSE). The [glossary](ux/knowledge/glossary.md) is © ProContext Inc. under CC BY 4.0.
