# K08 — Service Management (Module 07) and Package Management (Module 10)

Owner: **S**. Prototype: `hospital.js` (orders, packages), `modules/service-counter.js`, `modules/packages.js`.

## 1. Service orders

An **order** is one unit of one service for one patient (2 injections = 2 orders). Lab tests are orders too (category LAB) and follow K11.

Categories: **LAB, ECG, INJECTION, NEBULIZATION, OTHER, PACKAGE** (hospital bill); tariff groups INVESTIGATION, PROCEDURE, OT, NURSING_SERVICE, OTHER (OP/IP tariff). See K20 §3 for merging the two lists.

### Life of an order
```
REQUESTED (doctor advice, not billed)
   │ billed
   ▼
ON_HOLD (payment not cleared) ──paid / credit approved──► READY ──service done──► COMPLETED
   ▲                                                      │
   └─────────────── credit rejected ──────────────────────┘
REQUESTED ─► CANCELLED (withdrawn with reason)    READY/ON_HOLD ─► CANCELLED (bill cancelled)
```

Access check (`orderAccess`) — can the service counter do it?

| Situation | Label | Allowed |
|---|---|---|
| Cancelled | Cancelled | ✗ |
| Not billed | Not billed | ✗ |
| Covered by a package | In package | ✔ |
| Emergency credit | Emergency | ✔ |
| Credit approved, balance left | Credit approved | ✔ |
| Fully paid | Paid | ✔ |
| Credit waiting for the owner | Credit awaiting owner | ✗ |
| Balance due, no credit | Payment pending | ✗ |

### Doctor requests before billing
`service.request` (doctor, lab, service counter, nurse via OP/IP) records advised services as REQUESTED and notifies Reception "Bill needed — <patient>". Reception sees them under **"Advised by the doctor — not billed yet"** and adds them with one click; the bill **reuses** those order rows (no duplicates).

### Service Counter (`/services`, Service Counter role)
Worklist of READY orders (ECG, injection, nebulisation, other) with the access label. **Mark done** (notes) → COMPLETED, performer and time recorded. Refused when payment is not cleared ("Send the patient to the main counter").

### Reconciliation (`/services/reconciliation`, owner) — leakage control [DOC]
Per category and date range: **requested, unbilled, billed, cleared, completed, pending, value**, plus the list of unbilled requests. "Requested but never billed" and "completed but not cleared" are leaks.

## 2. Packages

### Catalogue (demo)

| Id | Package | Price | Valid (days) | Includes |
|---|---|---|---|---|
| PKG-0001 | Hernia Surgery Package | ₹1,00,000 | 30 | 2 pre-op consultations, CBC, RFT, FBS, ECG, surgeon fee, OT, anaesthesia, 3 day-care bed days, 3 dressings, suture removal, 6 injections, IV cannulation |
| PKG-0002 | Master Health Check-up | ₹2,500 | 2 | CBC, LFT, RFT, lipid, FBS, PPBS, HbA1c, thyroid, urine, ECG, physician review |
| PKG-0003 | Diabetes Check-up | ₹1,200 | 2 | FBS, PPBS, HbA1c, RFT, lipid, urine, physician review |

Package master: id, name, price, validity days, included services with quantity, medicine allowance [future], active. Edit: `package.manage` (owner).

### Selling and using
- Sold as a line on a hospital bill → **enrolment** (`PP-…`): package, patient, bill, start, valid until (start + validity − 1 day), status ACTIVE.
- While ACTIVE and valid, the patient's later bills price included services at **₹0** ("In package") up to the remaining quantity; anything beyond is billed normally (**extras**).
- Lab visit `billingRoute = PACKAGE` when **all** its lab tests are covered (no payment wait).
- **Usage**: included / used / remaining per service. **Extras**: lines billed to the patient during the package period not covered.
- **Settlement** (`settlePackage`): final statement of usage and extras; enrolment → SETTLED.
- Cancelling the bill that sold a package is blocked once the package has been used.
- Medicine allowance posts from IP ward indents once IP is live [DOC, not built].

Enrolment states: ACTIVE → SETTLED; ACTIVE → CANCELLED (bill cancelled); expired = valid until < today (derived).

## 3. API (target)

| Method | Path | Permission |
|---|---|---|
| POST | `/api/v1/orders/requests` | `service.request` |
| POST | `/api/v1/orders/{id}/withdraw` | `service.request` |
| GET | `/api/v1/orders?status=&category=` | `orders.view` |
| POST | `/api/v1/orders/{id}/complete` | `service.work` |
| GET | `/api/v1/orders/reconciliation?from=&to=` | `management.view` |
| GET/POST/PUT | `/api/v1/packages` | `package.view` / `package.manage` |
| GET | `/api/v1/packages/enrolments/{id}` (usage, extras) | `package.view` |
| POST | `/api/v1/packages/enrolments/{id}/settle` | `package.sell` |
