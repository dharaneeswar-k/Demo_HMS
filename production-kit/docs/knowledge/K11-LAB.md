# K11 — Laboratory (BRD Module 06)

Owner: **D**. This is the biggest module. The full specification is [source/LAB_MODULE_SPECIFICATION.md](source/LAB_MODULE_SPECIFICATION.md) (40 sections, MySQL schema §24, REST API §25, 116 acceptance tests), plus [source/LAB_COMPLIANCE_AUDIT.md](source/LAB_COMPLIANCE_AUDIT.md) and [source/LAB_PHASE2_SPECIFICATION.md](source/LAB_PHASE2_SPECIFICATION.md). This file is the map; **build from the source**.

## 1. Goals [DOC][CLIENT]
- No test without a bill or an approved route (credit, emergency, IP, package).
- **No cash inside the lab.**
- Every sample identified by **barcode** from collection to report.
- Results **flagged automatically**, **verified** by an authorised signatory, **one combined report per visit (SID)**.
- Reports delivered on WhatsApp / SMS / email or handed over, with a log.
- **Reagent kits used are compared with tests billed** ("kits used vs billed") to catch tests done without a bill.

## 2. Identifiers

| Id | Format | Example |
|---|---|---|
| SID (one per lab visit) | 8-digit running number, never reused | `04010063` |
| Token (OPD only) | running number per business day | `9` |
| Tube code | `SID-n` (n per container group) | `04010063-2` |
| Lab order | `ORD-` + 5 digits | `ORD-00164` |
| Report number | `LR-<year>-` + 5 digits, at verification | `LR-2026-00091` |
| Lab visit (internal) | `LV-` + 5 digits | `LV-00063` |

Barcodes: **Code 128** (scanners in keyboard-wedge mode). On the bill (SID), tube labels, request sheet, report header, patient card. [PROD] QR on the report linking to a verification page.

## 3. Entry channels

| Channel | Who orders | Prescription | Billing route | Collected at |
|---|---|---|---|---|
| A. **OP** hospital doctor | OP doctor | not needed | COUNTER / `OP_BILL` (pay first) | OPD token |
| B. **IP** ward | ward doctor / nurse | not needed | `IP_ACCOUNT` (no counter) | bedside |
| C. **EMERGENCY** | duty doctor | not needed | `EMERGENCY` (collect later, owner alerted, STAT) | casualty |
| D. **REFERRAL** outside prescription | Reception | **required** (photo/PDF ≤ 8 MB) + **referring doctor** | COUNTER | OPD token |
| E. **SELF** request | Reception | none; tests marked *prescription required* are **blocked** | COUNTER | OPD token |
| F. **PACKAGE** | package | not needed | `PACKAGE` (₹0 covered) | OPD token |

Every place a lab test is billed or charged (Hospital Bill, OP bill, IP folio charge, Ward Lab Order) creates the lab order through **one** routine (`createLabVisit`). Lab price comes from the **Lab Test Master** only (LR-31).

## 4. Billing checks (V-1 … V-11)
Patient selected · at least one line · cashier has an open shift · REFERRAL needs prescription + referring doctor · SELF cannot include `rxRequired` tests · consent ticked for `consentRequired` tests · discount ≤ 10% unless approved · payments ≤ total · unpaid needs Credit/Emergency + reason · Emergency allowed in setup.

## 5. Payment gate (LR-3)

| Situation | Shown | Collect? |
|---|---|---|
| Paid | Paid | ✔ |
| Credit waiting | Credit awaiting owner | ✗ |
| Credit approved | Credit approved | ✔ |
| Emergency | Emergency | ✔ |
| Part paid, no credit | Payment pending | ✗ |
| All covered by package | In package | ✔ |
| IP ward order | IP account | ✔ |
| Cancelled | Cancelled | ✗ |

Evaluated live: paying or approving credit moves the visit into the queue at once.

## 6. Collection
- **OPD token queue**: priority (STAT → Urgent → Routine), then token. **Call** → display shows "Now calling 7". Unpaid visits are in *Payment pending*, not in the queue.
- **Lab token display** (`/lab/display`): only today's counter tokens with payment cleared and a tube still to collect; **tokens only, no names**; Now calling (large), Also called (up to 3), Next in line (up to 10, priority tiles red, +N more). Clock every 5 s, redraw every 30 s and on each call.
- **Ward rounds**: IP visits with ward and bed instead of a token; never on the waiting-room screen.
- **Tube grouping** by container: EDTA (lavender: CBC, HbA1c, ESR, blood group), PLAIN (red: LFT, RFT, lipid, thyroid, CRP, NS1, Widal, HIV, electrolytes), FLUORIDE (grey: FBS, PPBS, RBS), URINE (yellow: urine routine, sputum).
- **Labels 50 × 25 mm** printed and **stuck in front of the patient**; request sheet A4.
- **Scan each tube** = collected → orders SAMPLE_COLLECTED, **reagent kits deducted** (`USED_TEST` + 1 tube). Wrong-patient label → error.

## 7. Receive, reject, results, verify
- **Receive** by scan; **no results before receipt** (LR-4).
- **Reject** (haemolysed, clotted, insufficient, wrong container, mislabelled, too old, contaminated) → orders back to READY, results cleared, kit use relabelled **REPEAT**, OPD back to queue, notify.
- **Results**: all parameters required; previous result shown (delta); save → RESULTED.
- **Flags**: `LL` < critLow, `HH` > critHigh, `L` < low, `H` > high, text not matching expected → `A` (printed `*`).
- **Reference range** chosen by sex, age on the collection date and pregnancy; the range used is frozen on the order (LR-29).
- **Critical value** → alert lab + Super Admin; a **logged phone call with read-back** is required before verification; owner alerted after 15 min (LR-28).
- **Verify**: only users with `lab.verify` **and** marked **authorised signatory** (qualification + council reg. no. + signature); **the person who entered cannot verify** (second-person rule, on by default). → report number, COMPLETED, patient timeline.
- **Corrections** need a reason and keep old → new (LR-24). A released report changes only by **amendment** (AMENDED title, old version kept, earlier recipients listed) (LR-25).

## 8. Compliance controls F1–F6
F1 signatories · F2 correction history · F3 amended reports · F4 **confidential tests** (e.g. HIV: consent with counsellor at billing, results hidden from non-lab roles, hand-over in person after counselling only, every view audited, no WhatsApp/SMS/email) · F5 **notifiable diseases** (TB → Ni-kshay, IDSP → IHIP within 24 h; Notification Register) · F6 critical call log + age/sex/pregnancy ranges. Report prints the Clinical Establishment Reg. No.

## 9. Report and delivery
- **One combined report per SID** (A4): letterhead, SID barcode, patient block, per-test tables with flags, legend, signatures, "End of report". Partial report when some tests pending. Reprints marked "Duplicate copy", page x of y.
- Channels: **WhatsApp** (demo click-to-send `wa.me`; [PROD] **WhatsApp Cloud API** with an outbox table, worker, retries 1 min / 5 min / 30 min / 2 h, webhook signature check, opt-in, utility template), SMS (DLT-registered template, India), email (SMTP + PDF), **counter hand-over** (blocked while a balance is due; who collected), IP record (automatic).
- Uncollected list after 15 days. Templates REPORT_READY, REPORT_READY_DOCTOR, SAMPLE_REJECTED (placeholders `{name} {sid} {tests} {hospital} {days} {phone} {doctor} {link}`).
- Report desk tabs: Ready · Partial · Sent · Handed over · Not collected.

## 10. Lab stock (reagents, cards, strips, QC, tubes)
Everything comes from the **Central Store**. Lab asks → store issues (FEFO lots, store down) → lab confirms (lab up) → used per test automatically.
- Kinds: analyser reagents (per test, opened life), cartridges, rapid cards, strips, QC controls (1 vial used when opened), tubes (1 per tube).
- Item master: name, kind, unit, pack label, pack size, storage (ROOM / COLD 2–8 °C / FROZEN), opened life days, "ask for more" level, "keep in lab" level (must be > ask level), store min, unit cost, supplier, container, active.
- Ledger types: `SUPPLIER_IN, ISSUE_OUT, STORE_WASTE` (store), `ISSUE_IN, USED_TEST, USED_QC, REPEAT, WASTAGE, EXPIRED, COUNT_ADJUST` (lab). Balance = Σ movements. Expired lots never issued or used. A billed test with no stock on record still records the use (patient care never waits).
- Lab indent: REQUESTED → ISSUED → RECEIVED | SHORT; REJECTED; CANCELLED. Suggested packs = ceil((keep − balance − requested − on the way) ÷ pack size), at least 1.
- Open packs: use-by = min(opened + days, lot expiry).
- **Blind count**: system number hidden; shortage → `COUNT_ADJUST` on oldest lots, owner alerted ("check for tests run without a bill"), owner reviews.
- **Reconciliation** formulas in K19 §8.

## 11. TAT targets (demo)
NS1 1 h · FBS, PPBS, urine, HIV 2 h · Widal, CRP 3 h · CBC 4 h · LFT, RFT, HbA1c, lipid 6 h · thyroid 8 h. Report due = latest of (bill time + TAT). "Over TAT" shown in red. [PROD] STAT target ≤ 60 min.

## 12. Lab Test Master (`labtest.manage`: Admin, Super Admin)
Fields: code, name, category, sample, container, TAT, price, active, rxRequired, consentRequired, confidential, notifiable (+ programme), parameters (name, unit, type numeric/text, low, high, critLow, critHigh, expected text, ranges by sex/age/pregnancy), kits used per test (qty). Tests are stopped, never deleted. Every change audited with version and reason; price change notifies Reception, Lab, Admin.

## 13. State machines
Order: REQUESTED / ON_HOLD / READY → SAMPLE_COLLECTED → RESULTED → COMPLETED; reject → READY; CANCELLED.
Visit (derived, never stored, in this order): CANCELLED, HANDED_OVER, SENT/READY, PARTIAL, ON_HOLD, IN_LAB, COLLECTING, WAITING.
Token: WAITING → CALLED → DONE.
Message: READY_TO_SEND → SENT_VIA_LINK | QUEUED_FOR_SERVER → SENT → DELIVERED → READ | FAILED; HANDED_OVER; POSTED_TO_IP_RECORD.

## 14. Rules LR-1 … LR-35
The numbered rules are in source §19 and §39.2. Treat each as an acceptance test. Most important: LR-2 (only through a bill or IP order), LR-3 (payment gate), LR-4 (no results before receipt), LR-7 (one SID per visit), LR-12 (IP charges posted at final bill), LR-18 (no cancel after results), LR-19 (kits vs billed), LR-23 (signatory + second person), LR-28 (critical call), LR-31 (one price).

## 15. Phase 2 (not now)
Delta checks and auto-verification, QC Levey-Jennings / Westgard, analyser interface (HL7/ASTM), send-out tests, home collection, microbiology, histopathology, blood bank, patient portal/ABHA, Tamil messages, referral statements (see the legal note), token audio.
