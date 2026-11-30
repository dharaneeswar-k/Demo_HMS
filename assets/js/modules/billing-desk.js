// Billing Dashboard and Billing Desk (Billing role). Dashboard: what is waiting and today's collections at a glance.
// Desk: the worklist — OP tests / services and walk-in bills to collect, additional deposits, interim bills, final bills
// and refunds — each row with the action to take. Reception's consultation fees and initial deposits are not here.
import { store } from '../data-service.js';
import { currentUser, can } from '../auth.js';
import { businessDate } from '../pharmacy-calc.js';
import { patient, cbadge, label, bedCode, counterDay, hospitalClosingFor, modeLabel } from '../clinical.js';
import { opBillDue, opBillPaid } from '../op.js';
import { currentBedId, interimBalance, interimCollected } from '../ip.js';
import { opToCollect, opDiscountWaiting, depositsDue, interimWork, finalWork, refundWork, billingSummary, OP_KIND_LABEL, receiptLabel } from '../hospital-billing.js';
import { openCollectOp, openPayRefund, openInterim, openCollectInterim } from './billing-actions.js';
import { openDeposit } from './ip-folio.js';
import { emptyState } from '../components.js';
import { esc, icon, fmtINR, fmtNum, relTime, refreshIcons, debounce, personAv } from '../utils.js';
import { zoneSVG } from '../store-svg.js';
import { userName } from '../calculations.js';

const who = (patientId, sub = '') => { const p = patient(patientId); return `<div class="who">${personAv(p.name)}<div><div class="cell-main">${esc(p.name)}</div><div class="cell-sub">${esc(p.uhid)}${sub ? ' · ' + sub : ''}</div></div></div>`; };
const zone = (href, tone, svg, lbl, val, sub, active = false) => `<a class="inv-zone-card ${active ? 'active' : ''}" href="${href}"><div class="inv-zone-ic ${tone}">${zoneSVG(svg)}</div><div class="inv-zone-body"><span class="inv-zone-lbl">${lbl}</span><strong class="inv-zone-val">${val}</strong><span class="inv-zone-sub">${sub}</span></div></a>`;
function zones(s, tab = '') {
  return `<section class="inv-zones zones-5" aria-label="Billing worklist">
    ${zone('#/billing/desk?tab=op', s.op.count ? 'tone-warn' : 'tone-ok', 'posCart', 'OP Bills to Collect', fmtNum(s.op.count), s.op.count ? `${fmtINR(s.op.amount, true)} due` : 'Nothing due', tab === 'op')}
    ${zone('#/billing/desk?tab=deposits', s.deposits.count ? 'tone-danger' : 'tone-ok', 'cashNote', 'Additional Deposits', fmtNum(s.deposits.count), s.deposits.count ? `${fmtINR(s.deposits.amount, true)} ahead` : 'All covered', tab === 'deposits')}
    ${zone('#/billing/desk?tab=interim', s.interim.count ? 'tone-warn' : 'tone-teal', 'closing', 'Interim Bills', fmtNum(s.interim.count), s.interim.count ? `${fmtINR(s.interim.amount, true)} due` : `${s.interim.canRaise} owing`, tab === 'interim')}
    ${zone('#/billing/desk?tab=final', s.finals.toMake + s.finals.toSettle ? 'tone-purple' : 'tone-ok', 'beds', 'Final Bills', fmtNum(s.finals.toMake + s.finals.toSettle), `${s.finals.toMake} to make · ${s.finals.toSettle} to settle`, tab === 'final')}
    ${zone('#/billing/desk?tab=refunds', s.refunds.toPay ? 'tone-warn' : 'tone-ok', 'refund', 'Refunds', fmtNum(s.refunds.toPay), s.refunds.toPay ? `${fmtINR(s.refunds.amount, true)} to pay` : `${s.refunds.waiting} awaiting approval`, tab === 'refunds')}
  </section>`;
}

// ---------------- Billing Dashboard ----------------
export function render(view) {
  const u = currentUser();
  const draw = () => {
    const today = businessDate(); const s = billingSummary(); const t = s.today;
    const mine = counterDay(today, u.id); const closed = hospitalClosingFor(today, u.id);
    const att = attention(); const myRec = mine.tx.slice().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);
    view.innerHTML = `
      <div class="page-head inv-top-bar"><div><p class="muted" style="margin:0">${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} · what is waiting at the billing counter and today's collections. Reception collects registration, consultation fees and the first deposit.</p></div>
        <div class="page-actions">${can('billing.walkin') ? `<a class="btn btn-secondary" href="#/billing/walkin">${icon('receipt')}Walk-in bill</a>` : ''}<a class="btn btn-secondary" href="#/billing/bills">${icon('search')}Bill Register</a><a class="btn btn-primary" href="#/billing/desk">${icon('clipboard-list')}Open Billing Desk</a></div></div>
      ${zones(s)}
      <div class="grid grid-2">
        <section class="card"><header class="card-head"><div><h2>Needs attention</h2><p class="muted small">Oldest and largest first. Open the Billing Desk for the full list.</p></div></header>
          <div class="todo-list">${att.length ? att.slice(0, 8).map((x) => `<a class="todo" href="${x.href}"><span class="todo-ic sev-${x.tone === 'danger' ? 'critical' : x.tone}">${icon(x.ic)}</span><span class="todo-txt"><strong>${esc(x.text)}</strong><small>${esc(x.sub)}</small></span><span class="btn btn-secondary btn-sm">${esc(x.btn)}</span></a>`).join('') : `<div class="card-body">${emptyState('check-circle-2', 'Nothing waiting', 'All bills, deposits and refunds are up to date.')}</div>`}</div></section>
        <section class="card"><header class="card-head"><div><h2>Today's hospital collections</h2><p class="muted small">All counters, ${esc(today)}</p></div></header>
          <div class="card-body"><div class="summary-box flat">
            ${[['Registration fees (Reception)', t.registration], ['Consultation fees (Reception)', t.consultation], ['Tests & services', t.services], ['Walk-in services', t.walkin], ['IP deposits', t.deposits], ['Interim bill payments', t.interim], ['Final settlements', t.settlements]]
              .map(([l, v]) => `<div class="summary-row"><span>${esc(l)}</span><b>${fmtINR(v)}</b></div>`).join('')}
            <div class="summary-row"><span>Refunds paid</span><b class="text-warning">− ${fmtINR(t.refunds)}</b></div><div class="summary-row total"><span>Net collected</span><span>${fmtINR(t.net)}</span></div></div></div></section>
      </div>
      <div class="grid grid-2 mt-2">
        <section class="card"><header class="card-head"><div><h2>My counter today</h2><p class="muted small">${closed ? 'Closed — waiting for verification' : 'Open'}</p></div><div class="card-actions"><a class="btn btn-secondary btn-sm" href="#/hospital/closing">${icon('wallet')}${closed ? 'View closing' : 'Count & close'}</a></div></header>
          <div class="card-body"><div class="summary-box flat"><div class="summary-row"><span>Received</span><b>${fmtINR(mine.totals.collected)}</b></div><div class="summary-row"><span>Refunds paid</span><b>− ${fmtINR(mine.totals.refunds)}</b></div>
            ${mine.rows.map((r) => `<div class="summary-row"><span>${esc(modeLabel(r.mode).split(' (')[0])} expected</span><b>${fmtINR(r.expected)}</b></div>`).join('')}</div></div></section>
        <section class="card"><header class="card-head"><div><h2>My receipts today</h2></div><div class="card-actions"><a class="btn btn-ghost btn-sm" href="#/billing/bills?tab=receipts">${icon('list')}All receipts</a></div></header>
          <div class="table-scroll"><table class="table dense"><tbody>${myRec.map((r) => `<tr><td class="mono small">${esc(r.id)}</td><td>${esc(receiptLabel(r))}<div class="cell-sub">${esc(patient(r.patientId)?.name || '')}</div></td><td class="small">${relTime(r.at)}</td><td class="ta-right ${r.kind === 'REFUND' ? 'text-warning' : ''}">${r.kind === 'REFUND' ? '− ' : ''}${fmtINR(r.amount)}</td><td><a class="btn btn-ghost btn-sm" href="#/billing/receipt/${r.id}">${icon('printer')}</a></td></tr>`).join('') || `<tr><td>${emptyState('receipt', 'No receipts yet today')}</td></tr>`}</tbody></table></div></section>
      </div>`;
    refreshIcons(view);
  };
  draw();
  const off = store.subscribe(debounce(draw, 300));
  return () => off();
}
/** Short to-do list for the dashboard and home page. */
export function attention() {
  const out = [];
  refundWork().toPay.forEach((b) => out.push({ tone: 'warning', ic: 'undo-2', text: `Pay refund ${fmtINR(opBillPaid(b))} — ${patient(b.patientId).name}`, sub: `${b.id} · approved`, href: '#/billing/desk?tab=refunds', btn: 'Pay' }));
  finalWork().toMake.filter((x) => x.ready).forEach(({ a }) => out.push({ tone: 'info', ic: 'receipt-text', text: `Make final bill — ${patient(a.patientId).name}`, sub: `${a.id} · clearances done`, href: `#/ip/admissions/${a.id}/discharge`, btn: 'Final bill' }));
  finalWork().toSettle.forEach(({ a, fb, p }) => out.push({ tone: 'warning', ic: 'wallet', text: `${fb.status === 'AWAITING_TPA' ? 'TPA approval for' : p.balance < 0 ? 'Refund & settle' : 'Settle'} ${patient(a.patientId).name}`, sub: `${fb.id} · ${label(fb.status)}`, href: `#/ip/admissions/${a.id}/discharge`, btn: 'Open' }));
  depositsDue().slice(0, 4).forEach(({ a, p }) => out.push({ tone: 'danger', ic: 'wallet', text: `Additional deposit — ${patient(a.patientId).name}`, sub: `${a.id} · bill ${fmtINR(p.balance)} ahead of deposit`, href: '#/billing/desk?tab=deposits', btn: 'Collect' }));
  interimWork().open.forEach((ib) => out.push({ tone: 'warning', ic: 'file-clock', text: `Interim bill ${ib.id} — ${patient(ib.patientId).name}`, sub: `${fmtINR(interimBalance(ib))} due`, href: '#/billing/desk?tab=interim', btn: 'Collect' }));
  opToCollect().slice(0, 5).forEach((b) => out.push({ tone: 'info', ic: 'indian-rupee', text: `${OP_KIND_LABEL[b.kind]} ${b.id} — ${patient(b.patientId).name}`, sub: `${fmtINR(opBillDue(b))} due · ${relTime(b.at)}`, href: '#/billing/desk?tab=op', btn: 'Collect' }));
  return out;
}

// ---------------- Billing Desk ----------------
const TABS = [['op', 'OP bills'], ['deposits', 'Deposits'], ['interim', 'Interim bills'], ['final', 'Final bills'], ['refunds', 'Refunds']];
export function renderDesk(view, params, query) {
  let tab = TABS.some(([k]) => k === query.tab) ? query.tab : 'op';
  const draw = () => {
    const s = billingSummary();
    const cnt = { op: s.op.count, deposits: s.deposits.count, interim: s.interim.count + s.interim.canRaise, final: s.finals.toMake + s.finals.toSettle, refunds: s.refunds.toPay + s.refunds.waiting };
    view.innerHTML = `
      <div class="page-head inv-top-bar"><div><p class="muted" style="margin:0">Work through each list: collect, raise the bill, settle or refund. Consultation fees and the first admission deposit are taken at Reception.</p></div>
        <div class="page-actions">${can('billing.walkin') ? `<a class="btn btn-primary" href="#/billing/walkin">${icon('receipt')}Walk-in bill</a>` : ''}<a class="btn btn-secondary" href="#/billing/bills">${icon('search')}Bill Register</a></div></div>
      ${zones(s, tab)}
      <section class="inv-workbench card"><div class="inv-seg-header"><div class="inv-seg-tabs" role="tablist">${TABS.map(([k, l]) => `<button type="button" class="inv-seg-tab ${k === tab ? 'active' : ''}" data-t="${k}">${l} <span class="inv-cnt ${cnt[k] ? 'warn' : ''}">${cnt[k]}</span></button>`).join('')}</div></div>
        <div data-body>${body(tab)}</div></section>`;
    refreshIcons(view);
  };
  view.onclick = (e) => {
    const t = e.target.closest('[data-t]'); if (t) { tab = t.dataset.t; history.replaceState(null, '', `#/billing/desk?tab=${tab}`); draw(); return; }
    const b = e.target.closest('[data-act]'); if (!b) return;
    const id = b.dataset.id;
    ({ collect: () => openCollectOp(id, draw), refund: () => openPayRefund(id, draw), deposit: () => openDeposit(id, draw), interim: () => openInterim(id, draw), interimPay: () => openCollectInterim(id, draw) })[b.dataset.act]?.();
  };
  draw();
  const off = store.subscribe(debounce(draw, 300));
  return () => { off(); view.onclick = null; };
}
const tbl = (head, rows, empty) => rows.length ? `<div class="table-scroll"><table class="table"><thead><tr>${head.map((h) => `<th class="${h.startsWith('>') ? 'ta-right' : ''}">${esc(h.replace(/^>/, ''))}</th>`).join('')}<th></th></tr></thead><tbody>${rows.join('')}</tbody></table></div>` : `<div class="card-body">${empty}</div>`;
const btn = (act, id, ic, text, primary = true) => `<button class="btn ${primary ? 'btn-primary' : 'btn-secondary'} btn-sm" data-act="${act}" data-id="${esc(id)}">${icon(ic)}${text}</button>`;
const link = (href, ic, text) => `<a class="btn btn-ghost btn-sm" href="${href}">${icon(ic)}${text}</a>`;
const admRef = (a) => `${a.id}${currentBedId(a) ? ' · ' + bedCode(currentBedId(a)) : ''}`;
function body(tab) {
  if (tab === 'op') {
    const due = opToCollect(); const disc = opDiscountWaiting();
    return tbl(['Bill', 'Type', 'Patient', 'Reference', '>Total', '>Due', 'Waiting'], due.map((b) => { const v = b.visitId ? store.get('opVisits', b.visitId) : null;
      return `<tr><td class="mono strong">${esc(b.id)}</td><td>${esc(OP_KIND_LABEL[b.kind])}</td><td>${who(b.patientId)}</td><td class="small">${v ? `${esc(v.token)} · ${esc(v.id)}` : b.referral?.source === 'OUTSIDE' ? `Outside Rx · ${esc(b.referral.doctor)}` : 'Walk-in'}</td>
        <td class="ta-right mono">${fmtINR(b.total)}</td><td class="ta-right mono text-danger strong">${fmtINR(opBillDue(b))}</td><td class="small">${relTime(b.at)}</td>
        <td class="ta-right nowrap">${btn('collect', b.id, 'indian-rupee', 'Collect')} ${link(v ? `#/op/visits/${v.id}` : `#/billing/bills/${b.id}`, 'external-link', 'Open')}</td></tr>`; }),
      emptyState('check-circle-2', 'No OP bills to collect', 'Tests ordered by doctors and walk-in bills with money due appear here.'))
      + (disc.length ? `<div class="card-body"><div class="alert alert-info">${icon('hourglass')}<div>${disc.length} bill(s) wait for a discount decision by the Super Admin: ${disc.map((b) => `<a href="#/billing/bills/${b.id}" class="mono">${esc(b.id)}</a>`).join(', ')}.</div></div></div>` : '');
  }
  if (tab === 'deposits') {
    const rows = depositsDue();
    return tbl(['IP no. · bed', 'Patient', 'Payer', '>Running bill', '>Paid', '>Ahead of deposit'], rows.map(({ a, p }) => `<tr><td class="mono">${esc(admRef(a))}</td><td>${who(a.patientId)}</td><td>${esc(label(a.payer.type))}</td>
      <td class="ta-right mono">${fmtINR(p.net)}</td><td class="ta-right mono">${fmtINR(p.paid)}</td><td class="ta-right mono text-danger strong">${fmtINR(p.balance)}</td>
      <td class="ta-right nowrap">${can('ip.deposit') ? btn('deposit', a.id, 'wallet', 'Collect deposit') : ''} ${can('ip.bill.interim') ? btn('interim', a.id, 'file-clock', 'Interim bill', false) : ''} ${link(`#/ip/admissions/${a.id}`, 'external-link', 'Folio')}</td></tr>`),
      emptyState('check-circle-2', 'Deposits cover every running bill', 'Patients whose bill runs ahead of their deposit (by more than the set margin) appear here.'));
  }
  if (tab === 'interim') {
    const { open, canRaise } = interimWork();
    return `<div class="card-body pb-0"><h3 class="section-title">Interim bills to collect</h3></div>` + tbl(['Interim bill', 'Patient', 'IP no. · bed', '>Due on bill', '>Paid', '>Balance', 'Made'], open.map((ib) => { const a = store.get('ipAdmissions', ib.admissionId);
      return `<tr><td class="mono strong">${esc(ib.id)}</td><td>${who(ib.patientId)}</td><td class="mono small">${esc(admRef(a))}</td><td class="ta-right mono">${fmtINR(ib.due)}</td><td class="ta-right mono">${fmtINR(interimCollected(ib))}</td><td class="ta-right mono text-danger strong">${fmtINR(interimBalance(ib))}</td><td class="small">${relTime(ib.at)}</td>
        <td class="ta-right nowrap">${can('ip.bill.interim') ? btn('interimPay', ib.id, 'indian-rupee', 'Collect') : ''} ${link(`#/billing/print/${ib.id}`, 'printer', 'Print')}</td></tr>`; }),
      emptyState('file-clock', 'No interim bills waiting', 'Make an interim bill for a long stay from the list below or from the patient folio.'))
      + `<div class="card-body pb-0"><h3 class="section-title">Admitted patients owing money (no interim bill yet)</h3></div>` + tbl(['IP no. · bed', 'Patient', 'Payer', '>Patient share so far', '>Paid', '>Owing'], canRaise.map(({ a, p }) => `<tr><td class="mono">${esc(admRef(a))}</td><td>${who(a.patientId)}</td><td>${esc(label(a.payer.type))}</td>
        <td class="ta-right mono">${fmtINR(p.split.patientPays)}</td><td class="ta-right mono">${fmtINR(p.paid)}</td><td class="ta-right mono strong">${fmtINR(p.balance)}</td>
        <td class="ta-right nowrap">${can('ip.bill.interim') ? btn('interim', a.id, 'file-clock', 'Make interim bill') : ''} ${link(`#/ip/admissions/${a.id}`, 'external-link', 'Folio')}</td></tr>`),
      emptyState('check-circle-2', 'Nobody owes money right now', 'Deposits cover the patient share for every admitted patient.'));
  }
  if (tab === 'final') {
    const { toMake, toSettle } = finalWork();
    return `<div class="card-body pb-0"><h3 class="section-title">Final bill to make</h3></div>` + tbl(['IP no. · bed', 'Patient', 'Discharge', 'Clearances'], toMake.map(({ a, ready }) => `<tr><td class="mono">${esc(admRef(a))}</td><td>${who(a.patientId)}</td><td>${esc(label(a.discharge?.type || 'NORMAL'))}<div class="cell-sub">initiated ${relTime(a.discharge?.initiatedAt || a.admittedAt)}</div></td>
        <td>${ready ? cbadge('COMPLETED', 'Pharmacy + nursing done') : cbadge('PENDING', `Waiting: ${[!a.clearances?.pharmacy && 'pharmacy', !a.clearances?.nursing && 'nursing'].filter(Boolean).join(', ')}`)}</td>
        <td class="ta-right nowrap">${link(`#/ip/admissions/${a.id}/discharge`, ready ? 'receipt-text' : 'external-link', ready ? 'Make final bill' : 'Open')}</td></tr>`),
      emptyState('log-out', 'No discharges waiting for a final bill'))
      + `<div class="card-body pb-0"><h3 class="section-title">Final bills to settle</h3></div>` + tbl(['Final bill', 'Patient', 'IP no.', 'Status', '>Net bill', '>Collect / refund'], toSettle.map(({ a, fb, p }) => `<tr><td class="mono strong">${esc(fb.id)}</td><td>${who(a.patientId)}</td><td class="mono small">${esc(a.id)}</td><td>${cbadge(fb.status)}</td>
        <td class="ta-right mono">${fmtINR(fb.net)}</td><td class="ta-right mono strong ${p.balance > 0 ? 'text-danger' : p.balance < 0 ? 'text-warning' : ''}">${p.balance > 0 ? 'Collect ' : p.balance < 0 ? 'Refund ' : ''}${fmtINR(Math.abs(p.balance))}</td>
        <td class="ta-right nowrap">${link(`#/ip/admissions/${a.id}/discharge`, 'wallet', fb.status === 'AWAITING_TPA' ? 'TPA approval' : 'Settle')} ${link(`#/ip/print/${a.id}?doc=final`, 'printer', 'Print')}</td></tr>`),
      emptyState('check-circle-2', 'No final bills waiting to settle'));
  }
  const { toPay, waiting, ipRefunds } = refundWork();
  return `<div class="card-body pb-0"><h3 class="section-title">Approved — pay now</h3></div>` + tbl(['Bill', 'Type', 'Patient', 'Reason', '>Refund'], [
      ...toPay.map((b) => `<tr><td class="mono strong">${esc(b.id)}</td><td>${esc(OP_KIND_LABEL[b.kind])}</td><td>${who(b.patientId)}</td><td class="small">${esc(b.cancelled?.reason || '')}</td><td class="ta-right mono strong">${fmtINR(opBillPaid(b))}</td>
        <td class="ta-right nowrap">${can('op.bill') ? btn('refund', b.id, 'undo-2', 'Pay refund') : ''} ${link(b.visitId ? `#/op/visits/${b.visitId}` : `#/billing/bills/${b.id}`, 'external-link', 'Open')}</td></tr>`),
      ...ipRefunds.map(({ a, fb, p }) => `<tr><td class="mono strong">${esc(fb.id)}</td><td>IP final bill</td><td>${who(a.patientId)}</td><td class="small">Excess deposit at discharge</td><td class="ta-right mono strong">${fmtINR(-p.balance)}</td>
        <td class="ta-right nowrap">${link(`#/ip/admissions/${a.id}/discharge`, 'undo-2', 'Refund & settle')}</td></tr>`)],
    emptyState('check-circle-2', 'No refunds to pay'))
    + `<div class="card-body pb-0"><h3 class="section-title">Waiting for the Super Admin</h3></div>` + tbl(['Bill', 'Type', 'Patient', 'Asked', '>Amount'], waiting.map((b) => `<tr><td class="mono">${esc(b.id)}</td><td>${esc(OP_KIND_LABEL[b.kind])}</td><td>${who(b.patientId)}</td><td class="small">${b.cancelled ? `${relTime(b.cancelled.at)} by ${esc(userName(b.cancelled.by))}` : ''}</td><td class="ta-right mono">${fmtINR(opBillPaid(b))}</td>
      <td class="ta-right">${link(b.visitId ? `#/op/visits/${b.visitId}` : `#/billing/bills/${b.id}`, 'external-link', 'Open')}</td></tr>`), emptyState('check-circle-2', 'No refund requests waiting'));
}

