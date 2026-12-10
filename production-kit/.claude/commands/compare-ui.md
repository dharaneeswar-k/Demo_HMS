---
description: Compare a new screen with the prototype screen and list every difference
argument-hint: <route, e.g. /pharmacy/bill>
---
Compare the new screen for **$ARGUMENTS** with the prototype.

1. Find the prototype route and file in `docs/knowledge/K02-SCREENS-AND-ROUTES.md`.
2. Run the prototype (`python tools/serve.py 8080` in `reference/prototype`) and the new frontend; sign in with the same role in both.
3. Screenshot both at 1366×768.
4. List differences in: title/subtitle, section order, fields (order, labels), columns, buttons (which is primary), badge words, empty state, dialogs, print layout, colours/spacing (`docs/ai/11-UI-DESIGN-RULES.md`).
5. Propose fixes so the new screen matches. Differences that the approved module spec asks for are allowed — say which.
