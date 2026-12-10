# K16 — Dashboards and reports (BRD Module 13)

Owner: **Both**, built in Phase 10 on top of every module. Reports are **Owner only** (`reports.view`) [CLIENT, changed 29 Nov 2026]. Store and pharmacy see their own working lists, not reports.

## 1. Home (every role)
Landing page for everyone: **big task tiles** for that role, **four key numbers**, and a short **"Needs your attention"** list (the role's live alerts and approvals). Examples:
- Reception: register, new OP visit, admit, hospital bill; numbers: today's visits, waiting, fee pending, my cash.
- Billing: the five Billing Desk worklists as tiles and to-dos.
- Doctor: my queue, waiting, completed, IP patients to round.
- Nurse: vitals waiting, indents, beds to clean.
- Pharmacy: sale, bills, returns waiting, closing; numbers: today's sales, bills, low stock, expiring.
- Store: requests waiting, GRNs to post, low stock, lab requests.
- Lab: samples waiting, to receive, to verify, reports to send.
- Admin: Stock Corrections "n to approve", pharmacy approvals, lab master.
- Owner: management summary, approvals, alerts.

## 2. Management Dashboard (`/management`, owner)
- Patients today (new, OP, IP), doctor-wise OP counts and revenue.
- Pharmacy and store: sales, margin (cost vs sales), low stock, expiry value.
- Lab and MRD: tests billed, reports released, critical waiting, kits not matched, kit efficiency, coding overdue.
- Finance: collections **by mode** (cash, UPI, card, other) and **by category** (consultation, lab, ECG, injection, nebulisation, other, packages, pharmacy, IP), registered vs walk-in, counter by counter (Pharmacy, Main counter).
- **Reconciliation alerts** (leakage): services requested not billed, completed not cleared, kit shortages, unexplained kit use, short receipts, cash variances, payments outside shifts.
- OP / IP counts, bed occupancy and consultation revenue.

## 3. Insights (charts)
- **Sales Insights** (`/pharmacy`): sales trend, by mode, top items, registered vs walk-in, purchase cost vs sales value with margin.
- **Stock Insights** (`/dashboard`): stock value, low/out, expiry buckets, movement trend.
[CONFIRM] whether Insights count as reports (then hide from store/pharmacy).

## 4. Reports (`/reports`, owner) — as built
| Report | Area |
|---|---|
| Hospital Collections by Category (Daily) | Billing |
| Services: Requested vs Billed vs Done | Services |
| Lab Kits Used vs Tests Billed | Lab |
| Lab Turnaround Time | Lab |
| Shift Cash & Handover Register | Cash |
| Purchase vs Sales (Daily) | Pharmacy |
| Pharmacy Sales Report | Pharmacy |
| Payment Collection Report | Pharmacy |
| Pharmacy Returns & Refunds | Pharmacy |
| Current Stock Report | Store |
| Low Stock Report · Out of Stock Report | Store |
| Batch-wise Stock Report | Store |
| Near Expiry Report (next 90 days) · Expired Stock Report | Store |
| GRN / Purchase Receipt Report | Store |
| Stock Movement Report · Stock Adjustment Report | Store |
| Supplier-wise Purchase Report | Store |

To add in production: OP register report, IP census and bed occupancy, discharge register, doctor-wise revenue, referral doctor statistics, deposits and refunds register, TPA claims outstanding, credit outstanding (patient-wise ageing), discount register, cancellation register, lab tests by channel, rejection rate, critical value log, MRD coding status, GST summary (HSN-wise) for the pharmacy.

## 5. Rules for every report
- Filters: date range (business dates), and the obvious ones (counter, user, doctor, department, category).
- Totals row; **CSV export**; print; export is audited.
- Computed from the source tables (payments, movements, orders) with indexed queries; p95 under 2 s for one month of data. Heavy reports use read-only views; no report writes data.
- Never show more than the user's permission allows (confidential lab results excluded).
- Every number on a dashboard links to the list behind it.
