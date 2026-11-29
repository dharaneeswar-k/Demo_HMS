// Daily Stock Count — count what is physically on the shelf and compare it with the system.
import { store } from '../data-service.js';
import { isSellable } from '../stock-items.js';
import { currentUser, can } from '../auth.js';
import { medName, userName } from '../calculations.js';
import { businessDate } from '../pharmacy-calc.js';
import { countRow, suggestedMedicines, countForDate, submitStockCount, reviewStockCount } from '../stock-count.js';
import { emptyState, openModal, confirmDialog, combo, dataTable } from '../components.js';
import { toast } from '../notifications.js';
import { esc, icon, fmtINR, fmtNum, fmtDate, fmtDateTime, refreshIcons } from '../utils.js';
import { medFormSVG, pillHTML, classifyStorage } from '../store-svg.js';

const diffCell = (d) => (d === 0 ? pillHTML('Matches', 'ok', 'check-circle-2') : d < 0 ? pillHTML(`${-d} missing`, 'danger', 'alert-triangle') : pillHTML(`${d} extra`, 'warn', 'plus-circle'));
const itemThumb = (mid) => { const m = store.get('medicines', mid); return m ? medFormSVG(m, m.category, { size: 'sm', cold: classifyStorage(m.storage).key === 'cold' }) : ''; };

export function render(view, params, query) {
  const user = currentUser();
  let tab = query.focus ? 'history' : 'today';
  view.innerHTML = `
    <div class="page-head inv-top-bar">
      <div>
        <p class="muted" style="margin:0">Count physical shelf balances at end of day. <strong>Start of day − billed + received</strong> shows what should remain on shelf.</p>
      </div>
    </div>
    <section class="inv-workbench card">
      <div class="inv-seg-header">
        <div class="inv-seg-tabs" data-tabs role="tablist"></div>
      </div>
      <div data-body></div>
    </section>`;
  const body = view.querySelector('[data-body]');
  const draw = () => {
    const pending = store.all('stockCounts').filter((c) => c.status === 'SUBMITTED').length;
    const tDefs = [
      ['today', "Today's count", null],
      ['history', 'History', pending ? `${pending} to review` : null]
    ];
    view.querySelector('[data-tabs]').innerHTML = tDefs.map(([id, lbl, cnt]) =>
      `<button type="button" class="inv-seg-tab ${tab === id ? 'active' : ''}" data-tab="${id}">${lbl}${cnt ? ` <span class="inv-cnt warn">${cnt}</span>` : ''}</button>`
    ).join('');
    view.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { tab = b.dataset.tab; draw(); }; });
    tab === 'today' ? today(body, user, draw) : history(body, user, query.focus);
    refreshIcons(view);
  };
  draw();
}

function today(host, user, redraw) {
  const date = businessDate();
  const done = countForDate(date);
  if (done) { host.innerHTML = `<div class="card-body">${resultView(done, user)}</div>`; wireResult(host, done, user, redraw); return; }
  if (!can('stockcount.do', user)) { host.innerHTML = emptyState('clipboard-check', 'Not counted yet today', 'Pharmacy staff submit the daily count at the end of the day.'); return; }
  let meds = suggestedMedicines(10);
  const counted = {};
  host.innerHTML = `<div class="card-body">
    <div class="row-between mb-2" style="gap:12px;flex-wrap:wrap">
      <div><h3 style="margin:0;font-size:15px">Count for ${fmtDate(date)}</h3><p class="muted small" style="margin:2px 0 0">Pre-populated with fast-moving items. Add any additional shelf item to verify.</p></div>
      <div data-add style="width:300px;max-width:100%"></div>
    </div>
    <div class="table-scroll"><table class="table sc-table"><thead><tr><th>Item</th><th class="ta-right">Start of day</th><th class="ta-right">Received today</th><th class="ta-right">Billed today</th><th class="ta-right">Other</th><th class="ta-right">Expected</th><th style="width:140px">Counted</th><th>Result</th><th></th></tr></thead><tbody data-rows></tbody></table></div>
    <div class="ph-pvs-grid mt-2" style="padding:0" data-sum></div>
    <div class="field mt-2"><label>Remarks <span class="muted small">(required if anything does not match)</span></label><textarea class="input" rows="2" data-remarks placeholder="e.g. Counted twice with the manager present"></textarea></div>
    <div class="row mt-2" style="justify-content:flex-end"><button type="button" class="btn btn-primary btn-lg" data-submit>${icon('send')}Submit count for review</button></div>
  </div>`;

  const rowsEl = host.querySelector('[data-rows]');
  const drawRows = () => {
    rowsEl.innerHTML = meds.map((id) => {
      const r = countRow(id, date); const m = store.get('medicines', id); const c = counted[id];
      return `<tr data-id="${id}">
        <td><div class="inv-tbl-med"><div class="inv-tbl-ic">${itemThumb(id)}</div><div><div class="cell-main">${esc(m.brandName)}</div><div class="cell-sub">${esc(m.strength)} · ${esc(m.unit)}</div></div></div></td>
        <td class="ta-right mono">${fmtNum(r.opening)}</td><td class="ta-right mono">${r.received ? '+' + fmtNum(r.received) : '—'}</td><td class="ta-right mono">${r.billed ? '−' + fmtNum(r.billed) : '—'}</td>
        <td class="ta-right mono">${r.otherNet ? (r.otherNet > 0 ? '+' : '') + fmtNum(r.otherNet) : '—'}</td><td class="ta-right strong mono">${fmtNum(r.expected)}</td>
        <td><input class="input ta-right mono" type="number" min="0" step="1" data-c value="${c ?? ''}" placeholder="Count"></td>
        <td data-res>${c === undefined || c === '' ? '<span class="muted small">—</span>' : diffCell(Number(c) - r.expected)}</td>
        <td><button type="button" class="btn btn-ghost btn-sm text-danger" data-rm title="Remove">${icon('x')}</button></td>
      </tr>`;
    }).join('');
    refreshIcons(rowsEl); sum();
  };
  const sum = () => {
    let entered = 0; let short = 0; let extra = 0; let value = 0;
    meds.forEach((id) => { const c = counted[id]; if (c === undefined || c === '') return; entered++; const r = countRow(id, date); const d = Number(c) - r.expected; if (d < 0) short += -d; if (d > 0) extra += d; value += d * r.avgPtr; });
    host.querySelector('[data-sum]').innerHTML = `
      <div class="ph-pvs-tile"><span>Counted</span><strong>${entered} / ${meds.length}</strong></div>
      <div class="ph-pvs-tile"><span>Missing units</span><strong class="${short ? 'text-danger' : ''}">${short}</strong></div>
      <div class="ph-pvs-tile"><span>Extra units</span><strong>${extra}</strong></div>
      <div class="ph-pvs-tile"><span>Value variance</span><strong class="${value < 0 ? 'text-danger' : ''}">${fmtINR(value)}</strong></div>`;
  };
  rowsEl.addEventListener('input', (e) => { const tr = e.target.closest('tr[data-id]'); if (!tr || !e.target.matches('[data-c]')) return; counted[tr.dataset.id] = e.target.value; const r = countRow(tr.dataset.id, date); tr.querySelector('[data-res]').innerHTML = e.target.value === '' ? '<span class="muted small">—</span>' : diffCell(Number(e.target.value) - r.expected); refreshIcons(tr); sum(); });
  rowsEl.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-id]'); if (tr && e.target.closest('[data-rm]')) { meds = meds.filter((x) => x !== tr.dataset.id); delete counted[tr.dataset.id]; drawRows(); } });
  combo(host.querySelector('[data-add]'), { options: () => store.all('medicines').filter((m) => m.active && isSellable(m) && !meds.includes(m.id)).map((m) => ({ value: m.id, label: m.brandName, sub: `${m.genericName} · ${m.code}`, keywords: m.barcode })), placeholder: 'Add an item to count…', onChange: (v) => { meds.push(v); drawRows(); } });
  host.querySelector('[data-submit]').onclick = async () => {
    const missing = meds.filter((id) => counted[id] === undefined || counted[id] === '');
    if (missing.length) { toast(`Enter the count for ${missing.length} item(s) — e.g. ${medName(missing[0])}.`, 'error'); return; }
    const short = meds.filter((id) => Number(counted[id]) < countRow(id, date).expected).length;
    if (!(await confirmDialog({ title: 'Submit today’s stock count?', iconName: 'clipboard-check', confirmLabel: 'Submit count', message: short ? `<strong>${short} item(s) are short</strong>. The Admin and the Owner will be alerted immediately.` : 'All counted items match the system. The Admin and the Owner will be informed.' }))) return;
    try { submitStockCount({ items: meds.map((id) => ({ medicineId: id, counted: counted[id] })), remarks: host.querySelector('[data-remarks]').value }, user); toast(short ? 'Count submitted. Shortage reported to the Admin / Owner.' : 'Count submitted. Everything matched.', short ? 'warning' : 'success'); redraw(); } catch (e) { toast(e.message, 'error'); }
  };
  drawRows();
}

function resultView(c, user) {
  const t = c.totals;
  return `<div class="sc-banner ${t.shortItems ? 'bad' : 'good'}">${icon(t.shortItems ? 'alert-octagon' : 'check-circle-2')}<div><strong>${t.shortItems ? `${t.shortUnits} unit(s) missing across ${t.shortItems} item(s)` : 'Shelf stock matches the system'}</strong>
      <span>Counted by ${esc(userName(c.countedBy))} on ${fmtDateTime(c.countedAt)} · ${t.medicines} items · ${c.status === 'REVIEWED' ? pillHTML('Reviewed', 'ok', 'check-circle-2') : pillHTML('Waiting for review', 'warn', 'hourglass')}</span></div></div>
    <div class="table-scroll mt-2"><table class="table dense"><thead><tr><th>Item</th><th class="ta-right">Start of day</th><th class="ta-right">Received</th><th class="ta-right">Billed</th><th class="ta-right">Expected</th><th class="ta-right">Counted</th><th>Result</th><th class="ta-right">Value</th>${can('adjustment.request', user) ? '<th></th>' : ''}</tr></thead><tbody>
    ${c.items.map((x) => `<tr class="${x.difference < 0 ? 'row-danger' : ''}"><td><div class="inv-tbl-med"><div class="inv-tbl-ic">${itemThumb(x.medicineId)}</div><span class="cell-main">${esc(medName(x.medicineId))}</span></div></td><td class="ta-right mono">${fmtNum(x.opening)}</td><td class="ta-right mono">${x.received || '—'}</td><td class="ta-right mono">${x.billed || '—'}</td><td class="ta-right strong mono">${fmtNum(x.expected)}</td><td class="ta-right strong mono">${fmtNum(x.counted)}</td><td>${diffCell(x.difference)}</td><td class="ta-right mono ${x.valueDifference < 0 ? 'text-danger' : ''}">${x.valueDifference ? fmtINR(x.valueDifference) : '—'}</td>
      ${can('adjustment.request', user) ? `<td>${x.difference ? `<a class="btn btn-secondary btn-sm" href="#/adjustments?new=1&med=${x.medicineId}">Correct stock</a>` : ''}</td>` : ''}</tr>`).join('')}</tbody></table></div>
    ${c.remarks ? `<p class="mt-2"><strong>Remarks:</strong> ${esc(c.remarks)}</p>` : ''}
    ${c.reviewNote ? `<div class="alert alert-teal mt-2">${icon('shield-check')}<div><strong>Admin / Owner review</strong> by ${esc(userName(c.reviewedBy))}, ${fmtDateTime(c.reviewedAt)}: ${esc(c.reviewNote)}</div></div>` : ''}
    ${c.status === 'SUBMITTED' && can('stockcount.review', user) ? `<div class="row mt-2" style="justify-content:flex-end"><button type="button" class="btn btn-primary" data-review>${icon('shield-check')}Mark as reviewed</button></div>` : ''}`;
}
function wireResult(host, c, user, done) {
  host.querySelector('[data-review]')?.addEventListener('click', async () => {
    const r = await confirmDialog({ title: 'Mark count as reviewed', reason: true, reasonLabel: 'Review note', reasonPlaceholder: 'e.g. Recounted with manager; shortage written off and staff counselled', confirmLabel: 'Save review', iconName: 'shield-check' });
    if (!r) return; try { reviewStockCount(c.id, r.reason, user); toast('Stock count reviewed.'); done(); } catch (e) { toast(e.message, 'error'); }
  });
}

function history(host, user, focus) {
  host.innerHTML = '<div data-t></div>';
  const show = (c) => { const m = openModal({ title: `Stock count — ${fmtDate(c.businessDate)}`, subtitle: c.id, size: 'xl', body: resultView(c, user), footer: [{ label: 'Close', cls: 'btn-primary', onClick: (x) => x() }] }); wireResult(m.el, c, user, () => { m.close(); history(host, user); }); };
  const t = dataTable({
    rows: store.all('stockCounts'), pageSize: 15, sort: { key: 'businessDate', dir: 'desc' }, onRowClick: show,
    rowClass: (c) => (c.totals.shortItems ? 'row-danger' : ''), empty: emptyState('clipboard-check', 'No stock counts yet'),
    columns: [
      { key: 'businessDate', label: 'Date', render: (c) => `<strong>${fmtDate(c.businessDate)}</strong>` },
      { key: 'countedBy', label: 'Counted by', value: (c) => userName(c.countedBy), render: (c) => esc(userName(c.countedBy)) },
      { key: 'meds', label: 'Items', align: 'right', value: (c) => c.totals.medicines, render: (c) => c.totals.medicines },
      { key: 'matched', label: 'Matched', align: 'right', value: (c) => c.totals.matched, render: (c) => c.totals.matched },
      { key: 'short', label: 'Missing units', align: 'right', value: (c) => c.totals.shortUnits, render: (c) => (c.totals.shortUnits ? `<strong class="text-danger">${c.totals.shortUnits}</strong>` : '0') },
      { key: 'value', label: 'Value variance', align: 'right', value: (c) => c.totals.valueDifference, render: (c) => (c.totals.valueDifference ? `<span class="text-danger">${fmtINR(c.totals.valueDifference)}</span>` : '—') },
      { key: 'status', label: 'Status', render: (c) => (c.status === 'REVIEWED' ? pillHTML(c.totals.shortItems ? 'Reviewed' : 'Matched', 'ok', 'check-circle-2') : pillHTML('Waiting for review', 'warn', 'hourglass')) }
    ]
  });
  host.querySelector('[data-t]').appendChild(t.el);
  if (focus && store.get('stockCounts', focus)) show(store.get('stockCounts', focus));
}
