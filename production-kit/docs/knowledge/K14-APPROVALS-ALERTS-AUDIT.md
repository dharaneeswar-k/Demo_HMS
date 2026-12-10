# K14 — Approvals, alerts, notifications and audit

Owner: **Both**. These are platform/common features every module uses. Prototype: `approvals.js`, `alert-rules.js`, `notifications.js`, `services.js` (`audit`).

## 1. Approvals — one inbox

Every request that needs a second person is an **approval request** in one table (`approval_requests`, see the ER diagram D-009). Each module raises a request and reacts to the decision via the `ApprovalDecided` event.

| Type | Raised by | Decided by | On approve | On reject |
|---|---|---|---|---|
| Discount above limit (pharmacy) | Pharmacy | Admin, Owner | Bill can be completed with that % | Reason to requester |
| Discount above limit (OP, walk-in, IP, hospital bill) | Reception, Billing | Super Admin | Bill continues | Bill continues at ≤ 10% |
| Pharmacy return / refund | Pharmacy | Admin, Owner (High value > ₹1,000 marked) | Disposition + refund | Nothing moves |
| Pharmacy bill cancellation | Pharmacy | Admin, Owner | Stock back, refund all | Bill unchanged |
| Non-FEFO batch | Pharmacy | Admin, Owner | Batch allowed | — |
| Pharmacy closing verify / correct | — | Admin, Owner | VERIFIED / corrected | — |
| Daily stock count shortage | Pharmacy | Admin, Owner | REVIEWED with note | — |
| Stock correction | Store, Pharmacy | Admin, Owner | Adjustment movement | Stock unchanged |
| GRN with exceptions | Store | Owner | Posted | REJECTED / back to draft |
| Credit on hospital bill | Reception | Super Admin | Orders READY | Orders ON_HOLD |
| Emergency credit (review) | Reception | Super Admin | Noted | Collect |
| Hospital bill cancellation | Reception | Super Admin | Refund, orders cancelled | Unchanged |
| OP refund (visit / test / walk-in) | Reception, Billing | Super Admin | REFUND_APPROVED → Billing pays out | Back to PAID |
| IP final bill re-open | Billing | Admin / Super Admin | Bill CANCELLED, discharge back to initiated | — |
| Lab count shortage | Lab | Super Admin | REVIEWED | — |
| Lab short receipt | Lab | Owner follows up | — | — |
| Discharge summary | MRD / Doctor | Super Admin (reviewer) | FINAL | RETURNED |
| Shift / hospital closing | Cashier | Super Admin | VERIFIED | Re-opened |

Rules:
- **Nobody approves their own request.** An approver who raises one completes it in one step, recorded as their own approval.
- A rejection always needs a reason.
- The requester is notified of every decision.
- Every decision is audited (`*_APPROVED`, `*_REJECTED`).
- **Approvals** page (`/approvals`) lists everything the signed-in user can decide, from every module, oldest first, with a count badge in the menu.

## 2. Alerts (live, derived from data)

Alerts are **computed**, not stored: low stock, expiring, samples waiting, reports not sent… They are shown on the Alerts page, the menu badge and Home "Needs your attention". **Each user sees only alerts for their own work**: every alert category is tied to one permission. Super Admin sees all.

| Category | Shown to (permission) |
|---|---|
| Low / out of stock, near expiry, expired, pharmacy refill | `inventory.view` (Store, Pharmacy) |
| GRN pending verification · GRN exception · missing documents | `grn.verify` · `grn.approve.exceptional` · `grn.create` |
| Correction approval | `adjustment.approve` (Admin, Owner) |
| Stock request waiting, short arrival | `stock.issue` |
| Lab request waiting, lab supplies to order | `labstock.issue` |
| Delivery to confirm | receiving place |
| Sample waiting > 1 h | `lab.work` |
| Critical result not verified | `lab.verify` |
| Critical not informed after 15 min | signatories, owner |
| Notifiable not reported (> 24 h) | `lab.work` |
| Report not sent (> 2 h) / not collected (> 15 d) | `lab.deliver` |
| Reagent kit low / out, open pack past use-by | `lab.kits` |
| Lab payment pending | `hbill.collect` |
| Advised, not billed | `hbill.create` |
| Credit approval | `credit.approve` |
| MRD coding overdue | `mrd.manage` |
| Low deposit (IP) | `ip.deposit` |
| Refund, cancellation, closing, cash variance, count | by approval rights |

Lab, Reception and MRD never see stock alerts; Pharmacy and Store never see lab or reception alerts.

## 3. Notifications (stored events)

A notification is a stored message: `id, type, category, severity (info / success / warning / critical), title, message, refType, refId, targetRoles[], assignedTo (user, optional), performedBy, createdAt, readBy[], status (OPEN / DONE)`.

- Sent **by role** (`targetRoles`) and/or to one user (`assignedTo`). [SHORTCUT] never to fixed user ids.
- Clicking opens the referenced record (only if permitted).
- Read state per user. Auto-closed when the thing is done (e.g. `LAB_TO_SIGN` closes on verification).
- Owner notifications [CLIENT]: stock posted, closing submitted, cash variance, large discount, refund approval, cancellation request, low/out of stock, critical expiry, emergency credit, critical results, notifiable diseases, shift closed.
- [PROD] live delivery by **Server-Sent Events**; the bell updates without reload. WhatsApp alerts to the owner for critical events are optional.

Examples of types: `IP_INDENT_RAISED, CREDIT_REQUEST, EMERGENCY_CREDIT, LARGE_DISCOUNT, HBILL_CANCEL, HBILL_CANCEL_DECIDED, CREDIT_DECIDED, SERVICE_REQUEST, SHIFT_HANDOVER, SHIFT_CLOSED, SHIFT_HANDOVER_REPLY, DS_REVIEW, DS_RETURNED, LAB_TO_SIGN, LAB_CRITICAL, LAB_STAT, REPORT_READY, SAMPLE_REJECTED`.

## 4. Audit log

Every state change writes one audit row **in the same transaction**: `id, at (UTC), userId, action, entity, entityId, details, ip, workstation, traceId`.

- **Append-only**: the application DB user has INSERT and SELECT only on `audit_logs`. [PROD] hash chain (`hash = sha256(prevHash + row)`) to detect tampering.
- `details` is short and never holds passwords, tokens or full patient data (name allowed only where the source spec says so; prefer ids).
- Sign-in, sign-out, failed sign-in, lockout, password change, permission change, settings change and every print/view of confidential lab results are audited.
- Audit Log page (`/audit`, `audit.view`): filters by date, user, action, entity, id; CSV export (audited).

Action names used by the prototype (keep them): `USER_SIGNED_IN, PATIENT_REGISTERED, PATIENT_UPDATED, REGISTRATION_FEE_PAID, OP_VITALS, IP_BED_TRANSFER, HOSPITAL_BILL_CREATED, HOSPITAL_PAYMENT_COLLECTED, CREDIT_APPROVED/REJECTED, HOSPITAL_BILL_CANCEL_REQUESTED/CANCELLED/CANCEL_REJECTED, DISCOUNT_REQUESTED/APPROVED/REJECTED/APPLIED/WITHDRAWN, SERVICE_REQUESTED/COMPLETED/REQUEST_WITHDRAWN, GRN_SUBMITTED/POSTED/ESCALATED/APPROVED/REJECTED, ADJUSTMENT_REQUESTED/APPROVED/REJECTED, BILL_COMPLETED, BILL_PAYMENT_COLLECTED, BILL_CANCEL_REQUESTED, BILL_CANCELLED, RETURN_REQUESTED/APPROVED/REJECTED, DAILY_CLOSING_*, STOCK_COUNT_SUBMITTED/REVIEWED, SHIFT_STARTED/CLOSED/VERIFIED, SHIFT_HANDOVER_ACCEPTED/REJECTED, LAB_VISIT_CREATED, LAB_IP_ORDER, LAB_TUBE_COLLECTED/RECEIVED/REJECTED, LAB_RESULTS_ENTERED, LAB_REPORT_VERIFIED, LAB_REPORT_HANDED_OVER, MESSAGE_WHATSAPP/SMS/EMAIL, LAB_KIT_*, LAB_TEST_CREATED/UPDATED/DEACTIVATED/ACTIVATED, REFERRAL_DOCTOR_SAVED, HOSPITAL_SETUP_CHANGED, MRD_*, DISCHARGE_SUMMARY_*, OPENING_STOCK_IMPORTED`.

New actions follow `ENTITY_PAST_TENSE_VERB` and are added to an `AuditAction` enum.
