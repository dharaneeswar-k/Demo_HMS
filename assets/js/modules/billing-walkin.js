// Walk-in Service Billing (Billing role): a registered patient who comes only for a service — ECG, injection, dressing,
// nebulisation, or a test written on an outside doctor's prescription. No doctor visit, no token. Plus the OP bill view.
import { store } from '../data-service.js';
import { currentUser, can } from '../auth.js';
import { patient, servicesFor, service, cbadge, modeLabel, receiptsFor, discountLimit, pendingRequestFor } from '../clinical.js';
import { createWalkinBill, opBillDue, opBillPaid, canCollectOpBill } from '../op.js';
import { userName } from '../calculations.js';
import { patientSearch, patientStrip, payPanel } from './clinical-ui.js';
import { openCollectOp, openCancelOp, openPayRefund } from './billing-actions.js';
import { emptyState } from '../components.js';
import { toast } from '../notifications.js';
import { esc, icon, fmtINR, fmtDateTime, refreshIcons } from '../utils.js';
import { setMeta } from '../app.js';
import { navigate } from '../router.js';
import { OP_KIND_LABEL } from '../hospital-billing.js';

const CAT_ORDER = [['INVESTIGATION', 'Investigations'], ['PROCEDURE', 'Procedures'], ['NURSING_SERVICE', 'Nursing services'], ['OTHER', 'Other']];

export function render(view, params, query) {
  const st = { patient: query.patient ? patient(query.patient) : null, items: [], source: 'SELF', disc: 0 };
  const opts = servicesFor('OP');
  view.innerHTML = `
    <div class="page-head inv-top-bar"><div><p class="muted" style="margin:0">Bill a registered patient who comes only for a service: ECG, injection, dressing, nebulisation, or a test on an outside doctor's prescription. No doctor visit or token. New patients are registered at Reception first.</p></div>
      <div class="page-actions"><a class="btn btn-secondary" href="#/billing/desk">${icon('clipboard-list')}Billing Desk</a></div></div>
    <div class="grid grid-3-1">
      <div class="col-stack">
        <section class="card"><header class="card-head"><div><h2>${icon('user-round', 'ic-inline')} 1 · Patient</h2><p class="muted small">Search by name, Patient ID or mobile, or scan the patient card.</p></div></header>
          <div class="card-body"><div data-search></div><div data-pt class="mt-2"></div></div></section>
        <section class="card"><header class="card-head"><div><h2>${icon('syringe', 'ic-inline')} 2 · Services</h2><p class="muted small">From the OP tariff. Rates come from Doctors, Beds &amp; Tariff.</p></div></header>
          <div class="card-body"><select class="input" data-add><option value="">+ Add service…</option>${CAT_ORDER.map(([c, l]) => { const xs = opts.filter((s) => s.category === c); return xs.length ? `<optgroup label="${l}">${xs.map((s) => `<option value="${s.id}">${esc(s.name)} — ${fmtINR(s.rate)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select>
            <div class="table-scroll mt-1"><table class="table dense"><thead><tr><th>Service</th><th style="width:90px">Qty</th><th class="ta-right">Rate</th><th class="ta-right">Amount</th><th></th></tr></thead><tbody data-rows></tbody></table></div></div></section>
        <section class="card"><header class="card-head"><div><h2>${icon('file-text', 'ic-inline')} 3 · Requested by</h2></div></header>
          <div class="card-body"><div class="seg" data-src><button type="button" class="seg-btn active" data-s="SELF">Patient's own request</button><button type="button" class="seg-btn" data-s="OUTSIDE">Outside doctor's prescription</button></div>
            <div class="form-grid mt-1 hidden" data-outside><div class="field col-6"><label>Outside doctor <span class="req">*</span></label><input class="input" name="refDoctor" placeholder="e.g. Dr. S. Kumar, City Clinic"></div>
              <div class="field col-6"><label>Prescription note</label><input class="input" name="refNote" placeholder="e.g. Rx dated 28 Nov — ECG"></div></div></div></section>
      </div>
      <aside><div class="sticky-side"><div class="summary-box"><h3>Bill</h3><div data-sum></div></div>
        <section class="card mt-2"><div class="card-body">
          <div class="form-grid"><div class="field col-4"><label>Discount %</label><input class="input" type="number" min="0" max="100" value="0" data-disc></div><div class="field col-8"><label>Discount reason</label><input class="input" data-dr placeholder="Required for a discount"></div></div>
          <p class="muted small" data-disc-hint></p><div data-pay class="mt-1"></div>
          <button class="btn btn-primary btn-lg btn-block mt-2" data-go>${icon('receipt')}Create bill &amp; collect</button></div></section></div></aside>
    </div>`;
  const q = (s) => view.querySelector(s);
  const pp = payPanel(q('[data-pay]'), { amount: 0 });
  const total = () => { const g = st.items.reduce((t, i) => t + service(i.serviceId).rate * i.qty, 0); return { gross: g, net: Math.round(g * (1 - st.disc / 100)) }; };
  const needsApproval = () => st.disc > discountLimit() && !can('hospital.approve');
  const drawPatient = () => { q('[data-pt]').innerHTML = st.patient ? patientStrip(st.patient) : `<div class="alert alert-info">${icon('info')}<div>Not registered yet? Send the patient to <strong>Reception</strong> for a Patient ID (and the one-time registration fee), then bill here.</div></div>`; refreshIcons(q('[data-pt]')); };
  const draw = () => {
    q('[data-rows]').innerHTML = st.items.map((i, k) => { const s = service(i.serviceId); return `<tr><td>${esc(s.name)}<div class="cell-sub">${esc(s.code)}</div></td><td><input class="input input-sm" type="number" min="1" value="${i.qty}" data-q="${k}"></td><td class="ta-right">${fmtINR(s.rate)}</td><td class="ta-right">${fmtINR(s.rate * i.qty)}</td><td><button class="icon-btn" data-rm="${k}" title="Remove">${icon('x')}</button></td></tr>`; }).join('')
      || `<tr><td colspan="5"><span class="muted small">No services yet — add from the list above.</span></td></tr>`;
    const t = total();
    q('[data-sum]').innerHTML = `${st.items.map((i) => `<div class="summary-row"><span>${esc(service(i.serviceId).name)}${i.qty > 1 ? ` × ${i.qty}` : ''}</span><b>${fmtINR(service(i.serviceId).rate * i.qty)}</b></div>`).join('') || '<div class="summary-row"><span class="muted">No services</span><b>—</b></div>'}
      ${st.disc ? `<div class="summary-row"><span>Discount ${st.disc}%</span><b>− ${fmtINR(t.gross - t.net)}</b></div>` : ''}<div class="summary-row total"><span>Payable</span><span>${fmtINR(t.net)}</span></div>`;
    q('[data-disc-hint]').textContent = needsApproval() ? `Above ${discountLimit()}%: the bill is saved and the discount goes to the Super Admin. Collect from the Billing Desk once decided.` : st.disc ? `Up to ${discountLimit()}% can be given directly with a reason.` : '';
    pp.setAmount(needsApproval() ? 0 : t.net);
    refreshIcons(view);
  };
  patientSearch(q('[data-search]'), { onPick: (p) => { st.patient = p; drawPatient(); }, allowRegister: false });
  q('[data-add]').onchange = (e) => { if (e.target.value) { const ex = st.items.find((i) => i.serviceId === e.target.value); if (ex) ex.qty++; else st.items.push({ serviceId: e.target.value, qty: 1 }); } e.target.value = ''; draw(); };
  view.addEventListener('change', (e) => {
    if (e.target.dataset.q != null) { st.items[+e.target.dataset.q].qty = Math.max(1, Number(e.target.value) || 1); setTimeout(draw); }
    if (e.target.matches('[data-disc]')) { st.disc = Math.min(100, Math.max(0, Number(e.target.value) || 0)); setTimeout(draw); }
  });
  view.addEventListener('click', (e) => {
    const r = e.target.closest('[data-rm]'); if (r) { st.items.splice(+r.dataset.rm, 1); draw(); return; }
    const s = e.target.closest('[data-s]'); if (s) { st.source = s.dataset.s; view.querySelectorAll('[data-s]').forEach((x) => x.classList.toggle('active', x === s)); q('[data-outside]').classList.toggle('hidden', st.source !== 'OUTSIDE'); }
  });
  q('[data-go]').onclick = () => {
    try {
      if (!st.patient) throw new Error('Select a registered patient. A new patient is registered at Reception first.');
      const pay = pp.get();
      const b = createWalkinBill({ patientId: st.patient.id, items: st.items, referral: { source: st.source, doctor: view.querySelector('[name=refDoctor]').value, note: view.querySelector('[name=refNote]').value },
        discountPct: st.disc, discountReason: q('[data-dr]').value, pay: pay.amount > 0 ? pay : null }, currentUser());
      toast(b.status === 'DISCOUNT_PENDING' ? `${b.id} saved — discount sent for approval.` : opBillDue(b) > 0 ? `${b.id} created — ${fmtINR(opBillDue(b))} still due.` : `${b.id} paid.`, 'success');
      navigate('#/billing/bills/' + b.id);
    } catch (err) { toast(err.message, 'error'); }
  };
  drawPatient(); draw();
}

/** One OP bill (walk-in, tests / services or consultation): lines, payments and the actions allowed for this user. */
export function renderBill(view, params) {
  const draw = () => {
    const b = store.get('opBills', params.id);
    if (!b) { view.innerHTML = emptyState('file-x', 'Bill not found', '', '<a class="btn btn-secondary" href="#/billing/bills">Bill Register</a>'); refreshIcons(view); return; }
    const p = patient(b.patientId); const v = b.visitId ? store.get('opVisits', b.visitId) : null;
    setMeta({ title: `${b.id} · ${OP_KIND_LABEL[b.kind] || 'OP bill'}`, crumbs: [{ label: 'Billing' }, { label: 'Bill Register', href: '#/billing/bills' }, b.id] });
    const recs = receiptsFor(b.id); const due = opBillDue(b); const rq = pendingRequestFor(b.id);
    const acts = [];
    if (due > 0 && canCollectOpBill(b)) acts.push(`<button class="btn btn-primary" data-x="collect">${icon('indian-rupee')}Collect ${fmtINR(due)}</button>`);
    if (b.status === 'REFUND_APPROVED' && can('op.bill')) acts.push(`<button class="btn btn-primary" data-x="refund">${icon('undo-2')}Pay refund ${fmtINR(opBillPaid(b))}</button>`);
    if (b.kind !== 'CONSULTATION' && can('op.bill') && !['CANCELLED', 'REFUNDED', 'REFUND_PENDING', 'REFUND_APPROVED'].includes(b.status)) acts.push(`<button class="btn btn-danger-outline" data-x="cancel">${icon('ban')}Cancel / refund</button>`);
    acts.push(`<a class="btn btn-secondary" href="#/billing/print/${b.id}">${icon('printer')}Print bill</a>`);
    if (v) acts.push(`<a class="btn btn-ghost" href="#/op/visits/${v.id}">${icon('stethoscope')}Open visit ${esc(v.token)}</a>`);
    view.innerHTML = `${patientStrip(p)}
      <div class="row-between mt-2 mb-2"><div class="row">${cbadge(b.status)} <span class="muted small">${esc(OP_KIND_LABEL[b.kind] || b.kind)} · ${fmtDateTime(b.at)} · by ${esc(userName(b.createdBy))}</span></div><div class="row">${acts.join('')}</div></div>
      ${rq ? `<div class="alert alert-info mb-2">${icon('hourglass')}<div>${rq.type === 'DISCOUNT' ? `${rq.pct}% discount` : 'Refund'} waiting for the Super Admin · “${esc(rq.reason)}”</div></div>` : ''}
      ${b.cancelled ? `<div class="alert alert-warning mb-2">${icon('ban')}<div>Cancelled ${fmtDateTime(b.cancelled.at)} by ${esc(userName(b.cancelled.by))} · “${esc(b.cancelled.reason)}”</div></div>` : ''}
      <div class="grid grid-3-1"><section class="card"><header class="card-head"><h2>Services</h2>${b.referral?.source === 'OUTSIDE' ? `<span class="tag tag-info">${icon('file-text')}Outside Rx · ${esc(b.referral.doctor)}${b.referral.note ? ' · ' + esc(b.referral.note) : ''}</span>` : ''}</header>
        <div class="table-scroll"><table class="table dense"><thead><tr><th>#</th><th>Service</th><th class="ta-right">Qty</th><th class="ta-right">Rate</th><th class="ta-right">Amount</th></tr></thead><tbody>
        ${b.lines.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.name)}</td><td class="ta-right">${l.qty}</td><td class="ta-right">${fmtINR(l.rate)}</td><td class="ta-right">${fmtINR(l.amount)}</td></tr>`).join('')}</tbody></table></div></section>
        <div class="summary-box"><h3>Totals</h3><div class="summary-row"><span>Gross</span><b>${fmtINR(b.gross)}</b></div>${b.discount ? `<div class="summary-row"><span>Discount ${b.discountPct}%</span><b>− ${fmtINR(b.discount)}</b></div>` : ''}
          <div class="summary-row total"><span>Total</span><span>${fmtINR(b.total)}</span></div><div class="summary-row"><span>Paid</span><b>${fmtINR(opBillPaid(b))}</b></div><div class="summary-row"><span>Balance</span><b>${fmtINR(due)}</b></div></div></div>
      <section class="card mt-2"><header class="card-head"><h2>Payments &amp; refunds</h2></header><div class="table-scroll"><table class="table dense"><thead><tr><th>Receipt</th><th>Date &amp; time</th><th>Type</th><th>Mode</th><th>By</th><th class="ta-right">Amount</th><th></th></tr></thead><tbody>
        ${recs.map((r) => `<tr><td class="mono">${esc(r.id)}</td><td class="small">${fmtDateTime(r.at)}</td><td>${r.kind === 'REFUND' ? 'Refund' : 'Payment'}</td><td>${esc(modeLabel(r.mode))}</td><td class="small">${esc(userName(r.userId))}</td><td class="ta-right ${r.kind === 'REFUND' ? 'text-warning' : ''}">${r.kind === 'REFUND' ? '− ' : ''}${fmtINR(r.amount)}</td>
          <td><a class="btn btn-ghost btn-sm" href="#/billing/receipt/${r.id}">${icon('printer')}Receipt</a></td></tr>`).join('') || `<tr><td colspan="7">${emptyState('receipt', 'No payments yet')}</td></tr>`}</tbody></table></div></section>`;
    view.querySelector('[data-x=collect]')?.addEventListener('click', () => openCollectOp(b.id, draw));
    view.querySelector('[data-x=refund]')?.addEventListener('click', () => openPayRefund(b.id, draw));
    view.querySelector('[data-x=cancel]')?.addEventListener('click', () => openCancelOp(b.id, draw));
    refreshIcons(view);
  };
  draw();
}
