# K19 — Calculations (formulas with worked examples)

Every formula lives in **one pure function** in the module's `domain` package (no database, no clock — the time is passed in). Each has unit tests with the examples below. All money is `BigDecimal`, scale 2, `RoundingMode.HALF_UP`, except where a rule says "round to the rupee".

## 1. Pharmacy line pricing (MRP includes GST)
```
gross         = qty × MRP
itemDiscount  = gross × linePct / 100
afterItem     = gross − itemDiscount
billShare     = (Σ afterItem) × billPct / 100 × (afterItem / Σ afterItem)   // pro rata
lineNet       = afterItem − billShare
taxable       = lineNet × 100 / (100 + gstPct)
gst           = lineNet − taxable            // CGST = SGST = gst / 2
grandTotal    = round(Σ lineNet, 0)          // round-off = grandTotal − Σ lineNet
```
Example: Dolo 650, MRP ₹30/strip, GST 12%, qty 2, no discount → gross ₹60, taxable ₹53.57, GST ₹6.43 (CGST ₹3.21, SGST ₹3.22 after rounding — the last share takes the rounding difference).
Rounding rule for the bill share: compute all shares, give the leftover paise to the largest line, so Σ shares = bill discount exactly.

## 2. Refund for a pharmacy return
`refund = lineNet / qtySold × qtyReturned` (2 decimals). Sum over lines.

## 3. Bed days in 24-hour blocks [CLIENT]
```
hours  = (billTime − admittedAt) in hours (exact, minutes count)
blocks = floor(hours / 24)
left   = hours − blocks × 24
days   = blocks + (left == 0 ? 0 : left <= halfDayMaxHours ? 0.5 : 1)
// a stay < 24 h: blocks = 0, the same rule
```
With transfers: walk block by block (0–24, 24–48, …, last partial block). For each block, take the hours in each bed category inside it. A full block of 1 day is shared **in proportion to hours**; the last partial block is worth 0.5 or 1 day, shared the same way.
Example: ICU 0–30 h, semi-private 30–58 h. Block 1 (0–24): ICU 1. Block 2 (24–48): ICU 6/24 = 0.25, semi 0.75. Left 48–58 = 10 h > 8 → 1 day, all semi. **ICU 1.25, semi 1.75.** Charge = days × (bed rate + nursing rate): ICU 1.25 × 7,200 = ₹9,000; semi 1.75 × 1,900 = ₹3,325; total ₹12,325.

## 4. OP consultation fee (48-hour rule)
```
if emergency → emergencyFee
lastPaid = latest PAID consultation of this patient in this DEPARTMENT
if lastPaid != null and now − lastPaid.paidAt <= freeReturnHours → 0 (FOLLOW_UP)
else if patient has any earlier visit with this DOCTOR → doctor.revisitFee (REVISIT)
else → doctor.newFee (NEW)
```
Example: paid Mon 10:00; Wed 10:00 (48 h) free; Wed 10:01 → revisit.

## 5. Insurance payer split
```
claimable   = net − nonPayable
copay       = claimable × copayPct / 100
insurerPays = min(approvedAmount, claimable − copay)
patientPays = net − insurerPays
balance     = patientPays − (deposits + payments − refunds)   // negative = refund due
```
Example: net 19,225, non-payable 1,150 → claimable 18,075; co-pay 10% 1,807.50; insurer min(25,000, 16,267.50) = 16,267.50; patient 2,957.50; deposit 5,000 → refund 2,042.50.

## 6. Interim bill
```
chargesToNow = Σ ip_charges (posted − reversed) + bed & nursing (formula 3, billTime = now)
patientShare = chargesToNow − payerShare(formula 5 on chargesToNow)
paidBefore   = Σ IP receipts (deposits + interim payments − refunds)
due          = patientShare − paidBefore      // refuse if due <= 0
```

## 7. Cash expected (shift, counter closing, hospital closing)
```
expectedCash  = openingFloat + Σ cash payments − Σ cash refunds
expected[mode]= Σ payments[mode] − Σ refunds[mode]          // UPI/card/other (may be negative)
difference    = counted − expected                          // note required if |difference| > tolerance
denominationTotal = Σ (note value × count)
```

## 8. Lab kits used vs billed (per item, per date range)
```
testsBilled   = Σ qtyPerTest over lab orders billed or IP-charged in range, not cancelled
testsRun      = Σ qtyPerTest over those orders whose sample was collected
usedForTests  = −Σ USED_TEST (lab)
qc, repeat, waste (WASTAGE + EXPIRED), countLoss = −Σ of those lab movement types
totalConsumed = usedForTests + qc + repeat + waste + countLoss
unexplained   = usedForTests − testsRun        // should be 0
efficiency %  = testsRun / totalConsumed × 100
```
Leakage alert when unexplained > `lab.kitVarianceTolerance`, a count shortage, or a short receipt.

## 9. Lab refill suggestion
`packs = max(1, ceil((parLevel − labBalance − requested − onTheWay) / packSize))` when `labBalance ≤ reorderLevel`.

## 10. Lab flag
```
if critLow  != null and v < critLow  → LL
if critHigh != null and v > critHigh → HH
if v < low → L ; if v > high → H ; else ''
text: equalsIgnoreCase(expected) ? '' : 'A'
```
Range chosen by sex, age (on collection date) and pregnancy; frozen on the order.

## 11. Report due time
`reportDueAt = max over tests (billedAt + tatHours)`.

## 12. Daily stock count
`expected = openingBalance(start of business day) + received − billed (+ returns − issues)`; `difference = counted − expected`; `value = difference × PTR`.

## 13. Discount checks
`allowedPct = user has discount.approve ? 100 : settings.staffPct (10)`; a bill with `pct > allowedPct` needs an APPROVED request with `requestedPct ≥ pct` and the same items (gross within ₹1).

## 14. Low deposit flag
`flag when (patientShareSoFar − paidSoFar) > ip.lowDepositMargin (3,000)`.

## 15. Package pricing
For each billed service, take covered quantity from the patient's ACTIVE enrolments (remaining = included − used) first at ₹0, the rest at the list rate. A line may split into a covered part and a paid part.

## 16. Expiry buckets
`daysLeft = expiryDate − today(IST)`; expired if `< 0`; critical if `≤ 30`; near if `≤ 90`. Short-dated at receipt if `≤ shortDatedDays (30)`. FEFO = order by expiry ascending, then received date; no-expiry stock last.

## 17. GRN exceptions
Qty variance % = `|received − invoiceQty| / invoiceQty × 100` > 10 → owner. Bill total > ₹2,50,000 → owner.

## 18. Correction value
`value = |physical − system| × PTR`; high value if `|difference| > 50` or `value > 5,000`.
