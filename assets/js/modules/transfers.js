// Store → Pharmacy (BRD module 05). Same desk layout as Store → Lab:
//   Bulk transfer — refill suggestions on the left, the transfer sheet on the right (Store −qty, Pharmacy +qty in one step)
//   Pharmacy requests — what the pharmacy asked the store for: give all, give less, or reject with a reason
//   Transfer history
import { store } from '../data-service.js';
import { currentUser, can } from '../auth.js';
import { STORE_LOC, medicineStock, batchBalance, batchStatus, fefoBatches, medName, userName } from '../calculations.js';
import { transferStock } from '../services.js';
import { emptyState, combo, dataTable, openModal, confirmDialog } from '../components.js';
import { toast } from '../notifications.js';
import { esc, icon, fmtINR, fmtNum, fmtDate, fmtDateTime, relTime, refreshIcons } from '../utils.js';
import { isSellable, PHARMACY_ID } from '../stock-items.js';
import { requests as stockRequests, planFrom, issueRequest, rejectRequest, canIssue, STATUS as REQ_STATUS } from '../stock-requests.js';
import { medFormSVG, zoneSVG, statePillFor, pillHTML, classifyStorage } from '../store-svg.js';

/** Requests the pharmacy raised to the store (oldest urgent first). */
export const pharmacyRequests = () => stockRequests((r) => r.placeId === PHARMACY_ID() && r.status === 'REQUESTED').sort((a, b) => (b.urgent - a.urgent) || a.at.localeCompare(b.at));

const storeBatches = (mid) => fefoBatches(mid, STORE_LOC()).filter((b) => batchStatus(b) !== 'EXPIRED');
export function refillSuggestions() {
  return store.all('medicines').filter((m) => m.active && isSellable(m)).map((m) => { const s = medicineStock(m.id); return { m, s, qty: Math.min(s.store, Math.max(m.reorderLevel * 2, 20) - s.pharmacy) }; })
    .filter((x) => x.s.store > 0 && x.s.pharmacy <= x.m.reorderLevel && x.qty > 0).sort((a, b) => a.s.pharmacy / a.m.reorderLevel - b.s.pharmacy / b.m.reorderLevel);
}

export function render(view, params, query) {
  const user = currentUser();
  const canMove = can('store.transfer');
  const reqs = pharmacyRequests();
  let tab = query.tab || (query.focus ? 'history' : canMove ? (reqs.length ? 'requests' : 'new') : 'requests');
  const sug = refillSuggestions();
  const onWay = stockRequests((r) => r.placeId === PHARMACY_ID() && r.status === 'ISSUED');
  const storeUnits = store.all('medicines').reduce((t, m) => t + medicineStock(m.id).store, 0);
  const shelfUnits = store.all('medicines').reduce((t, m) => t + medicineStock(m.id).pharmacy, 0);
  const allTr = store.all('transfers');

  view.innerHTML = `
    <div class="page-head inv-top-bar">
      <div>
        <p class="muted" style="margin:0">All supplier stock arrives in the <strong>Central Store</strong>. Move sellable medicines and consumables to the <strong>Pharmacy</strong> shelf in one FEFO step, and answer what the pharmacy asks for.</p>
      </div>
      <div class="page-actions">
        ${!canMove && can('stock.request') ? `<a class="btn btn-primary" href="#/my-stock?place=${PHARMACY_ID()}">${icon('send')}Ask the store</a>` : ''}
      </div>
    </div>

    <section class="inv-zones" aria-label="Store to Pharmacy overview">
      <div class="inv-zone-card static" data-tab="new" role="button">
        <div class="inv-zone-ic ${sug.length ? 'tone-warn' : 'tone-ok'}">${zoneSVG('refill')}</div>
        <div class="inv-zone-body">
          <span class="inv-zone-lbl">Need Pharmacy Refill</span>
          <strong class="inv-zone-val">${fmtNum(sug.length)} <small>items</small></strong>
          <span class="inv-zone-sub">${sug.length ? 'Below reorder level on shelf' : 'Pharmacy shelves well stocked'}</span>
        </div>
      </div>
      <div class="inv-zone-card static" data-tab="requests" role="button">
        <div class="inv-zone-ic ${reqs.length ? 'tone-warn' : 'tone-ok'}">${zoneSVG('requests')}</div>
        <div class="inv-zone-body">
          <span class="inv-zone-lbl">Pharmacy Requests Waiting</span>
          <strong class="inv-zone-val">${fmtNum(reqs.length)}</strong>
          <span class="inv-zone-sub">${reqs.some((r) => r.urgent) ? `${reqs.filter((r) => r.urgent).length} urgent` : onWay.length ? `${onWay.length} on the way — pharmacy confirms` : reqs.length ? 'Answer oldest first' : 'Nothing waiting'}</span>
        </div>
      </div>
      <div class="inv-zone-card static">
        <div class="inv-zone-ic tone-navy">${zoneSVG('store')}</div>
        <div class="inv-zone-body">
          <span class="inv-zone-lbl">In Central Store</span>
          <strong class="inv-zone-val">${fmtNum(storeUnits)}</strong>
          <span class="inv-zone-sub">Bulk warehouse reserve</span>
        </div>
      </div>
      <div class="inv-zone-card static">
        <div class="inv-zone-ic tone-ok">${zoneSVG('pharmacy')}</div>
        <div class="inv-zone-body">
          <span class="inv-zone-lbl">On Pharmacy Shelf</span>
          <strong class="inv-zone-val">${fmtNum(shelfUnits)}</strong>
          <span class="inv-zone-sub">Active billing stock</span>
        </div>
      </div>
    </section>

    <section class="inv-workbench card">
      <div class="inv-seg-header">
        <div class="inv-seg-tabs" role="tablist">
          ${canMove ? `<button type="button" class="inv-seg-tab ${tab === 'new' ? 'active' : ''}" data-tab="new">Bulk transfer</button>` : ''}
          <button type="button" class="inv-seg-tab ${tab === 'requests' ? 'active' : ''}" data-tab="requests">Pharmacy requests${reqs.length ? ` <span class="inv-cnt warn">${reqs.length}</span>` : ''}</button>
          <button type="button" class="inv-seg-tab ${tab === 'history' ? 'active' : ''}" data-tab="history">Transfer history <span class="inv-cnt">${allTr.length}</span></button>
        </div>
      </div>
      <div data-body></div>
    </section>`;

  const body = view.querySelector('[data-body]');
  const draw = () => {
    if (tab === 'new' && !canMove) tab = 'requests';
    view.querySelectorAll('[data-tab]').forEach((b) => {
      if (b.classList.contains('inv-seg-tab')) b.classList.toggle('active', b.dataset.tab === tab);
      b.onclick = () => { tab = b.dataset.tab; draw(); };
    });
    if (tab === 'new') newTransfer(body, user, () => { tab = 'history'; draw(); });
    else if (tab === 'requests') requestsTab(body, user, () => render(view, params, { tab: 'requests' }));
    else history(body, query.focus);
    refreshIcons(view);
  };
  draw();
}

function newTransfer(host, user, done) {
  const lines = []; // { batchId, qty }
  const pharmacyStaff = store.all('users').filter((u) => u.active && u.role === 'PHARMACY_STAFF');
  host.innerHTML = `<div class="card-body">
    <div class="st-tr-grid">
      <div class="st-panel-sub">
        <div class="st-panel-head">
          <h3>Refill suggestions</h3>
          <span data-sug-all-host></span>
        </div>
        <div class="st-sug-list" data-sug></div>
      </div>
      <div class="st-panel-sub">
        <div class="st-panel-head">
          <h3>Transfer batch sheet</h3>
          <div data-add style="width:270px;max-width:100%"></div>
        </div>
        <div data-lines></div>
        <div class="card-body" style="border-top:1px solid var(--h-line-2)">
          <div class="form-grid">
            <div class="field col-6"><label>Received at pharmacy by</label><select class="input" data-rcv><option value="">Select pharmacy staff…</option>${pharmacyStaff.map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select></div>
            <div class="field col-6"><label>Remarks</label><input class="input" data-remarks placeholder="e.g. Weekly refill"></div>
          </div>
        </div>
        <div class="st-tr-foot">
          <div class="muted small" data-total></div>
          <button type="button" class="btn btn-primary btn-lg" data-go>${icon('arrow-right-left')}Transfer to Pharmacy</button>
        </div>
      </div>
    </div></div>`;

  const addMed = (mid, qty) => {
    let want = qty ?? 0;
    const bs = storeBatches(mid);
    if (!bs.length) { toast(`${medName(mid)} has no usable stock in the central store.`, 'error'); return; }
    if (!want) { lines.push({ batchId: bs[0].id, qty: '' }); return; }
    for (const b of bs) { if (want <= 0) break; if (lines.some((l) => l.batchId === b.id)) continue; const q = Math.min(want, batchBalance(b.id, STORE_LOC())); lines.push({ batchId: b.id, qty: q }); want -= q; }
  };

  const drawSug = () => {
    const sug = refillSuggestions().filter((x) => !lines.some((l) => store.get('batches', l.batchId).medicineId === x.m.id));
    host.querySelector('[data-sug-all-host]').innerHTML = sug.length
      ? `<button type="button" class="btn btn-secondary btn-sm" data-sug-all>${icon('list-plus')}Add all (${sug.length})</button>`
      : '';
    host.querySelector('[data-sug]').innerHTML = sug.length
      ? sug.map((x) => `<div class="st-sug-row">
          <div class="st-sug-ic">${medFormSVG(x.m, x.m.category, { size: 'sm', cold: classifyStorage(x.m.storage).key === 'cold' })}</div>
          <div class="st-sug-body">
            <strong title="${esc(x.m.brandName)}">${esc(x.m.brandName)}</strong>
            <div class="st-sug-meta">Shelf ${fmtNum(x.s.pharmacy)} / Min ${x.m.reorderLevel} · Store ${fmtNum(x.s.store)}</div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-sug-add="${x.m.id}" data-q="${x.qty}">${icon('plus')}${fmtNum(x.qty)}</button>
        </div>`).join('')
      : emptyState('check-circle-2', 'Pharmacy shelf is well stocked', 'No item is below its reorder level on the shelf.');
    host.querySelectorAll('[data-sug-add]').forEach((b) => { b.onclick = () => { addMed(b.dataset.sugAdd, Number(b.dataset.q)); drawAll(); }; });
    host.querySelector('[data-sug-all]')?.addEventListener('click', () => { sug.forEach((x) => addMed(x.m.id, x.qty)); drawAll(); });
  };

  const drawLines = () => {
    const el = host.querySelector('[data-lines]');
    el.innerHTML = lines.length ? `<div class="table-scroll"><table class="table dense"><thead><tr><th>Item</th><th>Batch (store, FEFO)</th><th class="ta-right">In store</th><th class="ta-right">On shelf</th><th style="width:115px">Qty</th><th></th></tr></thead><tbody>
      ${lines.map((l, i) => {
        const b = store.get('batches', l.batchId); const m = store.get('medicines', b.medicineId); const s = medicineStock(b.medicineId);
        return `<tr data-i="${i}"><td><div class="inv-tbl-med"><div class="inv-tbl-ic">${m ? medFormSVG(m, m.category, { size: 'sm' }) : ''}</div><div class="cell-main">${esc(medName(b.medicineId))}</div></div></td>
          <td><select class="input input-sm" data-batch>${storeBatches(b.medicineId).map((x) => `<option value="${x.id}" ${x.id === b.id ? 'selected' : ''}>${esc(x.batchNo)} · exp ${fmtDate(x.expiryDate)}</option>`).join('')}</select></td>
          <td class="ta-right mono">${fmtNum(batchBalance(b.id, STORE_LOC()))}</td><td class="ta-right mono">${fmtNum(s.pharmacy)}</td>
          <td><input class="input input-sm ta-right mono" style="min-width:72px" type="number" min="1" step="1" data-qty value="${l.qty}"></td>
          <td><button type="button" class="btn btn-ghost btn-sm text-danger" data-rm>${icon('x')}</button></td></tr>`;
      }).join('')}</tbody></table></div>`
      : emptyState('package-open', 'No items on transfer sheet', 'Add from suggestions on the left or search above.');
    const units = lines.reduce((t, l) => t + (Number(l.qty) || 0), 0);
    const value = lines.reduce((t, l) => t + (Number(l.qty) || 0) * store.get('batches', l.batchId).ptr, 0);
    host.querySelector('[data-total]').innerHTML = lines.length ? `<strong>${lines.length}</strong> batch line(s) · <strong>${fmtNum(units)}</strong> units · value <strong>${fmtINR(value)}</strong> at PTR` : 'Select items to build a transfer note';
    refreshIcons(el);
  };
  const drawAll = () => { drawSug(); drawLines(); refreshIcons(host); };
  host.querySelector('[data-lines]').addEventListener('input', (e) => { const tr = e.target.closest('tr[data-i]'); if (tr && e.target.matches('[data-qty]')) { lines[+tr.dataset.i].qty = e.target.value; const units = lines.reduce((t, l) => t + (Number(l.qty) || 0), 0); host.querySelector('[data-total]').innerHTML = `<strong>${lines.length}</strong> batch line(s) · <strong>${fmtNum(units)}</strong> units`; } });
  host.querySelector('[data-lines]').addEventListener('change', (e) => { const tr = e.target.closest('tr[data-i]'); if (tr && e.target.matches('[data-batch]')) { lines[+tr.dataset.i].batchId = e.target.value; drawLines(); } });
  host.querySelector('[data-lines]').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-i]'); if (tr && e.target.closest('[data-rm]')) { lines.splice(+tr.dataset.i, 1); drawAll(); } });
  combo(host.querySelector('[data-add]'), { options: () => store.all('medicines').filter((m) => m.active && isSellable(m) && medicineStock(m.id).store > 0).map((m) => ({ value: m.id, label: m.brandName, sub: `Store ${medicineStock(m.id).store} · Shelf ${medicineStock(m.id).pharmacy}`, keywords: m.genericName + ' ' + m.barcode })), placeholder: 'Add item from store…', onChange: (v) => { addMed(v); drawAll(); } });
  host.querySelector('[data-go]').onclick = async () => {
    const items = lines.map((l) => ({ batchId: l.batchId, qty: Number(l.qty) || 0 }));
    if (!items.some((x) => x.qty > 0)) { toast('Enter the quantity to transfer.', 'error'); return; }
    const units = items.reduce((t, x) => t + x.qty, 0);
    if (!(await confirmDialog({ title: 'Transfer to Pharmacy?', iconName: 'arrow-right-left', confirmLabel: 'Transfer', message: `<strong>${fmtNum(units)}</strong> unit(s) across ${items.filter((x) => x.qty > 0).length} batch line(s) will move from the Central Store to the Pharmacy shelf.` }))) return;
    try { const t = transferStock({ items, remarks: host.querySelector('[data-remarks]').value, receivedBy: host.querySelector('[data-rcv]').value }, user); toast(`${t.id} completed. Pharmacy stock updated.`); showNote(t); done(); } catch (e) { toast(e.message, 'error'); }
  };
  drawAll();
}

// ================= Pharmacy requests =================
/** What the pharmacy asked the store for. The store gives all, less (with a note) or rejects with a reason;
 *  what is given is "on the way" until the pharmacy confirms it in My Stock. */
function requestsTab(host, user, redraw) {
  const run = canIssue(user);
  const waiting = pharmacyRequests();
  const earlier = stockRequests((r) => r.placeId === PHARMACY_ID() && r.status !== 'REQUESTED').slice(0, 10);
  host.innerHTML = `<div class="ls">
    ${waiting.length ? `<div class="ls-reqs">${waiting.map((r) => phCard(r, run)).join('')}</div>`
      : `<div class="ls-reqs"><div class="ls-allgood">${icon('badge-check')}<div class="grow"><b>No pharmacy requests waiting.</b><span>When the pharmacy asks the store for stock, it appears here with the batches to send already picked (earliest expiry first).</span></div></div></div>`}
    ${earlier.length ? `<h3 class="ls-subhead">Earlier requests</h3><div class="ls-reqs">${earlier.map((r) => `<article class="ls-req ls-req-${r.status.toLowerCase()}">
        <header><div><h3><a href="#/requests?open=${r.id}">${esc(r.id)}</a> ${r.urgent ? pillHTML('Urgent', 'danger', 'zap') : ''}</h3><small class="muted">from ${esc(userName(r.by))} · ${relTime(r.at)}${r.issue ? ` · given by ${esc(userName(r.issue.by))}` : ''}${r.receive ? ` · received by ${esc(userName(r.receive.by))}` : ''}</small></div>${statePillFor(r.status, REQ_STATUS[r.status]?.label)}</header>
        <div class="small">${r.lines.map((l) => `${esc(medName(l.medicineId))} <b>${l.givenQty != null ? `${fmtNum(l.givenQty)} of ` : ''}${fmtNum(l.qty)}</b>`).join(' · ')}</div>
        ${r.reject ? `<p class="ls-note">${icon('message-square')}<span><b>Store:</b> ${esc(r.reject.reason)}</span></p>` : ''}
      </article>`).join('')}</div>` : ''}</div>`;

  if (run) host.querySelectorAll('[data-ph-card]').forEach((card) => { // the pharmacy sees its request, without the store's controls
    const r = stockRequests().find((x) => x.id === card.dataset.phCard);
    const upd = () => r.lines.forEach((l) => {
      const n = Math.max(0, Math.floor(+card.querySelector(`[data-p="${l.medicineId}"]`).value || 0));
      const p = planFrom(l.medicineId, n);
      card.querySelector(`[data-plan="${l.medicineId}"]`).innerHTML = n === 0 ? '<span class="muted small">Not sending</span>'
        : p.short > 0 ? `<span class="text-danger small">${icon('alert-triangle')}Store has only ${fmtNum(n - p.short)} usable — send fewer</span>`
          : p.lines.map((x) => `<div class="small">${fmtNum(x.qty)} from batch <span class="mono">${esc(x.batchNo)}</span>${x.expiryDate ? ` · exp ${fmtDate(x.expiryDate)}` : ''}</div>`).join('');
      refreshIcons(card);
    });
    card.querySelectorAll('[data-p]').forEach((i) => { i.oninput = upd; });
    card.querySelectorAll('[data-pm]').forEach((b) => { b.onclick = () => { const i = card.querySelector(`[data-p="${b.dataset.k}"]`); i.value = Math.max(0, (+i.value || 0) + (+b.dataset.pm)); upd(); }; });
    upd();
    card.querySelector('[data-go]')?.addEventListener('click', () => {
      const give = Object.fromEntries(r.lines.map((l) => [l.medicineId, card.querySelector(`[data-p="${l.medicineId}"]`).value]));
      const less = r.lines.some((l) => Number(give[l.medicineId]) < l.qty); const note = card.querySelector('[data-note]').value;
      if (less && !note.trim()) { toast('You are giving less than asked — write a short note for the pharmacy.', 'warning'); card.querySelector('[data-note]').focus(); return; }
      try { issueRequest(r.id, { give, note }, user); toast(`${r.id} is on the way. The pharmacy confirms it in My Stock.`, 'success', 'Sent to pharmacy'); redraw(); } catch (e) { toast(e.message, 'error'); }
    });
    card.querySelector('[data-no]')?.addEventListener('click', async () => {
      const res = await confirmDialog({ title: `Cannot give ${r.id}?`, tone: 'danger', iconName: 'x-circle', reason: true, reasonLabel: 'Tell the pharmacy why', reasonPlaceholder: 'e.g. Out of stock — ordered from supplier', confirmLabel: 'Send to pharmacy' });
      if (!res) return; try { rejectRequest(r.id, res.reason, user); toast('The pharmacy has been told.'); redraw(); } catch (e) { toast(e.message, 'error'); }
    });
  });
}

function phCard(r, run) {
  return `<article class="ls-req ls-req-requested ls-issue ${r.urgent ? 'urgent' : ''}" data-ph-card="${r.id}">
    <header><div><h3>${esc(r.id)} ${r.urgent ? pillHTML('Urgent', 'danger', 'zap') : ''}</h3><small class="muted">from ${esc(userName(r.by))} (Pharmacy) · asked ${relTime(r.at)} · ${fmtDateTime(r.at)}</small></div>${statePillFor('REQUESTED')}</header>
    ${r.note ? `<p class="ls-note">${icon('message-square')}<span><b>Pharmacy:</b> ${esc(r.note)}</span></p>` : ''}
    <div class="ls-issue-lines">${r.lines.map((l) => {
      const m = store.get('medicines', l.medicineId); const s = medicineStock(l.medicineId); const can = s.store;
      return `<div class="ls-issue-line">
        <div class="st-ls-line-ic">${m ? medFormSVG(m, m.category, { size: 'sm', cold: classifyStorage(m.storage).key === 'cold' }) : ''}</div>
        <div class="ls-line-name"><b>${esc(medName(l.medicineId))}</b><small>shelf has ${fmtNum(s.pharmacy)}${m?.reorderLevel ? ` · min ${m.reorderLevel}` : ''}</small></div>
        <div class="ls-asked"><small>Pharmacy asked</small><b>${fmtNum(l.qty)}</b></div>
        <div class="ls-asked"><small>In store</small><b class="${can < l.qty ? 'text-danger' : ''}">${fmtNum(can)}</b></div>
        ${run ? `<div class="ls-step"><button class="icon-btn" data-pm="-1" data-k="${l.medicineId}" aria-label="Fewer">${icon('minus')}</button><input class="input" type="number" min="0" max="${l.qty}" value="${Math.min(l.qty, can)}" data-p="${l.medicineId}" aria-label="Quantity to give"><button class="icon-btn" data-pm="1" data-k="${l.medicineId}" aria-label="More">${icon('plus')}</button></div>` : '<div></div>'}
        <div class="ls-plan" data-plan="${l.medicineId}"></div></div>`;
    }).join('')}</div>
    ${run ? `<footer class="ls-compose-foot"><input class="input grow" data-note placeholder="Note for the pharmacy (needed if you give less than asked)"><button class="btn btn-ghost" data-no>${icon('x-circle')}Cannot give</button><button class="btn btn-primary btn-lg" data-go>${icon('send')}Send to pharmacy</button></footer>` : ''}
  </article>`;
}

function noteHTML(t) {
  const s = store.settings();
  return `<div class="transfer-note"><div class="row-between"><div><strong>${esc(s.hospitalName)}</strong><div class="muted small">Stock Transfer Note</div></div><div class="ta-right"><div class="mono strong">${t.id}</div><div class="muted small">${fmtDateTime(t.at)}</div></div></div>
    <div class="row mt-2" style="gap:24px"><span><span class="muted small">From</span><br><strong>Central Store</strong></span>${icon('arrow-right')}<span><span class="muted small">To</span><br><strong>Pharmacy</strong></span></div>
    <table class="table dense mt-2"><thead><tr><th>#</th><th>Item</th><th>Batch</th><th>Expiry</th><th class="ta-right">Qty</th></tr></thead><tbody>
    ${t.items.map((x, i) => { const b = store.get('batches', x.batchId); return `<tr><td>${i + 1}</td><td>${esc(medName(x.medicineId))}</td><td class="mono">${esc(b.batchNo)}</td><td>${fmtDate(b.expiryDate)}</td><td class="ta-right strong">${fmtNum(x.qty)}</td></tr>`; }).join('')}
    <tr class="recon-total"><td colspan="4">Total units</td><td class="ta-right">${fmtNum(t.totalQty)}</td></tr></tbody></table>
    <div class="row-between mt-3"><div><span class="muted small">Issued by (Store)</span><br><strong>${esc(userName(t.performedBy))}</strong></div><div><span class="muted small">Received by (Pharmacy)</span><br><strong>${t.receivedBy ? esc(userName(t.receivedBy)) : '________________'}</strong></div></div>
    ${t.remarks ? `<p class="muted small mt-2">Remarks: ${esc(t.remarks)}</p>` : ''}</div>`;
}
function showNote(t) {
  openModal({ title: `Transfer ${t.id}`, size: 'lg', body: noteHTML(t), footer: [{ label: 'Print', icon: 'printer', onClick: () => window.print() }, { label: 'Close', cls: 'btn-primary', onClick: (c) => c() }] });
}
function history(host, focus) {
  host.innerHTML = '<div data-t></div>';
  const t = dataTable({
    rows: store.all('transfers'), pageSize: 15, sort: { key: 'at', dir: 'desc' }, onRowClick: showNote, empty: emptyState('truck', 'No transfers yet'),
    columns: [
      { key: 'id', label: 'Transfer', render: (x) => `<span class="mono strong">${x.id}</span>` },
      { key: 'at', label: 'Date & Time', render: (x) => fmtDateTime(x.at) },
      { key: 'route', label: 'From → To', sortable: false, render: () => `Central Store ${icon('arrow-right', 'ic-inline')} Pharmacy` },
      { key: 'lines', label: 'Items', value: (x) => x.items.length, render: (x) => `<span class="small">${x.items.slice(0, 3).map((i) => esc(medName(i.medicineId))).join(', ')}${x.items.length > 3 ? ` +${x.items.length - 3} more` : ''}</span>` },
      { key: 'totalQty', label: 'Units', align: 'right', render: (x) => `<strong>${fmtNum(x.totalQty)}</strong>` },
      { key: 'value', label: 'Value (PTR)', align: 'right', render: (x) => fmtINR(x.value, true) },
      { key: 'by', label: 'Issued by', value: (x) => userName(x.performedBy), render: (x) => esc(userName(x.performedBy)) },
      { key: 'rcv', label: 'Received by', value: (x) => userName(x.receivedBy), render: (x) => (x.receivedBy ? esc(userName(x.receivedBy)) : '—') },
      { key: 'status', label: 'Status', render: () => statePillFor('COMPLETED', 'Completed') }
    ]
  });
  host.querySelector('[data-t]').appendChild(t.el);
  if (focus && store.get('transfers', focus)) showNote(store.get('transfers', focus));
}
