# 00 — Read first

This repository carries its own brain. `docs/ai/` is the **rulebook** (how to build). `docs/knowledge/` is the **knowledge base** (what to build: every screen, rule, number and formula of the hospital). `docs/memory/` is the **project memory** (what has been built and decided). Every AI agent and every developer reads them before changing anything.

The rules are not suggestions. Follow them exactly. If one seems wrong, stop and raise it with the human; never work around it.

## 1. Reading order (every session, every agent, even for a one-line change)

### Step A — the rulebook (`docs/ai/`)
| # | File | What you learn |
|---|---|---|
| 1 | [01-PROJECT-CONTEXT.md](01-PROJECT-CONTEXT.md) | The client, the hospital, the 14 modules, the roles, the rules the client asked for |
| 2 | [02-GLOSSARY.md](02-GLOSSARY.md) | Hospital and project words, and their names in code |
| 3 | [03-ROADMAP.md](03-ROADMAP.md) | Build order, phase by phase, and what "done" means |
| 4 | [04-ARCHITECTURE.md](04-ARCHITECTURE.md) | Modular monolith, module walls, common boxes, events |
| 5 | [05-TECH-STACK-AND-TOOLS.md](05-TECH-STACK-AND-TOOLS.md) | Versions, tools and the only commands to use |
| 6 | [06-CODING-STANDARDS.md](06-CODING-STANDARDS.md) | How code must look, comments, naming, patterns |
| 7 | [07-SECURITY-AND-LOGIN.md](07-SECURITY-AND-LOGIN.md) | Login, sessions, permissions, data protection |
| 8 | [08-API-AND-PERFORMANCE.md](08-API-AND-PERFORMANCE.md) | API design, errors, speed targets |
| 9 | [09-LOGGING-AND-DEBUGGING.md](09-LOGGING-AND-DEBUGGING.md) | Loggers, levels, trace ids, what never to log |
| 10 | [10-DATABASE.md](10-DATABASE.md) | Tables, migrations, transactions, locking |
| 11 | [11-UI-DESIGN-RULES.md](11-UI-DESIGN-RULES.md) | Copy the prototype's look and flow exactly |
| 12 | [12-CONFIG-ENV-ASSETS.md](12-CONFIG-ENV-ASSETS.md) | Environment variables, secrets, files, static assets |
| 13 | [13-TESTING-AND-QUALITY.md](13-TESTING-AND-QUALITY.md) | Tests, CI, definition of done |
| 14 | [14-GIT-AND-RELEASE.md](14-GIT-AND-RELEASE.md) | Branches, pull requests, releases |
| 15 | [15-CHANGE-PLAYBOOK.md](15-CHANGE-PLAYBOOK.md) | How to make a change or upgrade safely |
| 16 | [16-MODULE-SPEC-TEMPLATE.md](16-MODULE-SPEC-TEMPLATE.md) | The template every module spec follows |
| 17 | [17-AI-SESSION-PROTOCOL.md](17-AI-SESSION-PROTOCOL.md) | Exactly how an AI agent runs a session, step by step |

### Step B — the memory (`docs/memory/`)
| File | What it holds |
|---|---|
| [../memory/PROJECT_MEMORY.md](../memory/PROJECT_MEMORY.md) | Current state of every module, work in progress, lessons learned, last session's handoff |
| [../memory/DECISIONS.md](../memory/DECISIONS.md) | Decisions already taken and why. Never re-decide these silently |
| [../memory/CHANGELOG.md](../memory/CHANGELOG.md) | What changed, newest first |

### Step C — the knowledge base (`docs/knowledge/`)
Always read [../knowledge/README.md](../knowledge/README.md) and the cross-module files: **K01** (hospital, people, roles), **K02** (screens), **K03** (permissions), **K17** (numbers), **K18** (statuses), **K19** (formulas), **K20** (open questions). Then the file for the module you touch:

| Module you touch | Knowledge file | Full source spec |
|---|---|---|
| Patient | K04 | `source/OP_IP_FIELD_GUIDE.md` §4 |
| OP | K05 | `source/OP_IP_FIELD_GUIDE.md` §5–7 |
| IP | K06 | `source/OP_IP_FIELD_GUIDE.md` §8–14 |
| Billing, discounts | K07 | `source/OP_IP_FIELD_GUIDE.md` §7, §12, §15 |
| Services, packages | K08 | — |
| Central Store | K09 | `source/STORE_MODULE_SPECIFICATION.md` |
| Pharmacy | K10 | `source/PHARMACY_MODULE_SPECIFICATION.md` |
| Laboratory | K11 | `source/LAB_MODULE_SPECIFICATION.md` (+ phase 2, compliance) |
| MRD | K12 | — |
| Shifts, cash | K13 | — |
| Approvals, alerts, notifications, audit | K14 | — |
| Settings, masters | K15 | — |
| Dashboards, reports | K16 | — |

### Step D — the task itself
| File | When |
|---|---|
| `../modules/<module>.md` | Always, for the module you are changing (the approved spec wins over everything except the human) |
| [../design/ER_DIAGRAM.md](../design/ER_DIAGRAM.md) | Any change that touches tables |
| [../design/DESIGN_SYSTEM.md](../design/DESIGN_SYSTEM.md) | Any screen |
| `../../reference/prototype/` | Any screen or workflow: open the matching prototype screen first (K02 gives the file) |

## 2. Start of session checklist
1. `git status` is clean; `git pull` on `main`; create or switch to the task branch ([14](14-GIT-AND-RELEASE.md)).
2. Read steps A–D above.
3. Find the task in the tracker and in `PROJECT_MEMORY.md`. Check its "needs first" tasks are done. Read the last **session handoff**.
4. Start the local stack (`docker compose up -d mysql`) and run the tests once, so you know they were green before you started.
5. Say back to the human, in two or three lines: what you will change, which files, how you will test it. **Wait for a yes** if the change touches money, stock, permissions, patient data, the database schema, a common box contract, or another module.

## 3. While working
- Small changes, inside one module where possible. One task = one branch = one pull request.
- Follow the module spec and the K file. If they do not cover something, decide with the human, write it in `DECISIONS.md`, then code it.
- Write the test first for every business rule (the K files give the examples).
- Never disable a test, a security check, the module-wall check, a linter rule or a CI step to get past it. Stop and ask.
- Never invent a hospital rule, a price, a percentage or a status. If it is not in the docs, ask.
- Keep `PROJECT_MEMORY.md` "Work in progress" current if the session may end mid-task.

## 4. End of session checklist
1. Run all checks: `./mvnw verify` in `backend/`, `npm run check` and `npm run test` in `frontend/` ([05](05-TECH-STACK-AND-TOOLS.md)). Run `npm run e2e` if a screen changed.
2. Update `docs/memory/PROJECT_MEMORY.md`: module status, finished work, half-done work, lessons learned, session handoff.
3. Add one line per change to `docs/memory/CHANGELOG.md`.
4. Add any new decision to `docs/memory/DECISIONS.md`.
5. Database changed → update `docs/design/ER_DIAGRAM.md`. API changed → regenerate the frontend client (`npm run api:generate`) and check the OpenAPI page.
6. A rule or fact in `docs/knowledge/` turned out wrong or missing → fix it in the same pull request.
7. Tell the human: what is done, what is not, what you could not test, and the next step.
