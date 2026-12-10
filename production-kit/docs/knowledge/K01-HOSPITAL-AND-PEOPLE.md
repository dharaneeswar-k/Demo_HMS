# K01 — The hospital and its people

## 1. The hospital

| Item | Value |
|---|---|
| Name | **Nallam Hospital** |
| Place | Hosur, Krishnagiri District, Tamil Nadu, India (PIN 635109 area) |
| Type | Multi-specialty hospital, about 34 beds, OP + IP + pharmacy + lab + store |
| Language of the UI | English (Tamil for patient messages is phase 2 — see `source/LAB_PHASE2_SPECIFICATION.md` §12) |
| Currency | Indian Rupee, shown as `₹1,23,456.00` (Indian grouping) |
| Time zone | **Asia/Kolkata (IST)**. All business dates are IST dates. Store timestamps in UTC, show in IST. |
| Users | About 15 computers, **licence for 10 user accounts** [CLIENT] |
| Network | Hospital broadband + a backup 4G router. Staff sign-in only from allowed IP addresses (owner can sign in anywhere) [CLIENT] |
| Theme colours in the demo settings | primary `#023459`, accent `#049794` (the design tokens in `docs/design/DESIGN_SYSTEM.md` are the final ones) |

What the hospital wants from the system, in its own words [CLIENT]:
- every rupee and every unit of stock is **traceable** and **reconciled every shift**;
- nobody at a counter can give money or stock back without the owner or admin agreeing;
- nothing is done (test, service, medicine) without a bill or an approved exception;
- simple screens with plain words, so counter staff learn them in a day.

## 2. Departments

| Id | Department | Token prefix |
|---|---|---|
| DEP-01 | General Medicine | GM |
| DEP-02 | Obstetrics & Gynaecology | OG |
| DEP-03 | Orthopaedics | OR |
| DEP-04 | Paediatrics | PD |
| DEP-05 | General Surgery | SU |
| DEP-06 | ENT | EN |

The **48-hour free return** is counted **per department** (see K05).

## 3. Doctors (demo master, names are fictional)

| Id | Doctor | Dept | Qualification | Room | New fee | Revisit fee | IP visit fee | Days | OP hours |
|---|---|---|---|---|---|---|---|---|---|
| DOC-01 | Dr. A. Ravichandran | GM | MBBS, MD | OP-1 | ₹400 | ₹250 | ₹500 | every day | 09:00–13:00 |
| DOC-02 | Dr. K. Sangeetha | OG | MBBS, MS (OBG) | OP-2 | ₹500 | ₹300 | ₹700 | Mon–Sat | 10:00–14:00 |
| DOC-03 | Dr. M. Harish | OR | MBBS, MS (Ortho) | OP-3 | ₹500 | ₹300 | ₹700 | Mon–Sat | 09:30–13:30 |
| DOC-04 | Dr. S. Nivetha | PD | MBBS, DCH, MD | OP-4 | ₹400 | ₹250 | ₹500 | Mon–Sat | 09:00–12:30 |
| DOC-05 | Dr. R. Balaji | SU | MBBS, MS | OP-5 | ₹500 | ₹300 | ₹700 | Mon–Sat | 11:00–14:00 |
| DOC-06 | Dr. P. Kavya | EN | MBBS, MS (ENT) | OP-6 | ₹400 | ₹250 | ₹500 | Mon, Wed, Fri | 16:00–19:00 |

Doctor master fields: id, name, department, qualification, **registration number** (TNMC …), room, fees {new, revisit}, IP visit fee, working days (0 = Sunday), start and end time, linked user account (a doctor may or may not log in), phone, active.

Rule: only doctors **available today** can be chosen on New OP Visit [CLIENT]. Whether availability also uses OP hours and leave is open [CONFIRM].

**Outside (referral) doctors** are a separate master: name, qualification, clinic, phone, city, active. They never log in. They are used by the lab (outside prescription) and walk-in bills.

## 4. Wards and beds (demo: 34 beds)

| Ward | Category | Code | Beds |
|---|---|---|---|
| General Ward — Male | GENERAL | GM-01 … GM-08 | 8 |
| General Ward — Female | GENERAL | GF-01 … GF-08 | 8 |
| Semi-private Rooms | SEMI_PRIVATE | SP-101A, SP-101B … | 8 |
| Private Rooms | PRIVATE | PR-201 … | 5 |
| Intensive Care Unit | ICU | ICU-01 … ICU-05 | 5 |

Rates per category are in K06 §3.

## 5. Stock places (locations)

| Id | Place | Type | Notes |
|---|---|---|---|
| LOC-02 | Central Store | STORE | The **only** door for supplier stock |
| LOC-01 | Pharmacy | PHARMACY | Sells to patients, issues ward indents |
| LOC-03 | Wards | WARD | Use recorded against a patient |
| LOC-04 | ICU | WARD | |
| LOC-05 | Operation Theatre | WARD | |
| LOC-06 | Laboratory | DEPT | Lab items use the lab ledger (K11 §9) |
| LOC-07 | Front Office | DEPT | |
| LOC-08 | Housekeeping | DEPT | Direct hand-over, named receiver |
| LOC-09 | Service Counter | DEPT | |
| LOC-90 | On the way | TRANSIT | Holds stock until the receiving place confirms |

## 6. Roles (11) — who does what

Roles are **fixed codes** in the code and **editable permission lists** in the database. The full permission list per role is in K03.

| Role code | Name | Does | Never does |
|---|---|---|---|
| `SUPER_ADMIN` | Super Admin (Owner) | Everything. Approves discounts above 10%, credit, cancellations, refunds, exceptional GRNs, closings, shifts. Reports, settings, users, audit, network list | — |
| `ADMIN` | Admin | Keeps the **Lab Test Master** (tests, prices, ranges, kits). **Approves** stock corrections and all pharmacy approvals (refund, cancel, discount, closing, stock count, batch override). Sees lab work, bills, audit | No billing, no cash, no result entry |
| `RECEPTION` | Reception (front office) | Registers patients + one-time registration fee, OP visits + consultation fee + token, IP admission + initial deposit, Hospital Bill, cancels a waiting visit, own cash counter and shift | No test/service collections at the Billing desk, no interim/final bills |
| `BILLING` | Billing | Billing Dashboard and Desk: OP test/service payments, walk-in service bills, additional deposits, IP interim and final bills, settlement, refunds, insurance/TPA, Bill Register, own cash counter | Does not register patients, create OP visits or admit |
| `PHARMACY_STAFF` | Pharmacy | Pharmacy sale, collects balances, raises returns / cancellations / discount requests, daily stock count, counter closing, ward indent issue, pharmacy clearance, asks the store for stock, raises corrections | Approves nothing; no Reports; cannot receive supplier bills |
| `STORE_INCHARGE` | Store | Receives supplier bills (GRN), Store → Pharmacy, Store → Lab, answers place requests, batch actions, item and supplier masters, raises corrections, Store Log | No approvals of corrections, no Reports, no pharmacy money |
| `LAB` | Lab | Lab Worklist: collect, receive, reject, results, verify (only if an authorised signatory), send reports; Lab Stock: request, receive, open packs, QC, blind count; ward lab orders | No cash |
| `SERVICE_COUNTER` | Service Counter | Performs ECG / injection / nebulisation / dressing only after billing or approved credit; records doctor requests; ward lab orders | No cash |
| `MRD` | MRD | Medical records, ICD-10 coding and filing, discharge summaries (prepare), retrieval register | No billing |
| `DOCTOR` | Doctor | Own OP queue, case sheet and prescription, investigations, advise admission, IP rounds, initiate discharge, discharge summary, ward lab orders | No billing |
| `NURSE` | Nurse | OP Vitals Queue, IP vitals and nursing notes, ward indents (raise), bed transfers and housekeeping, nursing clearance, post IP charges, ward lab orders | No cash |

[CONFIRM] Q-1: the BRD lists 7 roles; the prototype has 11. Keep 11 unless the client says otherwise.

## 7. Demo users (password `demo123`; **never** ship these to production)

| Username | Role | Name (fictional) | Notes |
|---|---|---|---|
| owner | SUPER_ADMIN | Dr. Meenakshi Sundaram (MD Pathology) | Only **lab signatory** in the demo |
| admin | ADMIN | Anitha Rajendran | |
| reception | RECEPTION | Divya Shankar | Morning shift |
| saranya | RECEPTION | Saranya Murthy | Evening shift, receives the morning handover |
| billing | BILLING | Suresh Kannan | |
| pharmacy | PHARMACY_STAFF | Kavitha Selvam | |
| ravi | PHARMACY_STAFF | Ravi Kumar | |
| store | STORE_INCHARGE | Arun Prakash | |
| lab | LAB | Vignesh Raj | Has `lab.verify` but is **not** a signatory |
| service | SERVICE_COUNTER | Sr. Jency Mary | |
| mrd | MRD | Karthik Selvan | |
| doctor | DOCTOR | Dr. A. Ravichandran | Linked to DOC-01 |
| nurse | NURSE | Priya Ramesh | |

[SHORTCUT] The demo has duplicate user ids (USR-0006/7/8 are used twice) and sends some notifications to fixed ids (`USR-0002`, `USR-0003`). Production: unique ids, notifications **by role**.

Production seed: one Super Admin account created from environment variables on first start, forced password change on first login. No other users.

## 8. Workstations (registered computers)

| Id | Workstation | Where | Roles allowed |
|---|---|---|---|
| WS-01 | Main Reception & Billing Counter | Ground floor, entrance | Reception, Super Admin |
| WS-02 | Pharmacy Counter | Ground floor, pharmacy | Pharmacy, Super Admin |
| WS-03 | Central Store | First floor, store room | Store, Super Admin |
| WS-04 | Laboratory | Ground floor, lab | Lab, Super Admin |
| WS-05 | Service Counter (ECG / Injection / Nebulisation) | Ground floor, procedure room | Service counter, Super Admin |
| WS-06 | Medical Records (MRD) | First floor, records room | MRD, Super Admin |

When **workstation restriction** is switched on, a user can sign in only at a workstation registered for their role. Off by default. Billing, Doctor, Nurse and Admin workstations are still to be added [CONFIRM]. How a computer proves it is a workstation in production: a signed device token stored on the machine and issued by the Super Admin (see `docs/ai/07-SECURITY-AND-LOGIN.md`).

## 9. Cash counters

| Counter | Who | Collects |
|---|---|---|
| Reception counter (main) | Reception | Registration fee, consultation fee, initial IP deposit, Hospital Bill payments |
| Billing counter (main) | Billing | OP test/service bills, walk-in bills, additional deposits, interim and final payments, refunds |
| Pharmacy counter | Pharmacy | Pharmacy bills, balances, pharmacy refunds |

Each cashier closes **their own** counter [CLIENT]. The Super Admin verifies. Pharmacy money and hospital money are **separate ledgers** (K13).

## 10. Shifts (configurable, timings not yet confirmed [CONFIRM])

| Shift | From | To |
|---|---|---|
| Morning | 08:00 | 14:00 |
| Evening | 14:00 | 20:00 |
| Night | 20:00 | 08:00 |
