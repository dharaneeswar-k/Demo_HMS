// Hospital Billing desk (Billing role): worklists for the Billing Dashboard and Billing Desk, and the Bill Register search.
// Read-only views over OP bills (consultation, tests / services, walk-in), IP interim bills, IP final bills and hospital receipts.
// Reception collects registration fees, consultation fees and the initial deposit; everything else is collected here.
import { store } from './data-service.js';
import { businessDate } from './pharmacy-calc.js';
import { r2 } from './pricing.js';
import { patient, label, pendingRequestFor } from './clinical.js';
import { opBillDue, opBillPaid } from './op.js';
import { openAdmissions, ipPosition, finalBill, interimBalance, interimCollected, openInterimOf, currentBedId } from './ip.js';
import { bedCode } from './clinical.js';

export const OP_KIND_LABEL = { CONSULTATION: 'Consultation', SERVICES: 'Tests & services', WALKIN: 'Walk-in services' };
const sum = (xs, f) => r2(xs.reduce((t, x) => t + (Number(f(x)) || 0), 0));

/** OP bills Billing collects: tests / services ordered by the doctor and walk-in service bills with money still due. */
export const opToCollect = () => store.all('opBills').filter((b) => b.kind !== 'CONSULTATION' && opBillDue(b) > 0).sort((a, b) => a.at.localeCompare(b.at));
export const opDiscountWaiting = () => store.all('opBills').filter((b) => b.kind !== 'CONSULTATION' && b.status === 'DISCOUNT_PENDING');
/** Admitted patients whose running bill is ahead of their deposit (additional deposit needed). Patients with an open interim bill are collected through it instead. */
export const depositsDue = () => openAdmissions().filter((a) => a.status === 'ADMITTED' && !finalBill(a) && !openInterimOf(a.id)).map((a) => ({ a, p: ipPosition(a) })).filter((x) => x.p.low).sort((x, y) => y.p.balance - x.p.balance);
/** Interim bills with money still to collect, plus admitted patients owing money with no open interim bill yet. */
export function interimWork() {
  const open = store.all('ipInterimBills').filter((b) => interimBalance(b) > 0).sort((a, b) => a.at.localeCompare(b.at));
  const canRaise = openAdmissions().filter((a) => ['ADMITTED', 'DISCHARGE_INITIATED'].includes(a.status) && !finalBill(a) && !openInterimOf(a.id))
    .map((a) => ({ a, p: ipPosition(a) })).filter((x) => x.p.balance > 0.005).sort((x, y) => y.p.balance - x.p.balance);
  return { open, canRaise };
}
/** Discharges: final bill to make (clearances done or pending) and final bills to settle. */
export function finalWork() {
  const adms = openAdmissions().filter((a) => a.status !== 'ADMITTED');
  const toMake = adms.filter((a) => !finalBill(a)).map((a) => ({ a, ready: !!(a.clearances?.pharmacy && a.clearances?.nursing) }));
  const toSettle = adms.filter((a) => finalBill(a) && finalBill(a).status !== 'SETTLED').map((a) => ({ a, fb: finalBill(a), p: ipPosition(a) }));
  return { toMake, toSettle };
}
/** Refunds: approved OP refunds to pay, OP refunds waiting for the Super Admin, IP final bills that end in a refund. */
export function refundWork() {
  const op = store.all('opBills');
  const toPay = op.filter((b) => b.status === 'REFUND_APPROVED');
  const waiting = op.filter((b) => b.status === 'REFUND_PENDING');
  const ipRefunds = finalWork().toSettle.filter((x) => x.fb.status === 'PENDING_SETTLEMENT' && x.p.balance < -0.005);
  return { toPay, waiting, ipRefunds };
}
export function billingSummary() {
  const op = opToCollect(); const dep = depositsDue(); const iw = interimWork(); const fw = finalWork(); const rf = refundWork();
  const today = businessDate();
  const rec = store.all('hospitalReceipts').filter((r) => r.businessDate === today);
  const net = (xs) => r2(sum(xs.filter((r) => r.kind !== 'REFUND'), (r) => r.amount) - sum(xs.filter((r) => r.kind === 'REFUND'), (r) => r.amount));
  return {
    op: { count: op.length, amount: sum(op, opBillDue), discountWaiting: opDiscountWaiting().length },
    deposits: { count: dep.length, amount: sum(dep, (x) => x.p.balance) },
    interim: { count: iw.open.length, amount: sum(iw.open, interimBalance), canRaise: iw.canRaise.length },
    finals: { toMake: fw.toMake.length, ready: fw.toMake.filter((x) => x.ready).length, toSettle: fw.toSettle.length, awaitingTpa: fw.toSettle.filter((x) => x.fb.status === 'AWAITING_TPA').length },
    refunds: { toPay: rf.toPay.length + rf.ipRefunds.length, amount: r2(sum(rf.toPay, opBillPaid) + sum(rf.ipRefunds, (x) => -x.p.balance)), waiting: rf.waiting.length },
    today: {
      walkin: sum(rec.filter((r) => r.refType === 'OP_BILL' && store.get('opBills', r.refId)?.kind === 'WALKIN' && r.kind !== 'REFUND'), (r) => r.amount),
      services: sum(rec.filter((r) => r.refType === 'OP_BILL' && store.get('opBills', r.refId)?.kind === 'SERVICES' && r.kind !== 'REFUND'), (r) => r.amount),
      consultation: sum(rec.filter((r) => r.refType === 'OP_BILL' && store.get('opBills', r.refId)?.kind === 'CONSULTATION' && r.kind !== 'REFUND'), (r) => r.amount),
      registration: sum(rec.filter((r) => r.source === 'REG' && r.kind !== 'REFUND'), (r) => r.amount),
      deposits: sum(rec.filter((r) => r.kind === 'DEPOSIT'), (r) => r.amount),
      interim: sum(rec.filter((r) => r.interimBillId && r.kind === 'PAYMENT'), (r) => r.amount),
      settlements: sum(rec.filter((r) => r.source === 'IP' && r.kind === 'PAYMENT' && !r.interimBillId), (r) => r.amount),
      refunds: sum(rec.filter((r) => r.kind === 'REFUND'), (r) => r.amount),
      net: net(rec)
    }
  };
}

// ---------------- Bill Register ----------------
export const BILL_TYPES = [['CONSULTATION', 'Consultation'], ['SERVICES', 'Tests & services'], ['WALKIN', 'Walk-in services'], ['INTERIM', 'IP interim bill'], ['FINAL', 'IP final bill']];
const admLabel = (admId) => { const a = store.get('ipAdmissions', admId); return a ? `${a.id}${currentBedId(a) ? ' · ' + bedCode(currentBedId(a)) : ''}` : admId; };
/** One row per bill, newest first. Every row knows where to open it and how to print it again. */
export function billRows() {
  const op = store.all('opBills').map((b) => {
    const v = b.visitId ? store.get('opVisits', b.visitId) : null;
    return { id: b.id, type: b.kind, typeLabel: OP_KIND_LABEL[b.kind] || b.kind, at: b.at, date: b.businessDate, patientId: b.patientId,
      ref: v ? `Token ${v.token}` : b.referral?.source === 'OUTSIDE' ? `Outside Rx · ${b.referral.doctor}` : 'Walk-in',
      amount: b.total, paid: opBillPaid(b), balance: opBillDue(b), status: b.status, statusLabel: label(b.status),
      open: v ? `#/op/visits/${v.id}` : `#/billing/bills/${b.id}`, print: `#/billing/print/${b.id}` };
  });
  const interim = store.all('ipInterimBills').map((b) => ({ id: b.id, type: 'INTERIM', typeLabel: 'IP interim bill', at: b.at, date: b.businessDate, patientId: b.patientId, ref: admLabel(b.admissionId),
    amount: b.due, paid: interimCollected(b), balance: interimBalance(b), status: b.status, statusLabel: label(b.status),
    open: `#/ip/admissions/${b.admissionId}?tab=pay`, print: `#/billing/print/${b.id}` }));
  const finals = store.all('ipBills').map((b) => ({ id: b.id, type: 'FINAL', typeLabel: 'IP final bill', at: b.finalisedAt, date: String(b.finalisedAt || '').slice(0, 10), patientId: b.patientId, ref: admLabel(b.admissionId),
    amount: b.net, paid: null, balance: b.status === 'SETTLED' || b.status === 'CANCELLED' ? 0 : null, status: b.status, statusLabel: label(b.status),
    open: `#/ip/admissions/${b.admissionId}/discharge`, print: `#/ip/print/${b.admissionId}?doc=final` }));
  return [...op, ...interim, ...finals].sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
const RC_LABEL = (r) => r.source === 'REG' ? 'Registration fee' : r.interimBillId ? 'Interim bill payment' : r.kind === 'DEPOSIT' ? 'IP deposit' : r.kind === 'REFUND' ? `${r.source} refund`
  : r.refType === 'OP_BILL' ? `${OP_KIND_LABEL[store.get('opBills', r.refId)?.kind] || 'OP'} payment` : r.source === 'IP' ? 'IP settlement' : 'Payment';
export const receiptLabel = RC_LABEL;
/** Where the money in a receipt belongs (visit, walk-in bill, admission or patient). */
export function receiptLink(r) {
  if (r.refType === 'PATIENT_REG') return `#/patients/${r.refId}`;
  if (r.refType === 'OP_BILL') { const b = store.get('opBills', r.refId); return b?.visitId ? `#/op/visits/${b.visitId}` : `#/billing/bills/${r.refId}`; }
  if (r.refType === 'IP_BILL') return `#/ip/admissions/${store.get('ipBills', r.refId)?.admissionId}/discharge`;
  return `#/ip/admissions/${r.refId}`;
}
export function receiptRows() {
  return store.all('hospitalReceipts').map((r) => ({ id: r.id, at: r.at, date: r.businessDate, patientId: r.patientId, kind: r.kind, label: RC_LABEL(r), ref: r.interimBillId || r.refId,
    mode: r.mode, amount: r.kind === 'REFUND' ? -r.amount : r.amount, userId: r.userId, open: receiptLink(r), print: `#/billing/receipt/${r.id}` })).sort((a, b) => b.at.localeCompare(a.at));
}
/** Text search over bill no., receipt no., patient name, Patient ID, mobile and reference. */
export function matches(row, q) {
  q = String(q || '').trim().toLowerCase(); if (!q) return true;
  const p = patient(row.patientId) || {};
  return [row.id, row.ref, p.name, p.uhid, p.phone].some((x) => String(x || '').toLowerCase().includes(q));
}
export { pendingRequestFor };
