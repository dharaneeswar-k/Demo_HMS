# Nallam Hospital HMS — Pharmacy Module Specification

**Module:** BRD Module 04 — Pharmacy (sales counter), with links to 05 Central Store, 03 IP (ward indents), 01 Patients, 09 Discount Approval, 12 Shifts, 13 Dashboard and 14 User Management
**Document type:** Functional + technical specification (build reference)
**Version:** 1.0 · **Status:** Baseline from the demo on branch `feature_d` (29 Nov 2026) · **Audience:** product owner, developers, QA, the pharmacist in-charge

> The demo (HTML/JS + JSON) is the **reference implementation** of every rule here. Production must reproduce the same flow, states and rules on a real backend (Spring Boot + MySQL). Where production must do *more*, it is marked **[PROD]**.

---

## Table of contents

1. [Purpose and scope](#1-purpose-and-scope)
2. [Glossary](#2-glossary)
3. [Actors, roles and permissions](#3-actors-roles-and-permissions)
4. [How stock reaches the pharmacy](#4-how-stock-reaches-the-pharmacy)
5. [End-to-end flow](#5-end-to-end-flow)
6. [Pharmacy Sale (billing)](#6-pharmacy-sale-billing)
7. [Pricing and GST](#7-pricing-and-gst)
8. [Payments and balances](#8-payments-and-balances)
9. [Discounts](#9-discounts)
10. [Returns and refunds](#10-returns-and-refunds)
11. [Bill cancellation](#11-bill-cancellation)
12. [Counter closing](#12-counter-closing)
13. [Daily stock count](#13-daily-stock-count)
14. [Ward indents (IP)](#14-ward-indents-ip)
15. [Stock screens for the pharmacy](#15-stock-screens-for-the-pharmacy)
16. [Approvals — who decides](#16-approvals--who-decides)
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
The pharmacy sells medicines and consumables to patients and walk-in customers from **its own shelf**, and supplies the wards. The module makes sure that:

- only stock on the pharmacy shelf can be sold, batch by batch, first-expiry-first;
- every bill, payment, refund and stock movement is saved together or not at all;
- money at the counter is counted and matched every day;
- anything that gives money or stock back (refund, cancellation, big discount, count shortage) is decided by the **Admin or the Owner**, never by the person at the counter.

### 1.2 In scope
Sale to registered patients and walk-ins; split payments; credit for registered patients; discounts with approval; returns and refunds; bill cancellation; receipts; daily counter closing; daily stock count; ward indents; asking the Central Store for stock; stock corrections (raise only).

### 1.3 Out of scope
- Receiving from suppliers — the **Central Store** is the only door (see the Store specification).
- Reports — Owner only.
- Shift cash (My Shift) belongs to Module 12; it overlaps with counter closing (see §25).

---

## 2. Glossary

| Term | Meaning |
|---|---|
| **Shelf** | Pharmacy stock location `LOC-01`. |
| **MRP** | Selling price per unit; **GST-inclusive**. |
| **FEFO** | First expiry, first out — the batch suggested at billing. |
| **Business date** | The counter's working day (`businessDayStartHour`, default 00:00). |
| **Walk-in** | Customer not registered as a patient. |
| **High-value refund** | Refund above ₹1,000 (configurable). |
| **Disposition** | What happens to a returned unit: RESTOCK, QUARANTINE or WRITE_OFF. |

---

## 3. Actors, roles and permissions

### 3.1 Actors
| Actor | Login (demo) | Does |
|---|---|---|
| Pharmacist | `pharmacy` | Sells, collects balances, raises returns / cancellations / discount requests, closes own counter, counts stock, issues ward indents, asks the store |
| Admin | `admin` | **Approves** refunds, cancellations, discounts, closings, stock counts, batch override, stock corrections |
| Owner | `owner` | Everything the Admin does, plus Reports and all settings |
| Store in-charge | `store` | Sends stock to the pharmacy; **no pharmacy approvals** |

### 3.2 Permission codes
| Code | Meaning |
|---|---|
| `pharmacy.bill`, `pharmacy.history`, `pharmacy.payment.collect` | Sell, see bills, collect a balance |
| `pharmacy.return.request` / `pharmacy.return.approve` / `pharmacy.refund.exceptional` | Raise return / approve / approve high value |
| `pharmacy.cancel.request` / `pharmacy.cancel` | Ask to cancel / cancel (approve) |
| `discount.request` / `discount.approve` / `pharmacy.discount.owner` | Ask / approve a request / authorise any % at the counter |
| `pharmacy.closing` / `.all` / `.verify` / `.correct` / `.report` | Close own counter / any counter / verify / correct / closing report |
| `stockcount.do` / `stockcount.review` | Count / review |
| `pharmacy.batch.override` | Pick a non-FEFO batch |
| `approvals.view` | Open the Approvals page |
| `ip.indents`, `ip.indent.issue` | Ward indents |

### 3.3 Role matrix (as built, 29 Nov 2026)
| | Pharmacy | Admin | Owner | Store |
|---|:-:|:-:|:-:|:-:|
| Sell, bills, collect balance | ✔ | view | ✔ | — |
| Raise return / cancellation / discount request | ✔ | — | ✔ | — |
| **Approve refund (any amount)** | — | ✔ | ✔ | — |
| **Cancel a bill** | — | ✔ | ✔ | — |
| **Approve discount above limit** | — | ✔ | ✔ | — |
| Close own counter | ✔ | — | ✔ | — |
| **Verify / correct a closing** | — | ✔ | ✔ | — |
| Daily stock count | ✔ | — | ✔ | — |
| **Review a stock count** | — | ✔ | ✔ | — |
| Approvals page | — | ✔ | ✔ | ✔ (store items) |
| Reports | — | — | ✔ | — |
| Receive supplier bills | — | — | ✔ | ✔ |

---

## 4. How stock reaches the pharmacy
```
Supplier ──► Central Store (GRN) ──► Store → Pharmacy (bulk transfer or answering a pharmacy request) ──► Pharmacy shelf
```
- The pharmacy **cannot receive supplier bills**; the receiving place list holds the Central Store only.
- The pharmacy asks the store from **Store → Pharmacy → "Ask the store"**.
- Refill suggestions on the store side are based on the shelf's reorder level.

---

## 5. End-to-end flow
```
Patient / walk-in ──► PHARMACY SALE ──► (discount above limit? → request → Admin / Owner) ──► payment ──► receipt
                         │ stock out of the shelf (PHARMACY_SALE)
Return ──► request ──► Admin / Owner approves ──► restock / quarantine / write off + refund
Cancel ──► request ──► Admin / Owner approves ──► all stock back + full refund
End of day ──► Counter closing (cash / UPI / card counted) ──► Admin / Owner verifies
             ──► Daily stock count ──► shortage → Admin / Owner reviews
```

---

## 6. Pharmacy Sale (billing)
1. **Customer** — registered patient (search by name, ID or mobile) or walk-in.
2. **Lines** — medicine + batch (FEFO batch suggested; another batch only with the Admin / Owner), quantity, optional line discount.
3. **Bill discount** — optional, shared across lines.
4. **Payment** — one or more modes; cash tendered and change.
5. **Complete** — bill number `PB-<year>-<5 digits>`, receipt.

### 6.1 The bill cannot be completed when
- no line, or a registered sale without a patient selected;
- quantity not a whole number above 0;
- the batch is expired, quarantined or not on the shelf;
- total quantity of a batch is more than the shelf has (store stock never counts);
- a discount is above the limit without approval;
- payment is short for a walk-in; payments are more than the total; a disabled payment mode is used;
- the cashier's counter is already closed for the business date.

Warnings (not blocking): batch expiring within 30 days; UPI reference not entered; balance left on a registered patient.

### 6.2 Transaction
Bill, bill items, payments and stock movements are written in **one transaction**. If any line fails, nothing is saved. A low / out-of-stock alert is raised when a sale pushes an item below its level.

---

## 7. Pricing and GST
MRP is GST-inclusive. Per line:
```
gross         = qty × MRP
item discount = gross × line %
bill discount = (Σ after item discount) × bill %, shared pro rata
line net      = gross − item discount − bill share
taxable value = line net × 100 / (100 + GST%)
GST           = line net − taxable value
grand total   = round(Σ line net) (round-off shown separately)
```
Refund for a returned quantity = line net ÷ qty sold × qty returned.

---

## 8. Payments and balances
- Modes: Cash, UPI, Card, Other (TPA / cheque / wallet) — each can be turned off.
- Split payment allowed.
- **Credit** only for registered patients, with name and phone / UHID; the bill becomes *Partially paid* / *Pending*.
- Balance collected later from the bill (`collectPayment`); cannot collect more than due.
- Refunds only on a bill with no balance left.

---

## 9. Discounts
- Limit for counter staff: **10 %** (Settings).
- Above the limit, either:
  - **Request** — sent to the Admin and the Owner; the bill waits; once approved it must be completed with the same items (gross within ₹1); or
  - **Counter authorisation** — the Admin or the Owner types their own login on the counter.
- Discount ≥ 10 % is reported to the Admin / Owner after the sale.

---

## 10. Returns and refunds
- Against an active, fully paid bill; whole numbers; not more than sold − already returned − pending.
- Reason (list), refund mode and condition of each unit.
- **Every return waits for the Admin or the Owner** (marked *High value* above ₹1,000).
- On approval each unit gets a disposition: **RESTOCK** (only good, unopened units of a sellable batch — back on the shelf), **QUARANTINE** or **WRITE_OFF**; the refund is recorded.
- Rejection needs a reason; nothing moves, nothing is refunded.

---

## 11. Bill cancellation
- The pharmacy **requests**; the Admin or the Owner cancels.
- Cancel reverses **all** stock to the original batches and refunds every payment.
- Blocked when the bill has a return, is already cancelled, or its counter day is already closed (use a return instead).
- Rejection needs a reason; the bill stays as it was.

---

## 12. Counter closing
- Each cashier closes **their own** counter per business date (Admin / Owner may close any).
- Expected = opening float (₹2,000) + cash collected − cash refunded; UPI / card / other as recorded.
- Each mode's actual amount is entered; any difference needs a remark; cash difference above ₹100 alerts the Admin / Owner.
- After closing, **billing is locked** for that cashier and day; cancellations of that day are blocked.
- The Admin / Owner **verifies** or **corrects** (with reason) the closing. Closing Report shows all counters.

---

## 13. Daily stock count
- Once per business date, on a suggested list (top sellers).
- For each item: opening, received, billed, expected, counted, difference, value.
- A difference needs a remark. A shortage alerts the Admin / Owner; the count waits for **their review**.
- A count with no difference is closed at once.
- Fixing the stock itself is done with a **Stock Correction** (raise only — Admin / Owner approve).

---

## 14. Ward indents (IP)
Wards raise indents; the pharmacy issues them **from the pharmacy shelf** and receives ward returns. Charges reach the IP bill (Module 03).

---

## 15. Stock screens for the pharmacy
| Screen | Use |
|---|---|
| Stock List | Shelf and store quantity per item, batches, expiry |
| Expiry & Batches | Batches near expiry (view; batch actions are the store's) |
| Store → Pharmacy | "Ask the store" and own requests |
| Stock Corrections | Raise a correction for the shelf |
| Daily Stock Count | §13 |
| Barcode Labels, Item List, Stock History, Suppliers, Sales Insights, Stock Insights | Lookups |

Removed from the pharmacy menu on 29 Nov 2026: **Received Stock**, **My Stock**, **Stock Requests**, **Reports**.

---

## 16. Approvals — who decides
| Item | Raised by | Decided by |
|---|---|---|
| Refund / return (any amount) | Pharmacy | Admin or Owner |
| Bill cancellation | Pharmacy | Admin or Owner |
| Discount above limit | Pharmacy | Admin or Owner |
| Non-FEFO batch | Pharmacy | Admin or Owner |
| Counter closing verification / correction | Pharmacy | Admin or Owner |
| Stock count shortage | Pharmacy | Admin or Owner |
| Stock correction | Pharmacy / Store | Admin or Owner |

All of them appear on the **Approvals** page and as alerts for the Admin and the Owner. Nobody approves their own request (an approver who raises a return completes it in one step, recorded as their approval).

---

## 17. State machines
**Bill:** `COMPLETED | PARTIALLY_PAID | PENDING → (collect) COMPLETED`; `→ PARTIALLY_RETURNED → RETURNED`; `→ CANCELLED`.
**Return:** `PENDING_APPROVAL → COMPLETED | REJECTED`.
**Cancellation:** `PENDING → APPROVED | REJECTED`.
**Discount request:** `PENDING → APPROVED → USED`; `→ REJECTED`; `→ WITHDRAWN`.
**Closing:** `SUBMITTED → VERIFIED` (corrections recorded).
**Stock count:** `SUBMITTED → REVIEWED` (or `REVIEWED` at once when it matches).

---

## 18. Business rules — consolidated
1. Only the pharmacy shelf is sold; store stock is never sold at the counter.
2. Expired and quarantined batches are never sold.
3. A bill and everything it moves is saved in one transaction.
4. Walk-ins pay in full; credit only for registered patients.
5. Discount above the limit needs the Admin / Owner.
6. Every refund and every cancellation needs the Admin / Owner.
7. Only good, unopened units of a sellable batch go back on the shelf.
8. A bill with a return cannot be cancelled.
9. After a counter is closed, that day's billing and cancellations are locked.
10. The pharmacy does not receive from suppliers and sees no Reports.

---

## 19. Alerts and notifications
| Alert | Goes to |
|---|---|
| Low stock / Out of stock (after a sale), Near expiry | Pharmacy, Store, Owner |
| Refund approval | **Admin, Owner** |
| Bill cancellation (request / done) | **Admin, Owner** (+ requester on decision) |
| Discount approval / large discount | **Admin, Owner** (+ requester on decision) |
| Cash variance, Daily closing | **Admin, Owner** |
| Stock shortage (count) | **Admin, Owner** |

Notifications go **by role**, not to fixed user ids.

---

## 20. Audit trail
`BILL_COMPLETED`, `BILL_PAYMENT_COLLECTED`, `BILL_CANCEL_REQUESTED`, `BILL_CANCELLED`, `BILL_CANCEL_REJECTED`, `RETURN_REQUESTED / APPROVED / REJECTED`, `DISCOUNT_REQUESTED / APPROVED / REJECTED / APPLIED / WITHDRAWN`, `DAILY_CLOSING_*`, `STOCK_COUNT_SUBMITTED / REVIEWED` — each with user, time and details.

---

## 21. Data model
| Collection (seed file) | Key fields |
|---|---|
| `bills` (pharmacy-bills.json) | id, businessDate, saleType, patientId, cashierId, totals, status, paymentStatus, discountAuthorizedBy, discountRequestId, cancellationId |
| `billItems` | billId, medicineId, batchId, qty, unitPrice, discountPct, gstPct, taxableValue, gstAmount, netAmount |
| `payments` (payment-transactions.json) | billId, kind (PAYMENT / REFUND), mode, amount, tendered, change, reference, businessDate, userId, returnId, cancellationId |
| `pReturns`, `pReturnItems` | return header (reason, refundMode, amount, status, requiresOwner) and lines (qty, condition, disposition, movementId) |
| `cancellations` | billId, reason, status, movementIds, refundTxnIds |
| `discountRequests` | requestedPct, snapshot, status, decidedBy, billId |
| `closings`, `closingPayments` | per cashier per day: expected / actual per mode, status, verifiedBy |
| `stockCounts` | businessDate, items (expected / counted / difference), totals, status |
| `movements` | `PHARMACY_SALE`, `PATIENT_RETURN`, `SALE_CANCELLATION`, `IP_ISSUE`, `IP_RETURN` at `LOC-01` |

**[PROD]** Bill + items + payments + movements in one DB transaction; bill numbers from a sequence per year; payments append-only.

---

## 22. Configuration (`pharmacy-settings.json`)
| Setting | Default |
|---|---|
| `openingCashFloat` | ₹2,000 |
| `cashVarianceTolerance` | ₹100 |
| `paymentModes` / `refundModes` | Cash, UPI, Card, Other / Cash, UPI, Card |
| `allowCredit` | true (registered patients only) |
| `discountLimits.staffPct` | 10 % |
| `largeDiscountNotifyPct` | 10 % |
| `refund.ownerApprovalAbove` | ₹1,000 (marks *High value*) |
| `roundToRupee` | true |
| `billPrefix` | PB |
| `receipt.*` | address, GSTIN, drug licence, footer |

---

## 23. Screens and menu
Pharmacy menu: Home · Alerts · Patients · My Shift · Ward Indents · **Pharmacy Sale · Pharmacy Bills · Sales Returns · Counter Closing** · Daily Stock Count · Store → Pharmacy · Stock List · Expiry & Batches · Barcode Labels · Help · (More: Register Patient, Bed Board, IP Patients, Item List, Stock Corrections, Stock History, Sales Insights, Stock Insights, Suppliers, Settings).

Admin menu adds: **Approvals**, Pharmacy Bills, Sales Returns, Closing Report, Daily Stock Count, Discount Approvals, Stock Corrections.

---

## 24. Acceptance tests
`tests/pharmacy.tests.js` — **21 automated tests** (PT-001 … PT-070): Roles, Sale, Discount, Return, Cancel, Count, Approvals, Screens, Closing. See `tests/README.md`.

---

## 25. Open items / not built
| # | Item | Suggestion |
|---|---|---|
| 1 | **Counter Closing** (pharmacy, per day) and **My Shift** (per shift, pharmacy + reception) both count cash | Decide one cash process; keep the other as a view |
| 2 | **Stock Insights** and **Sales Insights** dashboards are still visible to the pharmacy | Decide if they count as reports |
| 3 | Setting `discountLimits.managerPct` is no longer used (no manager role) | Remove from settings in production |
| 4 | No prescription upload / Schedule H register | Phase 2 |
| 5 | No GST e-invoice for B2B sales | Phase 2 |
| 6 | Duplicate user ids in seed data (nurse / lab) | Users module |

---

## 26. Demo code map
| File | What it does |
|---|---|
| `assets/js/pharmacy-services.js` | Bill validation and completion, payments, discounts, returns, cancellations, closing, daily checks |
| `assets/js/pharmacy-calc.js` | Business date, bill payments / balance, day summary, insights series |
| `assets/js/pricing.js` | Pure pricing / GST functions |
| `assets/js/stock-count.js` | Daily stock count |
| `assets/js/modules/billing.js` | Pharmacy Sale screen |
| `assets/js/modules/bills.js` | Bills list, bill details, receipt, cancellation |
| `assets/js/modules/pharmacy-returns.js` | Returns & refunds |
| `assets/js/modules/closing.js` | Counter closing and Closing Report |
| `assets/js/modules/discounts.js` | Discount Approvals |
| `assets/js/modules/stock-count.js` | Daily Stock Count screen |
| `assets/js/modules/pharmacy-dashboard.js` | Sales Insights |
| `assets/js/approvals.js` | What each user must decide |
| `tests/pharmacy.tests.js` | 21 pharmacy tests |

---

## 27. Change log
| Date | Change |
|---|---|
| 29 Nov 2026 | Version 1.0. All pharmacy approvals (refunds, cancellations, discounts, closing, stock count, batch override) moved from Owner-only to **Admin + Owner**; old "Pharmacy Manager" wording removed; notifications by role; pharmacy menu without Received Stock, My Stock, Stock Requests, Reports; supplier bills received at the Central Store only; Admin gets the Approvals page; 21 pharmacy tests. |
