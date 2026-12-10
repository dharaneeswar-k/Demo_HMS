---
description: Build the planned task end to end (backend, frontend, tests), inside the rules
argument-hint: <task id or short task>
---
Build: **$ARGUMENTS**

Use the plan we agreed in this session (if there is none, run the steps of `/start-session` first and stop for my "go").

Work in this order, running tests after each step:
1. Flyway migration(s) for new tables/columns (`docs/ai/10-DATABASE.md`).
2. Domain: entities, enums with allowed transitions, pure rule classes + table-driven unit tests using the worked examples from `docs/knowledge/K19-CALCULATIONS.md` and the K file.
3. Application services: permission check, one transaction, common boxes only (`docs/ai/04-ARCHITECTURE.md`), audit, INFO log line.
4. Web: thin controller, request/response records, error codes; MockMvc tests for 2xx, 400, 403.
5. Frontend: copy the prototype screen exactly (`docs/ai/11-UI-DESIGN-RULES.md`), shared/ui components only, TanStack Query hooks, Zod forms.
6. Run `cd backend && ./mvnw verify` and `cd frontend && npm run check`. Fix until green — never weaken a test or check.

Stop and ask me if: a rule is unclear, the spec/K file/prototype disagree, you need a common box change, a new dependency, or a new setting.

When done, give the session report from `docs/ai/17-AI-SESSION-PROTOCOL.md` §5.
