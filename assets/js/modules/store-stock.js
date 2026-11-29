// Store Stock — everything in the Central Store, in 4 sections: Medicines · Consumables · Lab items · General items.
// Dispatch:
//   Medicines / consumables → Pharmacy: services.transferStock (Store −qty, Pharmacy +qty, one step FEFO)
//   Any item → a ward / department: stock-requests.issueDirect (or the place asks via Stock Requests)
//   Lab items → Lab: labstock.sendToLab (Store −qty now; lab confirms arrival on Receive)
import { store } from '../data-service.js';
import { currentUser, can } from '../auth.js';
import { STORE_LOC, batchBalance, batchStatus, fefoBatches, medicineStock, stockStatus, daysUntil, expiryThreshold, byExpiry } from '../calculations.js';
import { ITEM_TYPES, itemTypeOf, isSellable } from '../stock-items.js';
import * as R from '../stock-requests.js';
import { issueDirectDialog } from './requests.js';
import { transferStock } from '../services.js';
import * as LS from '../labstock.js';
import { badge, dataTable, exportTable, emptyState, openModal } from '../components.js';
import { toast } from '../notifications.js';
import { esc, icon, fmtNum, fmtINR, fmtCompactINR, fmtDate, ymd, debounce, refreshIcons } from '../utils.js';
import { refillSuggestions } from './transfers.js';
import { medFormSVG, labKindSVG, zoneSVG, classifyStorage, storageMiniSVG } from '../store-svg.js';

const STATE = { OUT: 'OUT_OF_STOCK', LOW: 'LOW_STOCK', OK: 'IN_STOCK' };
const MED_FORMS_ORDER = ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Drops', 'Cream', 'IV Fluid', 'Consumable', 'General'];
/** Row type → item type. */
const ROW_TYPE = { MEDICINE: 'MED', CONSUMABLE: 'CONS', GENERAL: 'GEN' };
const LAB_KINDS_ORDER = ['REAGENT', 'CARTRIDGE', 'RAPID', 'STRIP', 'CONTROL', 'CONSUMABLE'];
/** Section labels, used by the table, cards and dialogs. */
const SEC = { MED: { label: 'Medicine', k: 'medicine', icon: 'pill' }, CONS: { label: 'Consumable', k: 'consumable', icon: 'syringe' }, LAB: { label: 'Lab item', k: 'lab', icon: 'flask-conical' }, GEN: { label: 'General item', k: 'general', icon: 'package' } };

const safeMedPacks = (m, qty) => {
  const conv = Number(m.conversion) || 0;
  if (conv <= 1 || !qty) return '';
  const unit = String(m.purchaseUnit || 'Box').split('(')[0].trim();
  const packs = qty / conv;
  return `≈ ${fmtNum(packs >= 10 ? Math.round(packs) : Math.round(packs * 10) / 10)} ${unit}${packs === 1 ? '' : unit.endsWith('x') ? 'es' : 's'}`;
};

function classifyLabStorage(storage) {
  if (storage === 'COLD') return { key: 'cold', label: LS.STORAGE.COLD, short: '2–8°C' };
  if (storage === 'FROZEN') return { key: 'frozen', label: LS.STORAGE.FROZEN, short: '−20°C' };
  return { key: 'ambient', label: LS.STORAGE.ROOM, short: 'Room' };
}

/** One enriched row per active medicine held or tracked in Central Store. */
function medRows() {
  const ST = STORE_LOC();
  return store.all('medicines').filter((m) => m.active).map((m) => {
    const lots = store.all('batches')
      .filter((b) => b.medicineId === m.id && !b.returned)
      .map((b) => ({ b, qty: batchBalance(b.id, ST), st: batchStatus(b) }))
      .filter((x) => x.qty > 0)
      .sort((a, z) => byExpiry(a.b, z.b));
    const usable = lots.filter((x) => ['ACTIVE', 'NEAR_EXPIRY'].includes(x.st));
    const s = medicineStock(m.id);
    const qty = usable.reduce((t, x) => t + x.qty, 0);
    const held = lots.filter((x) => !usable.includes(x)).reduce((t, x) => t + x.qty, 0);
    const storageMeta = classifyStorage(m.storage);
    const t = itemTypeOf(m); const sell = isSellable(m);
    return {
      key: 'M:' + m.id,
      type: ROW_TYPE[t] || 'MED',
      id: m.id,
      name: m.brandName,
      sub: `${m.genericName}${m.packSize ? ` · ${m.packSize}` : ''}`,
      subType: m.form || 'Tablet',
      subTypeLabel: m.form || 'Tablet',
      group: m.category,
      unit: m.dispensingUnit || m.unit,
      qty,
      packsText: safeMedPacks(m, qty),
      held,
      lots: lots.map((x) => ({ label: x.b.batchNo, exp: x.b.expiryDate, qty: x.qty, blocked: !usable.includes(x), why: x.st, ptr: x.b.ptr })),
      nextExp: usable[0]?.b.expiryDate || null,
      other: t === 'MEDICINE' ? s.pharmacy : s.places + (sell ? s.pharmacy : 0),
      otherLabel: t === 'MEDICINE' ? 'Pharmacy Shelf' : 'Out in wards & depts',
      dest: t === 'MEDICINE' ? 'Pharmacy' : 'a place',
      status: stockStatus(m),
      level: m.reorderLevel,
      value: usable.reduce((t, x) => t + x.qty * x.b.ptr, 0),
      storageMeta,
      med: m
    };
  });
}

/** One enriched row per active lab supply item held or tracked in Central Store. */
function labRows() {
  return LS.items().map((k) => {
    const all = LS.lotsAt(k.id, 'STORE');
    const usable = LS.usableLots(k.id, 'STORE');
    const qty = usable.reduce((t, x) => t + x.qty, 0);
    const held = all.reduce((t, x) => t + x.qty, 0) - qty;
    const packs = LS.packsOf(k, qty);
    const storageMeta = classifyLabStorage(k.storage);
    return {
      key: 'L:' + k.id,
      type: 'LAB',
      id: k.id,
      name: k.name,
      sub: `${LS.KINDS[k.kind]?.one || 'Lab item'} · ${LS.packInfo(k)}`,
      subType: `LAB:${k.kind}`,
      subTypeLabel: LS.KINDS[k.kind]?.one || 'Lab item',
      group: LS.KINDS[k.kind]?.label || 'Lab supplies',
      unit: k.unit,
      qty,
      packsText: k.packSize > 1 && qty > 0 ? `≈ ${fmtNum(packs)} ${k.packLabel}${packs === 1 ? '' : 's'}` : '',
      held,
      lots: all.map((x) => ({ label: x.lot?.lot || 'No lot', exp: x.lot?.expiry || null, qty: x.qty, blocked: LS.isExpired(x.lot), why: 'EXPIRED' })),
      nextExp: usable.find((x) => x.lot?.expiry)?.lot.expiry || null,
      other: LS.labBalance(k.id),
      otherLabel: 'Lab Bench Shelf',
      dest: 'Lab',
      status: STATE[LS.storeState(k)],
      level: k.storeMin,
      value: k.unitCost ? qty * k.unitCost : null,
      storageMeta,
      kit: k
    };
  });
}

const qtyTxt = (r, n) => (r.type === 'LAB' ? LS.unitTxt(r.kit, n) : `${fmtNum(n)} ${esc(r.unit)}`);
const soon = (iso) => iso && daysUntil(iso.slice(0, 10)) <= expiryThreshold();
const expTxt = (iso) => {
  if (!iso) return '<span class="muted">—</span>';
  const d = daysUntil(iso.slice(0, 10));
  return `${fmtDate(iso)}<div class="cell-sub ${d <= 30 ? 'text-danger' : d <= expiryThreshold() ? 'text-warning' : ''}">${d < 0 ? 'expired' : `${d} d left`}</div>`;
};
const canSend = (r) => (r.type === 'LAB' ? LS.canRunStore(currentUser()) && r.qty >= (r.kit.packSize || 1) : can('store.transfer') && r.qty > 0);

function renderItemSVG(r, size = 'md') {
  const isCold = r.storageMeta?.key === 'cold';
  const isFrozen = r.storageMeta?.key === 'frozen';
  if (r.type === 'LAB') return labKindSVG(r.kit.kind, { size, cold: isCold, frozen: isFrozen, name: r.name });
  return medFormSVG(r.med || r.med?.form, r.group, { size, cold: isCold, name: r.name, genericName: r.med?.genericName, itemType: r.med?.itemType });
}

export function render(view, params, query) {
  let zone = query.type || 'ALL';
  if (query.show === 'SEND') zone = 'SEND';
  else if (query.show === 'SOON' || query.show === 'HELD') zone = 'VAULT';
  else if (query.show === 'LOW' || query.show === 'NONE') zone = 'SHORT';

  let subFilter = '';
  let storageFilter = '';
  let groupFilter = '';
  let searchQ = '';
  let displayMode = 'cards'; // 'cards' | 'table'

  const draw = () => {
    const allRows = [...medRows(), ...labRows()];
    const needs = new Set([
      ...refillSuggestions().map((x) => 'M:' + x.m.id),
      ...LS.items().filter((k) => LS.suggestion(k)).map((k) => 'L:' + k.id)
    ]);

    const inStoreAll = allRows.filter((r) => r.qty > 0 || r.held > 0);
    const meds = inStoreAll.filter((r) => r.type === 'MED');
    const labs = inStoreAll.filter((r) => r.type === 'LAB');
    const cons = inStoreAll.filter((r) => r.type === 'CONS');
    const gens = inStoreAll.filter((r) => r.type === 'GEN');
    const sec = (list) => ({ n: list.filter((r) => r.qty > 0).length, units: list.reduce((t, r) => t + r.qty, 0), val: list.reduce((t, r) => t + (r.value || 0), 0) });
    const S4 = { MED: sec(meds), CONS: sec(cons), LAB: sec(labs), GEN: sec(gens) };
    const inbox = R.canIssue(currentUser()) ? R.storeInbox() : [];
    const dispatchReady = inStoreAll.filter((r) => needs.has(r.key) && r.qty > 0);
    const shortRows = allRows.filter((r) => r.status !== 'IN_STOCK' || (r.qty <= 0 && !r.held));
    const vaultRows = inStoreAll.filter((r) => r.held > 0 || soon(r.nextExp));

    const medVal = meds.reduce((t, r) => t + (r.value || 0), 0);
    const labVal = labs.reduce((t, r) => t + (r.value || 0), 0);
    const medTotalUnits = meds.reduce((t, r) => t + r.qty, 0);
    const labTotalUnits = labs.reduce((t, r) => t + r.qty, 0);
    const medSkus = meds.filter((r) => r.qty > 0).length;
    const labSkus = labs.filter((r) => r.qty > 0).length;
    const allSkus = inStoreAll.filter((r) => r.qty > 0).length;
    const allVal = inStoreAll.reduce((t, r) => t + (r.value || 0), 0);
    const coldCount = inStoreAll.filter((r) => r.storageMeta.key === 'cold' || r.storageMeta.key === 'frozen').length;

    // Select zone rows first (keeps segregation authentic!)
    const zoneRows =
      zone === 'MED' ? meds
      : zone === 'LAB' ? labs
      : zone === 'CONS' ? cons
      : zone === 'GEN' ? gens
      : zone === 'SEND' ? dispatchReady
      : zone === 'SHORT' ? shortRows
      : zone === 'VAULT' ? vaultRows
      : inStoreAll;

    // Build dynamic SVG pill counts from current zone
    const subCounts = {};
    for (const r of zoneRows) subCounts[r.subType] = (subCounts[r.subType] || 0) + 1;
    const medFormPills = MED_FORMS_ORDER.filter((f) => subCounts[f]);
    const labKindPills = LAB_KINDS_ORDER.map((k) => `LAB:${k}`).filter((k) => subCounts[k]);
    const availableSubPills = [...medFormPills, ...labKindPills];
    if (subFilter && !subCounts[subFilter]) subFilter = '';

    const groups = [...new Set(zoneRows.map((r) => r.group))].sort();
    if (groupFilter && !groups.includes(groupFilter)) groupFilter = '';

    const filtered = zoneRows.filter((r) => {
      if (subFilter && r.subType !== subFilter) return false;
      if (storageFilter && r.storageMeta.key !== storageFilter) return false;
      if (groupFilter && r.group !== groupFilter) return false;
      if (searchQ) {
        const needle = searchQ.toLowerCase();
        const hay = `${r.name} ${r.sub} ${r.group} ${r.lots.map((l) => l.label).join(' ')}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    // Intuitively sort filtered items: dispatch-needed first, then soonest expiry, then name
    filtered.sort((a, b) =>
      (needs.has(b.key) ? 1 : 0) - (needs.has(a.key) ? 1 : 0) ||
      (a.qty <= 0 ? 1 : 0) - (b.qty <= 0 ? 1 : 0) ||
      a.name.localeCompare(b.name)
    );

    const pillButtonHTML = (key) => {
      const active = subFilter === key ? 'active' : '';
      if (key.startsWith('LAB:')) {
        const kind = key.slice(4);
        const label = LS.KINDS[kind]?.one || kind;
        return `<button type="button" class="inv-form-pill ${active}" data-sub="${esc(key)}">
          ${labKindSVG(kind, { size: 'xs' })}
          <span>${esc(label)}</span>
          <span class="inv-fp-n">${subCounts[key]}</span>
        </button>`;
      }
      return `<button type="button" class="inv-form-pill ${active}" data-sub="${esc(key)}">
        ${medFormSVG(key, '', { size: 'xs' })}
        <span>${esc(key)}</span>
        <span class="inv-fp-n">${subCounts[key]}</span>
      </button>`;
    };

    view.innerHTML = `
      <div class="page-head inv-top-bar">
        <div>
          <p class="muted" style="margin:0">Everything in the <strong>Central Store</strong>, in four sections. Send medicines to the pharmacy, lab items to the lab, and anything to a ward or department — always earliest expiry first.</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary" data-export>${icon('download')}Export CSV</button>
          ${can('store.transfer') ? `<a class="btn btn-secondary" href="#/transfers">${icon('list-plus')}Bulk Transfer</a><a class="btn btn-secondary" href="#/store-log">${icon('history')}Store Log</a>` : ''}
          ${R.canIssue(currentUser()) ? `<a class="btn btn-secondary" href="#/requests">${icon('inbox')}Requests${inbox.length ? ` <span class="inv-cnt warn">${inbox.length}</span>` : ''}</a><button class="btn btn-secondary" data-direct>${icon('hand')}Issue to a place</button>` : ''}
          ${can('grn.create') ? `<a class="btn btn-primary" href="#/grn/new">${icon('package-plus')}Receive Stock</a>` : ''}
        </div>
      </div>

      <section class="inv-zones" aria-label="Central store — four sections">
        ${[['MED', 'meds', 'tone-navy', 'Medicines', 'For the pharmacy'], ['CONS', 'consumables', 'tone-teal', 'Consumables', 'Syringes, cannulas, gloves'], ['LAB', 'lab', 'tone-ok', 'Lab items', 'Reagents, kits, tubes'], ['GEN', 'general', 'tone-neutral', 'General items', 'Cleaning, stationery, linen']].map(([z, svg, tone, label, sub]) => `
        <button type="button" class="inv-zone-card ${zone === z ? 'active' : ''}" data-zone="${z}">
          <div class="inv-zone-ic ${tone}">${zoneSVG(svg)}</div>
          <div class="inv-zone-body">
            <span class="inv-zone-lbl">${label}</span>
            <strong class="inv-zone-val">${fmtNum(S4[z].n)} <small>items</small></strong>
            <span class="inv-zone-sub">${S4[z].val ? fmtCompactINR(S4[z].val) : sub}${z === 'LAB' ? '' : ` · ${fmtNum(S4[z].units)} units`}</span>
          </div>
        </button>`).join('')}
      </section>

      ${dispatchReady.length && zone !== 'SEND' ? `
        <div class="inv-prompt is-warn">
          <div class="inv-prompt-txt">${icon('send')}<div><strong>${fmtNum(dispatchReady.length)} ${dispatchReady.length === 1 ? 'item is' : 'items are'} waiting to be dispatched</strong> — Pharmacy or Lab shelves are below reorder level while usable reserve is sitting in Central Store.</div></div>
          <button type="button" class="btn btn-secondary btn-sm" data-zone="SEND">Open Dispatch Queue (${dispatchReady.length})</button>
        </div>` : ''}

      <section class="inv-workbench card">
        <div class="inv-seg-header">
          <div class="inv-seg-tabs" role="tablist">
            <button type="button" class="inv-seg-tab ${zone === 'ALL' ? 'active' : ''}" data-zone="ALL">Everything <span class="inv-cnt">${inStoreAll.length}</span></button>
            <button type="button" class="inv-seg-tab ${zone === 'MED' ? 'active' : ''}" data-zone="MED">Medicines <span class="inv-cnt">${meds.length}</span></button>
            <button type="button" class="inv-seg-tab ${zone === 'CONS' ? 'active' : ''}" data-zone="CONS">Consumables <span class="inv-cnt">${cons.length}</span></button>
            <button type="button" class="inv-seg-tab ${zone === 'LAB' ? 'active' : ''}" data-zone="LAB">Lab items <span class="inv-cnt">${labs.length}</span></button>
            <button type="button" class="inv-seg-tab ${zone === 'GEN' ? 'active' : ''}" data-zone="GEN">General <span class="inv-cnt">${gens.length}</span></button>
            <button type="button" class="inv-seg-tab ${zone === 'SEND' ? 'active' : ''}" data-zone="SEND">Dispatch Queue <span class="inv-cnt ${dispatchReady.length ? 'warn' : ''}">${dispatchReady.length}</span></button>
            <button type="button" class="inv-seg-tab ${zone === 'SHORT' ? 'active' : ''}" data-zone="SHORT">Store Low / Empty <span class="inv-cnt">${shortRows.length}</span></button>
            <button type="button" class="inv-seg-tab ${zone === 'VAULT' ? 'active' : ''}" data-zone="VAULT">Expiring &amp; Held Back <span class="inv-cnt ${vaultRows.length ? 'danger' : ''}">${vaultRows.length}</span></button>
          </div>
          <div class="inv-view-toggle" role="group" aria-label="View mode">
            <button type="button" class="inv-vt-btn ${displayMode === 'cards' ? 'active' : ''}" data-mode="cards">${icon('layout-grid')}Cards</button>
            <button type="button" class="inv-vt-btn ${displayMode === 'table' ? 'active' : ''}" data-mode="table">${icon('list')}Table</button>
          </div>
        </div>

        ${availableSubPills.length > 1 ? `
          <div class="inv-form-strip" role="group" aria-label="Segregate by physical form or kit type">
            <button type="button" class="inv-form-pill ${subFilter === '' ? 'active' : ''}" data-sub="">
              <span>All types</span>
              <span class="inv-fp-n">${zoneRows.length}</span>
            </button>
            ${medFormPills.map(pillButtonHTML).join('')}
            ${medFormPills.length && labKindPills.length ? '<span class="inv-strip-div" aria-hidden="true"></span>' : ''}
            ${labKindPills.map(pillButtonHTML).join('')}
          </div>` : ''}

        <div class="toolbar inv-toolbar">
          <div class="search">${icon('search')}<input class="input" type="search" placeholder="Search any item, generic or batch/lot…" data-f="q" value="${esc(searchQ)}"></div>
          <select class="input" data-f="group">
            <option value="">All categories / groups</option>
            ${groups.map((g) => `<option value="${esc(g)}" ${groupFilter === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}
          </select>
          <select class="input" data-f="storage">
            <option value="">All storage zones</option>
            <option value="cold" ${storageFilter === 'cold' ? 'selected' : ''}>Cold chain (2–8°C)</option>
            <option value="frozen" ${storageFilter === 'frozen' ? 'selected' : ''}>Freezer (−20°C)</option>
            <option value="cool" ${storageFilter === 'cool' ? 'selected' : ''}>Cool / Light-protected (&lt;25°C)</option>
            <option value="ambient" ${storageFilter === 'ambient' ? 'selected' : ''}>Room / Ambient</option>
          </select>
          ${(subFilter || storageFilter || groupFilter || searchQ) ? `<button type="button" class="btn btn-ghost btn-sm" data-clear>${icon('x')}Reset</button>` : ''}
        </div>

        <div data-body></div>
      </section>`;

    const bodyHost = view.querySelector('[data-body]');

    if (displayMode === 'table') {
      const columns = [
        {
          key: 'name', label: 'Store Item',
          render: (r) => `<div class="inv-tbl-med"><div class="inv-tbl-ic">${renderItemSVG(r, 'sm')}</div><div><div class="cell-main">${esc(r.name)}</div><div class="cell-sub">${esc(r.sub)}</div></div></div>`,
          csv: (r) => r.name
        },
        { key: 'type', label: 'Section', value: (r) => r.group, render: (r) => `<span class="type-tag t-${SEC[r.type].k}">${icon(SEC[r.type].icon)}${SEC[r.type].label}</span><div class="cell-sub">${esc(r.group)}</div>`, csv: (r) => SEC[r.type].label },
        { key: 'qty', label: 'In Central Store', align: 'right', value: (r) => r.qty, render: (r) => `<strong style="font-size:14.5px" class="mono">${qtyTxt(r, r.qty)}</strong>${r.held ? `<div class="cell-sub text-danger">+${qtyTxt(r, r.held)} held</div>` : ''}`, csv: (r) => r.qty },
        { key: 'lots', label: 'Lots / Batches', align: 'right', value: (r) => r.lots.length, render: (r) => fmtNum(r.lots.length), csv: (r) => r.lots.map((l) => `${l.label}:${l.qty}`).join(' ') },
        { key: 'nextExp', label: 'Next Expiry', value: (r) => r.nextExp || '9999', render: (r) => expTxt(r.nextExp), csv: (r) => r.nextExp || '' },
        { key: 'other', label: 'Destination Shelf', align: 'right', value: (r) => r.other, render: (r) => `${qtyTxt(r, r.other)}<div class="cell-sub">${esc(r.otherLabel)}${needs.has(r.key) ? ' · <span class="text-warning">needs stock</span>' : ''}</div>`, csv: (r) => r.other },
        { key: 'status', label: 'Store Status', value: (r) => r.status, render: (r) => badge(r.status), csv: (r) => r.status },
        { key: '', label: '', sortable: false, csv: false, align: 'right', render: (r) => (canSend(r) ? `<button class="btn ${needs.has(r.key) ? 'btn-primary' : 'btn-secondary'} btn-sm" data-send="${r.key}">${icon(r.type === 'LAB' ? 'flask-conical' : r.type === 'MED' ? 'store' : 'send')}${r.type === 'MED' || r.type === 'LAB' ? `To ${r.dest}` : 'Issue'}</button>` : '') }
      ];
      const table = dataTable({
        rows: filtered,
        columns,
        pageSize: 25,
        sort: { key: 'name', dir: 'asc' },
        onRowClick: (r) => details(r, draw),
        empty: emptyState('package-open', 'No matching items in this store view', 'Clear filters or switch segregation tabs.')
      });
      bodyHost.innerHTML = '';
      bodyHost.appendChild(table.el);
      view.querySelector('[data-export]').onclick = () => {
        exportTable(`nallam-central-store-${zone.toLowerCase()}-${ymd()}.csv`, columns, table.getRows());
        toast('Store stock CSV exported.');
      };
    } else {
      renderCards(bodyHost, filtered, zone, needs);
      view.querySelector('[data-export]').onclick = () => {
        const csvCols = [
          { key: 'type', label: 'Section', value: (r) => SEC[r.type].label },
          { key: 'name', label: 'Item', value: (r) => r.name },
          { key: 'sub', label: 'Form / Pack', value: (r) => r.sub },
          { key: 'group', label: 'Category', value: (r) => r.group },
          { key: 'storage', label: 'Storage', value: (r) => r.storageMeta.label },
          { key: 'qty', label: 'Usable in Central Store', value: (r) => r.qty },
          { key: 'held', label: 'Held Back / Expired', value: (r) => r.held },
          { key: 'other', label: 'Destination Shelf Qty', value: (r) => r.other },
          { key: 'dest', label: 'Destination', value: (r) => r.dest },
          { key: 'status', label: 'Store Status', value: (r) => r.status }
        ];
        exportTable(`nallam-central-store-${zone.toLowerCase()}-${ymd()}.csv`, csvCols, filtered);
        toast('Store stock CSV exported.');
      };
    }

    bindEvents(allRows);
    view.querySelectorAll('[data-direct]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); issueDirectDialog(currentUser(), draw); }));
    refreshIcons(view);
  };

  function cardHTML(r, needs) {
    const isUrgent = needs.has(r.key) && r.qty > 0;
    const isCold = r.storageMeta.key === 'cold' || r.storageMeta.key === 'frozen';
    const dExp = r.nextExp ? daysUntil(r.nextExp.slice(0, 10)) : null;

    let expPill = '<span class="muted small">No expiry logged</span>';
    if (r.nextExp) {
      if (dExp !== null && dExp <= expiryThreshold()) {
        expPill = `<span class="inv-exp-pill warn">${icon('calendar-clock')}${dExp < 0 ? 'Expired' : `Exp in ${dExp}d`} (${fmtDate(r.nextExp)})</span>`;
      } else {
        expPill = `<span class="inv-exp-pill ok">FEFO ${fmtDate(r.nextExp)}</span>`;
      }
    }

    const heldNote = r.held > 0 ? ` · <span class="text-danger">${fmtNum(r.held)} held</span>` : '';
    const leftSub = r.packsText ? esc(r.packsText) : `${r.lots.length} active ${r.lots.length === 1 ? 'lot' : 'lots'}`;
    const rightSub = `${isUrgent ? '<span class="inv-txt-warn">Low · </span>' : ''}Min ${fmtNum(r.level)}`;

    return `<article class="inv-card ss-card ${r.type === 'LAB' ? 'is-lab' : r.type === 'MED' ? 'is-med' : 'is-' + SEC[r.type].k} ${r.qty <= 0 ? 'is-out' : isUrgent ? 'is-refill' : ''}" data-open-row="${r.key}">
      <div class="inv-card-top">
        <div class="inv-med-well ${isCold ? 'is-cold' : ''}">
          ${renderItemSVG(r, 'md')}
          <span class="inv-form-cap" title="${esc(r.subTypeLabel)}">${esc(r.subTypeLabel)}</span>
        </div>
        <div class="inv-card-id">
          <div class="inv-card-title-row">
            <strong class="inv-card-name" title="${esc(r.name)}">${esc(r.name)}</strong>
            ${badge(r.status)}
          </div>
          <div class="inv-card-gen" title="${esc(r.sub)}">${esc(r.sub)}</div>
          <div class="inv-card-meta">
            <span class="inv-meta-cat" title="${esc(r.group)}">${esc(r.group)}</span>
            <span class="inv-storage-chip is-${r.storageMeta.key}" title="${esc(r.storageMeta.label)}">${storageMiniSVG(r.storageMeta.key)}${esc(r.storageMeta.short)}</span>
          </div>
        </div>
      </div>

      <div class="ss-split-box">
        <div class="ss-split-col">
          <span class="ss-col-lbl">Central Store</span>
          <strong class="ss-col-val">${qtyTxt(r, r.qty)}</strong>
          <span class="ss-col-sub">${leftSub}</span>
        </div>
        <div class="ss-split-div" aria-hidden="true">${icon('arrow-right')}</div>
        <div class="ss-split-col is-dest">
          <span class="ss-col-lbl">${esc(r.otherLabel)}</span>
          <strong class="ss-col-val">${qtyTxt(r, r.other)}</strong>
          <span class="ss-col-sub">${rightSub}</span>
        </div>
      </div>

      <div class="inv-card-foot">
        <div class="inv-card-foot-l">
          ${expPill}
          <span class="inv-val-txt">${r.value !== null ? `PTR ${fmtINR(r.value, true)}` : `${r.lots.length} ${r.lots.length === 1 ? 'lot' : 'lots'}`}${heldNote}</span>
        </div>
        <div class="inv-card-actions">
          ${canSend(r) ? `<button type="button" class="btn ${isUrgent ? 'btn-primary' : 'btn-secondary'} btn-sm" data-send="${r.key}">${icon(r.type === 'LAB' ? 'flask-conical' : r.type === 'MED' ? 'store' : 'send')}${r.type === 'MED' || r.type === 'LAB' ? `To ${r.dest}` : 'Issue'}</button>` : `<button type="button" class="btn btn-ghost btn-sm" data-inspect="${r.key}">Inspect</button>`}
        </div>
      </div>
    </article>`;
  }

  function renderCards(host, list, activeZone, needs) {
    if (!list.length) {
      host.innerHTML = emptyState('package-open', 'No stock matches this segregation view', 'Try another category, storage zone or search keyword.');
      return;
    }

    // Explicitly segregate sections inside combined views (`ALL` and `SEND`) so Medicines & Lab Supplies NEVER visually mash together!
    const medsList = list.filter((r) => r.type === 'MED');
    const labsList = list.filter((r) => r.type === 'LAB');
    const consList = list.filter((r) => r.type === 'CONS');
    const genList = list.filter((r) => r.type === 'GEN');
    const group = (rows, title, desc, action = '') => (rows.length ? `<div class="inv-section-group">
          <div class="inv-sg-head"><div><h3 class="inv-sg-title">${title}</h3><p class="muted small">${desc}</p></div>${action}</div>
          <div class="inv-grid">${rows.map((r) => cardHTML(r, needs)).join('')}</div></div>` : '');

    if (activeZone === 'ALL' || activeZone === 'SEND') {
      const medTitle = activeZone === 'SEND' ? `Dispatch to Pharmacy Counter (${medsList.length})` : `Pharmacy Medicines in Central Store (${medsList.length})`;
      const medDesc = activeZone === 'SEND' ? 'Pharmacy shelf is below reorder level — move bulk packs FEFO in one click.' : 'Bulk strips, boxes, injectables & IV fluids awaiting transfer to the Pharmacy shelf.';
      const labTitle = activeZone === 'SEND' ? `Issue to Laboratory Bench (${labsList.length})` : `Lab Reagents & Diagnostic Supplies (${labsList.length})`;
      const labDesc = activeZone === 'SEND' ? 'Lab shelf is running low — issue packs from Central Store.' : 'Analyser reagents, rapid cards, strips, QC controls & specimen collection tubes.';

      host.innerHTML = `<div class="card-body inv-cards-wrap">
        ${medsList.length ? `<div class="inv-section-group">
          <div class="inv-sg-head">
            <div><h3 class="inv-sg-title">${zoneSVG('meds')}<span>${medTitle}</span></h3><p class="muted small">${medDesc}</p></div>
            ${can('store.transfer') ? `<a class="btn btn-secondary btn-sm" href="#/transfers">${icon('arrow-right-left')}Bulk Transfer</a>` : ''}
          </div>
          <div class="inv-grid">${medsList.map((r) => cardHTML(r, needs)).join('')}</div>
        </div>` : ''}
        ${labsList.length ? `<div class="inv-section-group">
          <div class="inv-sg-head">
            <div><h3 class="inv-sg-title">${zoneSVG('lab')}<span>${labTitle}</span></h3><p class="muted small">${labDesc}</p></div>
            ${LS.canRunStore(currentUser()) ? `<a class="btn btn-secondary btn-sm" href="#/store/lab">${icon('flask-conical')}Open Lab Requests</a>` : ''}
          </div>
          <div class="inv-grid">${labsList.map((r) => cardHTML(r, needs)).join('')}</div>
        </div>` : ''}
        ${group(consList, `${icon('syringe')}<span>Consumables (${consList.length})</span>`, 'Sold by the pharmacy and issued to wards, the lab or any department on request.', can('store.transfer') ? `<a class="btn btn-secondary btn-sm" href="#/requests">${icon('inbox')}Requests</a>` : '')}
        ${group(genList, `${icon('package')}<span>General items (${genList.length})</span>`, 'Cleaning, stationery, linen — no expiry. Issued to departments; never on a patient bill.', can('store.transfer') ? `<button class="btn btn-secondary btn-sm" data-direct>${icon('hand')}Issue to a place</button>` : '')}
      </div>`;
      return;
    }

    host.innerHTML = `<div class="card-body inv-cards-wrap">
      <div class="inv-grid">${list.map((r) => cardHTML(r, needs)).join('')}</div>
    </div>`;
  }

  function bindEvents(allRows) {
    view.querySelectorAll('[data-zone]').forEach((el) => {
      el.addEventListener('click', () => {
        zone = el.dataset.zone;
        draw();
      });
    });
    view.querySelectorAll('[data-mode]').forEach((el) => {
      el.addEventListener('click', () => {
        displayMode = el.dataset.mode;
        draw();
      });
    });
    view.querySelectorAll('[data-sub]').forEach((el) => {
      el.addEventListener('click', () => {
        subFilter = el.dataset.sub;
        draw();
      });
    });
    const qInput = view.querySelector('[data-f="q"]');
    qInput?.addEventListener('input', debounce(() => {
      searchQ = qInput.value.trim();
      draw();
      const restored = view.querySelector('[data-f="q"]');
      if (restored) { restored.focus(); restored.setSelectionRange(restored.value.length, restored.value.length); }
    }, 180));
    view.querySelector('[data-f="group"]')?.addEventListener('change', (e) => { groupFilter = e.target.value; draw(); });
    view.querySelector('[data-f="storage"]')?.addEventListener('change', (e) => { storageFilter = e.target.value; draw(); });
    view.querySelector('[data-clear]')?.addEventListener('click', () => {
      subFilter = ''; storageFilter = ''; groupFilter = ''; searchQ = '';
      draw();
    });

    view.querySelectorAll('[data-send]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const r = allRows.find((x) => x.key === btn.dataset.send);
        if (r) send(r, draw);
      });
    });
    view.querySelectorAll('[data-inspect], [data-open-row]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-send]') || e.target.closest('a')) return;
        const key = el.dataset.inspect || el.dataset.openRow;
        const r = allRows.find((x) => x.key === key);
        if (r) details(r, draw);
      });
    });
  }

  draw();
}

/** Batch / lot breakdown inspector modal for one Central Store item. */
function details(r, redraw) {
  openModal({
    title: r.name,
    subtitle: `${SEC[r.type].label} · ${esc(r.sub)}`,
    size: 'lg',
    body: `
      <div class="inv-qt-head" style="margin-bottom:14px">
        <div class="inv-med-well ${r.storageMeta?.key === 'cold' ? 'is-cold' : ''}">${renderItemSVG(r, 'md')}</div>
        <div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <span class="type-tag t-${SEC[r.type].k}">${icon(SEC[r.type].icon)}${SEC[r.type].label} → ${r.type === 'LAB' ? 'Lab' : r.type === 'MED' ? 'Pharmacy' : 'any place'}</span>
            <span class="inv-storage-chip is-${r.storageMeta.key}">${storageMiniSVG(r.storageMeta.key)}${esc(r.storageMeta.label)}</span>
            ${badge(r.status)}
          </div>
          <div class="muted small mt-1">${esc(r.group)}${r.packsText ? ` · Store bulk ${esc(r.packsText)}` : ''}</div>
        </div>
      </div>

      <div class="ss-split-box mb-2">
        <div class="ss-split-col">
          <span class="ss-col-lbl">Usable in Central Store</span>
          <strong class="ss-col-val">${qtyTxt(r, r.qty)}</strong>
        </div>
        <div class="ss-split-div" aria-hidden="true">${icon('arrow-right')}</div>
        <div class="ss-split-col is-dest">
          <span class="ss-col-lbl">${esc(r.otherLabel)}</span>
          <strong class="ss-col-val">${qtyTxt(r, r.other)}</strong>
        </div>
        ${r.held > 0 ? `<div class="ss-split-col"><span class="ss-col-lbl text-danger">Held Back / Expired</span><strong class="ss-col-val text-danger">${qtyTxt(r, r.held)}</strong></div>` : ''}
      </div>

      ${r.lots.length ? `<div class="table-scroll"><table class="table dense"><thead><tr><th>${r.type === 'LAB' ? 'Lot #' : 'Batch #'}</th><th>Expiry</th><th class="ta-right">In store</th><th>Issue eligibility</th></tr></thead><tbody>
        ${r.lots.map((l) => `<tr><td class="mono strong">${esc(l.label)}</td><td>${expTxt(l.exp)}</td><td class="ta-right strong">${qtyTxt(r, l.qty)}</td><td>${l.blocked ? `<span class="tag tag-danger">Blocked — ${esc(String(l.why).toLowerCase().replace('_', ' '))}</span>` : '<span class="tag tag-success">Usable (FEFO)</span>'}</td></tr>`).join('')}</tbody></table></div>
        <p class="muted small mt-1">Stock is always dispatched earliest expiry first (FEFO).</p>` : emptyState('package-open', 'Nothing currently in store', 'Receive a GRN or supplier invoice to replenish Central Store.')}`,
    footer: [
      { label: 'Close', onClick: (c) => c() },
      ...(canSend(r) && r.type !== 'LAB' && r.type !== 'GEN' ? [{ label: 'Issue to a ward / department', cls: 'btn-secondary', icon: 'hand', onClick: (c) => { c(); issueDirectDialog(currentUser(), redraw); } }] : []),
      ...(canSend(r) ? [{ label: r.type === 'GEN' ? 'Issue to a place' : `Send to ${r.type === 'CONS' ? 'Pharmacy' : r.dest}`, cls: 'btn-primary', icon: 'send', onClick: (c) => { c(); send(r, redraw); } }] : [])
    ]
  });
}

/** Medicines (and consumables) go to the pharmacy shelf; lab items to the lab; general items to any place. */
function send(r, redraw) { return r.type === 'LAB' ? sendLab(r, redraw) : r.type === 'GEN' ? issueDirectDialog(currentUser(), redraw) : sendPharmacy(r, redraw); }

/** Medicine → Pharmacy shelf. Quantity in units; batches picked FEFO. */
function sendPharmacy(r, redraw) {
  const user = currentUser();
  const m = store.get('medicines', r.id);
  const sug = refillSuggestions().find((x) => x.m.id === r.id)?.qty || '';
  const staff = store.all('users').filter((u) => u.active && u.role === 'PHARMACY_STAFF');
  const plan = (q) => {
    let left = q;
    const out = [];
    for (const b of fefoBatches(r.id, STORE_LOC())) {
      if (left <= 0) break;
      const n = Math.min(left, batchBalance(b.id, STORE_LOC()));
      out.push({ b, qty: n });
      left -= n;
    }
    return { out, short: left };
  };
  openModal({
    title: `Send ${r.name} to the Pharmacy`,
    subtitle: `Store ${qtyTxt(r, r.qty)} · Pharmacy shelf ${qtyTxt(r, r.other)} · reorder at ${m.reorderLevel}`,
    body: `<div class="form-grid"><div class="field col-4"><label>Quantity (${esc(m.unit)}) <span class="req">*</span></label><input class="input" type="number" min="1" step="1" data-q value="${sug}" autofocus>${sug ? `<div class="field-hint">Suggested: fill shelf to ~${fmtNum(Math.max(m.reorderLevel * 2, 20))}</div>` : ''}</div>
      <div class="field col-4"><label>Received at pharmacy by</label><select class="input" data-rcv><option value="">Select pharmacy staff…</option>${staff.map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select></div>
      <div class="field col-4"><label>Remarks</label><input class="input" data-rm placeholder="e.g. Shelf refill"></div></div><div data-plan class="mt-2"></div>`,
    onOpen: (w) => {
      const show = () => {
        const q = Math.floor(Number(w.querySelector('[data-q]').value) || 0);
        const p = plan(q);
        w.querySelector('[data-plan]').innerHTML = q > 0 ? `<p class="muted small">Will send (earliest expiry first):</p><ul class="small" style="margin:4px 0 0 18px;line-height:1.7">${p.out.map((x) => `<li>Batch <strong class="mono">${esc(x.b.batchNo)}</strong> · exp ${fmtDate(x.b.expiryDate)} · <strong>${fmtNum(x.qty)}</strong></li>`).join('')}</ul>${p.short > 0 ? `<p class="text-danger small">Only ${fmtNum(q - p.short)} usable in the store.</p>` : ''}` : '';
      };
      w.querySelector('[data-q]').addEventListener('input', show);
      show();
    },
    footer: [
      { label: 'Cancel', onClick: (c) => c() },
      {
        label: 'Send to Pharmacy', cls: 'btn-primary', icon: 'send',
        onClick: (c, w) => {
          const q = Number(w.querySelector('[data-q]').value);
          if (!Number.isInteger(q) || q <= 0) { toast('Enter a whole number above 0.', 'error'); return; }
          const p = plan(q);
          if (p.short > 0) { toast(`Only ${fmtNum(q - p.short)} usable in the store.`, 'error'); return; }
          try {
            const t = transferStock({ items: p.out.map((x) => ({ batchId: x.b.id, qty: x.qty })), remarks: w.querySelector('[data-rm]').value, receivedBy: w.querySelector('[data-rcv]').value }, user);
            c();
            toast(`${t.id}: ${fmtNum(q)} ${m.unit} of ${r.name} sent to the pharmacy.`);
            redraw();
          } catch (e) { toast(e.message, 'error'); }
        }
      }
    ]
  });
}

/** Lab supply → Lab. Quantity in packs; lab confirms on arrival. */
function sendLab(r, redraw) {
  const user = currentUser();
  const k = r.kit;
  const packsHere = Math.floor(r.qty / (k.packSize || 1));
  const sug = LS.suggestion(k)?.packs ? Math.min(LS.suggestion(k).packs, packsHere) : '';
  openModal({
    title: `Issue ${k.name} to the Lab`,
    subtitle: `${LS.packInfo(k)} · Store ${LS.unitTxt(k, r.qty)} (${LS.packTxt(k, packsHere)}) · Lab ${LS.unitTxt(k, r.other)}`,
    body: `<div class="form-grid"><div class="field col-4"><label>${esc(k.packLabel)}s to send <span class="req">*</span></label><input class="input" type="number" min="1" step="1" max="${packsHere}" data-q value="${sug}" autofocus>${sug ? '<div class="field-hint">Suggested from lab reorder level</div>' : ''}</div>
      <div class="field col-8"><label>Note for the lab</label><input class="input" data-note placeholder="e.g. Weekly top-up"></div></div>
      <div data-plan class="mt-2"></div><p class="muted small mt-1">Central Store stock goes down now; Lab shelf goes up when the lab confirms <strong>Receive</strong>.</p>`,
    onOpen: (w) => {
      const show = () => {
        const q = Math.floor(Number(w.querySelector('[data-q]').value) || 0);
        const p = q > 0 ? LS.planIssue(k.id, q) : null;
        w.querySelector('[data-plan]').innerHTML = p ? `<p class="muted small">Will issue (earliest expiry first):</p><ul class="small" style="margin:4px 0 0 18px;line-height:1.7">${p.lines.map((x) => `<li>Lot <strong class="mono">${esc(LS.lot(x.lotId)?.lot || '—')}</strong> · exp ${fmtDate(LS.lot(x.lotId)?.expiry)} · <strong>${LS.unitTxt(k, x.qty)}</strong></li>`).join('')}</ul>${p.short > 0 ? `<p class="text-danger small">Store has only ${LS.packTxt(k, packsHere)} usable.</p>` : ''}` : '';
      };
      w.querySelector('[data-q]').addEventListener('input', show);
      show();
    },
    footer: [
      { label: 'Cancel', onClick: (c) => c() },
      {
        label: 'Issue to Lab', cls: 'btn-primary', icon: 'send',
        onClick: (c, w) => {
          try {
            const res = LS.sendToLab({ lines: [{ kitId: k.id, packs: Number(w.querySelector('[data-q]').value) }], note: w.querySelector('[data-note]').value }, user);
            c();
            toast(`${res.id}: ${k.name} issued to the lab. The lab will confirm on arrival.`);
            redraw();
          } catch (e) { toast(e.message, 'error'); }
        }
      }
    ]
  });
}
