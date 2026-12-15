# Setting it up with git, step by step

Three setups, each on its own - pick the one you need:

1. [Install it and try the sample](#1-install-and-try-the-sample) - every trainee or team member
2. [ux.md in the product repository](#2-uxmd-in-the-product-repository) - the default for a team, no setup
3. [The inventory in a repository of its own](#3-the-inventory-in-a-repository-of-its-own) - when several repositories share one inventory, or the inventory needs its own history and access

The commands are plain git and work in PowerShell, Terminal and Git Bash alike.

## What is never committed

Some of the skill's state is personal and stays on each person's machine, under `~/.claude/` (on Windows `C:\Users\<you>\.claude\`):

| What | Where |
|---|---|
| the focus of each branch, open questions about it | `~/.claude/projects/<project>/ux-focus.json`, `ux-obligations.json` |
| your role (note taker, advisor, coach), research on or off, the glossary terms you know | `~/.claude/ux-engagement.json` |
| what the skill added to each session | `~/.claude/projects/<project>/ux-context-log.jsonl` |

Nothing of it goes into a repository, and there is nothing to add to `.gitignore` for it. What a team shares is ux.md, `ux-research/` and, optionally, `.claude/ux.json`.

---

## 1. Install and try the sample

For each trainee or team member. Needs [Claude Code](https://claude.com/claude-code), [git](https://git-scm.com) and [Node.js](https://nodejs.org) 18 or later.

**1.1 Check the tools.**

```
git --version
node --version
```

Both print a version. If `node` is missing, install Node.js and open a new terminal.

**1.2 Install the plugin.** In a terminal:

```
claude plugin marketplace add procontext-ai/ux-skill
claude plugin install ux@procontext
```

Or inside a Claude Code session: `/plugin marketplace add procontext-ai/ux-skill`, then `/plugin install ux@procontext`. Start a new session afterwards.

**1.3 Get the sample.** Clone the plugin repository once, then copy the sample to a folder of its own - the sample must be its own git repository:

```
git clone https://github.com/procontext-ai/ux-skill.git
```

Copy the folder `ux-skill/examples/clinic-booking` somewhere else, for example next to the clone, and in the copy:

```
git init -b main
git add -A
git commit -m "Clinic booking"
git checkout -b move-appointment
```

**1.4 Open Claude Code in that folder** and follow the walkthrough in its `README.md`, starting with `/ux:dashboard`.

---

## 2. ux.md in the product repository

The default: ux.md and `ux-research/` sit at the root of the product repository, next to the code. No settings, no extra repository. Changes to ux.md travel with the code: on branches, through pull requests, reviewed like everything else.

**2.1 Start on a branch.**

```
git checkout -b ux-inventory
```

**2.2 Create the inventory.** Open Claude Code in the repository and run `/ux:start`. It scans docs and code and writes `ux.md`, with an overview of the product at the top.

**2.3 Review it** like a document from a colleague: correct names, remove what is wrong, add what you know. Items marked *implicit* are inferences - check those first. Everything in it is written to be read by the whole team.

**2.4 Commit and open a pull request.**

```
git add ux.md
git commit -m "Add the UX inventory"
git push -u origin ux-inventory
```

Then open a pull request on GitHub. After the merge, everyone who has the plugin gets the inventory in their sessions.

**2.5 From then on**, ux.md changes on the branches where the work happens. The skill offers additions as it notices them; they are committed with the branch, like code. `/ux:update` rescans when docs or code have changed a lot.

---

## 3. The inventory in a repository of its own

When one inventory serves several product repositories, when people who don't work on the code maintain it, or when it should have its own history. The product repository then only says where the inventory is; each person has a clone of it in a folder the product repository ignores. Confirmed changes are shared at once, so the whole team works on the same facts.

### Set it up (once, by one person)

**3.1 Create an empty repository** on GitHub, named after the product with `-ux`, for example `acme-shop-ux`. Everyone who should maintain the inventory needs write access to it.

**3.2 Point the product repository to it.** On a branch of the product repository, create `.claude/ux.json`:

```json
{
  "repo": "https://github.com/<owner>/acme-shop-ux.git",
  "path": "ux",
  "share": "auto"
}
```

`path` is the folder the inventory is cloned into. `"share": "auto"` shares each confirmed change right away; `"ask"` asks first.

**3.3 Ignore that folder** in the product repository, so the clone never ends up in it. Add this line to `.gitignore`:

```
/ux/
```

**3.4 Commit and merge both files.**

```
git checkout -b ux-inventory-repo
git add .claude/ux.json .gitignore
git commit -m "Point to the UX inventory repository"
git push -u origin ux-inventory-repo
```

Open a pull request and merge it.

**3.5 Fill the inventory.** Start a Claude Code session in the product repository. The skill offers to clone the inventory repository into `ux/`; accept. Then run `/ux:start`. The first confirmed change is committed and pushed to the inventory repository.

### Join it (every other team member)

**3.6** Pull the product repository's main branch, start a Claude Code session in it, and accept the offer to clone the inventory. That's all: every session start takes the team's latest changes, and your confirmed changes are shared.

### Move an existing ux.md into its own repository

When a team started with [setup 2](#2-uxmd-in-the-product-repository) and wants to move:

1. Do 3.1 to 3.3, on a branch of the product repository
2. In the product repository, clone the new repository into the ignored folder:

   ```
   git clone https://github.com/<owner>/acme-shop-ux.git ux
   ```

3. Move `ux.md` and the folder `ux-research` into `ux/`, with your file manager or in a terminal (`mv ux.md ux-research ux/`; in PowerShell `Move-Item ux.md, ux-research ux/`)
4. Commit and push the inventory in its new repository:

   ```
   cd ux
   git add -A
   git commit -m "Move the UX inventory here"
   git push
   cd ..
   ```

5. Commit the removal in the product repository - `ux/` is ignored, so git sees only that ux.md is gone - on the same branch as 3.4, before the pull request:

   ```
   git add -A
   git commit -m "Move the UX inventory to its own repository"
   ```

6. Push the branch and open the pull request as in 3.4. Teammates join as in 3.6 once it is merged

### Good to know

- **Shared means pushed to the inventory repository's main branch.** If that branch is protected so that only pull requests can change it, automatic sharing fails; use `"share": "ask"` and share through pull requests, or allow the team to push
- **Two people added an item at the same time**: the skill renumbers yours and shares again. **Two people changed the same item**: it shows both versions and you decide; nothing is lost
- **Evidence still points into the product repository**: `path:line` in ux.md means a file of the product, not of the inventory repository

---

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| The session start shows nothing about UX | No ux.md in this folder, or the plugin isn't installed or enabled: `/plugin` in a session shows it. After installing, start a new session |
| Hooks fail, "node is not recognized" | Node.js is missing or not on the PATH; install it and restart the terminal and Claude Code |
| On Windows, `claude plugin marketplace add`, a clone or a push fails with "SSL peer certificate or SSH remote key was not OK" or "Could not read from remote repository" | Git doesn't use the Windows certificate store: `git config --global http.sslBackend schannel`, then try again (the skill's own sync already does this) |
| The clone of the inventory is offered in every session | The clone failed - usually missing access to the inventory repository; check it on GitHub, then accept the offer again |
| ux.md shows up as a change in the product repository although it has its own repository | `/ux/` is missing from `.gitignore` (step 3.3) |
| The plugin is outdated | `claude plugin marketplace update procontext`, then a new session |
