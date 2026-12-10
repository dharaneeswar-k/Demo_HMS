# Nallam Hospital HMS — Central Store Module Specification

**Module:** BRD Module 05 — Central Store & Stock (with links to 04 Pharmacy, 06 Laboratory, 03 IP, 13 Dashboard and 14 User Management)
**Document type:** Functional + technical specification (build reference)
**Version:** 1.0 · **Status:** Baseline from the demo on branch `feature_d` (29 Nov 2026) · **Audience:** product owner, backend & frontend developers, QA, the hospital's store in-charge

> The demo (HTML/JS + JSON) is the **reference implementation** of every rule in this document. Production must reproduce the same flow, states and rules on a real backend (Spring Boot + MySQL). Where production must do *more* than the demo, it is marked **[PROD]**.

---

## Table of contents

1. [Purpose and scope](#1-purpose-and-scope)
2. [Glossary](#2-glossary)
3. [Actors, roles and permissions](#3-actors-roles-and-permissions)
4. [Places (stock locations)](#4-places-stock-locations)
5. [Item types](#5-item-types)
6. [End-to-end flow](#6-end-to-end-flow)
7. [Receive Stock (GRN)](#7-receive-stock-grn)
8. [Store Stock screen](#8-store-stock-screen)
9. [Store → Pharmacy](#9-store--pharmacy)
10. [Store → Lab](#10-store--lab)
11. [Stock Requests from other places](#11-stock-requests-from-other-places)
12. [My Stock (places)](#12-my-stock-places)
13. [Stock Corrections](#13-stock-corrections)
14. [Expiry & Batches](#14-expiry--batches)
15. [Store Log](#15-store-log)
16. [Item List, Suppliers, Barcode Labels, Stock History](#16-item-list-suppliers-barcode-labels-stock-history)
17. [State machines](#17-state-machines)
18. [Business rules — consolidated](#18-business-rules--consolidated)
19. [Alerts and notifications](#19-alerts-and-notifications)
20. [Audit trail](#20-audit-trail)
21. [Data model](#21-data-model)
22. [Configuration](#22-configuration)
23. [Screens and menu](#23-screens-and-menu)
24. [Acceptance tests](#24-acceptance-tests)
25. [Open items / not built](#25-open-items--not-built)
26. [Demo code map](#26-demo-code-map)
27. [Change log](#27-change-log)

---

## 1. Purpose and scope

### 1.1 Purpose
The Central Store is the **only door for stock into the hospital**. Everything bought from a supplier — medicines, consumables, lab reagents, cleaning and office items — is received here, checked, and then sent to the place that uses it (pharmacy, lab, wards, front office, housekeeping). The module makes sure that:

- every unit can be traced from the supplier's bill to the place that used it;
- stock is never typed in — a balance is always the sum of its movements;
- nothing leaves the store without someone giving it and someone receiving it;
- mistakes in stock are corrected only with a reason and with approval from the Admin or the Owner.

### 1.2 In scope
- Receiving supplier deliveries (GRN) with invoice, photos, batches, expiry, MRP/rate; CSV / Excel import; GST e-invoice QR.
- Four item types in one bill (medicine, consumable, lab item, general item).
- Store → Pharmacy (bulk transfer and answering pharmacy requests).
- Store → Lab (bulk transfer with refill suggestions and answering lab requests).
- Requests from any other place (wards, front office, housekeeping …) and direct hand-over.
- Place stock ("My Stock"): use, waste, return to store.
- Stock corrections with Admin / Owner approval.
- Quarantine, expired write-off, return to supplier.
- Store Log — automatic record of every hand-over.
- Alerts for the store's own work.

### 1.3 Out of scope (phase 1)
- Purchase orders, quotations and supplier payments (accounts).
- Selling to patients (that is the Pharmacy module).
- Reports and business dashboards for the store user — reports are for the Owner only (see §3).

---

## 2. Glossary

| Term | Meaning |
|---|---|
| **GRN** | Goods Receipt Note — one supplier delivery (one bill). |
| **Batch** | A lot of one item with one batch number, expiry, MRP and rate. |
| **Lot** | Same as batch, for lab items (lab ledger). |
| **Movement** | One ledger line: qty in / out, balance before / after, place, user, reason, reference. |
| **Place** | A stock location (Store, Pharmacy, a ward, a department). |
| **On the way** | Stock that has left the store but the receiving place has not confirmed yet (location `LOC-90`). |
| **PTR** | Price to retailer — the rate the hospital pays. |
| **FEFO** | First expiry, first out — the batch that expires first is given first. |
| **Correction** | Change of system stock to match a physical count (Stock Adjustment). |
| **High value correction** | More than 50 units or ₹5,000 (configurable). |

---

## 3. Actors, roles and permissions

### 3.1 Actors
| Actor | Login (demo) | What they do here |
|---|---|---|
| Store in-charge | `store` | Receives stock, sends to pharmacy / lab / places, raises corrections, manages batches, items and suppliers. |
| Pharmacy staff | `pharmacy` | Sees stock, asks the store for stock, raises corrections for the pharmacy shelf. |
| Lab | `lab` | Asks for lab items, confirms what arrived (Lab module). |
| Reception / Nurse / other places | `reception`, `nurse` | Ask the store for their place, confirm arrivals, record use. |
| Admin | `admin` | **Approves or rejects stock corrections.** |
| Owner (Super Admin) | `owner` | Everything, including high-value GRN approval, corrections and **Reports**. |

### 3.2 Permission codes
| Code | Meaning |
|---|---|
| `inventory.view`, `batch.view`, `movement.view`, `medicine.view`, `supplier.view`, `grn.view` | See stock, batches, ledger, items, suppliers, receipts |
| `grn.create` / `grn.verify` / `grn.post` / `grn.reject` | Make, check, post, reject receipts |
| `grn.approve.exceptional` | Approve receipts with exceptions (Owner) |
| `store.transfer` | Store → Pharmacy, Store Stock, Store Log |
| `stock.issue` / `stock.request` | Store gives to places / a place asks |
| `labstock.issue` | Store → Lab |
| `batch.manage` | Quarantine, write-off, supplier return |
| `medicine.manage`, `supplier.manage` | Item list and suppliers |
| `adjustment.view` / `adjustment.request` | See and raise corrections |
| `adjustment.approve` / `adjustment.approve.exceptional` | Approve corrections / high-value corrections |
| `reports.view` | Reports page |
| `alerts.view`, `alerts.all` | Alerts |

### 3.3 Role matrix (as built)
| Permission | Store | Pharmacy | Admin | Owner |
|---|:-:|:-:|:-:|:-:|
| View stock / batches / items / suppliers / receipts | ✔ | ✔ | — | ✔ |
| Receive, verify, post, reject GRN | ✔ | — | — | ✔ |
| Approve exceptional GRN | — | — | — | ✔ |
| Store → Pharmacy / Store Log | ✔ | view & ask | — | ✔ |
| Store → Lab | ✔ | — | — | ✔ |
| Issue to places | ✔ | — | — | ✔ |
| Batch actions | ✔ | — | — | ✔ |
| Raise correction | ✔ | ✔ | — | ✔ |
| **Approve correction (any size)** | **—** | **—** | **✔** | **✔** |
| **Reports** | **—** | **—** | — | **✔** |

> Change 29 Nov 2026: the store and the pharmacy no longer approve corrections and no longer see Reports.

---

## 4. Places (stock locations)

| Id | Name | Type | Use | Notes |
|---|---|---|---|---|
| LOC-02 | Central Store | STORE | — | All supplier stock lands here |
| LOC-01 | Pharmacy | PHARMACY | SELL | Sells to patients |
| LOC-03 / 04 / 05 | Wards, ICU, OT | WARD | PATIENT | Use is recorded against a patient |
| LOC-06 | Laboratory | DEPT | DEPT | Lab items go through the lab ledger |
| LOC-07 | Front Office | DEPT | DEPT | |
| LOC-08 | Housekeeping | DEPT | DEPT | `receiveMode: DIRECT` — handed over in person, named receiver |
| LOC-09 | Service Counter | DEPT | PATIENT | |
| LOC-90 | On the way | TRANSIT | — | Holding place until the receiver confirms |

Supplier deliveries can be received only at **Store or Pharmacy** (receiving dock list).

---

## 5. Item types

| Type | Examples | Expiry | Sold at pharmacy | Ledger |
|---|---|---|---|---|
| MEDICINE | Tablets, syrups, injections | Required (+ mfg date, MRP) | Yes | `movements` |
| CONSUMABLE | Syringes, gloves, cotton | Optional; MRP defaults to rate | Yes | `movements` |
| LAB | Reagents, rapid cards, tubes, controls | Required; packs; "arrived cold" | No | `kitMovements` (lab ledger) |
| GENERAL | Phenyl, pens, tissue, linen | None; auto batch `GRN-xxxx` | No | `movements` |

Rules: general items never appear in pharmacy billing or refill suggestions; stock without expiry is issued last and never raises expiry alerts.

---

## 6. End-to-end flow

```
Supplier bill ──► RECEIVE STOCK (GRN) ──► check ──► post ──► CENTRAL STORE
                                    │ exceptions
                                    └──► Owner approval ──► post
CENTRAL STORE ──► Store → Pharmacy (bulk / answer request) ───────────► PHARMACY (sells)
              ──► Store → Lab (bulk / answer request) ──► On the way ──► LAB confirms
              ──► Answer a place's request ─────────────► On the way ──► place confirms (or short)
              ──► Direct hand-over (Housekeeping) ───────► named person
PLACE ──► use (patient / department / waste) or return to store
Any place ──► Stock correction ──► Admin / Owner approves ──► ledger
```

---

## 7. Receive Stock (GRN)

### 7.1 Steps (3-step screen)
1. **Bill** — supplier, invoice no. and date, receiving place, invoice file and delivery photos (or *upload later* with a reason).
2. **Items** — lines entered by hand, imported from CSV / Excel, copied from the supplier's last bill, or read from the GST e-invoice QR.
3. **Check & post** — totals, warnings and exceptions; submit / post.

### 7.2 Import
- CSV or Excel; the header row can be under the firm name; Excel dates are read; a totals row is skipped.
- Each row is matched to a medicine / consumable / general item **or a lab item** (by code, by remembered name for that supplier, or by name).
- Names the store matches by hand are remembered per supplier (`itemAliases`, values `M:<id>` or `L:<kitId>`).
- Sample file: `docs/sample-bills/mixed-stock-bill.xlsx` (all 4 types).

### 7.3 Validation — the bill cannot be submitted when
- supplier, invoice no. or invoice date is missing; the same supplier + invoice no. already exists;
- a line has no item, quantity, rate, batch (medicine/consumable/lab) or expiry (medicine/lab);
- mfg date is after today or after expiry;
- documents are missing and "upload later" has no reason.

### 7.4 Exceptions — need the Owner
- supplier inactive; batch already expired or short-dated (≤ 30 days);
- received quantity differs from invoice by more than 10 %;
- bill above ₹2,50,000.

### 7.5 Posting
- Medicine / consumable / general → a batch at the receiving place (same item + batch no. + expiry is merged) and a `PURCHASE_RECEIPT` movement.
- Lab items → a lot in the lab ledger at **STORE**, waiting for the lab.
- The owner is told when a bill is posted (configurable).
- Documents uploaded later never change stock.

---

## 8. Store Stock screen
One screen for the store's own shelf: four sections (Medicines, Consumables, Lab items, General items), low / out / expiring flags, and buttons to **Store Log**, **Receive Stock** and sending out.

---

## 9. Store → Pharmacy

Tabs: **Bulk transfer · Pharmacy requests · Transfer history**.

- **Bulk transfer** — refill suggestions (pharmacy shelf below level) and a sheet of batches; sent in one step, store stock down and pharmacy stock up at once.
- **Pharmacy requests** — what the pharmacy asked for. The store gives all, gives less (**a note is required**), or "Cannot give" (**reason required**).
- **History** — every transfer.
- The pharmacy user sees only "Ask the store" and its own requests.

Rules: whole numbers only; not more than the store has; expired or quarantined batches cannot be sent; all lines succeed or none.

---

## 10. Store → Lab

Tabs: **Bulk transfer · Lab requests · History · Stock**. Opens on *Lab requests* when any are waiting.

- **Refill suggestions** — lab items at or below the lab's reorder level, never more packs than the store has; not suggested again while already on the way.
- Sending (bulk or answering a request) lowers store stock at once; the lab's stock goes up only when the lab **confirms arrival** — anything lost shows as a shortage.
- KPIs: Need lab refill, Requests waiting, On the way, Order from supplier.

---

## 11. Stock Requests from other places

- A user can ask only for **their own place**; lab items only by the Laboratory.
- No item twice; quantities are whole numbers; more than 5,000 is blocked as a likely mistake.
- The store gives all, gives less, or rejects with a reason. Stock moves to **On the way**.
- The place confirms what arrived. If less arrived → **Received short**; the store finds it or writes it off.
- **Direct hand-over** (Housekeeping): given in person, receiver's name recorded, no "on the way".
- The place can cancel only before the store acts.

---

## 12. My Stock (places)
- Record use: *for a patient* (wards — linked to the admission), *department use*, or *damaged / wasted* (note required).
- Unused stock can be **returned to the store** with a reason.

---

## 13. Stock Corrections

### 13.1 Who does what (changed 29 Nov 2026)
| Step | Who |
|---|---|
| Raise a correction (store shelf or pharmacy shelf) | Store, Pharmacy |
| Approve / reject — routine | **Admin or Owner** |
| Approve / reject — high value (> 50 units or > ₹5,000) | **Admin or Owner** (marked *High value*) |

The store and the pharmacy **cannot approve or reject any correction** — not even their own. Stock does not change until the Admin / Owner approves. If the Admin or Owner raises a correction themselves, it is posted at once (recorded as approved by them).

### 13.2 Rules
- Reason (from a list) and a written description are required; an attachment is optional.
- Physical quantity is a whole number ≥ 0 and must differ from the system quantity.
- Approval creates a `STOCK_ADJUSTMENT_IN` / `_OUT` movement at that place only.
- Rejection needs a reason; stock stays as it was.
- The requester is told the decision.

### 13.3 Screen
- Store / pharmacy see **My Corrections Waiting — Sent to the Admin / Owner**; approvers see **Awaiting Your Decision**.
- The Admin's home screen shows a **Stock Corrections** tile with "*n* to approve".

---

## 14. Expiry & Batches
- **Quarantine / release** — reason required; a quarantined batch cannot be sold, transferred or issued.
- **Expired write-off** — only for expired batches with stock left.
- **Return to supplier** — reason required.
- All three need `batch.manage` (store, owner).

---

## 15. Store Log
Built **automatically** from the ledgers — nobody types it. One line per hand-over:

| Time | Item | Qty | To (place) | Who — Gave / Got | Store stock before → after | Ref |
|---|---|---|---|---|---|---|

- Kinds: **Out** (to a place / pharmacy / lab), **Back to store**, **From supplier**.
- "On the way" until the place confirms; then the receiver's name and time appear.
- Filters: period, search, place, kind; CSV export. Store and owner only.
- Check: for every line, after = before − given (or + returned), and the last line equals the store stock now.

---

## 16. Item List, Suppliers, Barcode Labels, Stock History
- **Item List** — all items with their type; general items need no generic name.
- **Suppliers** — details, status, remembered item names, past bills.
- **Barcode Labels** — batch labels (batch, mfg, expiry, MRP).
- **Stock History** — the movement ledger with filters.

---

## 17. State machines

**GRN:** `DRAFT → VALIDATION_REQUIRED ⇄ DRAFT → SUBMITTED → POSTED`; `SUBMITTED → PENDING_APPROVAL (exceptions) → POSTED`; also `REJECTED`, `CANCELLED`, sent back to `DRAFT`.

**Stock request:** `REQUESTED → ISSUED (On the way) → RECEIVED | SHORT (→ resolved)`; `REQUESTED → REJECTED | CANCELLED`.

**Correction:** `PENDING_APPROVAL | PENDING_OWNER_APPROVAL → APPROVED | REJECTED`.

**Lab indent:** `REQUESTED → ISSUED → RECEIVED | SHORT`; `REJECTED`, `CANCELLED`.

---

## 18. Business rules — consolidated
1. Stock enters only through a posted GRN (or opening stock).
2. Balances are the sum of movements; every movement has a reason, user, place and a correct running balance.
3. No negative stock at any place.
4. Store stock cannot be sold at the counter; the pharmacy sells only its own shelf.
5. FEFO for issues; expired and quarantined stock is never issued.
6. A place's stock goes up only when the place confirms (except direct hand-over and pharmacy transfer).
7. Giving less needs a note; refusing needs a reason.
8. Corrections are approved only by the Admin or the Owner.
9. Exceptional receipts are approved only by the Owner.
10. Reports are visible only to the Owner.

---

## 19. Alerts and notifications
| Alert | Goes to (permission) |
|---|---|
| Low / Out of stock, Near expiry, Expired, Pharmacy refill | `inventory.view` |
| GRN pending verification | `grn.verify` |
| GRN discrepancy (needs owner) | `grn.approve.exceptional` |
| Missing documentation / invoice pending | `grn.create` |
| **Stock adjustment approval** | `adjustment.approve` → **Admin, Owner** |
| Stock request waiting, Short arrival | `stock.issue` |
| Lab request waiting, Lab supplies to order | `labstock.issue` |
| Delivery to confirm | the receiving place |

The store does **not** see pharmacy refunds, bill cancellations or cash closing.

---

## 20. Audit trail
Every action writes an audit line: `GRN_SUBMITTED / POSTED / ESCALATED / APPROVED / REJECTED`, `ADJUSTMENT_REQUESTED / APPROVED / REJECTED`, batch actions, transfers, requests. Each has user, time, entity and details.

---

## 21. Data model
| Collection (seed file) | Key fields |
|---|---|
| `grns` (grns.json) | id, supplierId, invoiceNo, invoiceDate, locationId, status, items[], attachments, history[], docsLater |
| `batches` | id, medicineId, batchNo, expiryDate, mfgDate, mrp, ptr, receivedQty, supplierId, grnId, quarantined |
| `movements` (stock-movements.json) | id, batchId, type, qtyIn, qtyOut, prevBalance, newBalance, locationId, reference, userId, reason, at |
| `adjustments` | id, batchId, systemQty, physicalQty, difference, locationId, reason, notes, status, requiresOwner, requestedBy, approvedBy |
| `transfers` (stock-transfers.json) | id, items[], performedBy, receivedBy, status |
| `stockRequests` | id, placeId, lines[], status, by, issuedBy, receivedBy, short |
| `stockUses` | id, placeId, medicineId, qty, purpose, admissionId |
| `labKits`, `labLots`, `kitMovements`, `labIndents` | lab item master, lots, lab ledger (loc STORE/LAB), lab requests |
| `medicines`, `suppliers` (itemAliases), `locations` | masters |

Movement types: `OPENING_STOCK, PURCHASE_RECEIPT, PHARMACY_SALE, STOCK_TRANSFER_IN/OUT, PATIENT_RETURN, SUPPLIER_RETURN, STOCK_ADJUSTMENT_IN/OUT, EXPIRED_WRITE_OFF, SALE_CANCELLATION, IP_ISSUE, IP_RETURN, PLACE_USE`.

**[PROD]** One table per collection; movements append-only; balances as a view or a guarded running total; all multi-step actions in one DB transaction.

---

## 22. Configuration (`settings.approval`)
| Setting | Default |
|---|---|
| `adjustmentQtyThreshold` | 50 units |
| `adjustmentValueThreshold` | ₹5,000 |
| `shortDatedDays` | 30 |
| `discrepancyPctThreshold` | 10 % |
| `highValueThreshold` | ₹2,50,000 |
| `ownerApprovalForExpiredOrShortDated` | true |
| `notifyOwnerOnPost` | true |

---

## 23. Screens and menu
Store user menu: Home · Approvals · Alerts · **Store Stock · Store Log · Stock Requests · Receive Stock · Received Stock · Item List · Store → Pharmacy · Store → Lab · Expiry & Batches · Barcode Labels · Stock Corrections** · Help · Stock History · Stock Insights · Suppliers · Settings.

---

## 24. Acceptance tests
`tests/store.tests.js` — **92 automated tests** (ST-001 … ST-127), run in the browser. Groups: Seed, GRN, Transfer, Correction, Batch, Links, Alerts, Store Stock, Receive, Item types, Requests, My Stock, Store Log, Desks, Access, Screens. See `tests/README.md`.

---

## 25. Open items / not built
| # | Item | Suggestion |
|---|---|---|
| 1 | **Stock Insights** (business dashboard) is still in the store and pharmacy menus | Decide if it counts as a report; if yes, remove `dashboard.view` from both |
| 2 | Admin approves corrections from Stock Corrections, Home and Alerts, but cannot open the **Approvals** page (needs `grn.verify`) | Open Approvals to anyone with an approval permission |
| 3 | No periodic **blind count for the Central Store** — Daily Stock Count is pharmacy only | Add a store count that raises corrections |
| 4 | GRN notifications are assigned to fixed user ids (`USR-0002`, `USR-0003`) | Assign by role in production |
| 5 | Purchase orders, supplier payments | Phase 2 |
| 6 | Duplicate user ids in seed data (nurse / lab) | Owner of Users module to fix |

---

## 26. Demo code map
| File | What it does |
|---|---|
| `assets/js/services.js` | GRN save / submit / post / approve / reject, corrections, batch actions, Store → Pharmacy transfer, ledger writer |
| `assets/js/validation.js` | GRN errors, warnings and owner exceptions |
| `assets/js/grn-import.js` | CSV / Excel import, item matching, remembered names, sample bill |
| `assets/js/stock-items.js` | Item types, places, ids (`STORE_ID`, `PHARMACY_ID`, `TRANSIT_ID`, `LAB_PLACE_ID`) |
| `assets/js/stock-requests.js` | Requests, issue, reject, receive, short, direct hand-over, use, return |
| `assets/js/labstock.js` | Lab ledger, send to lab, lab requests, suggestions |
| `assets/js/store-log.js` | Store Log built from the ledgers |
| `assets/js/alert-rules.js` | Who sees which alert |
| `assets/js/modules/grn.js` | Receive Stock / Received Stock screens |
| `assets/js/modules/store-stock.js` | Store Stock |
| `assets/js/modules/transfers.js` | Store → Pharmacy desk |
| `assets/js/modules/lab/storeside.js` | Store → Lab desk |
| `assets/js/modules/requests.js`, `my-stock.js` | Requests inbox, place stock |
| `assets/js/modules/adjustments.js` | Stock Corrections |
| `assets/js/modules/batches.js`, `labels.js`, `medicines.js`, `suppliers.js`, `movements.js`, `store-log.js` | Other store screens |
| `data/roles.json` | Permissions per role |
| `tests/store.tests.js` | 92 store tests |

---

## 27. Change log
| Date | Change |
|---|---|
| 29 Nov 2026 | Reports removed from store and pharmacy. Corrections approved only by Admin / Owner (store and pharmacy raise only); Admin home tile "Stock Corrections". Version 1.0 of this document. |
| Nov 2026 | Store → Pharmacy and Store → Lab share one desk layout; Store Log; 4 item types in one bill; mixed-bill import; requests from any place with "on the way" and short arrival. |
