---
description: Close the session — update memory, commit, report
---
End this session following `docs/ai/17-AI-SESSION-PROTOCOL.md` §3–§5:

1. Run `/check-all` steps; report anything not green.
2. Update `docs/memory/PROJECT_MEMORY.md` (module status table, work in progress, session handoff, lessons learned), `CHANGELOG.md`, `DECISIONS.md` (decisions I made today), K20 (questions answered or found), the module spec and ER diagram if behaviour or tables changed.
3. Commit with `<type>(<module>): <summary> (T-xx)`.
4. Give me the session report (§5 template) and ask whether to push. Do not push or merge on your own.
