# Module specs

One file per module, written **before** the module is coded, using [../ai/16-MODULE-SPEC-TEMPLATE.md](../ai/16-MODULE-SPEC-TEMPLATE.md). A spec moves from Draft to Approved when the human (and the client, for business rules) agrees. Once approved, it wins over the prototype.

| File (create when the phase starts) | Module | Phase | Owner | Start from |
|---|---|---|---|---|
| `01-platform.md` | Platform: login, users, roles, audit, settings, numbers, notifications, files | 1 | Both | K01, K02, K03, K14, K15, K17 |
| `02-patient.md` | Patient | 2 | S | K04, `source/OP_IP_FIELD_GUIDE.md` |
| `03-masters.md` | Masters | 3 | Both | K15 §9, K01, K20 C-1/C-5 |
| `04-common.md` | Orders, bills, payments, shifts, stock ledger, approvals | 4 | Both | K07 §8, K13, K14, K18, K19, `ER_DIAGRAM.md` section 3 |
| `05-store.md` | Central Store | 5 | D | K09, `source/STORE_MODULE_SPECIFICATION.md` |
| `05-billing.md` | Central Billing | 5 | S | K07, `source/OP_IP_FIELD_GUIDE.md` |
| `06-pharmacy.md` | Pharmacy | 6 | D | K10, `source/PHARMACY_MODULE_SPECIFICATION.md` |
| `06-op.md` | OP | 6 | S | K05, `source/OP_IP_FIELD_GUIDE.md` |
| `07-lab.md` | Laboratory | 7 | D | K11, `source/LAB_MODULE_SPECIFICATION.md`, `source/LAB_PHASE2_SPECIFICATION.md`, `source/LAB_COMPLIANCE_AUDIT.md` |
| `07-services.md` | Services | 7 | S | K08 §1 |
| `08-ip.md` | IP | 8 | S | K06, `source/OP_IP_FIELD_GUIDE.md` |
| `09-packages.md` | Packages | 9 | S | K08 §2 |
| `09-mrd.md` | MRD | 9 | D | K12 |
| `10-reports.md` | Dashboard and reports | 10 | Both | K16, K19 |

Knowledge files (K…) are in `../knowledge/`; the demo's original specs are copied in `../knowledge/source/` (the same files also live in `reference/prototype/docs/`).
