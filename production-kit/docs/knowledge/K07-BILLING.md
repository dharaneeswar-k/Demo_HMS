# K07 — Central Billing (BRD Module 08) and Discount Approval (Module 09)

Owner: **S**. Sources: `source/OP_IP_FIELD_GUIDE.md` §7, §12, §15; `source/PROTOTYPE_README.md` (Billing screens); `source/LAB_MODULE_SPECIFICATION.md` §9; prototype `hospital.js`, `hospital-billing.js`, `clinical.js`.

## 1. What billing covers

BRD Module 08 has 9 categories: **Lab, ECG, Injection, Nebulisation, Other services, Packages, Pharmacy, OP, IP**. Pharmacy keeps its own counter and ledger (K10). Everything else is "hospital billing".

Golden rules:
- **No service or test without a bill or an approved exception** (credit approved, emergency, package, IP account) [DOC].
- **No cash in the lab or service counter** [DOC].
- Every hospital bill is against a **registered Patient ID** [CLIENT].
- **Bills are never edited after saving.** Changes are cancellations (with approval) or new bills.
- Every payment and refund is its **own row** (append-only), with mode, amount, reference, user, shift, time.
- Discount limit **10%** for staff; above it the Super Admin decides [CLIENT].

## 2. Who collects what [CLIENT]

| Reception | Billing |
|---|---|
| Registration fee | OP test and service payments |
| New OP visit + consultation fee (also a fee left pending by a discount decision) | Walk-in service bills |
| IP admission + initial deposit | Additional IP deposits |
| Cancelling a waiting visit | IP interim bills and collections |
| Hospital Bill (lab, ECG, injection, nebulisation, other, packages) | IP final bill and settlement |
| | Refunds (pays out approved refunds), Insurance / TPA |

Each closes **their own** hospital cash counter; the Super Admin verifies both. Billing does **not** register patients, create visits or admit.

## 3. Hospital Bill (`/hbill`, from the `feature_d` prototype)

Lines: services (by category), lab tests, packages. Package-covered items become **₹0 lines** ("In package"), split when only part of the quantity is covered.

Validation (bill cannot be saved):
- no patient; no line; a stopped service;
- lab request rules fail (K11 §4: outside prescription, referral doctor, self-request block, consent);
- cashier has **no open shift** (Super Admin excepted);
- discount above the limit without an approved request;
- payments more than the total;
- unpaid balance without **Credit** or **Emergency** + reason; Emergency switched off in setup.
Warnings: UPI/card reference missing; credit goes to the owner; emergency alerts the owner.

On save (one transaction): bill + items + payments; **one order per unit** of each service (reusing doctor-requested orders, no duplicates); lab orders → **one lab visit (SID)**; package lines → **patient enrolment** (valid `validityDays`); discount request marked USED; audit; notifications (credit request, emergency credit, large discount).

Order status after billing: **READY** if the bill clears (paid, credit approved, emergency, package), else **ON_HOLD**. Collecting the balance or approving credit moves ON_HOLD → READY automatically; rejecting credit moves READY → ON_HOLD.

Credit: `{ type CREDIT|EMERGENCY, reason, status PENDING|APPROVED|REJECTED|EMERGENCY }`. Credit only for registered patients. Super Admin raising a credit bill approves it at once.

Cancellation: Reception requests with reason and refund mode → Super Admin decides. **Blocked if any service is RESULTED or COMPLETED**, or a sold package was already used. On approval: refund row for everything paid, bill CANCELLED, all orders CANCELLED, enrolments CANCELLED.

Bill number `HB-<year>-<5 digits>`.

## 4. OP bills (from the `feature_s` prototype)

Kinds: **CONSULTATION** (from New OP Visit), **SERVICES** (investigations/extra services on a visit), **WALKIN** (no visit).

States: UNPAID, PARTIALLY_PAID, PAID, DISCOUNT_PENDING, REFUND_PENDING, REFUND_APPROVED, REFUNDED, CANCELLED.
- created → UNPAID (or DISCOUNT_PENDING when > 10%);
- DISCOUNT_PENDING → UNPAID when the Super Admin decides;
- part payment → PARTIALLY_PAID; full → PAID;
- UNPAID → CANCELLED (visit cancelled, nothing paid);
- PAID → REFUND_PENDING (staff cancel) or REFUND_APPROVED (admin cancels);
- REFUND_PENDING → REFUND_APPROVED (approved) or back to PAID (rejected);
- REFUND_APPROVED → REFUNDED when Billing pays out, **in the mode it was paid**.

Lab tests on an OP bill stay ON_HOLD until the OP bill is PAID (LR-32). Cancelling the visit or refunding cancels tests not yet collected.

Bill number `OB-<year>-<5 digits>`.

## 5. Walk-in Bill (`/billing/walkin`)

For a **registered** patient who comes only for a service: ECG, injection, dressing, nebulisation, X-ray, or a test on an **outside doctor's prescription**. No visit, no token.
1. Find the patient (name, Patient ID, mobile, card). Not registered → send to Reception first.
2. Add services from the tariff.
3. Requested by: patient, or **outside doctor** (name required, prescription note optional).
4. Discount ≤ 10% with reason; above → waits for the Super Admin.
5. Collect now or later from the Billing Desk.
Example: ECG ₹300 + injection ₹100 = ₹400 by UPI; ECG machine down → cancel with reason → refund request → Super Admin → Billing pays ₹400 back by UPI.

## 6. IP money

| Item | Rule |
|---|---|
| Initial deposit | At admission, by Reception |
| Additional deposit | Billing Desk → Deposits, when the balance runs ahead of the deposit by more than ₹3,000 |
| Interim bill `INT-…` | Statement of all charges up to now (bed/nursing in 24-h blocks) − payer share = patient share − paid so far = **due**. Part payments allowed. Payments are IP receipts on the admission (`interim_bill_id` set), so the final bill counts them. A newer interim bill **supersedes** an open one. The final bill **closes** any open interim bill. Refused when nothing is due (print the Interim statement instead). How often: on demand [CONFIRM] |
| Final bill | K06 §8 |
| Settlement | Collect the balance or refund the excess deposit |

Example: charges ₹43,281, deposit ₹15,000 → interim **₹28,281 due**; paid ₹14,141 + ₹14,140 → PAID.

## 7. Billing screens

| Screen | Content |
|---|---|
| **Billing Dashboard** `/billing` | Five worklists at a glance (OP bills to collect, additional deposits, interim bills, final bills, refunds), "Needs attention", today's collections by type, my counter, my receipts |
| **Billing Desk** `/billing/desk` | Tabs **OP bills · Deposits · Interim bills · Final bills · Refunds**, one action per row: Collect, Collect deposit, Make interim bill, Make final bill / Settle, Pay refund |
| **Walk-in Bill** `/billing/walkin` | §5 |
| **Bill Register** `/billing/bills` | Every bill (consultation, services, walk-in, interim, final, hospital bill) and every receipt (registration, OP, deposits, interim payments, settlements, refunds). Search by bill/receipt no., patient name, Patient ID, mobile; date range, type; CSV; reprint |

## 8. Receipts ledger

`hospital_receipts`: kind (PAYMENT / REFUND), source (`REG`, `OP`, `IP`, `HB`), patient, op_bill_id / admission_id / interim_bill_id / hbill_id, mode (CASH / UPI / CARD / OTHER), amount, reference, user, shift, business date, time.
- Separate from the **pharmacy** payment ledger, so pharmacy closings are unaffected.
- UPI/card/other can be net negative on a day (refunds by UPI); **cash can never go negative**.
- Receipt number `RCT-<year>-<6 digits>` [PROD].

## 9. Discounts (Module 09)

| Case | Rule |
|---|---|
| ≤ 10% | Allowed with a reason |
| > 10% | **Request** to the Super Admin (pharmacy: Admin or Owner) with reason; bill waits (DISCOUNT_PENDING). Once approved, the bill is completed with **the same items** (gross within ₹1) |
| Counter authorisation (pharmacy) | Admin / Owner types their own login at the counter |
| ≥ notify % (10%) | Owner notified after the sale |

Discount request states: PENDING → APPROVED → USED; REJECTED; WITHDRAWN.

## 10. Approvals in billing

Billing Approvals (`/hospital/approvals`, Super Admin): discounts above 10% (OP, walk-in, IP), refunds of paid OP/test/walk-in bills, credit, hospital bill cancellations, emergency credit review. They also appear in the main **Approvals** inbox.

## 11. Hospital Cash Closing (`/hospital/closing`)

Per cashier per business date. Expected per mode = receipts − refunds (cash also + opening float). Lists every receipt by name ("Walk-in services payment", "Interim bill payment"…). After closing, the cashier cannot take receipts for that date until the Super Admin re-opens it. Statuses: SUBMITTED → VERIFIED (or re-opened). See K13.

## 12. Accounting scope [DOC]

Internal tally and daily reconciliation. **No** Tally Prime, GST filing or bank reconciliation integration. Records are structured for a future export.

[CONFIRM] Q: merge the Hospital Bill and OP/Walk-in bill into one billing flow (K20 §3).
