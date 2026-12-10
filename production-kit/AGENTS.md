# AGENTS.md — rules for every AI agent working on Nallam HMS

You are working on **Nallam HMS**, the production Hospital Management System for Nallam Hospital. Real patients, real money and real medicine stock depend on this code. Read this file completely before you do anything.

## 1. Before you change anything

1. Read [docs/ai/00-READ-FIRST.md](docs/ai/00-READ-FIRST.md) and every file it lists, in its order. Do this at the start of **every** session, even for a one-line change.
2. Read [docs/memory/PROJECT_MEMORY.md](docs/memory/PROJECT_MEMORY.md): it says what is built, what is in progress and what the last session left unfinished.
3. Read the spec for the module you are touching (`docs/modules/`), its knowledge file (`docs/knowledge/K…`, index in [docs/knowledge/README.md](docs/knowledge/README.md)), and the prototype screen it copies (`reference/prototype/`).
4. Check [K20-OPEN-QUESTIONS-AND-GAPS.md](docs/knowledge/K20-OPEN-QUESTIONS-AND-GAPS.md) for open questions and conflicts that touch your task.
5. If the task is unclear, or the docs and the task disagree, **stop and ask the human**. Do not guess on money, stock, permissions or patient data.

## 2. Rules you must never break

| # | Rule |
|---|---|
| 1 | **Follow the docs in `docs/ai/` exactly.** They are the project's law. If you believe a rule is wrong, say so and ask; never quietly work around it. |
| 2 | **Modules never call each other.** A module may only use `platform` and `common` (the "common boxes"). See [04-ARCHITECTURE.md](docs/ai/04-ARCHITECTURE.md). The build enforces this. |
| 3 | **Money, stock and payments change in one transaction.** A sale writes the bill, its lines, the payment and the stock movement together, or none of them. |
| 4 | **Stock only changes through `stock_movements`.** Never update a balance directly. |
| 5 | **Every endpoint checks a permission on the server.** Hiding a button is not security. |
| 6 | **The UI copies the prototype.** Same screens, same flow, same design tokens ([11-UI-DESIGN-RULES.md](docs/ai/11-UI-DESIGN-RULES.md)). Do not invent new layouts, colours, gradients or decoration. |
| 7 | **No secrets in code or git.** Configuration comes from environment variables ([12-CONFIG-ENV-ASSETS.md](docs/ai/12-CONFIG-ENV-ASSETS.md)). |
| 8 | **Never log patient data, passwords, tokens or card/UPI numbers** ([09-LOGGING-AND-DEBUGGING.md](docs/ai/09-LOGGING-AND-DEBUGGING.md)). |
| 9 | **Database changes only through a new Flyway migration.** Never edit a migration that has been merged. |
| 10 | **No unwanted comments.** Comment *why*, never *what*. No commented-out code, no TODO without a tracker task id. |
| 11 | **Tests and CI must pass** before you call work done ([13-TESTING-AND-QUALITY.md](docs/ai/13-TESTING-AND-QUALITY.md)). |
| 12 | **Update the memory** at the end of every session ([docs/memory/](docs/memory/)). The next agent knows only what you write down. |

## 3. Where truth comes from (highest first)

1. The human's instruction in the current session.
2. `docs/ai/*` and `docs/modules/*` in this repo (the agreed, final requirements and rules).
3. `docs/memory/DECISIONS.md` (decisions already taken).
4. `docs/knowledge/` (everything known about the hospital and the demo: K01–K20 and `source/` specs; tags say if a rule is from the client [CLIENT] or a demo shortcut [SHORTCUT]).
5. `docs/design/ER_DIAGRAM.md` (database design).
6. `reference/prototype/` (the demo: **UI and workflow reference only**, about 70% complete, not the source of truth for business rules when a spec says otherwise).
7. Your own general knowledge (last, and only where nothing above covers it).

## 4. How to finish a session

Follow [17-AI-SESSION-PROTOCOL.md](docs/ai/17-AI-SESSION-PROTOCOL.md) and the checklist at the end of [00-READ-FIRST.md](docs/ai/00-READ-FIRST.md): run tests, update `PROJECT_MEMORY.md`, add a `CHANGELOG.md` line, record any decision in `DECISIONS.md`, and tell the human what is done, what is not, and what you could not verify.
