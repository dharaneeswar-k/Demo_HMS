---
description: Fix a bug with a failing test first
argument-hint: <what is wrong, trace id if any>
---
Bug: **$ARGUMENTS**

Follow `docs/ai/15-CHANGE-PLAYBOOK.md` §2:
1. If there is a trace id, find it in the logs and the audit rows (`docs/ai/09-LOGGING-AND-DEBUGGING.md`). Explain the cause in two lines.
2. Write a failing test that shows the bug.
3. Fix in the smallest place. No refactor in the same change.
4. Tests green (`./mvnw verify`, `npm run check`).
5. Add a `CHANGELOG.md` line; add a "Lessons learned" line in `PROJECT_MEMORY.md` if it could happen again.
