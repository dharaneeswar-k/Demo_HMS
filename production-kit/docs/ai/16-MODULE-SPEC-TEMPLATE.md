# 16 — Module spec template

Before a module's first task, copy this template to `docs/modules/<NN>-<module>.md` (e.g. `docs/modules/04-pharmacy.md`), fill it from the module's knowledge file (`docs/knowledge/K…`), the source specs in `docs/knowledge/source/`, and the prototype's screens, and get the human's approval. Every rule in the K file must appear here (kept, changed with a decision, or dropped with a decision). Status at the top changes from **Draft** to **Approved** with the date. Coding starts only after Approved.

---

# <NN> — <Module name>

**Status:** Draft | Approved (date, by whom) · **Owner:** D / S · **Phase:** n

## 1. Purpose
One paragraph: what the module does for the hospital.

## 2. Users and permissions
| Role | Can do | Permission codes |
|---|---|---|

## 3. Screens
| Screen | Route | Prototype route / file | Who | Notes / differences from prototype |
|---|---|---|---|---|

## 4. Workflows
Step-by-step flows, including statuses (e.g. GRN: Draft → Verified → Approved → Posted / Rejected). Include what happens on failure.

## 5. Business rules
Numbered, each testable, each with a worked example:
| # | Rule | Example | Setting (if configurable) |
|---|---|---|---|

## 6. Data
Tables this module owns (from `docs/design/ER_DIAGRAM.md`), columns added or changed, indexes.

## 7. Uses (common boxes, platform, events)
| Uses | For |
|---|---|
| e.g. Stock ledger | `SALE` movements |
Events published / listened to.

## 8. API
| Method | Path | Permission | Purpose |
|---|---|---|---|

## 9. Prints and exports
Layouts (copy from prototype), who can print, audit.

## 10. Notifications and approvals
What notifies whom; what needs Admin / Owner approval.

## 11. Edge cases
Closed day, expired batch, partial payment, cancelled order, concurrent edits, offline printer…

## 12. Acceptance tests
The scenarios that prove "Done when" (become Playwright + integration tests). Port the matching prototype tests.

## 13. Open questions
Questions for the client, with answers once known (move answers to `DECISIONS.md`).

## 14. Errors
| Code | When | Message shown to the user |
|---|---|---|

## 15. Logging and audit
INFO events this module logs (from [09](../ai/09-LOGGING-AND-DEBUGGING.md)) and the audit actions it writes.

## 16. Settings used
| Key | Default | Who edits |
|---|---|---|

## 17. Performance notes
Large tables, expected volumes, indexes, query budgets per list endpoint.

## 18. Differences from the prototype
| Prototype behaviour | Production behaviour | Why (decision id) |
|---|---|---|

---

### How to fill it fast (for AI agents)
1. Copy sections from the K file: purpose (§1), roles (K03 rows for this module), screens (K02 rows), statuses (K18), formulas (K19), settings (K15), numbers (K17), open questions (K20).
2. Read the prototype screen files listed in K02 and add every field, column, button and message to §3/§4.
3. Turn every rule into a numbered row in §5 with an example; turn every row into a test in §12.
4. List the tables from the ER diagram in §6.
5. Mark the spec **Draft** and ask the human to review. Do not start coding a Draft spec.
