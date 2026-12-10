# 02 — Glossary

Use these words in code, screens and docs. Do not invent synonyms.

| Term | Meaning | In code |
|---|---|---|
| UHID / Patient ID | Unique hospital ID for a patient, `NH-UH-000123`, never reused | `patients.uhid` |
| OP | Outpatient: patient visits and goes home the same day | `op_visits` |
| IP | Inpatient: patient is admitted to a bed | `admissions` |
| IP No | Admission number | `admissions.ip_no` |
| Token | Queue number per doctor per day, e.g. `GM-012` | `op_visits.token_no` |
| Free return | OP return within 48 hours to the same department after a paid consultation, no fee | `visit_type = FOLLOW_UP` |
| Case sheet | Doctor's consultation notes for an OP visit | `consultations` |
| Rx / prescription | Medicines the doctor orders | `orders` + `order_items` (`DRUG`) |
| Investigation | Lab test or scan the doctor orders | `order_items` (`LAB`, `SERVICE`) |
| STAT | Urgent order, do now | `priority = STAT` |
| MLC | Medico-legal case (police case) | `mlc = true` |
| Vitals | BP, pulse, temperature, SpO₂, RR, weight, height, BMI, GRBS | `op_vitals` |
| Bed board | Live map of beds and their state | `beds.state` |
| Indent | A ward's request for medicines from the pharmacy | `ip_indents` |
| Round | Doctor's visit to an admitted patient (posts a visit charge) | `clinical_notes.kind = ROUND` |
| Interim bill | Statement of IP charges so far, during the stay | `bills.bill_type = IP_INTERIM` |
| Final bill | IP bill at discharge | `bills.bill_type = IP_FINAL` |
| Deposit / advance | Money paid in advance against an admission | `payments.kind = DEPOSIT` |
| TPA | Third Party Administrator handling insurance claims | `payers.type = TPA` |
| Pre-auth | Insurer's approval before or during treatment | `claims.preauth_*` |
| Co-pay | Percentage the patient pays even with insurance | `admissions.co_pay_pct` |
| Non-payable | Items insurance never pays (consumables, admission charge…) | `tariff.non_payable` |
| LAMA | Left Against Medical Advice (discharge type) | `discharge_type = LAMA` |
| GRN | Goods Received Note: a supplier delivery entered into stock | `grns` |
| PTR | Price to Retailer: our purchase rate | `batches.ptr` |
| MRP | Maximum Retail Price, GST-inclusive selling price | `batches.mrp` |
| HSN | Tax code for GST | `items.hsn_code` |
| FEFO | First Expiry, First Out: issue the batch that expires first | stock service |
| Batch / lot | One manufacturing batch of an item with its own expiry and price | `batches` |
| Quarantine | Batch blocked from sale or issue | `batches.quarantined` |
| Stock movement | One row per stock in or out; the stock ledger | `stock_movements` |
| Stock correction / adjustment | Fixing stock after damage, expiry or a count difference; needs approval | `stock_adjustments` |
| Walk-in | Customer or patient without a doctor's visit in this system | `orders.source = WALK_IN` |
| Outside prescription | Prescription from a doctor outside the hospital | `orders.source = OUTSIDE_RX` |
| SID | Lab sample ID / barcode | `lab_visits.sid` |
| TAT | Turnaround time for a lab test | `lab_tests.tat_hours` |
| Signatory | Doctor or technologist allowed to verify lab reports | `users.signatory` |
| Counter | A cash desk (Reception, Billing, Pharmacy) | `shifts.counter` |
| Opening float | Cash in the drawer at the start of a shift | `shifts.opening_float` |
| Counter closing / day closing | End-of-day cash count and reconciliation per counter | `day_closings` |
| Business date | The hospital's working day, may differ from the calendar date | `business_days` |
| Owner | The `SUPER_ADMIN` role | `SUPER_ADMIN` |
| MRD | Medical Records Department | `medical_records` |
| ICD-10 | International disease codes used in MRD | `record_codes` |
| NABH | National accreditation standard for hospitals in India | discharge summary sections |
| Common boxes | Shared engines every module uses: orders, bills, payments, shifts, stock movements, approvals | `common` package |
| Business date | IST working day of a counter; set by `BusinessDateService` | `business_date` columns |
| Payment gate | The rule that blocks a lab sample or service until the bill clears (paid, credit approved, emergency, package, IP account) | `OrderAccess` |
| Billing route | How a lab visit is paid: COUNTER, OP_BILL, IP_ACCOUNT, EMERGENCY, PACKAGE | `lab_visits.billing_route` |
| Entry channel / source | How a request reached the lab: OP, IP, EMERGENCY, REFERRAL, SELF, PACKAGE | `lab_visits.source` |
| Tube code | `SID-n`, one per container group | `lab_tubes.code` |
| Accession | Receiving a tube in the lab by scan | `lab_tubes.received_at` |
| Critical value | Result so far out of range that the doctor must be phoned now (flag HH / LL) | `lab_results.flag` |
| Amendment | A changed released lab report; old version kept | `lab_report_versions` |
| Confidential test | e.g. HIV: consent, counselling, restricted view, hand-over in person | `lab_tests.confidential` |
| Notifiable disease | Must be reported to Ni-kshay (TB) / IHIP (IDSP) within 24 h | `lab_tests.notifiable` |
| Kit / lab item | Reagent, card, cartridge, strip, QC vial or tube used per test | `items.item_type = LAB` |
| Lab indent | The lab's request to the store for lab items | `stock_requests` (place = LAB) |
| Blind count | Physical count where the system number is hidden | `stock_counts.blind = true` |
| Par level / keep in lab | Level the lab refills up to | `items.par_level` |
| Reorder level / ask for more | Level that triggers a refill suggestion | `items.reorder_level` |
| On the way | Stock sent by the store, not yet confirmed by the place (LOC-90) | `stock_requests.status = ISSUED` |
| Received short | The place got less than the store sent | `stock_requests.status = SHORT` |
| Direct hand-over | Store gives stock in person with a named receiver (housekeeping) | `receive_mode = DIRECT` |
| Disposition | What happens to a returned unit: RESTOCK, QUARANTINE, WRITE_OFF | `return_items.disposition` |
| Counter authorisation | Admin/Owner types their own login at the counter to allow a bigger discount | `bills.discount_authorized_by` |
| Credit | Unpaid balance allowed with Owner approval (registered patients only) | `bills.credit_status` |
| Emergency billing | Services start now, money collected later, owner alerted | `bills.credit_type = EMERGENCY` |
| Enrolment | A patient's purchase of a package, valid for N days | `package_enrolments` |
| Extras | Services billed during a package that the package does not cover | computed |
| Clearance | Pharmacy / nursing sign-off before discharge | `admissions.pharmacy_cleared_at` |
| Bed stay | One period in one bed (from, to) | `ip_bed_stays` |
| 24-hour block | Bed billing period from the admission time | computed (K19 §3) |
| Handover | Cash passed from one shift to the next person, accepted or rejected | `shifts.handover_to` |
| Denominations | Count of each note/coin (₹500 … ₹1) | `shift_denominations` |
| Workstation | A computer registered for a role | `workstations` |
| Leakage | Stock or services given without a bill; found by reconciliations | reports |
| Prototype / demo | The approved JavaScript demo in `reference/prototype/`; UI and workflow reference only | — |
| K file | A knowledge file in `docs/knowledge/` (K01–K20) | — |
