# K18 — Status catalogue

Every entity with a lifecycle, its statuses and the **only** allowed moves. In code each one is a Java `enum` with an `allowedNext()` set, and every change goes through one method (`transitionTo`) that checks it and writes the audit row. A move not in this table is a bug (`IllegalStateTransitionException` → HTTP 409, code `INVALID_STATE`).

Derived statuses (marked *derived*) are **computed**, never stored.

## Patients and OP
| Entity | Statuses | Moves |
|---|---|---|
| Registration fee | NOT_APPLICABLE, DUE, PAID | DUE → PAID |
| OP visit | WAITING, VITALS_DONE, IN_CONSULTATION, COMPLETED, REFERRED_IP, NO_SHOW, CANCELLED | WAITING → VITALS_DONE → IN_CONSULTATION; WAITING → IN_CONSULTATION; IN_CONSULTATION → COMPLETED / REFERRED_IP; WAITING/VITALS_DONE → NO_SHOW (skips) → WAITING (put back); WAITING → CANCELLED |
| OP visit type | NEW, REVISIT, FOLLOW_UP, EMERGENCY | set once |
| OP bill | UNPAID, PARTIALLY_PAID, PAID, DISCOUNT_PENDING, REFUND_PENDING, REFUND_APPROVED, REFUNDED, CANCELLED | see K07 §4 |

## IP
| Entity | Statuses | Moves |
|---|---|---|
| Admission | ADMITTED, DISCHARGE_INITIATED, BILL_FINALISED, DISCHARGED | ADMITTED ⇄ DISCHARGE_INITIATED → BILL_FINALISED → DISCHARGED; BILL_FINALISED → DISCHARGE_INITIATED (re-open) |
| Bed | AVAILABLE, OCCUPIED (*derived*), CLEANING, RESERVED, BLOCKED | AVAILABLE ⇄ RESERVED; AVAILABLE ⇄ BLOCKED; → OCCUPIED (admit/transfer); OCCUPIED → CLEANING → AVAILABLE |
| Ward indent | RAISED, ISSUED, PARTIAL, CANCELLED | RAISED → ISSUED / PARTIAL / CANCELLED; PARTIAL → ISSUED |
| Pre-auth | PREAUTH_PENDING, APPROVED, ENHANCEMENT_PENDING, FINAL_APPROVED, CLAIM_SUBMITTED, CLAIM_SETTLED, REJECTED | PENDING → APPROVED / REJECTED; APPROVED ⇄ ENHANCEMENT_PENDING; APPROVED → FINAL_APPROVED → CLAIM_SUBMITTED → CLAIM_SETTLED |
| Interim bill | DUE, PARTIALLY_PAID, PAID, SUPERSEDED, CLOSED | DUE → PARTIALLY_PAID → PAID; DUE/PARTIALLY_PAID → SUPERSEDED / CLOSED |
| IP final bill | DISCOUNT_PENDING, AWAITING_TPA, PENDING_SETTLEMENT, SETTLED, CANCELLED | → PENDING_SETTLEMENT → SETTLED; any before SETTLED → CANCELLED (re-open) |
| IP charge | POSTED, REVERSED | POSTED → REVERSED (reason) |

## Billing, services, packages
| Entity | Statuses | Moves |
|---|---|---|
| Hospital bill | PAID, PARTIALLY_PAID, UNPAID/CREDIT, CANCELLED (from payments + credit) | → CANCELLED only via approved cancellation |
| Credit | PENDING, APPROVED, REJECTED, EMERGENCY | PENDING → APPROVED / REJECTED; EMERGENCY → APPROVED / REJECTED (review) |
| Cancellation request | PENDING, APPROVED, REJECTED | |
| Discount request | PENDING, APPROVED, USED, REJECTED, WITHDRAWN | PENDING → APPROVED → USED; PENDING → REJECTED / WITHDRAWN |
| Service order | REQUESTED, ON_HOLD, READY, SAMPLE_COLLECTED, RESULTED, COMPLETED, CANCELLED | K08 §1, K11 §13 |
| Package enrolment | ACTIVE, SETTLED, CANCELLED; EXPIRED (*derived*) | |
| Approval request (common) | PENDING, APPROVED, REJECTED, WITHDRAWN | |

## Store
| Entity | Statuses |
|---|---|
| GRN | DRAFT, VALIDATION_REQUIRED, SUBMITTED, PENDING_APPROVAL, POSTED, REJECTED, CANCELLED |
| Stock request | REQUESTED, ISSUED, RECEIVED, SHORT, REJECTED, CANCELLED (SHORT → resolved) |
| Transfer | COMPLETED (pharmacy, instant) / IN_TRANSIT → RECEIVED |
| Correction | PENDING_APPROVAL, PENDING_OWNER_APPROVAL, APPROVED, REJECTED |
| Batch | ACTIVE, QUARANTINED, EXPIRED (*derived* from date), RETURNED, WRITTEN_OFF |

## Pharmacy
| Entity | Statuses |
|---|---|
| Pharmacy bill | COMPLETED, PARTIALLY_PAID, PENDING → COMPLETED; → PARTIALLY_RETURNED → RETURNED; → CANCELLED |
| Return | PENDING_APPROVAL → COMPLETED / REJECTED |
| Cancellation | PENDING → APPROVED / REJECTED |
| Counter closing | SUBMITTED → VERIFIED (corrections recorded) |
| Stock count | SUBMITTED → REVIEWED (or REVIEWED at once when matched) |
| Return disposition | RESTOCK, QUARANTINE, WRITE_OFF |

## Lab
| Entity | Statuses |
|---|---|
| Lab order | REQUESTED, ON_HOLD, READY, SAMPLE_COLLECTED, RESULTED, COMPLETED, CANCELLED |
| Tube | CREATED, COLLECTED, RECEIVED, REJECTED (→ CREATED) |
| Lab visit (*derived*) | WAITING, COLLECTING, IN_LAB, ON_HOLD, PARTIAL, READY, SENT, HANDED_OVER, CANCELLED |
| Token | WAITING, CALLED, DONE |
| Message | READY_TO_SEND, SENT_VIA_LINK, QUEUED_FOR_SERVER, SENT, DELIVERED, READ, FAILED, HANDED_OVER, POSTED_TO_IP_RECORD |
| Lab indent | REQUESTED, ISSUED, RECEIVED, SHORT, REJECTED, CANCELLED |
| Lab count | SUBMITTED, REVIEWED |
| Critical call outcome | INFORMED, NOT_REACHABLE, LEFT_MESSAGE |

## MRD, cash
| Entity | Statuses |
|---|---|
| Medical record | OPEN, DISCHARGED (*derived*), FILED, ISSUED (*derived*) |
| Discharge summary | DRAFT, PENDING_REVIEW, FINAL, RETURNED |
| Retrieval | ISSUED, RETURNED |
| Shift | OPEN, HANDOVER_PENDING, HANDED_OVER, CLOSED, VERIFIED |
| Hospital closing | SUBMITTED, VERIFIED, REOPENED |
| Notification | OPEN, DONE |
| User | ACTIVE, LOCKED, DISABLED |

## Plain-word labels (UI)
The UI shows friendly labels, never the enum: e.g. REQUESTED "Not billed yet", ON_HOLD "Payment pending", RESULTED "Awaiting verification", PENDING_APPROVAL "Waiting for check", POSTED "Stock added", near expiry "Expiring soon", UNPAID "Unpaid". Labels live in one map per module in the frontend (`statusLabels.ts`) with a tone (neutral, info, success, warning, danger, purple, muted).
