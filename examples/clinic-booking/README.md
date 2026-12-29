# Sample project: clinic booking

A tiny booking app for a physiotherapy clinic - patients book and cancel treatments online, the front desk runs the day's schedule - with its `ux.md` already filled in - including a section the clinic team wrote in its own words, "Clinic world", the way you'd write ux.md without the skill. Use it to try the ux plugin without a project of your own.

## Try it

1. Copy this folder somewhere outside the plugin repository and make it a git repository:

   ```
   git init -b main
   git add -A
   git commit -m "Clinic booking"
   ```

2. Start a branch for a change users will notice, and open Claude Code in the folder:

   ```
   git checkout -b move-appointment
   ```

3. Ask for the dashboard: `/ux:dashboard`. The skill proposes a focus from the branch name - **TK-6 Move an appointment** - and shows coverage: TK-6 has no code evidence yet, it is known only from the front desk notes.

4. Ask Claude to build it: *"Let patients move a booked appointment to another free time."* The skill introduces itself and asks for its role, then who the work is for (**Patient**) and what they want to do (**Move an appointment**). `/ux:focus UP-1 TK-6` sets the same without the questions. Notice what it works with without being asked: the pain point PP-1, the task objects TO-1 Appointment and TO-2 Slot, the team's entry **treatment-series** (moving one treatment must keep the rest of the series), and that TK-6 has no code yet. The team's other entries, which name no task, are there in every session as context for the whole product. Ask *"what did you use from ux.md?"* to see it named.

5. Look at the team's section: the skill reads "Clinic world" but never edits it. Ask *"add to ux.md that a series can be moved as a whole"* - the skill adds its own item, a pain point or task, and leaves the team's entry as it is unless you ask to change that entry.

6. Commit. The skill notices the new file that no ux.md item cites yet and offers to add it as evidence for TK-6.

7. Touch something outside the focus - for example change `src/routes/schedule.js` so the front desk sees moved appointments - and commit again. The skill names what entered the branch scope (TK-4, TK-5), and that the work now reaches a profile the focus doesn't cover: UP-3 Therapist, through TK-4. UP-2 Front desk staff is not named as beyond the focus: they also move appointments (TK-6). `/ux:focus scope` lists it all.

8. Add a new screen, for example `src/routes/waiting-list.js`, and commit. The skill points out a gap: something users will see that ux.md doesn't know yet.

9. Ask for the dashboard again: `/ux:dashboard` now shows the scope and the coverage of the branch's tasks.

10. Try the roles in a new session, or with `/ux:focus mode note-taker` and `/ux:focus mode advisor`, and see how the same moments are handled differently: the note taker records them for the PR, the advisor asks and says what matters for the design.

The focus of each branch and its open questions are kept outside the repository, under `~/.claude/projects/`; your role choice is in `~/.claude/ux-engagement.json`. Nothing of it is committed.
