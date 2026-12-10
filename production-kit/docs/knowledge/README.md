# Project knowledge base

This folder holds **everything known about Nallam HMS**: the hospital, its people, every screen, every rule, every number format, every status and every formula. It was collected from the working prototype (`reference/prototype/`), its specifications and the client's confirmed decisions.

`docs/ai/` says **how** to build. This folder says **what** to build. Read both.

## How to use it

1. Before you work on a module, read its `K` file **and** the cross-module files (K01, K02, K03, K17, K18, K19).
2. The `source/` folder holds the prototype's own specifications, copied word for word. When a `K` file says "see source", the full detail is there.
3. When the knowledge here and a module spec in `docs/modules/` disagree, the **approved module spec wins**. Record the difference in `docs/memory/DECISIONS.md`.
4. When the knowledge here and the prototype's code disagree, **this folder wins**, unless the human says otherwise. Many prototype shortcuts are listed as "Prototype shortcut, do not copy".
5. Found something missing or wrong? Fix the file in the same pull request and add a line to `docs/memory/CHANGELOG.md`.

## Tags used in every file

| Tag | Meaning |
|---|---|
| **[CLIENT]** | Confirmed by the hospital. Do not change without the client. |
| **[DOC]** | From the BRD v1.0 or a project decision. |
| **[DESIGN]** | How the prototype does it. The hospital has not asked for it, but it works. Keep it unless a spec changes it. |
| **[PROD]** | The production system must do more than the prototype here. |
| **[CONFIRM]** | Open question for the client. Build it configurable and use the default shown. |
| **[SHORTCUT]** | A prototype shortcut. Do **not** copy it. |

## Files

| File | What is inside |
|---|---|
| [K01-HOSPITAL-AND-PEOPLE.md](K01-HOSPITAL-AND-PEOPLE.md) | The hospital, departments, doctors, roles, demo users, workstations, counters |
| [K02-SCREENS-AND-ROUTES.md](K02-SCREENS-AND-ROUTES.md) | Every screen of the prototype: route, title, permission, module, menu per role |
| [K03-PERMISSIONS.md](K03-PERMISSIONS.md) | Every permission code, what it allows and which roles have it |
| [K04-PATIENT.md](K04-PATIENT.md) | Registration, Patient ID, duplicate check, registration fee, patient card, profile timeline |
| [K05-OP.md](K05-OP.md) | OP visit, tokens, 48-hour rule, vitals queue, doctor queue, case sheet, display |
| [K06-IP.md](K06-IP.md) | Bed board, admission, 24-hour bed blocks, rounds, indents, transfers, TPA, discharge |
| [K07-BILLING.md](K07-BILLING.md) | Central billing: hospital bill, OP bills, walk-in, deposits, interim and final bills, credit, refunds, bill register |
| [K08-SERVICES-AND-PACKAGES.md](K08-SERVICES-AND-PACKAGES.md) | Service counter, requested → billed → done, packages and enrolments |
| [K09-STORE.md](K09-STORE.md) | Central store: GRN, item types, transfers, requests, corrections, batches, store log |
| [K10-PHARMACY.md](K10-PHARMACY.md) | Pharmacy sale, GST maths, payments, discounts, returns, cancellation, counter closing, stock count |
| [K11-LAB.md](K11-LAB.md) | Laboratory: channels, SID, tubes, payment gate, results, verification, reports, delivery, lab stock |
| [K12-MRD.md](K12-MRD.md) | Medical records, ICD-10 coding, discharge summaries, retrieval register |
| [K13-SHIFTS-AND-CASH.md](K13-SHIFTS-AND-CASH.md) | Shifts, opening float, denominations, handover, cash closings |
| [K14-APPROVALS-ALERTS-AUDIT.md](K14-APPROVALS-ALERTS-AUDIT.md) | Approvals inbox, alerts by role, notifications, audit actions |
| [K15-SETTINGS-AND-MASTERS.md](K15-SETTINGS-AND-MASTERS.md) | Every setting with its default, every master list |
| [K16-REPORTS-AND-DASHBOARDS.md](K16-REPORTS-AND-DASHBOARDS.md) | Home per role, management dashboard, insights, reports |
| [K17-NUMBERS-AND-IDS.md](K17-NUMBERS-AND-IDS.md) | Every document number format, barcode and identifier |
| [K18-STATUS-CATALOGUE.md](K18-STATUS-CATALOGUE.md) | Every status value of every entity, with allowed moves |
| [K19-CALCULATIONS.md](K19-CALCULATIONS.md) | Every formula with worked examples (GST, bed days, payer split, cash, lab reconciliation…) |
| [K20-OPEN-QUESTIONS-AND-GAPS.md](K20-OPEN-QUESTIONS-AND-GAPS.md) | What the client still has to answer, prototype gaps and conflicts to fix |

## Source documents (copied from the prototype)

| File | About |
|---|---|
| [source/PROTOTYPE_README.md](source/PROTOTYPE_README.md) | The prototype's main README: accounts, BRD status, client additions, rules |
| [source/OP_IP_FIELD_GUIDE.md](source/OP_IP_FIELD_GUIDE.md) | Patients, OP, IP and hospital billing, with diagrams and worked examples |
| [source/STORE_MODULE_SPECIFICATION.md](source/STORE_MODULE_SPECIFICATION.md) | Central Store, full specification |
| [source/PHARMACY_MODULE_SPECIFICATION.md](source/PHARMACY_MODULE_SPECIFICATION.md) | Pharmacy, full specification |
| [source/LAB_MODULE_SPECIFICATION.md](source/LAB_MODULE_SPECIFICATION.md) | Laboratory, full specification (40 sections, incl. MySQL schema and REST API proposals) |
| [source/LAB_PHASE2_SPECIFICATION.md](source/LAB_PHASE2_SPECIFICATION.md) | Laboratory phase 2 (QC, analyser, send-out, home collection, microbiology…) |
| [source/LAB_COMPLIANCE_AUDIT.md](source/LAB_COMPLIANCE_AUDIT.md) | NABL / legal review of the lab and the F1–F6 controls |
| [source/PROTOTYPE_TESTS.md](source/PROTOTYPE_TESTS.md) | The prototype's 229 browser tests, by group |
| [source/PROTOTYPE_CONTRIBUTING.md](source/PROTOTYPE_CONTRIBUTING.md) | How the prototype was worked on |

The database design is in [../design/ER_DIAGRAM.md](../design/ER_DIAGRAM.md) and the look of every screen in [../design/DESIGN_SYSTEM.md](../design/DESIGN_SYSTEM.md).
