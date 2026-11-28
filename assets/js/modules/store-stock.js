// Store Stock — everything in the Central Store right now (medicines and lab supplies) on one screen,
// with a button on each row to send it on: medicines to the Pharmacy shelf, lab supplies to the Lab.
//   Medicines   → services.transferStock (Store −qty, Pharmacy +qty, one step, earliest expiry first)
//   Lab supplies → labstock.sendToLab (Store −qty now; the lab confirms on arrival, like an issued request)
import { store } from '../data-service.js';
import { currentUser, can } from '../auth.js';
import { STORE_LOC, PHARMACY, batchBalance, batchStatus, fefoBatches, medicineStock, stockStatus, daysUntil, expiryThreshold } from '../calculations.js';
import { transferStock } from '../services.js';
import * as LS from '../labstock.js';
import { kpi, badge, dataTable, exportTable, emptyState, openModal } from '../components.js';
import { toast } from '../notifications.js';
import { esc, icon, fmtNum, fmtINR, fmtDate, ymd, debounce, refreshIcons } from '../utils.js';
import { refillSuggestions } from './transfers.js';

const STATE = { OUT: 'OUT_OF_STOCK', LOW: 'LOW_STOCK', OK: 'IN_STOCK' };

/** One row per item: what is usable in the store, what is held back, and where it goes next. */
function medRows() {
  const ST = STORE_LOC();
  return store.all('medicines').filter((m) => m.active).map((m) => {
    const lots = store.all('batches').filter((b) => b.medicineId === m.id && !b.returned).map((b) => ({ b, qty: batchBalance(b.id, ST), st: batchStatus(b) })).filter((x) => x.qty > 0)
      .sort((a, z) => a.b.expiryDate.localeCompare(z.b.expiryDate));
    const usable = lots.filter((x) => ['ACTIVE', 'NEAR_EXPIRY'].includes(x.st));
    const s = medicineStock(m.id);
    return { key: 'M:' + m.id, type: 'MED', id: m.id, name: m.brandName, sub: `${m.genericName} · ${m.strength || ''} ${m.form || ''}`.trim(), group: m.category, unit: m.unit,
      qty: usable.reduce((t, x) => t + x.qty, 0), held: lots.filter((x) => !usable.includes(x)).reduce((t, x) => t + x.qty, 0),
      lots: lots.map((x) => ({ label: x.b.batchNo, exp: x.b.expiryDate, qty: x.qty, blocked: !usable.includes(x), why: x.st })),
      nextExp: usable[0]?.b.expiryDate || null, other: s.pharmacy, otherLabel: 'Pharmacy shelf', dest: 'Pharmacy',
      status: stockStatus(m), level: m.reorderLevel, value: usable.reduce((t, x) => t + x.qty * x.b.ptr, 0) };
  });
}
function labRows() {
  return LS.items().map((k) => {
    const all = LS.lotsAt(k.id, 'STORE'); const usable = LS.usableLots(k.id, 'STORE');
    const qty = usable.reduce((t, x) => t + x.qty, 0);
    return { key: 'L:' + k.id, type: 'LAB', id: k.id, name: k.name, sub: `${LS.KINDS[k.kind]?.one || 'Lab item'} · ${LS.packInfo(k)}`, group: LS.KINDS[k.kind]?.label || 'Lab supplies', unit: k.unit,
      qty, held: all.reduce((t, x) => t + x.qty, 0) - qty,
      lots: all.map((x) => ({ label: x.lot?.lot || 'No lot', exp: x.lot?.expiry || null, qty: x.qty, blocked: LS.isExpired(x.lot), why: 'EXPIRED' })),
      nextExp: usable.find((x) => x.lot?.expiry)?.lot.expiry || null, other: LS.labBalance(k.id), otherLabel: 'Lab shelf', dest: 'Lab',
      status: STATE[LS.storeState(k)], level: k.storeMin, value: null, kit: k };
  });
}
const qtyTxt = (r, n) => (r.type === 'LAB' ? LS.unitTxt(r.kit, n) : `${fmtNum(n)} ${esc(r.unit)}`);
const soon = (iso) => iso && daysUntil(iso.slice(0, 10)) <= expiryThreshold();
const expTxt = (iso) => { if (!iso) return '<span class="muted">—</span>'; const d = daysUntil(iso.slice(0, 10)); return `${fmtDate(iso)}<div class="cell-sub ${d <= 30 ? 'text-danger' : d <= expiryThreshold() ? 'text-warning' : ''}">${d < 0 ? 'expired' : `${d} d left`}</div>`; };
const canSend = (r) => (r.type === 'MED' ? can('store.transfer') && r.qty > 0 : LS.canRunStore(currentUser()) && r.qty >= (r.kit.packSize || 1));

export function render(view, params, query) {
  let kind = query.type || 'ALL';
  const rowsAll = () => [...medRows(), ...labRows()];
  const draw = () => {
    const rows = rowsAll();
    const inStore = rows.filter((r) => r.qty > 0 || r.held > 0);
    const meds = inStore.filter((r) => r.type === 'MED'); const labs = inStore.filter((r) => r.type === 'LAB');
    const value = meds.reduce((t, r) => t + r.value, 0);
    const expiring = inStore.filter((r) => soon(r.nextExp)).length;
    const held = inStore.filter((r) => r.held > 0).length;
    const toSend = refillSuggestions().length + LS.items().filter((k) => LS.suggestion(k) && LS.storeBalance(k.id) > 0).length;
    view.innerHTML = `<div class="page-head"><div><p class="muted">Everything in the <strong>Central Store</strong> as of now — medicines and lab supplies. Send stock on to the <strong>Pharmacy</strong> or the <strong>Lab</strong> from the same row.</p></div>
      <div class="page-actions"><button class="btn btn-secondary" data-export>${icon('download')}Export CSV</button>
        ${can('store.transfer') ? `<a class="btn btn-secondary" href="#/transfers">${icon('list-plus')}Bulk transfer</a>` : ''}
        ${can('grn.create') ? `<a class="btn btn-primary" href="#/grn/new">${icon('package-plus')}Receive Stock</a>` : ''}</div></div>
      <div class="kpis mb-2">
        ${kpi({ label: 'Medicines in store', value: fmtNum(meds.filter((r) => r.qty > 0).length), iconName: 'pill', tone: 'navy', sub: `${fmtNum(meds.reduce((t, r) => t + r.qty, 0))} units · ${fmtINR(value, true)} at purchase rate` })}
        ${kpi({ label: 'Lab supplies in store', value: fmtNum(labs.filter((r) => r.qty > 0).length), iconName: 'flask-conical', tone: 'teal', sub: 'reagents, cards, strips, tubes' })}
        ${kpi({ label: 'Waiting to be sent', value: fmtNum(toSend), iconName: 'send', tone: toSend ? 'warning' : 'success', sub: 'pharmacy or lab shelf is low' })}
        ${kpi({ label: 'Expiring in 90 days', value: fmtNum(expiring), iconName: 'calendar-clock', tone: expiring ? 'warning' : 'success', sub: 'send these out first' })}
        ${kpi({ label: 'Held back', value: fmtNum(held), iconName: 'shield-alert', tone: held ? 'danger' : 'success', sub: 'expired or quarantined — cannot be sent', href: '#/batches?status=EXPIRED' })}
      </div>
      <div class="chip-row">
        ${[['ALL', 'Everything', inStore.length], ['MED', 'Medicines', meds.length], ['LAB', 'Lab supplies', labs.length]].map(([id, l, n]) => `<button class="chip ${kind === id ? 'active' : ''}" data-kind="${id}">${l} <strong>${fmtNum(n)}</strong></button>`).join('')}
      </div>
      <section class="card"><div class="toolbar">
        <div class="search">${icon('search')}<input class="input" type="search" placeholder="Search medicine, lab item, generic or batch…" data-f="q"></div>
        <select class="input" data-f="show">
          <option value="">In the store now</option><option value="SEND">Pharmacy / lab needs it</option><option value="LOW">Store low — order from supplier</option>
          <option value="SOON">Expiring in 90 days</option><option value="HELD">Has held-back stock</option><option value="NONE">Not in the store</option><option value="ALL">All items</option></select>
        <button class="btn btn-ghost btn-sm" data-clear>${icon('x')}Clear</button>
      </div><div data-table></div></section>`;

    const needs = new Set([...refillSuggestions().map((x) => 'M:' + x.m.id), ...LS.items().filter((k) => LS.suggestion(k)).map((k) => 'L:' + k.id)]);
    const columns = [
      { key: 'name', label: 'Item', render: (r) => `<div class="cell-main">${esc(r.name)}</div><div class="cell-sub">${esc(r.sub)}</div>`, csv: (r) => r.name },
      { key: 'type', label: 'Type', value: (r) => r.group, render: (r) => `<span class="tag ${r.type === 'LAB' ? 'tag-info' : 'tag-neutral'}">${r.type === 'LAB' ? 'Lab' : 'Medicine'}</span><div class="cell-sub">${esc(r.group)}</div>`, csv: (r) => (r.type === 'LAB' ? 'Lab supply' : 'Medicine') },
      { key: 'qty', label: 'In store', align: 'right', value: (r) => r.qty, render: (r) => `<strong style="font-size:15px">${qtyTxt(r, r.qty)}</strong>${r.held ? `<div class="cell-sub text-danger">+${qtyTxt(r, r.held)} held</div>` : ''}`, csv: (r) => r.qty },
      { key: 'lots', label: 'Batches', align: 'right', value: (r) => r.lots.length, render: (r) => `${fmtNum(r.lots.length)}`, csv: (r) => r.lots.map((l) => `${l.label}:${l.qty}`).join(' ') },
      { key: 'nextExp', label: 'Next expiry', value: (r) => r.nextExp || '9999', render: (r) => expTxt(r.nextExp), csv: (r) => r.nextExp || '' },
      { key: 'other', label: 'At pharmacy / lab', align: 'right', value: (r) => r.other, render: (r) => `${qtyTxt(r, r.other)}<div class="cell-sub">${esc(r.otherLabel)}${needs.has(r.key) ? ' · <span class="text-warning">needs stock</span>' : ''}</div>`, csv: (r) => r.other },
      { key: 'status', label: 'Status', value: (r) => r.status, render: (r) => badge(r.status), csv: (r) => r.status },
      { key: '', label: '', sortable: false, csv: false, align: 'right', render: (r) => (canSend(r) ? `<button class="btn ${needs.has(r.key) ? 'btn-primary' : 'btn-secondary'} btn-sm" data-send="${r.key}">${icon(r.type === 'LAB' ? 'flask-conical' : 'store')}To ${r.dest}</button>` : '') }
    ];
    const table = dataTable({ columns, pageSize: 25, sort: { key: 'name', dir: 'asc' }, onRowClick: (r) => details(r, draw), rowClass: (r) => (r.qty <= 0 && !r.held ? 'row-muted' : '') });
    view.querySelector('[data-table]').appendChild(table.el);
    const f = (n) => view.querySelector(`[data-f="${n}"]`);
    if (query.show) f('show').value = query.show;
    const apply = () => {
      const q = f('q').value.trim().toLowerCase(); const show = f('show').value;
      table.setRows(rows.filter((r) => (kind === 'ALL' || r.type === kind)
        && (!q || [r.name, r.sub, r.group, ...r.lots.map((l) => l.label)].join(' ').toLowerCase().includes(q))
        && (show === 'ALL' ? true : show === 'NONE' ? r.qty <= 0 && !r.held : show === 'SEND' ? needs.has(r.key) && r.qty > 0 : show === 'LOW' ? r.status !== 'IN_STOCK'
          : show === 'SOON' ? soon(r.nextExp) : show === 'HELD' ? r.held > 0 : r.qty > 0 || r.held > 0)));
    };
    view.querySelector('[data-f="q"]').addEventListener('input', debounce(apply, 120));
    f('show').addEventListener('change', apply);
    view.querySelector('[data-clear]').onclick = () => { f('q').value = ''; f('show').value = ''; apply(); };
    view.querySelectorAll('[data-kind]').forEach((b) => { b.onclick = () => { kind = b.dataset.kind; view.querySelectorAll('[data-kind]').forEach((x) => x.classList.toggle('active', x === b)); apply(); }; });
    view.querySelector('[data-table]').addEventListener('click', (e) => { const b = e.target.closest('[data-send]'); if (b) { e.stopPropagation(); const r = rows.find((x) => x.key === b.dataset.send); send(r, draw); } });
    view.querySelector('[data-export]').onclick = () => { exportTable(`store-stock-${ymd()}.csv`, columns, table.getRows()); toast('Store stock exported.'); };
    apply();
    refreshIcons(view);
  };
  draw();
}

/** Batch / lot breakdown of one item in the store. */
function details(r, redraw) {
  openModal({ title: r.name, subtitle: `${r.type === 'LAB' ? 'Lab supply' : 'Medicine'} · ${esc(r.sub)}`, size: 'lg',
    body: `<div class="kpis mb-2">${kpi({ label: 'Usable in store', value: qtyTxt(r, r.qty), iconName: 'warehouse', tone: 'navy' })}${kpi({ label: r.otherLabel, value: qtyTxt(r, r.other), iconName: r.type === 'LAB' ? 'flask-conical' : 'store', tone: 'teal' })}${kpi({ label: r.type === 'LAB' ? 'Store minimum' : 'Reorder level', value: fmtNum(r.level), iconName: 'gauge', tone: 'info' })}</div>
      ${r.lots.length ? `<div class="table-scroll"><table class="table dense"><thead><tr><th>${r.type === 'LAB' ? 'Lot' : 'Batch'}</th><th>Expiry</th><th class="ta-right">In store</th><th>Can be sent?</th></tr></thead><tbody>
        ${r.lots.map((l) => `<tr><td class="mono strong">${esc(l.label)}</td><td>${expTxt(l.exp)}</td><td class="ta-right">${qtyTxt(r, l.qty)}</td><td>${l.blocked ? `<span class="tag tag-danger">No — ${esc(String(l.why).toLowerCase().replace('_', ' '))}</span>` : '<span class="tag tag-success">Yes</span>'}</td></tr>`).join('')}</tbody></table></div>
        <p class="muted small mt-1">Stock is always sent earliest expiry first.</p>` : emptyState('package-open', 'Nothing in the store', 'Receive stock from the supplier to fill it.')}`,
    footer: [{ label: 'Close', onClick: (c) => c() }, ...(canSend(r) ? [{ label: `Send to ${r.dest}`, cls: 'btn-primary', icon: 'send', onClick: (c) => { c(); send(r, redraw); } }] : [])] });
}

function send(r, redraw) { return r.type === 'LAB' ? sendLab(r, redraw) : sendPharmacy(r, redraw); }

/** Medicine → Pharmacy shelf. Quantity in units; the batches are picked earliest expiry first. */
function sendPharmacy(r, redraw) {
  const user = currentUser();
  const m = store.get('medicines', r.id);
  const sug = refillSuggestions().find((x) => x.m.id === r.id)?.qty || '';
  const staff = store.all('users').filter((u) => u.active && u.role === 'PHARMACY_STAFF');
  const plan = (q) => { let left = q; const out = []; for (const b of fefoBatches(r.id, STORE_LOC())) { if (left <= 0) break; const n = Math.min(left, batchBalance(b.id, STORE_LOC())); out.push({ b, qty: n }); left -= n; } return { out, short: left }; };
  openModal({ title: `Send ${r.name} to the Pharmacy`, subtitle: `Store ${qtyTxt(r, r.qty)} · Pharmacy shelf ${qtyTxt(r, r.other)} · reorder at ${m.reorderLevel}`,
    body: `<div class="form-grid"><div class="field col-4"><label>Quantity (${esc(m.unit)}) <span class="req">*</span></label><input class="input" type="number" min="1" step="1" data-q value="${sug}" autofocus>${sug ? `<div class="field-hint">Suggested: fill the shelf to about ${fmtNum(Math.max(m.reorderLevel * 2, 20))}</div>` : ''}</div>
      <div class="field col-4"><label>Received at pharmacy by</label><select class="input" data-rcv><option value="">Select pharmacy staff…</option>${staff.map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select></div>
      <div class="field col-4"><label>Remarks</label><input class="input" data-rm placeholder="e.g. Shelf refill"></div></div><div data-plan class="mt-2"></div>`,
    onOpen: (w) => {
      const show = () => { const q = Math.floor(Number(w.querySelector('[data-q]').value) || 0); const p = plan(q);
        w.querySelector('[data-plan]').innerHTML = q > 0 ? `<p class="muted small">Will send (earliest expiry first):</p><ul class="small" style="margin:4px 0 0 18px;line-height:1.7">${p.out.map((x) => `<li>Batch <strong class="mono">${esc(x.b.batchNo)}</strong> · exp ${fmtDate(x.b.expiryDate)} · <strong>${fmtNum(x.qty)}</strong></li>`).join('')}</ul>${p.short > 0 ? `<p class="text-danger small">Only ${fmtNum(q - p.short)} usable in the store.</p>` : ''}` : ''; };
      w.querySelector('[data-q]').addEventListener('input', show); show();
    },
    footer: [{ label: 'Cancel', onClick: (c) => c() }, { label: 'Send to Pharmacy', cls: 'btn-primary', icon: 'send', onClick: (c, w) => {
      const q = Number(w.querySelector('[data-q]').value);
      if (!Number.isInteger(q) || q <= 0) { toast('Enter a whole number above 0.', 'error'); return; }
      const p = plan(q); if (p.short > 0) { toast(`Only ${fmtNum(q - p.short)} usable in the store.`, 'error'); return; }
      try {
        const t = transferStock({ items: p.out.map((x) => ({ batchId: x.b.id, qty: x.qty })), remarks: w.querySelector('[data-rm]').value, receivedBy: w.querySelector('[data-rcv]').value }, user);
        c(); toast(`${t.id}: ${fmtNum(q)} ${m.unit} of ${r.name} sent to the pharmacy.`); redraw();
      } catch (e) { toast(e.message, 'error'); }
    } }] });
}

/** Lab supply → Lab. Quantity in packs; the lab confirms when it arrives. */
function sendLab(r, redraw) {
  const user = currentUser(); const k = r.kit;
  const packsHere = Math.floor(r.qty / (k.packSize || 1));
  const sug = LS.suggestion(k)?.packs ? Math.min(LS.suggestion(k).packs, packsHere) : '';
  openModal({ title: `Send ${k.name} to the Lab`, subtitle: `${LS.packInfo(k)} · Store ${LS.unitTxt(k, r.qty)} (${LS.packTxt(k, packsHere)}) · Lab ${LS.unitTxt(k, r.other)}`,
    body: `<div class="form-grid"><div class="field col-4"><label>${esc(k.packLabel)}s to send <span class="req">*</span></label><input class="input" type="number" min="1" step="1" max="${packsHere}" data-q value="${sug}" autofocus>${sug ? '<div class="field-hint">Suggested from the lab shelf level</div>' : ''}</div>
      <div class="field col-8"><label>Note for the lab</label><input class="input" data-note placeholder="e.g. Weekly top-up"></div></div>
      <div data-plan class="mt-2"></div><p class="muted small mt-1">The store stock goes down now. The lab stock goes up when the lab presses <strong>Receive</strong>.</p>`,
    onOpen: (w) => {
      const show = () => { const q = Math.floor(Number(w.querySelector('[data-q]').value) || 0); const p = q > 0 ? LS.planIssue(k.id, q) : null;
        w.querySelector('[data-plan]').innerHTML = p ? `<p class="muted small">Will send (earliest expiry first):</p><ul class="small" style="margin:4px 0 0 18px;line-height:1.7">${p.lines.map((x) => `<li>Lot <strong class="mono">${esc(LS.lot(x.lotId)?.lot || '—')}</strong> · exp ${fmtDate(LS.lot(x.lotId)?.expiry)} · <strong>${LS.unitTxt(k, x.qty)}</strong></li>`).join('')}</ul>${p.short > 0 ? `<p class="text-danger small">The store has only ${LS.packTxt(k, packsHere)} usable.</p>` : ''}` : ''; };
      w.querySelector('[data-q]').addEventListener('input', show); show();
    },
    footer: [{ label: 'Cancel', onClick: (c) => c() }, { label: 'Send to Lab', cls: 'btn-primary', icon: 'send', onClick: (c, w) => {
      try {
        const res = LS.sendToLab({ lines: [{ kitId: k.id, packs: Number(w.querySelector('[data-q]').value) }], note: w.querySelector('[data-note]').value }, user);
        c(); toast(`${res.id}: ${k.name} sent to the lab. The lab will confirm on arrival.`); redraw();
      } catch (e) { toast(e.message, 'error'); }
    } }] });
}
