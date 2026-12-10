# Project memory

The living notebook of the project, written by the AI agents and developers for the next agent. **Read it at the start of every session; update it at the end.** Keep it short and current: replace stale lines instead of piling up history (history goes in `CHANGELOG.md`).

_Last updated: 2026-12-06 by Claude (kit created; no production code yet)._

## Where we are

- **Current phase:** Phase 1 — Foundation (not started).
- **Next task:** Project setup (Both): create `backend/`, `frontend/`, `docker-compose.yml`, CI workflow, `.env.example` checks, Spotless/ESLint, Modulith test. See `docs/ai/03-ROADMAP.md`.
- **Blocked by:** nothing. Open client questions are in `DECISIONS.md` (Q-1 … Q-9).

## Module status

| Phase | Module | Spec (`docs/modules/`) | Backend | Frontend | Tests | Notes |
|---|---|---|---|---|---|---|
| 1 | Platform | — | not started | not started | — | |
| 2 | Patient | — | not started | not started | — | |
| 3 | Masters | — | not started | not started | — | |
| 4 | Common boxes | — | not started | not started | — | Contracts freeze after this phase |
| 5 | Store | — | not started | not started | — | Prototype spec: `STORE_MODULE_SPECIFICATION.md` |
| 5 | Billing | — | not started | not started | — | Prototype: `OP_IP_FIELD_GUIDE.md` |
| 6 | Pharmacy | — | not started | not started | — | Prototype spec: `PHARMACY_MODULE_SPECIFICATION.md` |
| 6 | OP | — | not started | not started | — | |
| 7 | Lab | — | not started | not started | — | Prototype specs: `LAB_*` |
| 7 | Services | — | not started | not started | — | |
| 8 | IP | — | not started | not started | — | |
| 9 | Packages | — | not started | not started | — | |
| 9 | MRD | — | not started | not started | — | |
| 10 | Reports | — | not started | not started | — | |

Status words: not started · spec draft · spec approved · in dev · dev completed · in QA · completed · deployed.

## Work in progress (half-done things the next agent must know)

_None._

## Open conflicts from the demo (must be decided before the phase that needs them)

- **C-1 (Phase 3):** two service price lists in the demo (`hospital-services.json`: ECG ₹250, injection ₹50, dressing ₹100; `service-tariff.json`: ECG ₹300, injection ₹100, dressing ₹200). Production has one service master — ask the client which prices are right.
- **C-2 (Phase 4–5):** two billing flows in the demo (`/hbill` and `/billing/...`). Production has one bills box; pick one screen flow with the client.
- Others (three cash processes, duplicate seed user ids, …): see [K20 §3](../knowledge/K20-OPEN-QUESTIONS-AND-GAPS.md).

## Contract changes to common boxes

_None yet. After Phase 4, list every addition here (date, box, what was added, which modules use it)._

## Environment notes

- Repo: GitHub `nallam-hms` (to be created). Prototype in `reference/prototype/` (read-only).
- Local: Docker MySQL on port 3306 (dev only).
- Staging / production: not set up (see D-004).

## Lessons learned

Write here anything that cost time and could happen again: a gotcha, a library quirk, a rule that is easy to get wrong. One line each, with the date.

- 2026-12-06 — From the prototype: never let a debounced screen refresh survive navigation (it painted an old page over the next one). In React, cancel pending work in effect clean-ups.
- 2026-12-06 — From the prototype: deterministic seed data makes merges and tests easy; keep dev seed generated, not hand-edited.

## Session handoff

Last session's summary for the next agent (overwrite each time):

> Created the production kit: AGENTS.md, CLAUDE.md, rulebook docs/ai/00–17, knowledge base docs/knowledge (K01–K20 + source specs), docs/memory, docs/design, .env.example. No code yet. Start with Phase 1 project setup, following docs/ai/17-AI-SESSION-PROTOCOL.md.
