# Start here — vibe coding Nallam HMS with this kit

This kit turns an AI coding tool into a careful teammate: it already knows the hospital, every module, every rule, the build order and the coding rules. You talk; it builds, inside the rails.

## 1. Set up the new repository (once, 5 minutes)

On Windows, from inside this `production-kit` folder:

```powershell
.\setup-new-repo.ps1 -Target "D:\CODING STUFFS\nallam-hms"
```

It creates the new folder, copies the kit into it, copies the demo into `reference/prototype/` (without `.git` and without this kit), and makes the first git commit. Then create an empty GitHub repo and push:

```powershell
git -C "D:\CODING STUFFS\nallam-hms" remote add origin https://github.com/<you>/nallam-hms.git
git -C "D:\CODING STUFFS\nallam-hms" push -u origin main
```

Open the new folder in Claude Code (or Cursor / Copilot). The AI reads `CLAUDE.md` → `AGENTS.md` automatically.

## 2. The loop (every task, every day)

```
/start-session T-07 login        → AI reads everything, gives a plan + questions
  you answer, say "go"
/build-task T-07 login           → AI builds migration → rules → service → API → screen → tests
/compare-ui /login               → screen matches the demo?
/check-all                       → every check green?
/end-session                     → memory updated, committed, report; you say "push"
```

One task at a time, in the order of `docs/ai/03-ROADMAP.md`. Small tasks give the best results.

## 3. Slash commands in this kit (`.claude/commands/`)

| Command | What it does |
|---|---|
| `/start-session <task>` | Reads rules, memory, knowledge, prototype; checks the task is ready; gives a plan and questions; waits for "go" |
| `/build-task <task>` | Builds the task end to end with tests, inside the architecture |
| `/new-module-spec <module>` | Writes `docs/modules/<NN>-<module>.md` (Draft) from the K files and the demo — do this before a module's first task |
| `/new-migration <module> <what>` | Adds a correct Flyway migration |
| `/compare-ui <route>` | Screenshots demo vs new screen, lists every difference |
| `/check-all` | Runs every test and quality check, reviews the diff for rule breaks |
| `/fix-bug <what>` | Failing test first, smallest fix |
| `/change-request <what the client asked>` | Classifies the change, impact list, decision draft — no code until you say yes |
| `/end-session` | Updates memory, commits, gives the report, asks to push |

Using Cursor, Copilot or another tool without these commands? Paste the text of the command file (everything under the `---` header) and replace `$ARGUMENTS` with your task.

## 4. First week, step by step

| Day | Say this |
|---|---|
| 1 | `/new-module-spec platform` → answer its questions → mark Approved |
| 1 | `/start-session Phase 1 project setup` → `go` → `/check-all` → `/end-session` |
| 2 | `/start-session Phase 1 login` (D) · `/start-session Phase 1 roles and permissions` (S) |
| 3 | Settings, number generator, business date, notifications |
| 4 | Common screen parts, users screen, sidebar by role |
| 5 | Audit log, workstation lock → run the Phase 1 acceptance flow in `03-ROADMAP.md` |

## 5. Tips that make vibe coding work here

- **Ask for the plan first, code second.** `/start-session` stops before coding on purpose.
- **Answer questions, don't let it guess.** Anything in K20 is open: the AI must ask you.
- **Keep tasks small** — one roadmap row (or less) per session.
- **Always end with `/end-session`.** The next session (or your friend's AI) only knows what is in `docs/memory/`.
- **Two developers, two AIs:** each works on their own branch and their own modules (owners in the roadmap). `common/` and `platform/` changes are agreed together first.
- **When the AI drifts** (new colours, calling another module, skipping tests), say: "Re-read AGENTS.md rule N and fix it."
- **Client changed their mind?** `/change-request …` — never edit rules by hand without a decision line.

## 6. Where everything is

| Need | File |
|---|---|
| The rules (law) | `AGENTS.md`, `docs/ai/00–17` |
| What the hospital needs | `docs/knowledge/README.md` → K01–K20 |
| Original demo specs | `docs/knowledge/source/` |
| Build order | `docs/ai/03-ROADMAP.md`, `docs/design/DEVELOPMENT_ROADMAP.pdf` |
| Database | `docs/design/ER_DIAGRAM.md` |
| What's done / decided | `docs/memory/` |
| Look and feel | `reference/prototype/` + `docs/ai/11-UI-DESIGN-RULES.md` |
