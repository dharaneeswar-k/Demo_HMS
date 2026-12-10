# K09 — Central Store (BRD Module 05)

Owner: **D**. The complete specification (27 sections, 92 acceptance tests) is [source/STORE_MODULE_SPECIFICATION.md](source/STORE_MODULE_SPECIFICATION.md). This file is the short version. **Read the source before building any store screen.**

## 1. Purpose
The Central Store is the **only door for stock into the hospital**. Every unit is traceable from the supplier's bill to the place that used it. Stock is never typed in: **a balance is always the sum of its movements**. Nothing leaves without someone giving and someone receiving. Mistakes are fixed only by an approved correction.

Out of scope (phase 1): purchase orders, quotations, supplier payments, selling to patients, reports for the store user.

## 2. Item types

| Type | Examples | Expiry | Sold at pharmacy | Ledger |
|---|---|---|---|---|
| MEDICINE | Tablets, syrups, injections | Required + mfg date + MRP | Yes | stock movements |
| CONSUMABLE | Syringes, gloves, cotton | Optional; MRP defaults to rate | Yes | stock movements |
| LAB | Reagents, cards, tubes, controls | Required; packs; "arrived cold" check | No | **lab ledger** (K11 §9) |
| GENERAL | Phenyl, pens, tissue, linen | None; auto batch `GRN-xxxx` | No | stock movements |

**Medicine ≠ batch.** Expiry, MRP and PTR live on the **batch** only. Item master fields: code, brand name, generic name, composition, strength, form, manufacturer, category, dispensing unit (strip/bottle/vial/piece), pack size, purchase unit + conversion, HSN code, GST %, reorder level, minimum level, storage, manufacturer barcode, active, item type. Categories: Analgesic, Antibiotic, Gastrointestinal, Antidiabetic, Cardiovascular, Respiratory, Vitamins & Supplements, Antiemetic, Dermatology, Ophthalmic/ENT, IV Fluids, Medical Consumables. Stock is held in the **dispensing unit**.

## 3. Receive Stock — GRN (3 steps)
1. **Bill**: supplier, invoice no. and date, receiving place (**Central Store** only), invoice file and delivery photos (up to 10, ≤ 5 MB each), or "upload later" with a reason.
2. **Items**: typed, **CSV / Excel import** (header row may sit under the firm name, Excel dates read, totals row skipped), copy last bill, or **GST e-invoice QR**. Each row matched to an item by code, by a **remembered name for that supplier** (`itemAliases`), or by name.
3. **Check & post**.

Cannot submit when: missing supplier / invoice no / date; duplicate supplier + invoice no; a line without item, qty, rate, batch (medicine/consumable/lab) or expiry (medicine/lab); mfg date after today or after expiry; documents missing without a reason.

**Exceptions → Owner approval**: supplier inactive; batch expired or short-dated (≤ 30 days); received qty differs from invoice by > 10%; bill > ₹2,50,000.

Posting: medicine/consumable/general → batch at the store (same item + batch no + expiry merges) + `PURCHASE_RECEIPT` movement; lab items → lot in the lab ledger at STORE. Owner notified on post. Posted GRNs are **locked**; fixes go through supplier return or correction. Late documents never change stock.

GRN states: DRAFT → VALIDATION_REQUIRED ⇄ DRAFT → SUBMITTED → POSTED; SUBMITTED → PENDING_APPROVAL → POSTED; REJECTED; CANCELLED. Number `GRN-<year>-<4 digits>`.

## 4. Sending stock out

| Desk | How | When stock moves |
|---|---|---|
| **Store → Pharmacy** (tabs Bulk transfer · Pharmacy requests · History) | Refill suggestions (shelf below reorder level), batch sheet, or answer a pharmacy request (give all / give less **with note** / cannot give **with reason**) | Store down and pharmacy up **at once** |
| **Store → Lab** (tabs Bulk · Lab requests · History · Stock) | Refill suggestions (never more packs than the store has; not again while on the way) | Store down at once; lab up **only when the lab confirms** |
| **Place requests** (wards, front office, housekeeping…) | User asks only for **their own place**; no item twice; whole numbers; > 5,000 blocked | Stock goes to **On the way** (LOC-90); place confirms; less arrived → **Received short** (store finds it or writes it off) |
| **Direct hand-over** (Housekeeping) | Given in person, receiver's name recorded | At once |

Rules: whole numbers; not more than the store has; expired or quarantined batches never sent; **all lines or none**. The place may cancel only before the store acts. Pharmacy users only see "Ask the store" and their own requests.

Request states: REQUESTED → ISSUED (on the way) → RECEIVED | SHORT (→ resolved); REQUESTED → REJECTED | CANCELLED.

## 5. My Stock (places)
Record use: **for a patient** (wards, linked to the admission), **department use**, or **damaged / wasted** (note required). Return unused stock to the store with a reason. Movement type `PLACE_USE`.

## 6. Stock Corrections (changed 29 Nov 2026)
- **Raise**: Store, Pharmacy (their own shelf). Reason from a list + written description; attachment optional. Physical qty whole ≥ 0 and different from system.
- **Approve / reject**: **Admin or Owner only**, any size. High value (> 50 units or > ₹5,000) is marked *High value*. Store and pharmacy **cannot approve even their own**. An approver raising one posts it at once (recorded as approved by them).
- Approval → `STOCK_ADJUSTMENT_IN/OUT` at that place only. Rejection needs a reason. Requester notified.
States: PENDING_APPROVAL | PENDING_OWNER_APPROVAL → APPROVED | REJECTED.

## 7. Expiry & Batches
Quarantine / release (reason); quarantined cannot be sold, sent or issued. **Expired write-off** only for expired batches with stock. **Return to supplier** (reason). All need `batch.manage`. Expiry warning threshold 90 days, critical 30 days. Stock without expiry is issued last and never alerts.

## 8. Store Log (automatic, never typed)
One line per hand-over: time · item · qty · to (place) · who gave / who got · store stock before → after · ref. Kinds: Out, Back to store, From supplier. "On the way" until confirmed. Filters: period, search, place, kind; CSV. Check: after = before − given (+ returned); last line = store stock now.

## 9. Other screens
Store Stock (four sections, low/out/expiring flags), Item List, Suppliers (details, status, remembered item names, past bills), Barcode Labels (Code 128 per batch or per GRN: batch, mfg, expiry, MRP; hospital sticker `NH…`), Stock History (ledger with filters), Stock Insights.

## 10. Movement types (shared ledger)
`OPENING_STOCK, PURCHASE_RECEIPT, PHARMACY_SALE, STOCK_TRANSFER_IN/OUT, PATIENT_RETURN, SUPPLIER_RETURN, STOCK_ADJUSTMENT_IN/OUT, EXPIRED_WRITE_OFF, SALE_CANCELLATION, IP_ISSUE, IP_RETURN, PLACE_USE`. Every movement: batch, place, qty in/out, previous and new balance, reference, user, reason, time. **Append-only.** No negative stock at any place.

## 11. Alerts
Low / out of stock, near expiry, expired, pharmacy refill → `inventory.view`. GRN pending verification → `grn.verify`. GRN exception → owner. Missing documents → `grn.create`. Correction approval → Admin, Owner. Request waiting, short arrival → `stock.issue`. Lab request waiting, lab supplies to order → `labstock.issue`. Delivery to confirm → receiving place. The store never sees pharmacy refunds, cancellations or cash.

## 12. Settings (defaults)
`adjustmentQtyThreshold` 50 · `adjustmentValueThreshold` ₹5,000 · `shortDatedDays` 30 · `discrepancyPctThreshold` 10% · `highValueThreshold` ₹2,50,000 · `ownerApprovalForExpiredOrShortDated` true · `notifyOwnerOnPost` true · `expiryThresholdDays` 90 · `criticalExpiryDays` 30.

## 13. Open items (from the source §25)
Stock Insights visible to store/pharmacy (is it a "report"?) · no periodic blind count for the Central Store (add one) · notifications by role not fixed ids · purchase orders and supplier payments (phase 2).
