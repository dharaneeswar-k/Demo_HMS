// Billing actions shared by the Billing Desk, walk-in bill view, OP visit page and the IP folio:
// collect an OP bill, cancel / refund it, pay an approved refund, and make + collect an IP interim bill.
import { store } from '../data-service.js';
import { currentUser, can } from '../auth.js';
import { patient } from '../clinical.js';
import { collectOpBill, cancelOpBill, payOpRefund, opBillDue, opBillPaid } from '../op.js';
import { admission, ipPosition, groupTotals, billLines, split, createInterimBill, collectInterim, interimBalance, openInterimOf } from '../ip.js';
import { payPanel } from './clinical-ui.js';
import { openModal, confirmDialog } from '../components.js';
import { toast } from '../notifications.js';
import { esc, icon, fmtINR } from '../utils.js';
import { r2 } from '../pricing.js';

/** Collect money on an OP bill (consultation at Reception; tests, services and walk-in bills at Billing). */
export function openCollectOp(billId, after) {
  const b = store.get('opBills', billId); const due = opBillDue(b);
  const m = openModal({ title: `Collect payment · ${b.id}`, subtitle: `${esc(patient(b.patientId).name)} · due ${fmtINR(due)}`, body: '<div data-pp></div>',
    footer: [{ label: 'Cancel', onClick: (c) => c() }, { label: 'Save payment', cls: 'btn-primary', icon: 'check', onClick: (close) => {
      try { const r = collectOpBill(billId, pp.get(), currentUser()); toast(`Payment ${r.id} recorded.`, 'success'); close(); after?.(r); } catch (e) { toast(e.message, 'error'); }
    } }] });
  const pp = payPanel(m.el.querySelector('[data-pp]'), { amount: due });
}

/** Cancel a test / service / walk-in bill. A paid bill becomes a refund (Super Admin approves unless the user can approve). */
export async function openCancelOp(billId, after) {
  const b = store.get('opBills', billId); const paid = opBillPaid(b);
  const res = await confirmDialog({ title: `Cancel ${b.id}?`, tone: 'danger', iconName: 'ban', confirmLabel: paid > 0 ? 'Cancel & refund' : 'Cancel bill', reason: true, reasonLabel: 'Reason',
    reasonPlaceholder: 'e.g. Test not done — machine under repair',
    message: paid > 0 ? `${fmtINR(paid)} was paid. ${can('hospital.approve') ? 'The refund is approved straight away.' : 'A refund request goes to the Super Admin; pay it from the Billing Desk once approved.'}` : 'Nothing was paid; the bill is cancelled.' });
  if (!res) return;
  try { const nb = cancelOpBill(billId, res.reason, currentUser()); toast(nb.status === 'CANCELLED' ? 'Bill cancelled.' : nb.status === 'REFUND_APPROVED' ? 'Refund approved — pay it now.' : 'Refund sent for approval.', 'success'); after?.(nb); }
  catch (e) { toast(e.message, 'error'); }
}

/** Hand over an approved OP refund from the cashier's counter. */
export function openPayRefund(billId, after) {
  const b = store.get('opBills', billId); const amt = opBillPaid(b);
  const orig = store.all('hospitalReceipts').find((r) => r.refId === b.id && r.kind === 'PAYMENT');
  const m = openModal({ title: `Pay refund · ${b.id}`, subtitle: `${esc(patient(b.patientId).name)} · ${fmtINR(amt)}`, body: '<div data-pp></div><p class="muted small mt-1">The refund is recorded in your cash counter for today.</p>',
    footer: [{ label: 'Cancel', onClick: (c) => c() }, { label: 'Pay refund', cls: 'btn-primary', icon: 'undo-2', onClick: (close) => {
      try { payOpRefund(billId, pp.get().mode, currentUser()); toast('Refund paid.', 'success'); close(); after?.(); } catch (e) { toast(e.message, 'error'); }
    } }] });
  const pp = payPanel(m.el.querySelector('[data-pp]'), { amount: amt, editable: false, refund: true, label: 'Refund amount' });
  if (orig?.mode) m.el.querySelector(`[data-m="${orig.mode}"]`)?.click();
}

/** IP interim bill: shows charges so far, the patient's share and what is already paid; makes the bill, then collects. */
export function openInterim(admId, after) {
  const a = admission(admId);
  const open = openInterimOf(admId);
  if (open) { openCollectInterim(open.id, after); return; }
  const lines = billLines(a);
  const gross = r2(lines.reduce((t, l) => t + l.amount, 0));
  const nonPayable = r2(lines.filter((l) => l.nonPayable).reduce((t, l) => t + l.amount, 0));
  const sp = split(a, gross, nonPayable); const pos = ipPosition(a);
  const due = r2(Math.max(0, sp.patientPays - pos.paid));
  openModal({ title: 'Interim bill', subtitle: `${esc(patient(a.patientId).name)} · ${a.id} · charges up to now`, size: 'md',
    body: `<div class="summary-box">${groupTotals(lines).map((g) => `<div class="summary-row"><span>${esc(g.label)}</span><b>${fmtINR(g.amount)}</b></div>`).join('')}
      <div class="summary-row total"><span>Charges so far</span><span>${fmtINR(gross)}</span></div>
      ${a.payer.type !== 'SELF' ? `<div class="summary-row"><span>${a.payer.type === 'INSURANCE' ? 'Insurer' : 'Company'} covers (approved so far)</span><b>− ${fmtINR(sp.payerPays)}</b></div>` : ''}
      <div class="summary-row"><span>Patient's share</span><b>${fmtINR(sp.patientPays)}</b></div>
      <div class="summary-row"><span>Paid so far (deposits + payments − refunds)</span><b>− ${fmtINR(pos.paid)}</b></div>
      <div class="summary-row total"><span>To collect now</span><span>${fmtINR(due)}</span></div></div>
      <p class="muted small mt-1">${due > 0 ? 'The interim bill freezes these charges as a statement for the patient. What is paid now is counted in the final bill, so nothing is charged twice.' : 'Nothing to collect: payments already cover the patient’s share. Use “Interim statement” to print the running bill.'}</p>`,
    footer: [{ label: 'Close', onClick: (c) => c() }, ...(due > 0 ? [{ label: 'Make interim bill', cls: 'btn-primary', icon: 'file-clock', onClick: (close) => {
      try { const ib = createInterimBill(admId, currentUser()); toast(`${ib.id} made — ${fmtINR(ib.due)} due.`, 'success'); close(); openCollectInterim(ib.id, after); after?.(ib); } catch (e) { toast(e.message, 'error'); }
    } }] : [])] });
}
export function openCollectInterim(ibId, after) {
  const ib = store.get('ipInterimBills', ibId); const bal = interimBalance(ib);
  const m = openModal({ title: `Collect interim bill · ${ib.id}`, subtitle: `${esc(patient(ib.patientId).name)} · ${ib.admissionId} · balance ${fmtINR(bal)}`,
    body: `<div data-pp></div><p class="muted small mt-1">Part payment is allowed; the rest stays due on this interim bill. <a href="#/billing/print/${esc(ib.id)}">${icon('printer', 'ic-inline')} Print interim bill</a></p>`,
    footer: [{ label: 'Later', onClick: (c) => c() }, { label: 'Save payment', cls: 'btn-primary', icon: 'check', onClick: (close) => {
      try { const r = collectInterim(ibId, pp.get(), currentUser()); toast(`Payment ${r.id} recorded on ${ib.id}.`, 'success'); close(); after?.(r); } catch (e) { toast(e.message, 'error'); }
    } }] });
  const pp = payPanel(m.el.querySelector('[data-pp]'), { amount: bal });
}
