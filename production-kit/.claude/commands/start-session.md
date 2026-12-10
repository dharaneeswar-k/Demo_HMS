---
description: Start a work session — read the rules, memory and knowledge, then plan the task
argument-hint: <task id or short task, e.g. "T-07 login">
---
Start a work session for: **$ARGUMENTS**

Follow `docs/ai/17-AI-SESSION-PROTOCOL.md` §1 exactly:
1. Read `AGENTS.md`, `docs/ai/00-READ-FIRST.md` and the files it lists.
2. Read `docs/memory/PROJECT_MEMORY.md` and `docs/memory/DECISIONS.md`.
3. Find this task in `docs/ai/03-ROADMAP.md`. Check its "Needs first" tasks are done (memory says so). If not, stop and tell me.
4. Check the module spec in `docs/modules/` is Approved. If not, say so and offer `/new-module-spec`.
5. Read the module's knowledge file (`docs/knowledge/K…`) and any `docs/knowledge/source/` spec for it.
6. Look at the prototype screens for this task (routes and files in K02).
7. Check `docs/knowledge/K20-OPEN-QUESTIONS-AND-GAPS.md` for questions or conflicts touching this task.

Then reply with:
- **Task** and phase, and whether it is ready to start.
- **Plan**: files, tables/migrations, endpoints, screens, settings.
- **Rules that apply** (numbered, with the K file section).
- **Tests** that will prove it.
- **Questions** I must answer first (only real ones).

Do not write code until I say "go".
