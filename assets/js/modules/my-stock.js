// My Stock — what a place (ward, ICU, OT, lab, front office, housekeeping…) holds, and what it used.
//   Wards / ICU / OT record use against a patient (kept for the IP bill); departments against the department.
//   The pharmacy sells through its bills, so its page only shows stock and links to the sale screen.
import { store } from '../data-service.js';
import { currentUser, can } from '../auth.js';
import { medName, userName, daysUntil } from '../calculations.js';
import * as R from '../stock-requests.js';
import * as LS from '../labstock.js';
import { ITEM_TYPES, TYPE_ORDER, itemTypeOf, typeLabel, myPlaces, place, placeName, placeIcon, usesForPatient, LAB_PLACE_ID } from '../stock-items.js';
import { tabs, emptyState, dataTable, openModal, kpi, combo } from '../components.js';
import { toast } from '../notifications.js';
import { esc, icon, fmtNum, fmtDate, fmtDateTime, refreshIcons } from '../utils.js';
import { newRequest, receiveDialog, openRequest, statusBadge } from './requests.js';

const S = { placeId: null, tab: 'stock', type: '' };
const unitOf = (mid) => { const m = store.get('medicines', mid); return m?.dispensingUnit || m?.unit || ''; };
const patientName = (pid) => store.get('patients', pid)?.name || pid || '—';
/** Admitted patients (for “used for a patient”), newest first. */
const inpatients = () => store.all('ipAdmissions').filter((a) => ['ADMITTED', 'DISCHARGE_INITIATED'].includes(a.status)).sort((a, b) => b.admittedAt.localeCompare(a.admittedAt));

export function render(view, params, query) {
  const user = currentUser();
  const mine = myPlaces(user);
  if (!mine.length) { view.innerHTML = emptyState('map-pin', 'No place is linked to your role', 'My Stock shows the stock of the ward or department you work in. Ask the administrator to link your role to a place.'); return; }
  if (query.place && mine.some((p) => p.id === query.place)) S.placeId = query.place;
  if (!mine.some((p) => p.id === S.placeId)) S.placeId = mine[0].id;
  const draw = () => {
    const pl = place(S.placeId); const sells = pl.use === 'SELL';
    const rows = R.placeStock(pl.id);
    const coming = R.onTheWay(pl.id);
    const open = R.requests((r) => r.placeId === pl.id && r.status === 'REQUESTED');
    const monthUses = R.uses((u) => u.placeId === pl.id && u.at.slice(0, 7) === new Date().toISOString().slice(0, 7));
    view.innerHTML = `
      <div class="page-head"><div class="row" style="gap:10px;flex-wrap:wrap">
          ${mine.length > 1 ? `<div class="place-switch">${mine.map((p) => `<button class="chip ${p.id === pl.id ? 'active' : ''}" data-place="${p.id}">${icon(placeIcon(p))}${esc(p.name)}</button>`).join('')}</div>` : `<h2 class="row" style="gap:8px;margin:0">${icon(placeIcon(pl))}${esc(pl.name)}</h2>`}
          <span class="muted small">${esc(pl.description || '')}</span></div>
        <div class="page-actions">${R.canAsk(user) ? `<button class="btn btn-primary" data-ask>${icon('plus')}Ask the store</button>` : ''}</div></div>
      ${coming.length ? `<div class="inv-prompt is-warn mb-2"><div class="inv-prompt-txt">${icon('truck')}<div><strong>${coming.length} ${coming.length > 1 ? 'deliveries are' : 'delivery is'} on the way</strong> — count the items and confirm, so they show in your stock.</div></div>${coming.map((r) => `<button class="btn btn-primary btn-sm" data-recv="${r.id}">${icon('package-check')}Confirm ${esc(r.id)}</button>`).join(' ')}</div>` : ''}
      <div class="kpis mb-2">
        ${kpi({ label: 'Items in stock', value: fmtNum(rows.filter((r) => r.qty > 0).length), iconName: 'boxes', tone: 'teal', sub: `${fmtNum(rows.reduce((t, r) => t + r.qty, 0))} units` })}
        ${kpi({ label: 'On the way', value: fmtNum(coming.length), iconName: 'truck', tone: coming.length ? 'warning' : 'success', sub: `${open.length} waiting for the store` })}
        ${sells ? kpi({ label: 'Sold through', value: 'Bills', iconName: 'receipt-text', tone: 'info', sub: 'Pharmacy stock goes down on each sale', href: '#/pharmacy/bill' }) : kpi({ label: 'Used this month', value: fmtNum(monthUses.reduce((t, u) => t + u.qty, 0)), iconName: 'clipboard-list', tone: 'navy', sub: `${monthUses.length} entries${usesForPatient(pl.id) ? ` · ${monthUses.filter((u) => u.purpose === 'PATIENT').length} for patients` : ''}` })}
        ${pl.id === LAB_PLACE_ID ? kpi({ label: 'Lab items (reagents, kits)', value: fmtNum(LS.items().filter((k) => LS.labBalance(k.id) > 0).length), iconName: 'flask-conical', tone: 'ok', sub: 'Kept by lot in Lab Stock', href: '#/lab/stock' }) : ''}
      </div>
      <section class="card"><div data-tabs></div><div data-body></div></section>`;
    tabs(view.querySelector('[data-tabs]'), [{ id: 'stock', label: 'Stock here', icon: 'boxes', count: rows.length }, ...(sells ? [] : [{ id: 'used', label: 'Used', icon: 'clipboard-list' }]), { id: 'requests', label: 'Requests', icon: 'inbox', count: open.length + coming.length || null }], S.tab, (t) => { S.tab = t; draw(); });
    if (sells && S.tab === 'used') S.tab = 'stock';
    const body = view.querySelector('[data-body]');
    ({ stock: stockTab, used: usedTab, requests: reqTab })[S.tab](body, pl, rows, user, draw);
    view.querySelectorAll('[data-place]').forEach((b) => { b.onclick = () => { S.placeId = b.dataset.place; draw(); }; });
    view.querySelector('[data-ask]')?.addEventListener('click', () => newRequest(user, mine, draw, pl.id));
    view.querySelectorAll('[data-recv]').forEach((b) => { b.onclick = () => receiveDialog(b.dataset.recv, user, draw); });
    refreshIcons(view);
  };
  draw();
}

function stockTab(host, pl, rows, user, redraw) {
  const sells = pl.use === 'SELL';
  const present = TYPE_ORDER.filter((t) => rows.some((r) => r.type === t));
  if (S.type && !present.includes(S.type)) S.type = '';
  const list = rows.filter((r) => !S.type || r.type === S.type);
  host.innerHTML = `${present.length > 1 ? `<div class="type-chips card-body" style="padding-bottom:0"><button class="chip ${!S.type ? 'active' : ''}" data-t="">All</button>${present.map((t) => `<button class="chip ${S.type === t ? 'active' : ''}" data-t="${t}">${icon(ITEM_TYPES[t].icon)}${ITEM_TYPES[t].many} <b>${rows.filter((r) => r.type === t).length}</b></button>`).join('')}</div>` : ''}<div data-t-host></div>`;
  const table = dataTable({ rows: list, pageSize: 20, sort: { key: 'name', dir: 'asc' },
    empty: emptyState('package-open', `Nothing at ${pl.name} yet`, 'Ask the store — what it sends shows here once you confirm it arrived.'),
    columns: [
      { key: 'name', label: 'Item', value: (r) => medName(r.medicineId), render: (r) => `<div class="cell-main">${esc(medName(r.medicineId))}</div><div class="cell-sub"><span class="type-tag t-${r.type.toLowerCase()}">${icon(ITEM_TYPES[r.type].icon)}${typeLabel(r.type)}</span></div>` },
      { key: 'qty', label: 'Here now', align: 'right', render: (r) => `<strong>${fmtNum(r.qty)}</strong> ${esc(unitOf(r.medicineId))}${r.expired ? `<div class="cell-sub text-danger">+${fmtNum(r.expired)} expired</div>` : ''}` },
      { key: 'exp', label: 'Next expiry', value: (r) => r.batches.find((b) => b.expiryDate)?.expiryDate || '9999', render: (r) => { const e = r.batches.find((b) => b.expiryDate)?.expiryDate; if (!e) return '<span class="muted">No expiry</span>'; const d = daysUntil(e); return `${fmtDate(e)}<div class="cell-sub ${d < 0 ? 'text-danger' : d <= 60 ? 'text-warning' : ''}">${d < 0 ? 'expired' : `${d} d left`}</div>`; } },
      { key: 'batches', label: 'Batches', sortable: false, render: (r) => `<span class="small mono">${r.batches.map((b) => `${esc(b.batchNo)}×${b.qty}`).join(', ')}</span>` },
      { key: '', label: '', sortable: false, align: 'right', render: (r) => (sells || !R.worksAt(pl.id, user) ? '' : `<button class="btn btn-primary btn-sm" data-use="${r.medicineId}" ${r.qty ? '' : 'disabled'}>${icon('clipboard-pen')}Record use</button> <button class="btn btn-ghost btn-sm" data-back="${r.medicineId}" title="Send unused items back to the store" ${r.qty ? '' : 'disabled'}>${icon('undo-2')}</button>`) }
    ] });
  host.querySelector('[data-t-host]').appendChild(table.el);
  host.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => { S.type = b.dataset.t; redraw(); }; });
  host.addEventListener('click', (e) => {
    const u = e.target.closest('[data-use]'); const bk = e.target.closest('[data-back]');
    if (u) useDialog(pl, u.dataset.use, user, redraw);
    if (bk) backDialog(pl, bk.dataset.back, user, redraw);
  });
}

export function useDialog(pl, medicineId, user, done) {
  const forPatient = usesForPatient(pl.id);
  const row = R.placeStock(pl.id).find((r) => r.medicineId === medicineId);
  let admissionId = '';
  openModal({ title: `Record use — ${medName(medicineId)}`, subtitle: `${esc(pl.name)} has ${fmtNum(row?.qty || 0)} ${esc(unitOf(medicineId))}. Stock goes down, earliest expiry first.`, size: 'md',
    body: `<div class="form-grid">
      <div class="field col-6"><label>How many used <span class="req">*</span></label><input class="input" type="number" min="1" max="${row?.qty || 0}" step="1" data-q value="1"></div>
      <div class="field col-6"><label>Used for</label><select class="input" data-p>${forPatient ? '<option value="PATIENT">A patient</option>' : ''}<option value="DEPT">${forPatient ? 'Ward use (not one patient)' : 'Department use'}</option><option value="WASTE">Damaged / wasted</option></select></div>
      ${forPatient ? `<div class="field col-12" data-pat-field><label>Patient <span class="req">*</span></label><div data-pat></div><span class="field-hint">Kept on the patient’s record for the IP bill.</span></div>` : ''}
      <div class="field col-12"><label>Note</label><input class="input" data-n placeholder="Optional — e.g. dressing change, bed 7"></div></div>`,
    onOpen: (w) => {
      if (forPatient) {
        combo(w.querySelector('[data-pat]'), { options: () => inpatients().map((a) => ({ value: a.id, label: patientName(a.patientId), sub: `${a.id} · admitted ${fmtDate(a.admittedAt)}`, keywords: a.patientId })), placeholder: 'Search admitted patient…', onChange: (v) => { admissionId = v; } });
        w.querySelector('[data-p]').onchange = (e) => { w.querySelector('[data-pat-field]').style.display = e.target.value === 'PATIENT' ? '' : 'none'; };
      }
    },
    footer: [{ label: 'Cancel', onClick: (c) => c() }, { label: 'Record', cls: 'btn-primary', icon: 'check', onClick: (c, w) => {
      try { const u = R.recordUse({ placeId: pl.id, medicineId, qty: w.querySelector('[data-q]').value, purpose: w.querySelector('[data-p]').value, admissionId, note: w.querySelector('[data-n]').value }, user); c(); toast(`${u.qty} × ${medName(medicineId)} recorded${u.patientId ? ` for ${patientName(u.patientId)}` : ''}.`, 'success'); done?.(); } catch (e) { toast(e.message, 'error'); }
    } }] });
}
function backDialog(pl, medicineId, user, done) {
  const row = R.placeStock(pl.id).find((r) => r.medicineId === medicineId);
  openModal({ title: `Send back to the store — ${medName(medicineId)}`, subtitle: 'Only unused, unopened items.', size: 'sm',
    body: `<div class="field"><label>How many</label><input class="input" type="number" min="1" max="${row?.qty || 0}" step="1" data-q value="${row?.qty || 1}"></div><div class="field mt-1"><label>Reason <span class="req">*</span></label><input class="input" data-r placeholder="e.g. Not needed any more"></div>`,
    footer: [{ label: 'Cancel', onClick: (c) => c() }, { label: 'Send back', cls: 'btn-primary', icon: 'undo-2', onClick: (c, w) => {
      try { R.returnToStore({ placeId: pl.id, medicineId, qty: w.querySelector('[data-q]').value, reason: w.querySelector('[data-r]').value }, user); c(); toast('Sent back to the store.', 'success'); done?.(); } catch (e) { toast(e.message, 'error'); }
    } }] });
}

function usedTab(host, pl, rows, user) {
  const list = R.uses((u) => u.placeId === pl.id);
  const table = dataTable({ rows: list, pageSize: 20, sort: { key: 'at', dir: 'desc' }, empty: emptyState('clipboard-list', 'Nothing recorded yet', 'Use “Record use” on an item when it is used.'),
    columns: [
      { key: 'at', label: 'When', render: (u) => `${fmtDateTime(u.at)}<div class="cell-sub">${esc(userName(u.by))}</div>` },
      { key: 'medicineId', label: 'Item', value: (u) => medName(u.medicineId), render: (u) => `<div class="cell-main">${esc(medName(u.medicineId))}</div><div class="cell-sub">${u.batches.map((b) => esc(b.batchNo)).join(', ')}</div>` },
      { key: 'qty', label: 'Qty', align: 'right', render: (u) => `${fmtNum(u.qty)} ${esc(unitOf(u.medicineId))}` },
      { key: 'purpose', label: 'Used for', value: (u) => R.USE_PURPOSE[u.purpose], render: (u) => `${esc(R.USE_PURPOSE[u.purpose])}${u.patientId ? `<div class="cell-sub">${esc(patientName(u.patientId))} · ${esc(u.admissionId)}</div>` : ''}` },
      { key: 'note', label: 'Note', render: (u) => `<span class="small">${esc(u.note || '')}</span>` },
      { key: 'billed', label: 'IP bill', render: (u) => (u.purpose === 'PATIENT' ? (u.billed ? '<span class="badge badge-success"><span class="dot"></span>Charged</span>' : '<span class="badge badge-neutral"><span class="dot"></span>Not charged yet</span>') : '<span class="muted">—</span>') }
    ] });
  host.innerHTML = ''; host.appendChild(table.el);
}
function reqTab(host, pl, rows, user, redraw) {
  const list = R.requests((r) => r.placeId === pl.id);
  const table = dataTable({ rows: list, pageSize: 15, sort: { key: 'at', dir: 'desc' }, onRowClick: (r) => openRequest(r.id, user, redraw), empty: emptyState('inbox', 'No requests yet', 'Use “Ask the store”.'),
    columns: [
      { key: 'id', label: 'Request', render: (r) => `<span class="mono strong">${esc(r.id)}</span>` },
      { key: 'at', label: 'Asked', render: (r) => `${fmtDateTime(r.at)}<div class="cell-sub">${esc(userName(r.by))}</div>` },
      { key: 'lines', label: 'Items', sortable: false, render: (r) => `<span class="small">${esc(R.describe(r)).slice(0, 120)}</span>` },
      { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) },
      { key: '', label: '', sortable: false, align: 'right', render: (r) => (r.status === 'ISSUED' && R.worksAt(pl.id, user) ? `<button class="btn btn-primary btn-sm" data-recv="${r.id}">${icon('package-check')}Confirm arrival</button>` : '') }
    ] });
  host.innerHTML = ''; host.appendChild(table.el);
  host.addEventListener('click', (e) => { const b = e.target.closest('[data-recv]'); if (b) { e.stopPropagation(); receiveDialog(b.dataset.recv, user, redraw); } });
}
