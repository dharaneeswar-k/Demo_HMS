# K03 — Permissions

Permissions are short codes such as `pharmacy.bill`. A role is a list of codes. **Every API endpoint checks one code on the server** (`@PreAuthorize("hasAuthority('pharmacy.bill')")`). The screen hides what the user cannot do, but that is only for comfort.

Rules:
- Permission codes are constants in one Java class (`Permissions`) and one TypeScript file (`permissions.ts`), generated from one list. Never type a code as a free string.
- A new feature adds a new code. Never reuse a code for something else.
- The Super Admin has every code. Role permission lists can be edited in User Accounts; the codes cannot.
- "Nobody approves their own request" is checked in the service, not only by permissions.

## 1. Catalogue

### Platform
| Code | Allows |
|---|---|
| `users.manage` | Create users, set roles, reset passwords, lock/unlock, mark lab signatory |
| `settings.manage` | Change hospital settings |
| `network.manage` | Edit allowed IP addresses and workstations |
| `audit.view` | Read the audit log |
| `alerts.view` / `alerts.all` | See own-area alerts / all alerts |
| `approvals.view` | Open the Approvals inbox |
| `dashboard.view` | Stock Insights |
| `management.view` | Management dashboard, services reconciliation |
| `reports.view` | Reports page (Owner only) |
| `catalog.manage` | Hospital Setup: service categories, other services and prices, messaging |
| `messaging.manage` | Messaging templates and provider |

### Patients
| Code | Allows |
|---|---|
| `patient.view` | Search and open patients |
| `patient.register` | Register a patient |
| `patient.edit` | Edit patient details |

### OP / IP / clinical
| Code | Allows |
|---|---|
| `op.view` | OP desk, queue, register, visit, display |
| `op.register` | New OP visit (+ fees) |
| `op.bill` | Collect OP test/service bills |
| `op.cancel` | Cancel a waiting visit |
| `op.consult` | Case sheet, prescription, investigations, complete, advise admission |
| `op.vitals` | Vitals Queue |
| `ip.view` | Bed board, IP list, folio |
| `ip.admit` | Admit |
| `ip.deposit` | Collect deposits |
| `ip.transfer` | Bed transfer |
| `bed.manage` | Reserve, block, mark bed ready |
| `ip.round` | Doctor round notes (posts visit charge) |
| `ip.nursing` | Vitals and nursing notes |
| `ip.charge` | Post / reverse IP charges |
| `ip.indents` / `ip.indent.raise` / `ip.indent.issue` | See / raise / issue ward indents |
| `ip.clear.pharmacy` / `ip.clear.nursing` | Discharge clearances |
| `ip.discharge.initiate` | Start discharge |
| `ip.summary` | Write the discharge summary |
| `ip.bill.interim` / `ip.bill.final` | Interim bills / final bill and settlement |
| `ip.tpa` | Insurance / TPA desk |
| `clinical.masters` | Doctors, beds, tariff, OP/IP rules, payers |

### Billing and cash
| Code | Allows |
|---|---|
| `billing.view` | Billing dashboard, desk, register |
| `billing.walkin` | Walk-in service bills |
| `hbill.create` / `hbill.view` / `hbill.collect` | Hospital bill create / see / collect balance |
| `hbill.cancel.request` / `hbill.cancel` | Ask to cancel / approve cancellation |
| `discount.request` / `discount.approve` | Ask / approve a discount above the limit |
| `credit.approve` | Approve credit, review emergency credit |
| `hospital.closing` / `hospital.closing.verify` | Close own hospital counter / verify closings |
| `hospital.approve` | Billing approvals (discounts, OP refunds) |
| `shift.own` / `shift.report` | Run own shift / shift register and verify |

### Services and packages
| Code | Allows |
|---|---|
| `orders.view` | Service and lab order lists |
| `service.request` | Record a doctor's advice before billing |
| `service.work` | Mark a service done |
| `package.view` / `package.sell` / `package.manage` | See / sell / edit packages |

### Store
| Code | Allows |
|---|---|
| `inventory.view`, `batch.view`, `movement.view`, `medicine.view`, `supplier.view`, `grn.view` | See stock, batches, ledger, items, suppliers, receipts |
| `grn.create` / `grn.verify` / `grn.post` / `grn.reject` | Receipts |
| `grn.approve.exceptional` | Approve receipts with exceptions (Owner) |
| `store.transfer` | Store → Pharmacy, Store Stock, Store Log |
| `stock.issue` / `stock.request` | Store gives to places / a place asks |
| `labstock.issue` | Store → Lab |
| `batch.manage` | Quarantine, release, expired write-off, supplier return |
| `medicine.manage`, `supplier.manage` | Item and supplier masters |
| `adjustment.view` / `adjustment.request` | See / raise corrections |
| `adjustment.approve` / `adjustment.approve.exceptional` | Approve corrections / high-value ones |
| `labels.print` | Barcode labels |

### Pharmacy
| Code | Allows |
|---|---|
| `pharmacy.bill`, `pharmacy.history`, `pharmacy.payment.collect` | Sell, see bills, collect a balance |
| `pharmacy.return.request` / `pharmacy.return.approve` / `pharmacy.refund.exceptional` | Returns |
| `pharmacy.cancel.request` / `pharmacy.cancel` | Cancellation |
| `pharmacy.discount.owner` | Authorise any % at the counter with own login |
| `pharmacy.closing` / `.all` / `.verify` / `.correct` / `.report` | Counter closing |
| `pharmacy.batch.override` | Pick a non-FEFO batch |
| `pharmacy.dashboard` | Sales Insights |
| `stockcount.do` / `stockcount.review` | Daily stock count |

### Lab and MRD
| Code | Allows |
|---|---|
| `lab.work` | Call, collect, receive, reject, enter results |
| `lab.verify` | Verify and release (only if the user is also an authorised signatory) |
| `lab.view` | SID pages, reports, report desk |
| `lab.deliver` | Send reports, hand over |
| `lab.kits` | Lab stock |
| `lab.order.ip` | Ward lab order |
| `labtest.view` / `labtest.manage` | Lab Test Master read / edit |
| `referral.manage` | Referral doctors |
| `mrd.view` / `mrd.manage` / `mrd.review` | Records / change / finalise discharge summaries |

## 2. Role matrix (as built in the prototype)

✔ = has the code. Super Admin has all codes and is not shown.

| Code | ADMIN | RECEPTION | BILLING | PHARMACY | STORE | LAB | SERVICE | MRD | DOCTOR | NURSE |
|---|---|---|---|---|---|---|---|---|---|---|
| patient.view | ✔ | ✔ | ✔ | ✔ | | ✔ | ✔ | ✔ | ✔ | ✔ |
| patient.register | | ✔ | | ✔ | | | | | | |
| patient.edit | | ✔ | | | | | | | | |
| alerts.view | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| approvals.view | ✔ | | | | ✔ | | | | | |
| audit.view | ✔ | | | | | | | | | |
| op.view | | ✔ | ✔ | | | | | | ✔ | ✔ |
| op.register, op.cancel | | ✔ | | | | | | | | |
| op.bill | | | ✔ | | | | | | | |
| op.consult | | | | | | | | | ✔ | |
| op.vitals | | | | | | | | | | ✔ |
| ip.view | | ✔ | ✔ | ✔ | | | | | ✔ | ✔ |
| ip.admit | | ✔ | | | | | | | | |
| ip.transfer, bed.manage | | ✔ | | | | | | | | ✔ |
| ip.deposit, ip.bill.final, ip.bill.interim, ip.tpa | | | ✔ | | | | | | | |
| ip.charge | | | ✔ | | | | | | | ✔ |
| ip.round, ip.discharge.initiate, ip.summary | | | | | | | | | ✔ | |
| ip.nursing, ip.indent.raise, ip.clear.nursing | | | | | | | | | | ✔ |
| ip.indents | | | | ✔ | | | | | | ✔ |
| ip.indent.issue, ip.clear.pharmacy | | | | ✔ | | | | | | |
| billing.view, billing.walkin | | | ✔ | | | | | | | |
| hospital.closing | | ✔ | ✔ | | | | | | | |
| hbill.create, hbill.collect, hbill.cancel.request | | ✔ | | | | | | | | |
| hbill.view | ✔ | ✔ | | | | | | | | |
| discount.request | | ✔ | | ✔ | | | | | | |
| discount.approve | ✔ | | | | | | | | | |
| shift.own | | ✔ | | ✔ | | | | | | |
| package.view | ✔ | ✔ | | | | | | | | |
| package.sell | | ✔ | | | | | | | | |
| orders.view | ✔ | ✔ | | | | ✔ | ✔ | ✔ | | |
| service.request | | | | | | ✔ | ✔ | | | |
| service.work | | | | | | | ✔ | | | |
| lab.order.ip | | | | | | ✔ | ✔ | | ✔ | ✔ |
| lab.work, lab.verify | | | | | | ✔ | | | | |
| lab.view | ✔ | ✔ | | | | ✔ | | ✔ | | |
| lab.deliver | | ✔ | | | | ✔ | | | | |
| lab.kits | ✔ | | | | | ✔ | | | | |
| labtest.view | ✔ | ✔ | | | | ✔ | | ✔ | | |
| labtest.manage | ✔ | | | | | | | | | |
| referral.manage | | ✔ | | | | | | | | |
| mrd.view, mrd.manage | | | | | | | | ✔ | | |
| inventory/batch/movement/medicine/supplier.view | | | | ✔ | ✔ | | | | | |
| grn.view | | | | | ✔ | | | | | |
| grn.create/verify/post/reject, batch.manage, medicine.manage, supplier.manage, store.transfer, stock.issue, labstock.issue | | | | | ✔ | | | | | |
| stock.request | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | | ✔ |
| adjustment.view | ✔ | | | ✔ | ✔ | | | | | |
| adjustment.request | | | | ✔ | ✔ | | | | | |
| adjustment.approve, adjustment.approve.exceptional | ✔ | | | | | | | | | |
| labels.print, dashboard.view | | | | ✔ | ✔ | | | | | |
| pharmacy.bill, .history, .payment.collect, .return.request, .cancel.request, .closing, .dashboard, stockcount.do | | | | ✔ | | | | | | |
| pharmacy.history, .return.approve, .refund.exceptional, .cancel, .discount.owner, .closing.all/.report/.verify/.correct, .batch.override, stockcount.review | ✔ | | | | | | | | | |

Owner-only (Super Admin): `reports.view`, `settings.manage`, `network.manage`, `users.manage`, `credit.approve`, `hbill.cancel`, `grn.approve.exceptional`, `shift.report`, `hospital.approve`, `hospital.closing.verify`, `clinical.masters`, `package.manage`, `catalog.manage`, `messaging.manage`, `management.view`, `mrd.review`, `alerts.all`.

[CONFIRM] Admin cannot open the Approvals page for store corrections unless `approvals.view` covers them (fixed: Admin has `approvals.view`). The **Approvals** page must show every item the user can decide, from any module.
