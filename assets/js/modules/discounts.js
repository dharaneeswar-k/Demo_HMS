// Discount approvals (BRD module 09) — the Super Admin approves or rejects discounts above the limit, from anywhere.
import { store } from '../data-service.js';
import { currentUser, can } from '../auth.js';
import { medName, userName } from '../calculations.js';
import { decideDiscount } from '../pharmacy-services.js';
import { badge, dataTable, emptyState, openModal, confirmDialog } from '../components.js';
import { toast } from '../notifications.js';
import { esc, icon, fmtINR, fmtNum, fmtDateTime, relTime, refreshIcons } from '../utils.js';
import { zoneSVG } from '../store-svg.js';

const STATUS = { PENDING: ['OPEN', 'Waiting for you'], APPROVED: ['APPROVED', 'Approved'], USED: ['COMPLETED', 'Applied on bill'], REJECTED: ['REJECTED', 'Rejected'], WITHDRAWN: ['CANCELLED', 'Withdrawn'] };
const st = (r) => badge(STATUS[r.status][0], STATUS[r.status][1]);

export function render(view, params, query) {
  const user = currentUser();
  const all = () => store.all('discountRequests');
  let tab = query.focus ? 'all' : 'pending';
  const lim = store.ph().discountLimits.staffPct;
  const month = new Date().toISOString().slice(0, 7);

  const draw = () => {
    const rowsAll = all();
    const pending = rowsAll.filter((r) => r.status === 'PENDING');
    const used = rowsAll.filter((r) => r.status === 'USED' && r.decidedAt?.slice(0, 7) === month);
    const approvedCount = used.length + rowsAll.filter((r) => r.status === 'APPROVED').length;
    const rejectedCount = rowsAll.filter((r) => r.status === 'REJECTED').length;

    view.innerHTML = `
      <div class="page-head inv-top-bar">
        <div><p class="muted" style="margin:0">Staff can grant up to <strong>${lim}%</strong> discount on their own. Anything higher waits on hold at the counter until approved here.</p></div>
      </div>

      <section class="inv-zones" aria-label="Discount approvals overview">
        <button type="button" class="inv-zone-card ${tab === 'pending' ? 'active' : ''}" data-go-tab="pending">
          <div class="inv-zone-ic ${pending.length ? 'tone-warn' : 'tone-ok'}">${zoneSVG('requests')}</div>
          <div class="inv-zone-body"><span class="inv-zone-lbl">Waiting Approval</span><strong class="inv-zone-val">${fmtNum(pending.length)}</strong><span class="inv-zone-sub">${pending.length ? 'Counters waiting' : 'Queue clear'}</span></div>
        </button>
        <button type="button" class="inv-zone-card ${tab === 'all' ? 'active' : ''}" data-go-tab="all">
          <div class="inv-zone-ic tone-teal">${zoneSVG('batches')}</div>
          <div class="inv-zone-body"><span class="inv-zone-lbl">Approved This Month</span><strong class="inv-zone-val">${fmtNum(approvedCount)}</strong><span class="inv-zone-sub">Applied &amp; ready</span></div>
        </button>
        <div class="inv-zone-card static">
          <div class="inv-zone-ic tone-navy">${zoneSVG('cashNote')}</div>
          <div class="inv-zone-body"><span class="inv-zone-lbl">Approved Value</span><strong class="inv-zone-val">${fmtINR(used.reduce((t, r) => t + r.snapshot.discount, 0), true)}</strong><span class="inv-zone-sub">Discounted this month</span></div>
        </div>
        <div class="inv-zone-card static">
          <div class="inv-zone-ic tone-danger">${zoneSVG('refund')}</div>
          <div class="inv-zone-body"><span class="inv-zone-lbl">Rejected</span><strong class="inv-zone-val">${fmtNum(rejectedCount)}</strong><span class="inv-zone-sub">All requests logged</span></div>
        </div>
      </section>

      <section class="inv-workbench card">
        <div class="inv-seg-header">
          <div class="inv-seg-tabs" role="tablist">
            <button type="button" class="inv-seg-tab ${tab === 'pending' ? 'active' : ''}" data-go-tab="pending">Waiting for approval <span class="inv-cnt ${pending.length ? 'warn' : ''}">${pending.length}</span></button>
            <button type="button" class="inv-seg-tab ${tab === 'all' ? 'active' : ''}" data-go-tab="all">All requests <span class="inv-cnt">${rowsAll.length}</span></button>
          </div>
        </div>
        <div data-body></div>
      </section>`;

    const body = view.querySelector('[data-body]');
    if (tab === 'pending') {
      body.innerHTML = pending.length ? `<div class="todo-list">${pending.map((r) => `<div class="todo dr-item"><span class="todo-ic sev-warning">${icon('percent')}</span>
        <span class="todo-txt"><strong>${r.requestedPct}% on ${fmtINR(r.snapshot.gross)} — ${esc(r.snapshot.patientName)}</strong><small>“${esc(r.reason)}”</small><small>${esc(userName(r.requestedBy))} · ${relTime(r.requestedAt)} · ${r.source === 'HOSPITAL' ? 'main counter · ' + r.snapshot.lines.length + ' service(s)' : 'pharmacy · ' + r.snapshot.lines.length + ' medicine(s)'}</small></span>
        <span class="todo-amt mono">−${fmtINR(r.snapshot.discount)}</span><button class="btn btn-danger-outline btn-sm" data-rej="${r.id}">Reject</button><button class="btn btn-primary btn-sm" data-app="${r.id}">${icon('check')}Approve</button><button class="btn btn-ghost btn-sm" data-view="${r.id}">${icon('eye')}</button></div>`).join('')}</div>`
        : emptyState('check-circle-2', 'Nothing waiting', 'No discount requests need your decision.');
    } else {
      body.innerHTML = '<div data-t></div>';
      const t = dataTable({
        rows: rowsAll, pageSize: 15, sort: { key: 'requestedAt', dir: 'desc' }, onRowClick: (r) => show(r), rowClass: (r) => (r.id === query.focus ? 'row-warning' : ''),
        columns: [
          { key: 'id', label: 'Request', render: (r) => `<span class="mono strong">${r.id}</span>` },
          { key: 'requestedAt', label: 'Requested', render: (r) => fmtDateTime(r.requestedAt) },
          { key: 'patient', label: 'Patient', value: (r) => r.snapshot.patientName, render: (r) => esc(r.snapshot.patientName) },
          { key: 'requestedPct', label: 'Discount', align: 'right', render: (r) => `<strong class="mono">${r.requestedPct}%</strong><div class="cell-sub">${fmtINR(r.snapshot.discount)}</div>` },
          { key: 'reason', label: 'Reason', render: (r) => `<span class="small">${esc(r.reason)}</span>` },
          { key: 'by', label: 'Requested by', value: (r) => userName(r.requestedBy), render: (r) => esc(userName(r.requestedBy)) },
          { key: 'decided', label: 'Decided', value: (r) => r.decidedAt || '', render: (r) => (r.decidedAt ? `${esc(userName(r.decidedBy))}<div class="cell-sub">${fmtDateTime(r.decidedAt)}</div>` : '—') },
          { key: 'bill', label: 'Bill', render: (r) => (r.billId ? `<a class="mono" href="#/${r.source === 'HOSPITAL' ? 'hbills' : 'pharmacy/bills'}/${r.billId}">${r.billId}</a>` : '—') },
          { key: 'status', label: 'Status', render: st }
        ]
      });
      body.querySelector('[data-t]').appendChild(t.el);
    }

    view.querySelectorAll('[data-go-tab]').forEach((b) => { b.onclick = () => { tab = b.dataset.goTab; draw(); }; });
    body.querySelectorAll('[data-app]').forEach((b) => { b.onclick = () => decide(store.get('discountRequests', b.dataset.app), true); });
    body.querySelectorAll('[data-rej]').forEach((b) => { b.onclick = () => decide(store.get('discountRequests', b.dataset.rej), false); });
    body.querySelectorAll('[data-view]').forEach((b) => { b.onclick = () => show(store.get('discountRequests', b.dataset.view)); });
    refreshIcons(view);
  };

  const decide = async (r, approve) => {
    const res = await confirmDialog({ title: approve ? `Approve ${r.requestedPct}% discount?` : `Reject ${r.requestedPct}% discount?`, iconName: approve ? 'check-circle-2' : 'x-circle', tone: approve ? 'primary' : 'danger', confirmLabel: approve ? 'Approve' : 'Reject', reason: !approve, reasonLabel: 'Reason for rejecting', message: `${esc(r.snapshot.patientName)} · ${fmtINR(r.snapshot.discount)} off ${fmtINR(r.snapshot.gross)}<br><span class="muted">Requested by ${esc(userName(r.requestedBy))}: “${esc(r.reason)}”</span>` });
    if (!res) return;
    try { decideDiscount(r.id, approve, res.reason, user); toast(approve ? 'Discount approved. The counter can complete the bill.' : 'Discount rejected. The counter has been told.', approve ? 'success' : 'info'); draw(); } catch (e) { toast(e.message, 'error'); }
  };

  const show = (r) => {
    openModal({
      title: `Discount request ${r.id}`, subtitle: `${esc(r.snapshot.patientName)} · ${(r.snapshot.saleType || r.snapshot.billType) === 'WALKIN' ? 'Walk-in customer' : 'Registered patient'}`, size: 'md',
      body: `<div class="row mb-2">${st(r)}</div>
        <table class="table dense"><thead><tr><th>Item</th><th class="ta-right">Qty</th></tr></thead><tbody>${r.snapshot.lines.map((l) => `<tr><td>${esc(l.name || medName(l.medicineId))}</td><td class="ta-right mono">${l.qty}</td></tr>`).join('')}</tbody></table>
        <div class="kv mt-2"><span>Bill amount</span><strong class="mono">${fmtINR(r.snapshot.gross)}</strong></div><div class="kv"><span>Discount requested</span><strong class="mono">${r.requestedPct}% · ${fmtINR(r.snapshot.discount)}</strong></div><div class="kv"><span>Patient pays</span><strong class="mono">${fmtINR(r.snapshot.grandTotal)}</strong></div>
        <div class="divider"></div><div class="kv"><span>Reason</span><span>${esc(r.reason)}</span></div><div class="kv"><span>Requested by</span><span>${esc(userName(r.requestedBy))} · ${fmtDateTime(r.requestedAt)}</span></div>
        ${r.decidedAt ? `<div class="kv"><span>Decided by</span><span>${esc(userName(r.decidedBy))} · ${fmtDateTime(r.decidedAt)}</span></div>${r.decisionNote ? `<div class="kv"><span>Note</span><span>${esc(r.decisionNote)}</span></div>` : ''}` : ''}`,
      footer: r.status === 'PENDING' && can('discount.approve') ? [{ label: 'Reject', cls: 'btn-danger-outline', onClick: (c) => { c(); decide(r, false); } }, { label: 'Approve', cls: 'btn-primary', icon: 'check', onClick: (c) => { c(); decide(r, true); } }] : [{ label: 'Close', cls: 'btn-primary', onClick: (c) => c() }]
    });
  };

  draw();
  if (query.focus && store.get('discountRequests', query.focus)) show(store.get('discountRequests', query.focus));
}
