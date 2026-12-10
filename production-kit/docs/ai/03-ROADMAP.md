# 03 — Roadmap

Build from Phase 1 to Phase 10, in order. Each phase uses only what the phases before it built, so no module waits for a module that comes later. The same plan is drawn as flowcharts in `docs/design/DEVELOPMENT_ROADMAP.pdf`, and every task is in the shared tracker sheet.

**Rules for agents**
- Do not start a task whose "Needs first" is not Completed. Check `docs/memory/PROJECT_MEMORY.md`.
- Do not build a later phase's feature early "because it is easy". It creates the tangles this order prevents.
- Before a module's first task, its spec must exist in `docs/modules/` and be approved.
- A phase is finished only when its "Done when" works end to end, logged in as the real role.

Owners: **D** = Dharaneeswar, **S** = Sujith, **Both** = together.

## Phase 1 — Foundation

Read: K01, K02 §1, K03, K14, K15 §1, K17, `07-SECURITY-AND-LOGIN.md`, `09`, `12`.

The empty, secure app shell every module plugs into.

| Task | Owner | Needs first | Done when |
|---|---|---|---|
| Project setup: Spring Boot + MySQL + React, package per module, Docker Compose, CI on GitHub Actions | Both | — | App runs on both laptops; CI green on `main` |
| Login, logout, auto sign-out, safe passwords | D | Project setup | Can sign in and out; idle session expires |
| Roles and permissions, checked on every request | S | Project setup | A blocked API returns 403 and the page says "Not allowed" |
| Settings (hospital name, GST, logo, limits) | S | Project setup | A change shows on the print layout |
| Number generator (patient ID, bill, receipt…) | D | Project setup | No repeated numbers under parallel load (test proves it) |
| Business date, notifications, file upload | D | Project setup | The bell shows a message sent to a role |
| Common screen parts (layout, table, form, dialog, print) | Both | Project setup | Every page uses them |
| Users screen: Admin creates users and picks a role | S | Roles | New user logs in with that role |
| Sidebar shows only the role's menus | D | Roles | Each role sees only its menus |
| Audit log + search screen | D | Login | Every sign-in and save is listed |
| Workstation / network lock | S | Login | Unregistered computer is blocked |

**Phase done when:** each role logs in and sees only its own menu.

## Phase 2 — Patient

Read: K04.

| Task | Owner | Needs first | Done when |
|---|---|---|---|
| Registration form + Patient ID | S | Phase 1 | Reception registers a patient |
| Duplicate check + search + edit | S | Registration | Warns on same phone, or name + DOB |
| Patient card with barcode | D | Registration | Card prints |

**Phase done when:** Reception registers; other roles can only search and view. The registration fee is switched on in Phase 4.

## Phase 3 — Master lists

Read: K15 §9, K01 §2–5, K20 §3 (one service master: resolve C-1 and C-5 here).

| Task | Owner | Needs first | Done when |
|---|---|---|---|
| Departments and doctors | S | Phase 1 | Admin can add and edit |
| Items (4 types) and suppliers | D | Phase 1 | Store can add and edit |
| Store places (Main Store, Pharmacy, Lab) | D | Phase 1 | Places listed |
| Price list: consultation, lab tests, services, beds | Both | Phase 1 | Every price in one list, with history |
| Wards and beds | S | Phase 1 | Bed list by ward |

**Phase done when:** every list is editable by its owner role only.

## Phase 4 — Common boxes

Read: `04-ARCHITECTURE.md` §4, K07 §8, K13, K14 §1, K18, K19 §7, K20 §3 (C-2, C-3, C-4).

The shared engines. After this phase their tables and APIs are **frozen**: new columns are allowed, renames and removals are not.

| Task | Owner | Needs first | Done when |
|---|---|---|---|
| Payment / receipt (cash, UPI, card, split) | S | Phase 3 | Registration fee collected with a receipt |
| Order box (medicine, test, service) | S | Phase 3 | An order can be created and read |
| Stock ledger (every in and out) | D | Phase 3 | Balance always equals the sum of movements |
| Approval box (request → Admin / Owner yes or no) | D | Phase 1 | Approvals page works |
| Shift (opening cash, close count, handover) | S | Payment | My Shift works end to end |

**Phase done when:** the registration fee is collected with a receipt inside a shift.

## Phase 5 — Store (D) and Billing (S), in parallel

Read: K09 + `source/STORE_MODULE_SPECIFICATION.md` (D); K07 (S).

| Task | Owner | Needs first | Done when |
|---|---|---|---|
| Store: receive stock (GRN), import supplier bill | D | Stock ledger | Stock goes up only on posting |
| Store: send to Pharmacy / Lab, requests, count, corrections | D | GRN | Store spec flows all pass |
| Billing: bills, receipts, refunds, balance collection | S | Payment | Any charge can be billed and paid |
| Billing: credit (Owner OK), emergency, walk-in desk | S | Approval box | Credit needs the Owner's yes |

## Phase 6 — Pharmacy (D) and OP (S), in parallel

Read: K10 + `source/PHARMACY_MODULE_SPECIFICATION.md` (D); K05 (S).

| Task | Owner | Needs first | Done when |
|---|---|---|---|
| Pharmacy: walk-in sale, discount lock | D | Store, Billing | Sale reduces stock and takes payment in one transaction |
| Pharmacy: returns, cancellation, stock count, counter closing | D | Pharmacy sale | Pharmacy spec flows all pass |
| OP: visit, token, 48-hour free return, vitals | S | Patient, Billing | Patient reaches the doctor queue |
| OP: case sheet, prescription and test orders | S | Order box | Pharmacy sees the prescription |

**Phase done when:** a doctor prescribes and the pharmacy sells it.

## Phase 7 — Lab (D) and Services (S), in parallel

Read: K11 + all three `source/LAB_*` files (D); K08 §1 (S).

| Task | Owner | Needs first | Done when |
|---|---|---|---|
| Lab: orders, sample, result, verify, report | D | Order box, Store | A doctor's test gets a report |
| Lab: kits from the store, outside prescription, WhatsApp copy | D | Lab core | Lab spec flows all pass |
| Services: ECG, injection, nebulization (after payment) | S | Order box, Billing | Requested → billed → paid → completed |

## Phase 8 — IP

Read: K06, K07 §6, K10 §10, K11 channel B.

| Task | Owner | Needs first | Done when |
|---|---|---|---|
| Bed board, admission, transfer, deposit | S | Phases 1–7 | Patient admitted to a bed |
| Ward medicine indents (pharmacy) + ward lab orders | D | Pharmacy, Lab | Charged to the IP account |
| Rounds, nurse notes, interim and final bill, TPA, discharge | S | Admission | Admission to discharge works |

## Phase 9 — Packages (S) and MRD (D)

Read: K08 §2 (S); K12 (D).

| Task | Owner | Needs first | Done when |
|---|---|---|---|
| Packages: included at ₹0, extras billed | S | IP, Billing | Package bill settles correctly |
| MRD: ICD-10, discharge summary, filing, retrieval | D | IP | Summary is final and printed |

## Phase 10 — Dashboard and reports

Read: K16, K19.

| Task | Owner | Needs first | Done when |
|---|---|---|---|
| Owner dashboard | Both | Everything | Whole hospital on one screen |
| All reports + Excel / PDF export | Both | Everything | Every report matches the raw data |

## End-to-end acceptance flows (run them, logged in as the real roles)

| After phase | Flow |
|---|---|
| 1 | Each of the 11 roles signs in, sees only its menu; a forbidden URL shows "Not allowed"; 5 wrong passwords lock the account; idle 30 min signs out |
| 2 | Reception registers a patient → Patient ID → duplicate warning on the same mobile → card prints → pharmacy can search but not edit |
| 4 | Reception starts a shift (denominations) → registers a patient with the fee → REG receipt → closes the shift → handover accepted by the evening user → owner verifies |
| 5 | Store posts a GRN from an Excel bill → stock up → sends to pharmacy → pharmacy shelf up; store raises a correction → admin approves → ledger shows it. Billing: hospital bill with credit → owner approves → orders READY |
| 6 | New OP visit (fee, token) → vitals → doctor queue → case sheet + Rx + CBC → pharmacy sells the Rx (FEFO, GST) → counter closing; 48-hour free return works |
| 7 | OP bill for CBC paid → lab token → collect (kits deducted) → receive → results → critical call → verify by signatory → WhatsApp copy; ECG billed → service counter marks done → reconciliation shows it |
| 8 | Admit (insurance) → bed → rounds → indent issued → ward lab order → transfer ICU→ward → interim bill → discharge with clearances → final bill with payer split → refund excess → bed cleaning |
| 9 | Sell Master Health Check-up → tests at ₹0 → extras billed → settle; MRD codes the discharged admission (ICD-10) → summary final → printed → file retrieval |
| 10 | Owner dashboard numbers match each module's raw data for a test day |

## Task status flow (tracker)

Planning → Review → In dev → Dev completed → Ready for QA → In QA → Completed → Deployed. Use **Blocked** with a note when stuck.
