---
description: Write a module spec (Draft) from the knowledge files and the prototype
argument-hint: <module, e.g. pharmacy>
---
Write the module spec for **$ARGUMENTS**.

1. Find the file name, phase and sources in `docs/modules/README.md`.
2. Copy `docs/ai/16-MODULE-SPEC-TEMPLATE.md` to `docs/modules/<NN>-<module>.md`.
3. Fill every section from the module's K file, `docs/knowledge/source/` specs, K02 (screens), K03 (permissions), K15 (settings), K17 (numbers), K18 (statuses), K19 (formulas), K20 (open questions) and `docs/design/ER_DIAGRAM.md` (tables). Follow "How to fill it fast" at the end of the template.
4. Read the prototype screen files listed in K02 and add every field, column, button and message.
5. Every rule gets a number, an example and a test in §12. Every [SHORTCUT] from K20 goes to §18 with the production behaviour.
6. Status: **Draft**.

Finish with a short list of the questions I must answer (or ask the client) before it can be Approved. Do not write code.
