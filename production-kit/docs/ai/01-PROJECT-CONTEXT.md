# 01 — Project context

## What we are building

**Nallam HMS** is the Hospital Management System for **Nallam Hospital**, a single hospital in India. It runs the front office, outpatient (OP) and inpatient (IP) care, the pharmacy, the central store, the laboratory, services (ECG, injection…), billing and cash counters, packages, medical records (MRD), and the owner's reports.

A working **demo (prototype)** was built first and shown to the client, who approved the direction. The demo is plain JavaScript with JSON files and browser storage. It is about **70% complete** and is **not the source of truth**: it shows the screens and workflows the client liked. The production system rebuilds it properly on Spring Boot + MySQL + React.

The demo lives in `reference/prototype/`. Everything known from it is collected in **[docs/knowledge/](../knowledge/README.md)** (20 files, one per area), and its own documents are copied word for word into `docs/knowledge/source/`:

| Module | Knowledge file | Prototype document (in `docs/knowledge/source/`) |
|---|---|---|
| Hospital, people, roles | [K01](../knowledge/K01-HOSPITAL-AND-PEOPLE.md) | `PROTOTYPE_README.md` |
| Patient, OP, IP | [K04](../knowledge/K04-PATIENT.md), [K05](../knowledge/K05-OP.md), [K06](../knowledge/K06-IP.md) | `OP_IP_FIELD_GUIDE.md` |
| Billing, discounts | [K07](../knowledge/K07-BILLING.md) | `OP_IP_FIELD_GUIDE.md`, `PROTOTYPE_README.md` |
| Services, packages | [K08](../knowledge/K08-SERVICES-AND-PACKAGES.md) | prototype code only |
| Central Store | [K09](../knowledge/K09-STORE.md) | `STORE_MODULE_SPECIFICATION.md` |
| Pharmacy | [K10](../knowledge/K10-PHARMACY.md) | `PHARMACY_MODULE_SPECIFICATION.md` |
| Laboratory | [K11](../knowledge/K11-LAB.md) | `LAB_MODULE_SPECIFICATION.md`, `LAB_PHASE2_SPECIFICATION.md`, `LAB_COMPLIANCE_AUDIT.md` |
| MRD | [K12](../knowledge/K12-MRD.md) | prototype code only |
| Shifts and cash | [K13](../knowledge/K13-SHIFTS-AND-CASH.md) | prototype code only |
| Look and feel | [11-UI-DESIGN-RULES.md](11-UI-DESIGN-RULES.md) | `docs/design/DESIGN_SYSTEM.md` |

Before a module is built, its final spec is written in `docs/modules/<module>.md` (template: [16-MODULE-SPEC-TEMPLATE.md](16-MODULE-SPEC-TEMPLATE.md)) and approved by the human. That spec then wins over the prototype.

## Who works on it

Two developers, each working with AI agents:

| Person | Owns |
|---|---|
| **Dharaneeswar** | Store, Pharmacy, Lab, MRD; shared platform pieces (login, audit, numbers, notifications) |
| **Sujith** | Billing, OP, Services, IP, Packages; shared pieces (roles, users, settings, payments, shifts, orders) |

Phases 1–4 are built together. The tracker sheet holds every task, owner and status.

## The scale (design for this, not for millions)

| Fact | Number |
|---|---|
| Hospitals | 1 (multi-branch is possible later, not now) |
| User accounts | 10 licensed accounts; about 15 computers |
| Patients a day | about 100–300 OP plus IP beds |
| Data in 5 years | a few GB of database plus scanned files |
| Hosting | one server (in the hospital or an Indian VPS) |

## The 14 modules (BRD v1.0 numbering)

| # | Module | In short |
|---|---|---|
| 01 | Patient Management | Registration, unique Patient ID (UHID, `NH-UH-…`), duplicate check, patient card with barcode, one-time registration fee |
| 02 | OP Management | Visit and token per doctor, 48-hour free return, vitals, doctor queue, case sheet, prescription, investigation orders |
| 03 | IP Management | Bed board, admission, transfers, deposits, bed and nursing charges, ward indents, rounds, nursing notes, TPA, interim and final bill, discharge |
| 04 | Pharmacy | Sale from the pharmacy shelf, discount lock, returns, cancellations, daily stock count, counter closing |
| 05 | Central Store | Supplier receipts (GRN) with documents and Excel import, Store → Pharmacy / Lab, requests, store log, corrections |
| 06 | Laboratory | Orders from OP, IP ward, emergency, outside prescription and walk-in; samples, results, verification, report, WhatsApp copy; lab stock |
| 07 | Services | ECG, injection, nebulization and others, done only after payment, package or approved credit |
| 08 | Central Billing | Bills and receipts for everything; cash, UPI, card, split; credit with owner approval; emergency; refunds |
| 09 | Discount Approval | Requests above the limit go to the Owner (Super Admin) |
| 10 | Packages | Package catalogue; included services billed at ₹0 within limits; extras billed |
| 11 | MRD | Record register, ICD-10 coding, documents, discharge summaries (NABH AAC.14), retrieval register |
| 12 | Shift Management | Opening float by denominations, automatic payment counting, close with cash count, handover |
| 13 | Dashboard & Reports | Owner dashboard and reports for every module |
| 14 | User Management | 10-account licence, roles, access matrix, audit log, allowed networks, workstation restriction |

## Roles (11)

The BRD names 7 roles; the demo splits some of them into 11. **The client must confirm the final list before Phase 1 ends** (record the answer in `DECISIONS.md`).

| Role id | Name | Does |
|---|---|---|
| `SUPER_ADMIN` | Owner | Everything; approves discounts above 10%, refunds, credit, cancellations, corrections; audit; reports; users |
| `ADMIN` | Admin | Hospital administrator: lab test master, sees lab work, bills and audit; approves with the Owner. No cash. |
| `RECEPTION` | Reception | Patient registration and registration fee, OP visits, tokens, consultation fee, IP admission with first deposit, own cash counter |
| `BILLING` | Billing | OP test and service payments, walk-in bills, extra deposits, IP interim and final bills, refunds, TPA, cash closing |
| `PHARMACY_STAFF` | Pharmacy | Pharmacy sales, returns, daily stock count, day closing |
| `STORE_INCHARGE` | Store | Supplier receipts, Store → Pharmacy / Lab transfers, stock corrections (requested, not approved), store masters |
| `LAB` | Lab | Lab worklist, samples, results, report verification and printing, lab stock |
| `DOCTOR` | Doctor | Own OP queue, consultation, prescription, IP rounds, discharge summary |
| `NURSE` | Nurse | Vitals, nursing notes, ward medicine indents, bed transfers, nursing clearance |
| `SERVICE_COUNTER` | Service Counter | ECG, injection, nebulization — only after billing or approved credit |
| `MRD` | MRD | Medical records, ICD-10 coding, discharge summaries, record retrieval |

The demo's full permission list (114 codes such as `patient.register`, `pharmacy.bill`, `grn.post`, `lab.verify`, `ip.bill.final`) is in `reference/prototype/data/roles.json`. Production keeps the same codes unless a decision says otherwise.

## Business rules the client asked for (keep them exactly)

These came from the client during requirement review. Changing any of them needs the client's approval, recorded in `DECISIONS.md`.

| Area | Rule |
|---|---|
| Discount | Staff can give at most **10%**. Above that, the bill is held and the Owner approves with their own login; the Owner is notified. |
| Registration fee | Charged **once**, at a patient's first registration, with its own receipt. Amount is configurable and ships unset (no fee until set). |
| OP free return | A return to the **same department within 48 hours** of the last **paid** consultation is free. A free return does not restart the 48 hours. After 48 hours: revisit fee for a doctor seen before, otherwise the new-visit fee. Emergency fee for emergency visits. |
| IP bed charges | Counted in **24-hour blocks** from admission. Leftover up to and including 8 hours = half day; over 8 hours = full day. Transfers split each block by hours in each bed category. |
| Insurance split | Claimable = net − non-payable items; co-pay % on claimable; payer pays up to the approved amount; patient pays the rest. |
| Pharmacy price | Selling price = batch MRP, which **includes GST**. GST is back-calculated per line, never added on top. Total rounded to the rupee, round-off shown. |
| Batches | Medicine ≠ batch. Expiry, MRP and purchase rate (PTR) live on the batch. Issue uses **FEFO** (first expiry, first out). Expired or quarantined batches can never be sold or issued. |
| Stock | The stock movement ledger is the truth. Stock changes only when a receipt is **posted**, never on draft. Corrections need Admin or Owner approval. |
| Daily stock count | Pharmacy counts fast-moving items at day end; expected = opening − billed + received; any shortfall alerts the Owner. Counts never change stock by themselves. |
| Credit | Only for **registered** patients, with Owner approval, so every unpaid balance has a Patient ID. |
| Approvals | Discounts, refunds, cancellations, credit and stock corrections are approved by **Admin or Owner**; staff never approve their own request. |
| Business date | The hospital's "today" can differ from the computer's date (night shifts); counters close per business date and are then locked. |
| Barcodes | Billing search accepts a scanner. Manufacturer barcode adds the item by FEFO; hospital sticker (`NH…`) adds that exact batch. Labels are Code 128. |
| Manufacturing date | Captured on every receipt line, checked against today and the expiry, printed on labels. |
| Access | 10 accounts; staff sign in only from allowed hospital networks and registered workstations; the Owner can sign in from anywhere. |
| Lab | Report goes to the doctor and, if chosen, a copy to the patient's WhatsApp. Outside prescriptions are uploaded or scanned. |

More client rules, by module (full detail in the K files):

| Area | Rule |
|---|---|
| Reception vs Billing | Reception: registration fee, consultation fee, admission deposit. Billing: tests/services, walk-ins, extra deposits, interim/final bills, refunds, TPA. Each closes **their own** counter. Billing never registers or admits. (K07 §2) |
| OP queue | Only **fee-paid** visits join the doctor's queue and get an OP sheet. Emergency first, then token. Discount waiting for approval = not in queue. (K05) |
| Walk-in | A walk-in service bill needs a **registered** patient; outside doctor's name required for outside prescriptions. (K07 §5) |
| IP medicines | Through **ward indents** from the pharmacy shelf, posted to the IP bill; never the pharmacy counter. (K06 §5) |
| IP charges | Never deleted; reversed with a reason. (K06 §5) |
| Lab gate | No sample collected until the bill is paid, credit approved, emergency, package or IP account. No cash in the lab. (K11 §5) |
| Lab report | Verified only by an authorised signatory, not the person who entered the results; one combined report per SID; critical values phoned and logged before release. (K11 §7) |
| Kits vs billed | Reagent use is deducted per sample and reconciled against tests billed; shortages alert the owner. (K11 §10) |
| Store door | All supplier stock enters through the Central Store; the pharmacy never receives supplier bills. (K09) |
| Transfers | A place's stock goes up only when the place confirms; giving less needs a note; refusing needs a reason. (K09 §4) |
| Reports | Reports are for the Owner only. (K16) |
| Services | ECG, injection, nebulisation are done only after payment, package or approved credit. Requested → billed → done is reconciled daily. (K08) |
| Shift | No billing without an open shift; cash counted by denominations; handover accepted or rejected by the next person. (K13) |

## What the client cares about most (in their words, from the review meetings)

1. **No leakage.** Every test, service and medicine that leaves must have a bill. That is why there are reconciliations (services, lab kits, daily stock count, store log).
2. **No silent give-backs.** Refunds, cancellations, discounts above 10%, stock corrections: always a second person.
3. **Money matches every shift.** Expected vs counted, with a reason for every difference.
4. **Simple for counter staff.** Plain words, few clicks, barcode scanners, big tiles on Home.
5. **The owner sees everything** from the dashboard and gets notified of the important things.

## Out of scope (unless the client asks later)

- Live connection to insurers / TPA portals (claims are a recorded workflow only).
- Tally, GST filing or bank reconciliation (records are structured so an export can be added).
- Real OCR or AI reading of supplier bills.
- Multiple hospitals or branches.
- A patient-facing app.

## Quality the client expects

Fast on a normal hospital PC, nothing lost, nothing charged twice, every action traceable to a person, and screens that look like the demo they approved.
