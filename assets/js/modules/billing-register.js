// Bill Register: every hospital bill (OP consultation, tests / services, walk-in, IP interim, IP final) and every hospital
// receipt, searchable by bill / receipt number, patient (name, Patient ID, mobile) and date, with reprint of bills and receipts.
import { store } from '../data-service.js';
import { patient, cbadge, label, modeLabel, receiptsFor, doctorName, bedCode } from '../clinical.js';
import { opBillDue, opBillPaid } from '../op.js';
import { admission, groupTotals, interimBalance, interimCollected, currentBedId } from '../ip.js';
import { userName } from '../calculations.js';
import { billRows, receiptRows, matches, BILL_TYPES, OP_KIND_LABEL, receiptLabel, receiptLink } from '../hospital-billing.js';
import { docHead, docFoot, ageSex } from './clinical-ui.js';
import { dataTable, emptyState, exportTable } from '../components.js';
import { barcodeSVG } from '../barcode.js';
import { esc, icon, fmtINR, fmtDate, fmtDateTime, refreshIcons, ymd, personAv } from '../utils.js';
import { setMeta } from '../app.js';

export function renderList(view, params, query) {
  const today = ymd();
  const st = { tab: query.tab === 'receipts' ? 'receipts' : 'bills', q: query.q || '', from: query.from || ymd(new Date(Date.now() - 6 * 86400000)), to: query.to || today, type: query.type || '' };
  view.innerHTML = `
    <div class="page-head inv-top-bar"><div><p class="muted" style="margin:0">Every OP and IP bill and every receipt. Search by bill or receipt number, patient name, Patient ID or mobile, and print any bill or receipt again.</p></div>
      <div class="page-actions"><button class="btn btn-secondary" data-csv>${icon('download')}Export CSV</button><a class="btn btn-primary" href="#/billing/walkin">${icon('receipt')}Walk-in bill</a></div></div>
    <section class="inv-workbench card">
      <div class="inv-seg-header"><div class="inv-seg-tabs" role="tablist"><button type="button" class="inv-seg-tab" data-t="bills">${icon('files')}Bills</button><button type="button" class="inv-seg-tab" data-t="receipts">${icon('receipt')}Receipts</button></div></div>
      <div class="toolbar inv-toolbar">
        <div class="search" style="max-width:380px">${icon('search')}<input class="input" type="search" data-q value="${esc(st.q)}" placeholder="Bill / receipt no., patient, Patient ID, mobile…"></div>
        <label class="filter-label">From <input class="input" type="date" data-from value="${st.from}"></label><label class="filter-label">To <input class="input" type="date" data-to value="${st.to}" max="${today}"></label>
        <select class="input" data-type></select>
      </div><div data-sum class="bill-reg-sum"></div><div data-table></div></section>`;
  const q = (s) => view.querySelector(s);
  let t = null; let cols = []; let rows = [];
  const typeOpts = () => (st.tab === 'bills' ? [['', 'All bill types'], ...BILL_TYPES] : [['', 'All receipts'], ['PAYMENT', 'Payments'], ['DEPOSIT', 'Deposits'], ['REFUND', 'Refunds'], ['REG', 'Registration fees']]);
  const billCols = [
    { key: 'id', label: 'Bill no.', render: (r) => `<div class="cell-main mono">${esc(r.id)}</div><div class="cell-sub">${fmtDateTime(r.at)}</div>`, value: (r) => r.at, csv: (r) => r.id },
    { key: 'type', label: 'Type', value: (r) => r.typeLabel, render: (r) => `<span class="tag tag-${r.type === 'WALKIN' ? 'info' : r.type === 'INTERIM' ? 'purple' : r.type === 'FINAL' ? 'warning' : 'success'}">${esc(r.typeLabel)}</span>`, csv: (r) => r.typeLabel },
    { key: 'patient', label: 'Patient', value: (r) => patient(r.patientId)?.name, render: (r) => { const p = patient(r.patientId); return `<div class="who">${personAv(p.name)}<div><div class="cell-main">${esc(p.name)}</div><div class="cell-sub">${esc(p.uhid)}</div></div></div>`; }, csv: (r) => `${patient(r.patientId).name} (${patient(r.patientId).uhid})` },
    { key: 'ref', label: 'Reference', value: (r) => r.ref, render: (r) => `<span class="small">${esc(r.ref)}</span>` },
    { key: 'amount', label: 'Amount', align: 'right', value: (r) => r.amount, render: (r) => `<span class="mono">${fmtINR(r.amount)}</span>` },
    { key: 'balance', label: 'Balance', align: 'right', value: (r) => r.balance ?? 0, render: (r) => r.balance == null ? '<span class="muted small">at settlement</span>' : r.balance > 0 ? `<span class="mono text-danger strong">${fmtINR(r.balance)}</span>` : '<span class="mono muted">₹0.00</span>', csv: (r) => r.balance ?? '' },
    { key: 'status', label: 'Status', value: (r) => r.statusLabel, render: (r) => cbadge(r.status), csv: (r) => r.statusLabel },
    { key: 'act', label: '', sortable: false, csv: false, render: (r) => `<div class="row nowrap"><a class="btn btn-ghost btn-sm" href="${r.open}">${icon('external-link')}Open</a><a class="btn btn-secondary btn-sm" href="${r.print}">${icon('printer')}Print</a></div>` }
  ];
  const recCols = [
    { key: 'id', label: 'Receipt no.', render: (r) => `<div class="cell-main mono">${esc(r.id)}</div><div class="cell-sub">${fmtDateTime(r.at)}</div>`, value: (r) => r.at, csv: (r) => r.id },
    { key: 'for', label: 'For', value: (r) => r.label, render: (r) => `<div class="cell-main">${esc(r.label)}</div><div class="cell-sub mono">${esc(r.ref)}</div>`, csv: (r) => `${r.label} ${r.ref}` },
    { key: 'patient', label: 'Patient', value: (r) => patient(r.patientId)?.name, render: (r) => { const p = patient(r.patientId); return p ? `<div class="who">${personAv(p.name)}<div><div class="cell-main">${esc(p.name)}</div><div class="cell-sub">${esc(p.uhid)}</div></div></div>` : '—'; }, csv: (r) => patient(r.patientId)?.name || '' },
    { key: 'mode', label: 'Mode', value: (r) => r.mode, render: (r) => esc(modeLabel(r.mode)) },
    { key: 'by', label: 'Cashier', value: (r) => userName(r.userId), render: (r) => `<span class="small">${esc(userName(r.userId))}</span>` },
    { key: 'amount', label: 'Amount', align: 'right', value: (r) => r.amount, render: (r) => `<span class="mono ${r.amount < 0 ? 'text-warning' : ''}">${r.amount < 0 ? '− ' : ''}${fmtINR(Math.abs(r.amount))}</span>` },
    { key: 'act', label: '', sortable: false, csv: false, render: (r) => `<div class="row nowrap"><a class="btn btn-ghost btn-sm" href="${r.open}">${icon('external-link')}Open</a><a class="btn btn-secondary btn-sm" href="${r.print}">${icon('printer')}Receipt</a></div>` }
  ];
  const apply = () => {
    view.querySelectorAll('[data-t]').forEach((b) => b.classList.toggle('active', b.dataset.t === st.tab));
    const sel = q('[data-type]'); sel.innerHTML = typeOpts().map(([k, l]) => `<option value="${k}" ${k === st.type ? 'selected' : ''}>${esc(l)}</option>`).join('');
    const inRange = (r) => r.date >= st.from && r.date <= st.to;
    if (st.tab === 'bills') {
      cols = billCols; rows = billRows().filter((r) => inRange(r) && (!st.type || r.type === st.type) && matches(r, st.q));
      const due = rows.reduce((s, r) => s + (r.balance || 0), 0);
      q('[data-sum]').innerHTML = `<span>${rows.length} bill(s)</span><span>Billed <b>${fmtINR(rows.reduce((s, r) => s + (Number(r.amount) || 0), 0))}</b></span><span>Still due <b class="${due ? 'text-danger' : ''}">${fmtINR(due)}</b></span>`;
    } else {
      cols = recCols;
      rows = receiptRows().filter((r) => inRange(r) && matches(r, st.q) && (!st.type || (st.type === 'REG' ? r.label === 'Registration fee' : r.kind === st.type)));
      q('[data-sum]').innerHTML = `<span>${rows.length} receipt(s)</span><span>Net <b>${fmtINR(rows.reduce((s, r) => s + r.amount, 0))}</b></span>`;
    }
    q('[data-table]').innerHTML = '';
    t = dataTable({ columns: cols, rows, pageSize: 15, empty: emptyState('search-x', st.tab === 'bills' ? 'No bills match' : 'No receipts match', 'Change the dates, type or search text.') });
    q('[data-table]').appendChild(t.el); refreshIcons(view);
  };
  view.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => { st.tab = b.dataset.t; st.type = ''; apply(); }; });
  let timer; q('[data-q]').addEventListener('input', (e) => { st.q = e.target.value; clearTimeout(timer); timer = setTimeout(apply, 200); });
  q('[data-from]').onchange = (e) => { st.from = e.target.value || st.from; apply(); };
  q('[data-to]').onchange = (e) => { st.to = e.target.value || st.to; apply(); };
  q('[data-type]').onchange = (e) => { st.type = e.target.value; apply(); };
  q('[data-csv]').onclick = () => exportTable(`${st.tab === 'bills' ? 'bill-register' : 'receipt-register'}-${st.from}-to-${st.to}.csv`, [{ key: 'date', label: 'Date', csv: (r) => r.date }, ...cols], rows);
  apply();
}

const printBar = (back) => `<div class="row mb-2 no-print print-bar"><button class="btn btn-primary" data-print>${icon('printer')}Print</button>${back}</div>`;
const wirePrint = (view) => { view.querySelector('[data-print]').onclick = () => window.print(); refreshIcons(view); };

/** Print any OP bill (consultation, tests / services, walk-in) or an IP interim bill by its number. */
export function renderPrint(view, params) {
  const id = params.id;
  const back = `<a class="btn btn-ghost" href="#/billing/bills">${icon('arrow-left')}Bill Register</a>`;
  const ib = store.get('ipInterimBills', id);
  if (ib) {
    const a = admission(ib.admissionId); const p = patient(ib.patientId); const recs = store.all('hospitalReceipts').filter((r) => r.interimBillId === ib.id);
    setMeta({ title: `Interim bill ${ib.id}`, crumbs: [{ label: 'Billing' }, { label: 'Bill Register', href: '#/billing/bills' }, ib.id] });
    view.innerHTML = `${printBar(`<a class="btn btn-ghost" href="#/ip/admissions/${a.id}?tab=pay">${icon('arrow-left')}Back to folio</a>`)}
      <article class="receipt doc-a4">${docHead(ib.status === 'SUPERSEDED' ? 'INTERIM BILL (REPLACED)' : 'INTERIM BILL', 'Statement of charges while admitted — not the final bill')}
        <div class="rc-meta"><div><span>Interim bill</span><strong class="mono">${esc(ib.id)}</strong></div><div><span>Charges up to</span><strong>${fmtDateTime(ib.upTo)}</strong></div><div><span>Patient</span><strong>${esc(p.name)}</strong></div><div><span>Patient ID</span><strong class="mono">${esc(p.uhid)}</strong></div>
          <div><span>IP no.</span><strong class="mono">${esc(a.id)}</strong></div><div><span>Bed</span><strong>${esc(bedCode(currentBedId(a)) || '—')}</strong></div><div><span>Consultant</span><strong>${esc(doctorName(a.doctorId))}</strong></div><div><span>Payer</span><strong>${esc(label(a.payer.type))}</strong></div></div>
        <table class="rc-table"><thead><tr><th>Group</th><th class="r">Amount</th></tr></thead><tbody>${groupTotals(ib.lines).map((g) => `<tr><td>${esc(g.label)}</td><td class="r">${fmtINR(g.amount)}</td></tr>`).join('')}</tbody></table>
        <div class="rc-foot"><div class="rc-gst"><span class="bc-sm">${barcodeSVG(ib.id, { height: 30 })}</span><strong>Payments on this interim bill</strong>${recs.map((r) => `<div>${fmtINR(r.amount)} · ${esc(modeLabel(r.mode))} · ${fmtDateTime(r.at)} · ${esc(r.id)}</div>`).join('') || '<div>None yet</div>'}</div>
          <div class="rc-totals"><div class="kv"><span>Charges so far</span><span>${fmtINR(ib.gross)}</span></div>${ib.payerPays ? `<div class="kv"><span>Payer covers</span><span>− ${fmtINR(ib.payerPays)}</span></div>` : ''}
            <div class="kv"><span>Patient's share</span><span>${fmtINR(ib.patientShare)}</span></div><div class="kv"><span>Paid before this bill</span><span>− ${fmtINR(ib.paidBefore)}</span></div>
            <div class="kv strong"><span>Due on this bill</span><span>${fmtINR(ib.due)}</span></div><div class="kv"><span>Paid on this bill</span><span>${fmtINR(interimCollected(ib))}</span></div><div class="kv"><span>Balance</span><span>${fmtINR(interimBalance(ib))}</span></div></div></div>
        <p class="rc-small">Bed and nursing are counted in 24-hour blocks up to the time above. All payments are adjusted in the final bill at discharge.</p>${docFoot()}</article>`;
    wirePrint(view); return;
  }
  const b = store.get('opBills', id);
  if (!b) { view.innerHTML = emptyState('file-x', 'Bill not found', '', back); refreshIcons(view); return; }
  const p = patient(b.patientId); const v = b.visitId ? store.get('opVisits', b.visitId) : null; const recs = receiptsFor(b.id);
  setMeta({ title: `${b.id} · ${OP_KIND_LABEL[b.kind] || 'OP bill'}`, crumbs: [{ label: 'Billing' }, { label: 'Bill Register', href: '#/billing/bills' }, b.id] });
  view.innerHTML = `${printBar(back)}<article class="receipt">${docHead(b.status === 'CANCELLED' ? 'CANCELLED BILL' : b.kind === 'WALKIN' ? 'SERVICE BILL / RECEIPT' : 'OP BILL / RECEIPT')}
    <div class="rc-meta"><div><span>Bill No</span><strong class="mono">${esc(b.id)}</strong></div><div><span>Date &amp; time</span><strong>${fmtDateTime(b.at)}</strong></div><div><span>Patient</span><strong>${esc(p.name)}</strong></div><div><span>Patient ID</span><strong class="mono">${esc(p.uhid)}</strong></div>
      <div><span>Age / Sex</span><strong>${esc(ageSex(p))}</strong></div><div><span>${v ? 'Doctor · Token' : 'Requested by'}</span><strong>${v ? `${esc(doctorName(v.doctorId))} · ${esc(v.token)}` : b.referral?.source === 'OUTSIDE' ? `${esc(b.referral.doctor)} (outside Rx)` : 'Patient (walk-in)'}</strong></div>
      <div><span>Status</span><strong>${esc(label(b.status))}</strong></div><div><span>Billed by</span><strong>${esc(userName(b.createdBy))}</strong></div></div>
    <table class="rc-table"><thead><tr><th>#</th><th>Service</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>${b.lines.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.name)}</td><td class="r">${l.qty}</td><td class="r">${fmtINR(l.rate)}</td><td class="r">${fmtINR(l.amount)}</td></tr>`).join('')}</tbody></table>
    <div class="rc-foot"><div class="rc-gst"><span class="bc-sm">${barcodeSVG(b.id, { height: 30 })}</span><strong>Payments</strong>${recs.map((r) => `<div>${r.kind === 'REFUND' ? 'Refund' : 'Paid'} ${fmtINR(r.amount)} · ${esc(modeLabel(r.mode))}${r.reference ? ' · ' + esc(r.reference) : ''} · ${fmtDateTime(r.at)} · ${esc(r.id)}</div>`).join('') || '<div>No payment yet</div>'}</div>
      <div class="rc-totals"><div class="kv"><span>Gross</span><span>${fmtINR(b.gross)}</span></div>${b.discount ? `<div class="kv"><span>Discount ${b.discountPct}%</span><span>− ${fmtINR(b.discount)}</span></div>` : ''}${b.roundOff ? `<div class="kv"><span>Round off</span><span>${fmtINR(b.roundOff)}</span></div>` : ''}
        <div class="kv strong"><span>Total</span><span>${fmtINR(b.total)}</span></div><div class="kv"><span>Paid</span><span>${fmtINR(opBillPaid(b))}</span></div><div class="kv"><span>Balance</span><span>${fmtINR(opBillDue(b))}</span></div></div></div>
    ${b.kind !== 'CONSULTATION' && b.status === 'PAID' ? '<p class="rc-thanks">Show this receipt at the service / test counter to have the service done.</p>' : ''}${docFoot()}</article>`;
  wirePrint(view);
}

/** Print one hospital receipt again (registration fee, OP payment, deposit, interim payment, settlement or refund). */
export function renderReceipt(view, params) {
  const r = store.get('hospitalReceipts', params.id);
  const back = `<a class="btn btn-ghost" href="#/billing/bills?tab=receipts">${icon('arrow-left')}Receipts</a>`;
  if (!r) { view.innerHTML = emptyState('file-x', 'Receipt not found', '', back); refreshIcons(view); return; }
  const p = patient(r.patientId) || {};
  setMeta({ title: `Receipt ${r.id}`, crumbs: [{ label: 'Billing' }, { label: 'Bill Register', href: '#/billing/bills?tab=receipts' }, r.id] });
  view.innerHTML = `${printBar(`${back}<a class="btn btn-ghost" href="${receiptLink(r)}">${icon('external-link')}Open record</a>`)}<article class="receipt">${docHead(r.kind === 'REFUND' ? 'REFUND VOUCHER' : 'PAYMENT RECEIPT')}
    <div class="rc-meta"><div><span>Receipt No</span><strong class="mono">${esc(r.id)}</strong></div><div><span>Date &amp; time</span><strong>${fmtDateTime(r.at)}</strong></div><div><span>Patient</span><strong>${esc(p.name || '—')}</strong></div><div><span>Patient ID</span><strong class="mono">${esc(p.uhid || '—')}</strong></div>
      <div><span>Towards</span><strong>${esc(receiptLabel(r))}</strong></div><div><span>Reference</span><strong class="mono">${esc(r.interimBillId || r.refId)}</strong></div><div><span>Mode</span><strong>${esc(modeLabel(r.mode))}${r.reference ? ' · ' + esc(r.reference) : ''}</strong></div><div><span>Cashier</span><strong>${esc(userName(r.userId))}</strong></div></div>
    <div class="rc-foot"><div class="rc-gst"><span class="bc-sm">${barcodeSVG(r.id, { height: 30 })}</span>${r.note ? `<div>${esc(r.note)}</div>` : ''}</div>
      <div class="rc-totals"><div class="kv strong"><span>${r.kind === 'REFUND' ? 'Amount refunded' : 'Amount received'}</span><span>${fmtINR(r.amount)}</span></div>${r.tendered ? `<div class="kv"><span>Cash given</span><span>${fmtINR(r.tendered)}</span></div><div class="kv"><span>Change returned</span><span>${fmtINR(r.change || 0)}</span></div>` : ''}</div></div>
    ${docFoot()}</article>`;
  wirePrint(view);
}
