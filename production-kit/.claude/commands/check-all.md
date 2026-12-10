---
description: Run every quality check and the definition of done before saying "done"
---
Run the "Before saying done" steps from `docs/ai/17-AI-SESSION-PROTOCOL.md` §3:

1. `cd backend && ./mvnw verify`
2. `cd frontend && npm run check`
3. Walk through the definition-of-done checklist in `docs/ai/13-TESTING-AND-QUALITY.md` against the changed files (`git diff main...HEAD`).
4. Search the diff for: `console.log`, `System.out`, commented-out code, `TODO` without a task id, hard-coded limits (10%, 48, 8 …), patient data in log lines, missing `@PreAuthorize`, entities returned from controllers, `LocalDate.now()`.

Report a table: check · result · what to fix. Do not hide or soften failures. Fix only what I approve.
