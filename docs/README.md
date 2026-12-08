# Nallam Hospital HMS — Documentation index

Everything about the system, in one place. The demo itself is the reference: each document describes what the demo does, and marks what production must add.

## Production app (Spring Boot + React)

| Document | What it covers |
|---|---|
| [Architecture and decisions](production/ARCHITECTURE.md) | Tech choices with their sources, structure, API / error rules, security, database rules, what production adds over the demo, open questions |
| [Project tracker](production/PROJECT_TRACKER.md) ([CSV for Google Sheets](production/project-tracker.csv)) | Phase 1–4 tasks, owners, dependencies, dates, statuses |
| [Setup for both developers](../README.md#production-app-setup-both-developers) | Install, databases, run, test, troubleshooting |
| [Backend](../backend/README.md) · [Frontend](../frontend/README.md) | Commands, settings, where code goes |

## By module (BRD numbering)

| # | Module | Built by | Document |
|---|---|---|---|
| 01 | Patient Management | feature_s | [OP & IP field guide](OP_IP_FIELD_GUIDE.md) — registration, Patient ID, one-time registration fee |
| 02 | OP Management | feature_s | [OP & IP field guide](OP_IP_FIELD_GUIDE.md) — visits, tokens, 48-hour free return, vitals queue, doctor queue, case sheet |
| 03 | IP Management | feature_s | [OP & IP field guide](OP_IP_FIELD_GUIDE.md) — admission, beds (24-hour block billing), rounds, indents, interim and final bills, TPA, discharge |
| 04 | Pharmacy | feature_d | [Pharmacy module specification](PHARMACY_MODULE_SPECIFICATION.md) |
| 05 | Central Store | feature_d | [Store module specification](STORE_MODULE_SPECIFICATION.md) |
| 06 | Laboratory | feature_d | [Lab specification](LAB_MODULE_SPECIFICATION.md) · [Phase 2](LAB_PHASE2_SPECIFICATION.md) · [Compliance & audit review](LAB_COMPLIANCE_AUDIT.md) |
| 07–14 | Services, Hospital billing, Discounts, Packages, MRD, Shifts, Dashboard, Users | feature_d + feature_s | Main [README](../README.md) (BRD alignment table) |
| — | Look and feel for every screen | feature_d | [Design system](DESIGN_SYSTEM.md) |

## Tests

[tests/README.md](../tests/README.md) — automated tests that run inside the demo in the browser:

| Suite | Tests | Run in the browser console |
|---|---|---|
| Lab | 116 | `await (await import('./tests/lab.tests.js')).runLabTests()` |
| Central Store | 92 | `await (await import('./tests/store.tests.js')).runStoreTests()` |
| Pharmacy | 21 | `await (await import('./tests/pharmacy.tests.js')).runPharmacyTests()` |

## Sample files

- [sample-bills/mixed-stock-bill.xlsx](sample-bills/mixed-stock-bill.xlsx) — a supplier bill with all 4 item types, for *Receive Stock → Import*.

## Sample data

All data in `data/*.json` is fictional. `node tools/generate-data.mjs` rebuilds the generated files (pharmacy, OP / IP); the Central Store's item list, batches, suppliers and places are curated by hand on top. After any data change, raise `demo.dataVersion` in `data/settings.json` so browsers load the new seed.
