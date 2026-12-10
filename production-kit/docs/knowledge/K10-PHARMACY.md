# K10 — Pharmacy (BRD Module 04)

Owner: **D**. Complete specification: [source/PHARMACY_MODULE_SPECIFICATION.md](source/PHARMACY_MODULE_SPECIFICATION.md). Read it before building.

## 1. Purpose
Sell medicines and consumables to patients and walk-ins **from the pharmacy shelf only**, batch by batch, first-expiry-first; supply the wards; count money and fast-moving stock every day. Anything that gives money or stock back (refund, cancellation, big discount, count shortage, non-FEFO batch) is decided by the **Admin or Owner**, never the counter.

Stock reaches the pharmacy only through **Central Store → Pharmacy**. The pharmacy never receives supplier bills.

## 2. Pharmacy Sale (`/pharmacy/bill`)
1. **Customer**: registered patient (search / scan card) or **walk-in** (name and phone optional; prescribing doctor optional).
2. **Lines**: medicine search or **barcode scan**: a manufacturer barcode adds the item with the **FEFO batch**; a hospital sticker `NH…` adds **that exact batch**; expired batches are refused. Quantity above one batch spills into the next FEFO batch; above total stock is capped. Another batch only with Admin/Owner (`pharmacy.batch.override`).
3. Optional **line discount** and **bill discount** (shared pro rata).
4. **Payment**: Cash (tendered, change), UPI (reference), Card, Other (TPA / cheque / wallet), split. Each mode can be switched off.
5. **Complete** → `PB-<year>-<5 digits>`, receipt (address, GSTIN, drug licence, footer).

Cannot complete when: no line; registered sale without patient; qty not a whole number > 0; batch expired, quarantined or not on the shelf; batch qty above the shelf (store stock never counts); discount above limit without approval; walk-in pays short; payments above total; disabled mode; **counter already closed** for the business date.
Warnings: batch expiring within 30 days; UPI reference missing; balance left on a registered patient.

**One transaction**: bill + items + payments + `PHARMACY_SALE` movements, all or nothing. Low/out-of-stock alert after the sale if needed.

## 3. Pricing and GST (MRP is GST-inclusive)
```
gross          = qty × MRP
item discount  = gross × line %
bill discount  = (Σ after item discount) × bill %, shared pro rata
line net       = gross − item discount − bill share
taxable value  = line net × 100 / (100 + GST%)
GST            = line net − taxable value     (split CGST = SGST = GST/2 on the receipt)
grand total    = round(Σ line net) to the rupee, round-off shown
```
Refund for returned qty = line net ÷ qty sold × qty returned. Money is `BigDecimal`, 2 decimals, HALF_UP.

## 4. Payments and credit
- **Credit only for registered patients** (name + phone/UHID); bill becomes PARTIALLY_PAID / PENDING. Every unpaid balance is tied to a Patient ID [CLIENT].
- Collect a balance later; never more than due.
- Refunds only on a bill with no balance.
- Registered vs walk-in split shown in Counter Closing, Closing Report, Sales Insights and the owner's closing notification [CLIENT].

## 5. Discounts
Staff limit **10%** [CLIENT]. Above: **request** to Admin/Owner (bill waits; once approved complete with the same items, gross within ₹1) **or counter authorisation** (Admin/Owner types own login). ≥ 10% is reported to Admin/Owner after the sale.

## 6. Returns
Against an active, **fully paid** bill; whole numbers; ≤ sold − returned − pending. Reason, refund mode, condition per unit. **Every return waits for Admin/Owner** (High value above ₹1,000). On approval each unit: **RESTOCK** (only good, unopened units of a sellable batch → `PATIENT_RETURN`), **QUARANTINE** or **WRITE_OFF** (no stock added); refund recorded. Rejection needs a reason. Returns never edit the bill.

## 7. Cancellation
Pharmacy **requests**, Admin/Owner cancels. Reverses **all** stock to the original batches (`SALE_CANCELLATION`) and refunds every payment; bill stays in history as CANCELLED. Blocked when the bill has a return, is already cancelled, or its **counter day is closed** (use a return).

## 8. Counter Closing (per cashier per business date)
- Business date uses `businessDayStartHour` (default 00:00), not browser midnight.
- Expected cash = opening float (₹2,000) + cash collected − cash refunded; UPI/card/other as recorded.
- Enter actual per mode; any difference needs a remark; cash difference above **₹100** alerts Admin/Owner.
- After closing: **billing locked** for that cashier and day; that day's cancellations blocked; owner notified.
- Admin/Owner **verifies** or **corrects** (reason, audited). Closing Report shows all counters and re-checks each closing against live transactions.
States: SUBMITTED → VERIFIED.
[CONFIRM] Q-2: Counter Closing (per day) vs My Shift (per shift) both count cash — pick one process.

## 9. Daily Stock Count [CLIENT]
Once per business date on a suggested list (top sellers). Per item: opening + received − billed = expected; counted; difference; value. A difference needs a remark. **Shortage → Admin/Owner alerted**, count waits for review. No difference → closed at once. **Counts never change stock**; fixes go through Stock Corrections. States: SUBMITTED → REVIEWED.

## 10. Ward indents
Wards raise; the pharmacy issues **from the pharmacy shelf** (FEFO, `IP_ISSUE`) and receives ward returns (`IP_RETURN`). Value posts to the IP bill. Pharmacy clearance at discharge.

## 11. Approvals (Admin or Owner)
Refund/return (any amount) · bill cancellation · discount above limit · non-FEFO batch · counter closing verify/correct · stock count shortage · stock correction. Nobody approves their own request.

## 12. Purchase cost vs sales value [CLIENT]
Cost (PTR) of what was sold vs what it sold for, with margin: Sales Insights, owner Home, *Purchase vs Sales (Daily)* report.

## 13. Settings (defaults)
`businessDayStartHour` 0 · `openingCashFloat` ₹2,000 · `cashVarianceTolerance` ₹100 · payment modes Cash/UPI/Card/Other · refund modes Cash/UPI/Card · `allowCredit` true · `discountLimits.staffPct` 10 · `largeDiscountNotifyPct` 10 · `refund.ownerApprovalAbove` ₹1,000 · `roundToRupee` true · `billPrefix` PB · receipt address/phone/GSTIN/drug licence/footer.

## 14. Not built (phase 2)
Prescription upload and **Schedule H / H1 register** (legally needed for some drugs — [CONFIRM] priority), GST e-invoice for B2B, Tally export.
