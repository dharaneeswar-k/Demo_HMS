# Copilot / other assistants

All project rules are in [AGENTS.md](../AGENTS.md) and [docs/ai/](../docs/ai/00-READ-FIRST.md). Project knowledge (every module, rule, setting, status and formula) is in [docs/knowledge/](../docs/knowledge/README.md). Read them before suggesting code. The most important ones:

- Modules use only `platform` and `common`; never another module's code.
- Money, stock and payment changes happen in one transaction; stock changes only through stock movements.
- Every API checks a permission on the server.
- UI follows the prototype in `reference/prototype/` and the tokens in `docs/ai/11-UI-DESIGN-RULES.md`.
- No secrets in code, no patient data in logs, comments only where they explain why.
