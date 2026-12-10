---
description: Handle a client change request safely (rule, feature, setting)
argument-hint: <what the client asked>
---
Client asked: **$ARGUMENTS**

1. Classify it with the table in `docs/ai/15-CHANGE-PLAYBOOK.md` §1 (setting / rule in one module / common box / cross-module / upgrade).
2. If it is only a setting, tell me which setting (K15) and stop — no code.
3. Otherwise list: modules touched, common box or event used, settings, migrations, API, screens, permissions, prints, tests, and fill the impact checklist.
4. Draft the decision line for `docs/memory/DECISIONS.md` and the spec change for `docs/modules/`.
Wait for my yes before coding.
