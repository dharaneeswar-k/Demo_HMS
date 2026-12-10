# K02 — Every screen

Every screen of the prototype, its route, the permission that opens it, and the prototype file to copy the look from. The production React app keeps **the same paths** (without the `#`), so people who used the demo find the same pages.

How to read the table:
- **Route**: prototype hash route. React route = same path.
- **Permission**: checked by the route guard **and** by every API the screen calls. `—` means any signed-in user.
- **Prototype screen**: `reference/prototype/assets/js/modules/<file>.js`.
- **Owner**: D = Dharaneeswar, S = Sujith, Both = shared.

## 1. Shell and common

| Route | Title | Permission | Prototype screen | Owner |
|---|---|---|---|---|
| `/login` | Sign in | — (public) | `app.js` (login) | Both |
| `/home` | Home (per role: tiles, 4 key numbers, "Needs your attention") | — | `home.js`, `home-clinical.js` | Both |
| `/alerts` | Alerts | `alerts.view` | `alerts.js` | Both |
| `/approvals` | Approvals inbox | `approvals.view` | `approvals.js` | Both |
| `/settings` | Settings | — (sections by permission) | `settings.js` | Both |
| `/audit` | Audit Log | `audit.view` | `settings.js` | Both |
| `/profile` | My Profile (change password) | — | `settings.js` | Both |
| `/help` | Help (per-role guide) | — | `help.js` | Both |
| `/users` | User Accounts | `users.manage` | `users.js` | Both |
| `/setup` | Hospital Setup (lab rules, messaging, categories, workstations…) | `catalog.manage` | `setup.js` | Both |

## 2. Patients (Module 01)

| Route | Title | Permission | Prototype | Owner |
|---|---|---|---|---|
| `/patients` | Patients (search list) | `patient.view` | `patients.js` | S |
| `/patients/new` | Register Patient | `patient.register` | `patients.js` | S |
| `/patients/:id` | Patient profile + timeline | `patient.view` | `patients.js` | S |
| `/patients/:id/registration-receipt` | Registration fee receipt | `patient.view` | `op-visit.js` | S |

## 3. Outpatient (Module 02)

| Route | Title | Permission | Prototype | Owner |
|---|---|---|---|---|
| `/op` | OP Desk | `op.view` | `op-desk.js` | S |
| `/op/new` | New OP Visit | `op.register` | `op-visit.js` | S |
| `/op/vitals` | Vitals Queue (nurse) | `op.vitals` | `op-vitals.js` | S |
| `/op/queue` | Doctor Queue | `op.view` | `op-queue.js` | S |
| `/op/visits` | OP Register | `op.view` | `op-desk.js` | S |
| `/op/visits/:id` | OP Visit (case sheet, prescription, investigations) | `op.view` | `op-visit.js` | S |
| `/op/print/:id` | OP sheet / prescription / OP receipt prints | `op.view` | `op-visit.js` | S |
| `/op/display` | Token Display (full screen, TV) | `op.view` | `op-desk.js` | S |

## 4. Inpatient (Module 03)

| Route | Title | Permission | Prototype | Owner |
|---|---|---|---|---|
| `/ip` | Bed Board | `ip.view` | `ip-beds.js` | S |
| `/ip/admit` | Admit Patient (3-step wizard) | `ip.admit` | `ip-admit.js` | S |
| `/ip/admissions` | IP Patients | `ip.view` | `ip-folio.js` | S |
| `/ip/admissions/:id` | Patient Folio (charges, rounds, notes, deposits, interim) | `ip.view` | `ip-folio.js` | S |
| `/ip/admissions/:id/discharge` | Discharge (clearances, final bill, settle) | `ip.view` | `ip-discharge.js` | S |
| `/ip/print/:id` | Admission form, wristband, deposit receipt, final bill | `ip.view` | `ip-discharge.js` | S |
| `/ip/indents` | Ward Indents | `ip.indents` | `ip-indents.js` | S (pharmacy side D) |
| `/ip/tpa` | Insurance / TPA desk | `ip.tpa` | `ip-tpa.js` | S |

## 5. Billing (Module 08) and cash

| Route | Title | Permission | Prototype | Owner |
|---|---|---|---|---|
| `/billing` | Billing Dashboard | `billing.view` | `billing-desk.js` | S |
| `/billing/desk` | Billing Desk (tabs OP bills · Deposits · Interim · Final · Refunds) | `billing.view` | `billing-desk.js` | S |
| `/billing/walkin` | Walk-in Service Bill | `billing.walkin` | `billing-walkin.js` | S |
| `/billing/bills` | Bill Register | `billing.view` | `billing-register.js` | S |
| `/billing/bills/:id` | Bill page (collect, cancel/refund, reprint) | `billing.view` | `billing-walkin.js` | S |
| `/billing/print/:id` | Print bill | `billing.view` | `billing-register.js` | S |
| `/billing/receipt/:id` | Print receipt | `billing.view` | `billing-register.js` | S |
| `/hbill` | Hospital Bill (lab, ECG, injection, nebulisation, other, packages) | `hbill.create` | `hbilling.js` | S |
| `/hbills` | Hospital Bills list | `hbill.view` | `hbills.js` | S |
| `/hbills/:id` · `/hbills/:id/receipt` | Hospital bill · receipt | `hbill.view` | `hbills.js` | S |
| `/hospital/closing` | Hospital Cash Closing | `hospital.closing` | `hospital-cash.js` | S |
| `/hospital/approvals` | Billing Approvals (discounts, refunds) | `hospital.approve` | `hospital-cash.js` | S |
| `/discounts` | Discount Approvals | `discount.approve` | `discounts.js` | Both |
| `/shifts` | My Shift | `shift.own` | `shifts.js` | Both |
| `/shifts/register` | Shift Register | `shift.report` | `shifts.js` | Both |
| `/shifts/:id` | Shift Report | — (own or `shift.report`) | `shifts.js` | Both |

[CONFIRM] The **Hospital Bill** (`/hbill`, Module 08 from `feature_d`) and the **OP bill / Walk-in bill** (from `feature_s`) overlap. Production must have **one** billing flow. See K20 §3.

## 6. Services and packages (Modules 07, 10)

| Route | Title | Permission | Prototype | Owner |
|---|---|---|---|---|
| `/services` | Service Counter | `orders.view` | `service-counter.js` | S |
| `/services/reconciliation` | Services: Requested vs Billed vs Done | `management.view` | `service-counter.js` | S |
| `/packages` | Packages (catalogue + enrolments) | `package.view` | `packages.js` | S |
| `/packages/enrolments/:id` | Package enrolment (usage, extras, settlement) | `package.view` | `packages.js` | S |

## 7. Central Store (Module 05)

| Route | Title | Permission | Prototype | Owner |
|---|---|---|---|---|
| `/store/stock` | Store Stock | `store.transfer` | `store-stock.js` | D |
| `/store-log` | Store Log | `store.transfer` | `store-log.js` | D |
| `/requests` | Stock Requests (inbox / my requests) | `stock.request` | `requests.js` | D |
| `/my-stock` | My Stock (place stock: use, waste, return) | `stock.request` | `my-stock.js` | D |
| `/grn` | Received Stock | `grn.view` | `grn.js` | D |
| `/grn/new` · `/grn/:id/edit` | Receive Stock (3 steps) | `grn.create` | `grn.js` | D |
| `/grn/:id` | GRN details | `grn.view` | `grn.js` | D |
| `/transfers` | Store → Pharmacy | `inventory.view` | `transfers.js` | D |
| `/store/lab` | Store → Lab | `labstock.issue` | `lab/storeside.js` | D |
| `/inventory` · `/inventory/:id` | Stock List · item stock | `inventory.view` | `inventory.js` | D |
| `/medicines` | Item List | `medicine.view` | `medicines.js` | D |
| `/batches` · `/batches/:id` | Expiry & Batches | `batch.view` | `batches.js` | D |
| `/labels` | Barcode Labels | `labels.print` | `labels.js` | D |
| `/movements` | Stock History (ledger) | `movement.view` | `movements.js` | D |
| `/adjustments` | Stock Corrections | `adjustment.view` | `adjustments.js` | D |
| `/suppliers` · `/suppliers/:id` | Suppliers | `supplier.view` | `suppliers.js` | D |
| `/dashboard` | Stock Insights | `dashboard.view` | `dashboard.js` | D |

## 8. Pharmacy (Module 04)

| Route | Title | Permission | Prototype | Owner |
|---|---|---|---|---|
| `/pharmacy/bill` | Pharmacy Sale | `pharmacy.bill` | `billing.js` | D |
| `/pharmacy/bills` · `/:id` · `/:id/receipt` | Pharmacy Bills · bill · receipt | `pharmacy.history` | `bills.js` | D |
| `/pharmacy/returns` | Sales Returns | `pharmacy.return.request` or approve | `pharmacy-returns.js` | D |
| `/pharmacy/closing` | Counter Closing | `pharmacy.closing` | `closing.js` | D |
| `/pharmacy/closing-report` | Counter Closing Report | `pharmacy.closing.report` | `closing.js` | D |
| `/stock-count` | Daily Stock Count | `stockcount.do` or `stockcount.review` | `stock-count.js` | D |
| `/pharmacy` | Sales Insights | `pharmacy.dashboard` | `pharmacy-dashboard.js` | D |

## 9. Laboratory (Module 06)

| Route | Title | Permission | Prototype | Owner |
|---|---|---|---|---|
| `/lab` | Lab Worklist (tabs per step) | `lab.work` | `lab/workbench.js` | D |
| `/lab/display` | Lab token display (TV) | `lab.view` | `labdesk.js` | D |
| `/lab/ward-order` | Ward Lab Order | `lab.order.ip` | `labdesk.js` | D |
| `/lab/visit/:id` | Lab visit (SID page: tubes, results, verify, send) | `lab.view` | `lab/sid.js` | D |
| `/lab/visit/:id/labels` | Tube labels + request sheet | `lab.view` | `labdesk.js` | D |
| `/lab/visit/:id/report` · `/lab/report/:id` | Combined report per SID · single report | `lab.view` | `labdesk.js` | D |
| `/lab/orders/:id` | One lab test | `lab.view` | `lab/sid.js` | D |
| `/lab/reports` | Report Desk | `lab.view` | `labdesk.js` | D |
| `/lab/notifiable` | Notification Register (TB / IDSP) | `lab.view` | `lab/notifiable.js` | D |
| `/lab/tests` · `/lab/tests/:id` | Lab Test Master | `labtest.view` (edit: `labtest.manage`) | `lab/master.js` | D |
| `/lab/stock` | Lab Stock | `lab.kits` | `lab/stock.js` | D |

## 10. MRD, management, reports

| Route | Title | Permission | Prototype | Owner |
|---|---|---|---|---|
| `/mrd` | Medical Records | `mrd.view` | `mrd.js` | D |
| `/mrd/:id` | Medical record | `mrd.view` | `mrd.js` | D |
| `/mrd/summary/:id` · `/print` | Discharge summary · print | `mrd.view` | `mrd.js` | D |
| `/clinical/masters` | Doctors, Beds & Tariff (+ Rules & payers) | `clinical.masters` | `clinical-masters.js` | S |
| `/management` | Management Dashboard | `management.view` | `management.js` | Both |
| `/reports` | Reports | `reports.view` | `reports.js` | Both |

## 11. Menu (sidebar) rules

- Grouped in plain words: **Billing · Patients · Outpatient · Inpatient · Stock · Lab · Business · System**. Rarely used pages go under **More** (configured per role).
- A menu item is shown only if the user has the permission of its route.
- Badges on menu items show counts to act on (e.g. Vitals Queue waiting, Approvals pending, Lab requests waiting).
- Pharmacy menu (as built): Home · Alerts · Patients · My Shift · Ward Indents · **Pharmacy Sale · Pharmacy Bills · Sales Returns · Counter Closing** · Daily Stock Count · Store → Pharmacy · Stock List · Expiry & Batches · Barcode Labels · Help · More (Register Patient, Bed Board, IP Patients, Item List, Stock Corrections, Stock History, Sales Insights, Stock Insights, Suppliers, Settings).
- Store menu (as built): Home · Approvals · Alerts · **Store Stock · Store Log · Stock Requests · Receive Stock · Received Stock · Item List · Store → Pharmacy · Store → Lab · Expiry & Batches · Barcode Labels · Stock Corrections** · Help · More (Stock History, Stock Insights, Suppliers, Settings).
- Admin adds: Approvals, Pharmacy Bills, Sales Returns, Closing Report, Daily Stock Count, Discount Approvals, Stock Corrections, Lab Test Master, Lab Stock, Audit.

## 12. Prints (paper the hospital uses)

| Print | Size | From |
|---|---|---|
| OP sheet with token | A5 | OP visit |
| Prescription | A5 | OP visit |
| OP receipt, registration fee receipt | A5 / 80 mm | OP visit, patient |
| Patient card with barcode | card | Patient |
| Admission form, wristband (red border = allergy), deposit receipt | A4 / band | IP |
| Interim statement, interim bill, final bill | A4 | IP, Billing |
| Hospital bill / walk-in bill / receipt | A5 / A4 | Billing |
| Pharmacy receipt (GSTIN, drug licence) | 80 mm / A5 | Pharmacy |
| Barcode labels (Code 128, batch, mfg, expiry, MRP) | label | Store |
| Tube labels 50 × 25 mm, lab request sheet | label / A4 | Lab |
| Lab report (combined per SID) | A4 | Lab |
| Discharge summary | A4 | MRD / IP |
| Shift report, closing report | A4 | Cash |

Every reprint says **"Duplicate copy"** and counts the prints (audited).
