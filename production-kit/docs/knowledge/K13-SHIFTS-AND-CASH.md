# K13 — Shift Management (BRD Module 12) and cash closings

Owner: **Both** (common box `ShiftService`). Prototype: `assets/js/shifts.js`, `modules/shifts.js`, `modules/closing.js`, `modules/hospital-cash.js`.

## 1. Three cash processes exist in the prototype

| Process | Scope | Who | Where |
|---|---|---|---|
| **My Shift** | per person per shift (pharmacy + main counter) | Reception, Pharmacy (`shift.own`) | `/shifts` |
| **Pharmacy Counter Closing** | per cashier per business date, pharmacy ledger | Pharmacy | `/pharmacy/closing` |
| **Hospital Cash Closing** | per cashier per business date, hospital receipts | Reception, Billing | `/hospital/closing` |

[CONFIRM] Q-2: production should have **one** cash process (recommended: shifts, with the day closing as the sum of the day's shifts). Until decided, build `ShiftService` as the common box and keep the closings as views over it.

## 2. Shift
- Shift names and times from settings (Morning 08–14, Evening 14–20, Night 20–08; **timings not confirmed**).
- Counter: PHARMACY for pharmacy staff, MAIN for others.
- **Start shift**: opening float counted by **denominations** (₹500, 200, 100, 50, 20, 10, 5, 2, 1). Suggested float = cash accepted in a handover today, else the default float (₹1,000). Cannot start with a shift already open or a handover waiting to be accepted.
- **Billing is blocked without an open shift** (Super Admin excepted) [DOC LR-22].
- Every payment and refund the user takes **inside the shift window** is counted automatically, from both ledgers.
- **Close shift**: count cash by denominations. Expected cash = opening float + cash in − cash out. Difference beyond **₹50** (`shiftVarianceTolerance`) needs a note. Optional **handover** to the next person (not self).
- **Handover**: receiver counts and **accepts** (→ HANDED_OVER) or **rejects** with a note (shift re-opens, sender recounts; owner alerted).
- Owner notified on every close: cash, online, refunds, matched / short / excess.
- **Verify** by Super Admin (`shift.report`) → VERIFIED.
- **Payments outside any shift** report (should be zero).

Shift states: OPEN → HANDOVER_PENDING → HANDED_OVER; OPEN → CLOSED → VERIFIED; HANDOVER_PENDING → OPEN (rejected).

Shift summary per mode (CASH, UPI, CARD, OTHER): in, out, net; collected, refunded, online, expected cash, count of payments and refunds.

## 3. Pharmacy counter closing
See K10 §8. Opening float ₹2,000, tolerance ₹100, billing locked after closing, Admin/Owner verify/correct.

## 4. Hospital cash closing
Per cashier per business date: OP fees, registration fees, deposits, interim payments, settlements, refunds. Expected per mode = receipts − refunds (+ float for cash). After closing, no receipts that date until the Super Admin re-opens. States SUBMITTED → VERIFIED (or re-opened). Opening float ₹2,000, tolerance ₹100 (`cashier.*`).

## 5. Rules for every cash process
- Money is `DECIMAL(12,2)`; never floating point.
- A closed day/shift is **locked** in the database (service check + no update path), corrections only by a Super Admin action with reason, audited.
- Cash can never be negative; UPI/card can be net negative (refunds).
- The business date comes from one `BusinessDateService` (IST, configurable day start hour), never from the browser.
- Reports and the Shift Register re-calculate from the payment rows, never trust stored totals blindly (stored totals are a snapshot for audit).

## 6. API (target)
| Method | Path | Permission |
|---|---|---|
| GET | `/api/v1/shifts/current` | `shift.own` |
| POST | `/api/v1/shifts` (start) · `/{id}/close` · `/{id}/handover/accept` · `/reject` | `shift.own` |
| GET | `/api/v1/shifts?from=&to=&userId=` · `/{id}` | `shift.report` (or own) |
| POST | `/api/v1/shifts/{id}/verify` | `shift.report` |
| GET | `/api/v1/shifts/outside?from=&to=` | `shift.report` |
| POST | `/api/v1/pharmacy/closings` · `/{id}/verify` · `/{id}/correct` | pharmacy closing codes |
| POST | `/api/v1/hospital/closings` · `/{id}/verify` · `/{id}/reopen` | `hospital.closing` / `.verify` |
