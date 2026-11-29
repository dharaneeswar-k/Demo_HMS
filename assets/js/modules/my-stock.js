// My Stock — what a place (pharmacy shelf, ward, ICU, OT, lab, front office, housekeeping…) holds, and what it used.
//   Unified Store Stock visual workbench theme + Smart Search (multi-field tokens, scoped operators, live suggestions,
//   quick filter chips & batch inspector). All stock calculations, FEFO rules, and validations remain unchanged.
import { store } from '../data-service.js';
import { currentUser } from '../auth.js';
import { medName, userName, daysUntil, medicineStock, expiryThreshold } from '../calculations.js';
import * as R from '../stock-requests.js';
import * as LS from '../labstock.js';
import { ITEM_TYPES, TYPE_ORDER, typeLabel, itemSub, myPlaces, place, placeIcon, usesForPatient, LAB_PLACE_ID } from '../stock-items.js';
import { emptyState, dataTable, exportTable, openModal, combo } from '../components.js';
import { toast } from '../notifications.js';
import { esc, icon, fmtNum, fmtINR, fmtCompactINR, fmtDate, fmtDateTime, ymd, debounce, refreshIcons } from '../utils.js';
import { newRequest, receiveDialog, openRequest, statusBadge } from './requests.js';
import { medFormSVG, zoneSVG, pillHTML, statePillFor, classifyStorage, storageMiniSVG } from '../store-svg.js';

const RECENT_KEY = 'nallam_mystock_recent_q';
const MED_FORMS_ORDER = ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Drops', 'Cream', 'IV Fluid', 'Inhaler', 'Consumable', 'General'];
const SEC_META = {
  MEDICINE: { title: 'Shelf Medicines', desc: 'Tablets, syrups, injections & IV fluids held at this location.', k: 'medicine', icon: 'pill', svg: 'meds' },
  CONSUMABLE: { title: 'Medical Consumables', desc: 'Syringes, cannulas, gloves, dressings & bedside disposables.', k: 'consumable', icon: 'syringe', svg: 'consumables' },
  GENERAL: { title: 'General Supplies', desc: 'Stationery, housekeeping & utility items — no expiry tracked.', k: 'general', icon: 'package', svg: 'general' }
};

const S = {
  placeId: null,
  tab: 'stock',     // 'stock' | 'used' | 'requests'
  zone: 'ALL',      // 'ALL' | 'LOW' | 'VAULT'
  typeFilter: '',   // '' | 'MEDICINE' | 'CONSUMABLE' | 'GENERAL'
  subFilter: '',    // '' | m.form
  groupFilter: '',  // '' | m.category
  storageFilter: '',// '' | 'cold' | 'cool' | 'ambient'
  quickFilter: '',  // '' | 'LOW' | 'EXP_SOON' | 'EXPIRED' | 'COLD' | 'STORE_AVAIL' | 'MULTI_BATCH'
  sortBy: 'urgent', // 'urgent' | 'name' | 'qty_asc' | 'qty_desc' | 'exp' | 'val_desc' | 'batches'
  mode: 'cards',    // 'cards' | 'table'
  q: ''
};

const unitOf = (mid) => { const m = store.get('medicines', mid); return m?.dispensingUnit || m?.unit || ''; };
const patientName = (pid) => store.get('patients', pid)?.name || pid || '—';
const inpatients = () => store.all('ipAdmissions').filter((a) => ['ADMITTED', 'DISCHARGE_INITIATED'].includes(a.status)).sort((a, b) => b.admittedAt.localeCompare(a.admittedAt));
const itemThumb = (mid, size = 'sm') => {
  const m = store.get('medicines', mid);
  return m ? medFormSVG(m, m.category, { size, cold: classifyStorage(m.storage).key === 'cold', name: m.brandName, genericName: m.genericName, itemType: m.itemType }) : '';
};

const safePacks = (m, qty) => {
  const conv = Number(m?.conversion) || 0;
  if (conv <= 1 || !qty) return '';
  const unit = String(m.purchaseUnit || 'Box').split('(')[0].trim();
  const packs = qty / conv;
  return `≈ ${fmtNum(packs >= 10 ? Math.round(packs) : Math.round(packs * 10) / 10)} ${unit}${packs === 1 ? '' : unit.endsWith('x') ? 'es' : 's'}`;
};

function expBadgeHTML(nextExp) {
  if (!nextExp) return '<span class="muted small">No expiry logged</span>';
  const d = daysUntil(nextExp.slice(0, 10));
  if (d !== null && d <= expiryThreshold()) {
    return `<span class="inv-exp-pill warn">${icon('calendar-clock')}${d < 0 ? 'Expired' : `Exp in ${d}d`} (${fmtDate(nextExp)})</span>`;
  }
  return `<span class="inv-exp-pill ok">FEFO ${fmtDate(nextExp)}</span>`;
}

function expCellHTML(iso) {
  if (!iso) return '<span class="muted">No expiry</span>';
  const d = daysUntil(iso.slice(0, 10));
  return `${fmtDate(iso)}<div class="cell-sub ${d < 0 ? 'text-danger' : d <= expiryThreshold() ? 'text-warning' : ''}">${d < 0 ? 'expired' : `${d} d left`}</div>`;
}

function readRecentQueries() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(raw) ? raw.slice(0, 5) : [];
  } catch { return []; }
}

function saveRecentQuery(q) {
  const clean = String(q || '').trim();
  if (clean.length < 2) return;
  try {
    const list = [clean, ...readRecentQueries().filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 5);
    sessionStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch { /* ignore storage restrictions */ }
}

/** Build enriched Store-Stock-compatible view rows from R.placeStock(pl.id) without changing stock logic. */
function buildShelfRows(pl, coming) {
  const sells = pl.use === 'SELL';
  const wayByMed = {};
  for (const req of coming) {
    for (const l of req.lines || []) {
      wayByMed[l.medicineId] = (wayByMed[l.medicineId] || 0) + (l.givenQty ?? l.qty ?? 0);
    }
  }
  const raw = R.placeStock(pl.id);
  const thr = expiryThreshold();

  return raw.map((r) => {
    const m = store.get('medicines', r.medicineId) || {};
    const storageMeta = classifyStorage(m.storage || '');
    const level = Number(m.reorderLevel || 0);
    const shelfStatus = r.qty <= 0 ? 'OUT_OF_STOCK' : (level > 0 && r.qty <= level) ? 'LOW_STOCK' : 'IN_STOCK';
    const nextExp = r.batches.find((b) => b.expiryDate)?.expiryDate || null;
    const daysLeft = nextExp ? daysUntil(nextExp.slice(0, 10)) : null;
    const expSoon = daysLeft !== null && daysLeft <= thr;
    const stockSnap = medicineStock(r.medicineId);
    const storeReserve = stockSnap.store || 0;
    const onWay = wayByMed[r.medicineId] || 0;
    const batches = r.batches.map((b) => {
      const full = store.get('batches', b.batchId);
      return { ...b, ptr: full?.ptr || 0, mrp: full?.mrp || 0 };
    });
    const shelfValue = batches.reduce((t, b) => t + b.qty * (sells ? (b.mrp || b.ptr || 0) : (b.ptr || 0)), 0);
    const form = m.form || (r.type === 'GENERAL' ? 'General' : r.type === 'CONSUMABLE' ? 'Consumable' : 'Tablet');

    return {
      ...r,
      med: m,
      name: m.brandName || r.medicineId,
      generic: m.genericName || '',
      strength: m.strength || '',
      sub: itemSub(m) || typeLabel(r.type),
      group: m.category || typeLabel(r.type),
      form,
      manufacturer: m.manufacturer || '',
      code: m.code || '',
      barcode: m.barcode || '',
      hsn: m.hsn || '',
      unit: unitOf(r.medicineId),
      packsText: safePacks(m, r.qty),
      level,
      shelfStatus,
      nextExp,
      daysLeft,
      expSoon,
      isVault: r.expired > 0 || expSoon,
      storeReserve,
      onWay,
      storageMeta,
      batches,
      shelfValue
    };
  });
}

/** Smart Search matcher: supports multi-token AND queries, field scopes (batch:, gen:, cat:, mfg:, code:), and #tags. */
function matchShelfQuery(r, query) {
  const raw = String(query || '').trim();
  if (!raw) return { ok: true, score: 0, hint: '', plainTokens: [] };

  const tokens = raw.toLowerCase().split(/\s+/).filter(Boolean);
  const plainTokens = [];
  let score = 0;
  let hint = '';
  const nameL = r.name.toLowerCase();
  const genL = `${r.generic} ${r.strength}`.toLowerCase();
  const catL = r.group.toLowerCase();
  const mfgL = r.manufacturer.toLowerCase();
  const codeL = `${r.code} ${r.barcode} ${r.hsn}`.toLowerCase();
  const batchList = r.batches.map((b) => b.batchNo);
  const batchL = batchList.join(' ').toLowerCase();
  const formL = `${r.form} ${typeLabel(r.type)} ${r.storageMeta.label} ${r.storageMeta.short}`.toLowerCase();
  const fullHay = `${nameL} ${genL} ${catL} ${mfgL} ${codeL} ${batchL} ${formL}`;

  for (const tok of tokens) {
    if (tok.startsWith('#')) {
      const tag = tok.slice(1);
      if (tag === 'low' || tag === 'reorder') { if (r.shelfStatus === 'IN_STOCK') return { ok: false }; hint ||= 'Low stock'; score += 10; continue; }
      if (tag === 'exp' || tag === 'soon') { if (!r.isVault) return { ok: false }; hint ||= 'Expiring / expired'; score += 10; continue; }
      if (tag === 'cold') { if (r.storageMeta.key !== 'cold') return { ok: false }; hint ||= 'Cold chain'; score += 10; continue; }
      if (tag === 'store') { if (r.storeReserve <= 0) return { ok: false }; hint ||= 'In Store Reserve'; score += 10; continue; }
      if (tag === 'multi') { if (r.batches.length <= 1) return { ok: false }; hint ||= 'Multi-batch'; score += 10; continue; }
    }

    const colonIdx = tok.indexOf(':');
    if (colonIdx > 0) {
      const scope = tok.slice(0, colonIdx);
      const val = tok.slice(colonIdx + 1);
      if (!val) continue;
      if (scope === 'batch' || scope === 'lot') {
        const hitB = batchList.find((bn) => bn.toLowerCase().includes(val));
        if (!hitB) return { ok: false };
        hint = `Batch ${hitB}`; score += 45; continue;
      }
      if (scope === 'gen' || scope === 'salt') {
        if (!genL.includes(val)) return { ok: false };
        hint = `Generic: ${r.generic || r.strength}`; score += 40; continue;
      }
      if (scope === 'cat' || scope === 'group') {
        if (!catL.includes(val)) return { ok: false };
        hint = `Category: ${r.group}`; score += 35; continue;
      }
      if (scope === 'mfg' || scope === 'co') {
        if (!mfgL.includes(val)) return { ok: false };
        hint = `Mfr: ${r.manufacturer}`; score += 35; continue;
      }
      if (scope === 'code' || scope === 'bar') {
        if (!codeL.includes(val)) return { ok: false };
        hint = `Code: ${r.code || r.barcode}`; score += 45; continue;
      }
    }

    if (!fullHay.includes(tok)) return { ok: false };
    plainTokens.push(tok);

    if (nameL === tok) score += 100;
    else if (nameL.startsWith(tok)) score += 70;
    else if (nameL.includes(tok)) score += 45;
    else if (genL.includes(tok)) { score += 32; hint ||= `Generic: ${r.generic}`; }
    else if (batchL.includes(tok)) { const hitB = batchList.find((bn) => bn.toLowerCase().includes(tok)); score += 38; hint ||= `Batch ${hitB}`; }
    else if (codeL.includes(tok)) { score += 36; hint ||= `Code ${r.code || r.barcode}`; }
    else if (mfgL.includes(tok)) { score += 24; hint ||= `Mfr: ${r.manufacturer}`; }
    else if (catL.includes(tok)) { score += 20; hint ||= `Cat: ${r.group}`; }
    else { score += 12; }
  }

  return { ok: true, score, hint, plainTokens };
}

function highlightMatch(text, plainTokens) {
  const safe = esc(text || '');
  if (!plainTokens?.length) return safe;
  const escaped = plainTokens.filter((t) => t.length >= 2).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!escaped.length) return safe;
  const re = new RegExp(`(${escaped.join('|')})`, 'ig');
  return safe.replace(re, '<mark class="ms-hl">$1</mark>');
}

export function render(view, params, query) {
  const user = currentUser();
  const mine = myPlaces(user);
  if (!mine.length) {
    view.innerHTML = emptyState('map-pin', 'No place is linked to your role', 'My Stock shows the stock of the ward or department you work in. Ask the administrator to link your role to a place.');
    return;
  }
  if (query.place && mine.some((p) => p.id === query.place)) S.placeId = query.place;
  if (!mine.some((p) => p.id === S.placeId)) S.placeId = mine[0].id;
  if (query.tab && ['stock', 'used', 'requests'].includes(query.tab)) S.tab = query.tab;

  let sugOpen = false;
  let sugIndex = -1;
  let tipsVisible = false;

  const draw = () => {
    const pl = place(S.placeId);
    const sells = pl.use === 'SELL';
    const coming = R.onTheWay(pl.id);
    const open = R.requests((r) => r.placeId === pl.id && r.status === 'REQUESTED');
    const allReqs = R.requests((r) => r.placeId === pl.id);
    const monthUses = R.uses((u) => u.placeId === pl.id && u.at.slice(0, 7) === new Date().toISOString().slice(0, 7));
    if (sells && S.tab === 'used') S.tab = 'stock';

    const rows = buildShelfRows(pl, coming);
    const inStockRows = rows.filter((r) => r.qty > 0 || r.expired > 0);
    const lowRows = inStockRows.filter((r) => r.shelfStatus !== 'IN_STOCK');
    const vaultRows = inStockRows.filter((r) => r.isVault);
    const totalUnits = rows.reduce((t, r) => t + r.qty, 0);
    const expiredUnits = rows.reduce((t, r) => t + r.expired, 0);
    const totalVal = rows.reduce((t, r) => t + r.shelfValue, 0);
    const inStoreAvailCount = inStockRows.filter((r) => r.storeReserve > 0).length;

    const tDefs = [
      { id: 'stock', zone: 'ALL', label: sells ? 'Shelf Stock' : 'Stock here', count: inStockRows.length },
      { id: 'stock', zone: 'LOW', label: 'Low / Restock', count: lowRows.length, cntCls: lowRows.length ? 'warn' : '' },
      { id: 'stock', zone: 'VAULT', label: 'Expiring & Held', count: vaultRows.length, cntCls: vaultRows.length ? 'danger' : '' },
      ...(sells ? [] : [{ id: 'used', zone: 'ALL', label: 'Used', count: null }]),
      { id: 'requests', zone: 'ALL', label: 'Requests', count: open.length + coming.length || null, cntCls: coming.length ? 'warn' : '' }
    ];

    const zoneRows =
      S.tab !== 'stock' ? inStockRows
      : S.zone === 'LOW' ? lowRows
      : S.zone === 'VAULT' ? vaultRows
      : inStockRows;

    const presentTypes = TYPE_ORDER.filter((t) => zoneRows.some((r) => r.type === t));
    if (S.typeFilter && !presentTypes.includes(S.typeFilter)) S.typeFilter = '';

    const formCounts = {};
    for (const r of zoneRows) if (!S.typeFilter || r.type === S.typeFilter) formCounts[r.form] = (formCounts[r.form] || 0) + 1;
    const presentForms = MED_FORMS_ORDER.filter((f) => formCounts[f]);
    if (S.subFilter && !formCounts[S.subFilter]) S.subFilter = '';

    const groups = [...new Set(zoneRows.map((r) => r.group))].sort();
    if (S.groupFilter && !groups.includes(S.groupFilter)) S.groupFilter = '';

    const quickCounts = {
      LOW: zoneRows.filter((r) => r.shelfStatus !== 'IN_STOCK').length,
      EXP_SOON: zoneRows.filter((r) => r.expSoon && r.expired === 0).length,
      EXPIRED: zoneRows.filter((r) => r.expired > 0).length,
      COLD: zoneRows.filter((r) => r.storageMeta.key === 'cold').length,
      STORE_AVAIL: zoneRows.filter((r) => r.storeReserve > 0).length,
      MULTI_BATCH: zoneRows.filter((r) => r.batches.length > 1).length
    };

    const formPillHTML = (form) => `
      <button type="button" class="inv-form-pill ${S.subFilter === form ? 'active' : ''}" data-sub="${esc(form)}">
        ${medFormSVG(form, '', { size: 'xs' })}
        <span>${esc(form)}</span>
        <span class="inv-fp-n">${formCounts[form]}</span>
      </button>`;

    view.innerHTML = `
      <div class="page-head inv-top-bar">
        <div>
          <div class="row" style="gap:10px;flex-wrap:wrap;align-items:center">
            ${mine.length > 1
              ? `<div class="place-switch">${mine.map((p) => `<button type="button" class="inv-form-pill ${p.id === pl.id ? 'active' : ''}" data-place="${p.id}">${icon(placeIcon(p))}${esc(p.name)}</button>`).join('')}</div>`
              : `<h2 class="row" style="gap:8px;margin:0">${icon(placeIcon(pl))}${esc(pl.name)}</h2>`}
            <span class="muted small">${esc(pl.description || '')}</span>
          </div>
        </div>
        <div class="page-actions">
          ${S.tab === 'stock' ? `<button type="button" class="btn btn-secondary" data-export>${icon('download')}Export CSV</button>` : ''}
          ${sells ? `<a class="btn btn-secondary" href="#/pharmacy/bill">${icon('shopping-bag')}Pharmacy Sale</a>` : ''}
          ${R.canAsk(user) ? `<button type="button" class="btn btn-primary" data-ask>${icon('plus')}Ask the store</button>` : ''}
        </div>
      </div>

      ${coming.length ? `
        <div class="inv-prompt is-warn">
          <div class="inv-prompt-txt">${icon('truck')}<div><strong>${coming.length} ${coming.length > 1 ? 'deliveries are' : 'delivery is'} on the way</strong> — count the items and confirm arrival to add them to ${esc(pl.name)}.</div></div>
          <div class="row" style="gap:6px;flex-wrap:wrap">${coming.map((r) => `<button type="button" class="btn btn-primary btn-sm" data-recv="${r.id}">${icon('package-check')}Confirm ${esc(r.id)}</button>`).join('')}</div>
        </div>` : ''}

      <section class="inv-zones" aria-label="Shelf stock summary">
        <button type="button" class="inv-zone-card ${S.tab === 'stock' && S.zone === 'ALL' ? 'active' : ''}" data-go="stock:ALL">
          <div class="inv-zone-ic tone-teal">${zoneSVG(sells ? 'pharmacy' : 'store')}</div>
          <div class="inv-zone-body">
            <span class="inv-zone-lbl">${sells ? 'Pharmacy Shelf' : 'Items on Hand'}</span>
            <strong class="inv-zone-val">${fmtNum(inStockRows.filter((r) => r.qty > 0).length)} <small>items</small></strong>
            <span class="inv-zone-sub">${fmtNum(totalUnits)} units${totalVal ? ` · ${fmtCompactINR(totalVal)}` : ''}</span>
          </div>
        </button>

        <button type="button" class="inv-zone-card ${S.tab === 'stock' && S.zone === 'LOW' ? 'active' : ''}" data-go="stock:LOW">
          <div class="inv-zone-ic ${lowRows.length ? 'tone-warn' : 'tone-ok'}">${zoneSVG('refill')}</div>
          <div class="inv-zone-body">
            <span class="inv-zone-lbl">Low / Restock Needed</span>
            <strong class="inv-zone-val">${fmtNum(lowRows.length)} <small>items</small></strong>
            <span class="inv-zone-sub">${inStoreAvailCount} available in Central Store</span>
          </div>
        </button>

        <button type="button" class="inv-zone-card ${S.tab === 'stock' && S.zone === 'VAULT' ? 'active' : ''}" data-go="stock:VAULT">
          <div class="inv-zone-ic ${vaultRows.length ? 'tone-danger' : 'tone-neutral'}">${zoneSVG('vault')}</div>
          <div class="inv-zone-body">
            <span class="inv-zone-lbl">Expiring &amp; Held Back</span>
            <strong class="inv-zone-val">${fmtNum(vaultRows.length)} <small>items</small></strong>
            <span class="inv-zone-sub">${expiredUnits ? `${fmtNum(expiredUnits)} expired units` : `Within ${expiryThreshold()}d threshold`}</span>
          </div>
        </button>

        ${pl.id === LAB_PLACE_ID ? `
          <a class="inv-zone-card" href="#/lab/stock">
            <div class="inv-zone-ic tone-ok">${zoneSVG('lab')}</div>
            <div class="inv-zone-body">
              <span class="inv-zone-lbl">Lab Reagents &amp; Kits</span>
              <strong class="inv-zone-val">${fmtNum(LS.items().filter((k) => LS.labBalance(k.id) > 0).length)} <small>kits</small></strong>
              <span class="inv-zone-sub">Tracked by lot in Lab Stock</span>
            </div>
          </a>` : `
          <button type="button" class="inv-zone-card ${S.tab === 'requests' ? 'active' : ''}" data-go="requests:ALL">
            <div class="inv-zone-ic ${coming.length ? 'tone-warn' : 'tone-navy'}">${zoneSVG('inTransit')}</div>
            <div class="inv-zone-body">
              <span class="inv-zone-lbl">Requests &amp; On the Way</span>
              <strong class="inv-zone-val">${fmtNum(coming.length)} <small>arriving</small></strong>
              <span class="inv-zone-sub">${open.length} waiting · ${sells ? `${allReqs.length} total reqs` : `${monthUses.length} uses this mo`}</span>
            </div>
          </button>`}
      </section>

      <section class="inv-workbench card">
        <div class="inv-seg-header">
          <div class="inv-seg-tabs" role="tablist">
            ${tDefs.map((x) => {
              const isActive = x.id === 'stock' ? (S.tab === 'stock' && S.zone === x.zone) : S.tab === x.id;
              return `<button type="button" class="inv-seg-tab ${isActive ? 'active' : ''}" data-go="${x.id}:${x.zone}">${x.label}${x.count != null ? ` <span class="inv-cnt ${x.cntCls || ''}">${x.count}</span>` : ''}</button>`;
            }).join('')}
          </div>
          ${S.tab === 'stock' ? `
            <div class="inv-view-toggle" role="group" aria-label="View mode">
              <button type="button" class="inv-vt-btn ${S.mode === 'cards' ? 'active' : ''}" data-mode="cards">${icon('layout-grid')}Cards</button>
              <button type="button" class="inv-vt-btn ${S.mode === 'table' ? 'active' : ''}" data-mode="table">${icon('list')}Table</button>
            </div>` : ''}
        </div>

        ${S.tab === 'stock' ? `
          ${(presentTypes.length > 1 || presentForms.length > 1) ? `
            <div class="inv-form-strip" role="group" aria-label="Segregate by type and dosage form">
              <button type="button" class="inv-form-pill ${!S.typeFilter && !S.subFilter ? 'active' : ''}" data-sub="" data-type-reset>
                <span>All items</span>
                <span class="inv-fp-n">${zoneRows.length}</span>
              </button>
              ${presentTypes.length > 1 ? presentTypes.map((t) => `
                <button type="button" class="inv-form-pill ${S.typeFilter === t ? 'active' : ''}" data-t="${t}">
                  ${icon(ITEM_TYPES[t].icon)}<span>${ITEM_TYPES[t].many}</span><span class="inv-fp-n">${zoneRows.filter((r) => r.type === t).length}</span>
                </button>`).join('') : ''}
              ${presentTypes.length > 1 && presentForms.length > 1 ? '<span class="inv-strip-div" aria-hidden="true"></span>' : ''}
              ${presentForms.length > 1 ? presentForms.map(formPillHTML).join('') : ''}
            </div>` : ''}

          <div class="toolbar inv-toolbar ms-toolbar">
            <div class="ms-search-box">
              <span class="ms-ic-left" aria-hidden="true">${icon('search')}</span>
              <input class="input ms-search-input" type="search" data-f="q" placeholder="Smart search by name, generic, batch:, cat:, mfg: or #cold…" value="${esc(S.q)}" autocomplete="off">
              <div class="ms-search-actions">
                <button type="button" class="ms-clear-q" data-clear-q title="Clear search (Esc)" aria-label="Clear search" ${S.q ? '' : 'style="display:none"'}>${icon('x')}</button>
                <button type="button" class="ms-tips-btn ${tipsVisible ? 'active' : ''}" data-tips-btn title="Toggle search operators &amp; quick jump">${icon('sparkles')}<span>Smart</span></button>
              </div>
              <div class="ms-suggest" data-suggest style="display:none"></div>
            </div>

            <select class="input" data-f="group" aria-label="Category filter">
              <option value="">All categories</option>
              ${groups.map((g) => `<option value="${esc(g)}" ${S.groupFilter === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}
            </select>

            <select class="input" data-f="storage" aria-label="Storage condition filter">
              <option value="">All storage zones</option>
              <option value="cold" ${S.storageFilter === 'cold' ? 'selected' : ''}>Cold chain (2–8°C)</option>
              <option value="cool" ${S.storageFilter === 'cool' ? 'selected' : ''}>Cool / Light-protected (&lt;25°C)</option>
              <option value="ambient" ${S.storageFilter === 'ambient' ? 'selected' : ''}>Room / Ambient</option>
            </select>

            <select class="input" data-f="sort" aria-label="Sort items">
              <option value="urgent" ${S.sortBy === 'urgent' ? 'selected' : ''}>Sort: Urgent first</option>
              <option value="name" ${S.sortBy === 'name' ? 'selected' : ''}>Sort: Name (A–Z)</option>
              <option value="qty_asc" ${S.sortBy === 'qty_asc' ? 'selected' : ''}>Sort: Lowest qty first</option>
              <option value="qty_desc" ${S.sortBy === 'qty_desc' ? 'selected' : ''}>Sort: Highest qty first</option>
              <option value="exp" ${S.sortBy === 'exp' ? 'selected' : ''}>Sort: Soonest expiry (FEFO)</option>
              <option value="val_desc" ${S.sortBy === 'val_desc' ? 'selected' : ''}>Sort: Highest value</option>
              <option value="batches" ${S.sortBy === 'batches' ? 'selected' : ''}>Sort: Most batches</option>
            </select>

            <button type="button" class="btn btn-ghost btn-sm" data-clear style="${(S.typeFilter || S.subFilter || S.groupFilter || S.storageFilter || S.quickFilter || S.q || S.zone !== 'ALL') ? '' : 'display:none'}">${icon('rotate-ccw')}Reset</button>
          </div>

          <div class="ms-chips-bar">
            <div class="ms-chips-list" role="group" aria-label="Quick smart filters">
              ${[
                ['LOW', 'alert-triangle', 'Running low', quickCounts.LOW, 'is-warn'],
                ['EXP_SOON', 'calendar-clock', `Expiring ≤ ${expiryThreshold()}d`, quickCounts.EXP_SOON, 'is-warn'],
                ['EXPIRED', 'calendar-x', 'Expired / Held', quickCounts.EXPIRED, 'is-danger'],
                ['COLD', 'snowflake', 'Cold chain', quickCounts.COLD, ''],
                ['STORE_AVAIL', 'warehouse', 'In Store Reserve', quickCounts.STORE_AVAIL, ''],
                ['MULTI_BATCH', 'layers', 'Multi-batch FEFO', quickCounts.MULTI_BATCH, '']
              ].map(([k, ic, lbl, cnt, cls]) => `<button type="button" class="ms-qchip ${cls} ${S.quickFilter === k ? 'active' : ''}" data-qchip="${k}">${icon(ic)}<span>${lbl}</span><span class="ms-qchip-n">${cnt}</span></button>`).join('')}
            </div>
            <div class="ms-count-meta" data-search-meta></div>
          </div>
        ` : ''}

        <div data-body></div>
      </section>`;

    const bodyHost = view.querySelector('[data-body]');

    // Tab switching & place navigation
    view.querySelectorAll('[data-go]').forEach((b) => {
      b.onclick = () => {
        const [t, z] = b.dataset.go.split(':');
        S.tab = t; S.zone = z || 'ALL';
        draw();
      };
    });
    view.querySelectorAll('[data-place]').forEach((b) => { b.onclick = () => { S.placeId = b.dataset.place; draw(); }; });
    view.querySelector('[data-ask]')?.addEventListener('click', () => newRequest(user, mine, draw, pl.id));
    view.querySelectorAll('[data-recv]').forEach((b) => { b.onclick = () => receiveDialog(b.dataset.recv, user, draw); });

    if (S.tab === 'used') {
      usedTab(bodyHost, pl);
      refreshIcons(view);
      return;
    }
    if (S.tab === 'requests') {
      reqTab(bodyHost, pl, user, draw);
      refreshIcons(view);
      return;
    }

    // ---- Smart Search & Live Results Rendering (zero input flicker) ----
    const computeFiltered = () => {
      const matched = [];
      for (const r of zoneRows) {
        if (S.typeFilter && r.type !== S.typeFilter) continue;
        if (S.subFilter && r.form !== S.subFilter) continue;
        if (S.groupFilter && r.group !== S.groupFilter) continue;
        if (S.storageFilter && r.storageMeta.key !== S.storageFilter) continue;
        if (S.quickFilter === 'LOW' && r.shelfStatus === 'IN_STOCK') continue;
        if (S.quickFilter === 'EXP_SOON' && !(r.expSoon && r.expired === 0)) continue;
        if (S.quickFilter === 'EXPIRED' && r.expired <= 0) continue;
        if (S.quickFilter === 'COLD' && r.storageMeta.key !== 'cold') continue;
        if (S.quickFilter === 'STORE_AVAIL' && r.storeReserve <= 0) continue;
        if (S.quickFilter === 'MULTI_BATCH' && r.batches.length <= 1) continue;

        const mRes = matchShelfQuery(r, S.q);
        if (!mRes.ok) continue;
        matched.push({ ...r, _score: mRes.score, _hint: mRes.hint, _tokens: mRes.plainTokens });
      }

      matched.sort((a, b) => {
        if (S.q) {
          const ds = (b._score || 0) - (a._score || 0);
          if (ds !== 0) return ds;
        }
        switch (S.sortBy) {
          case 'name': return a.name.localeCompare(b.name);
          case 'qty_asc': return a.qty - b.qty || a.name.localeCompare(b.name);
          case 'qty_desc': return b.qty - a.qty || a.name.localeCompare(b.name);
          case 'exp': return (a.nextExp || '9999-12-31').localeCompare(b.nextExp || '9999-12-31') || a.name.localeCompare(b.name);
          case 'val_desc': return b.shelfValue - a.shelfValue || a.name.localeCompare(b.name);
          case 'batches': return b.batches.length - a.batches.length || a.name.localeCompare(b.name);
          default: // 'urgent'
            return ((b.shelfStatus !== 'IN_STOCK' ? 2 : b.isVault ? 1 : 0) - (a.shelfStatus !== 'IN_STOCK' ? 2 : a.isVault ? 1 : 0))
              || (a.qty <= 0 ? 1 : 0) - (b.qty <= 0 ? 1 : 0)
              || a.name.localeCompare(b.name);
        }
      });
      return matched;
    };

    const cardHTML = (r) => {
      const isCold = r.storageMeta.key === 'cold';
      const isLow = r.shelfStatus !== 'IN_STOCK';
      const needsFromStore = isLow && r.storeReserve > 0;
      const heldNote = r.expired > 0 ? ` · <span class="text-danger">${fmtNum(r.expired)} expired</span>` : '';
      const leftSub = r.packsText ? esc(r.packsText) : `${r.batches.length} active ${r.batches.length === 1 ? 'batch' : 'batches'}`;
      const rightSub = r.onWay > 0
        ? `<span class="inv-txt-warn">${fmtNum(r.onWay)} on the way</span>`
        : r.storeReserve > 0 ? 'Available to request' : 'Empty in store';
      const minTag = r.level > 0 ? ` · Min ${fmtNum(r.level)}` : '';

      return `<article class="inv-card ss-card is-${SEC_META[r.type]?.k || 'medicine'} ${r.qty <= 0 ? 'is-out' : needsFromStore ? 'is-refill' : ''}" data-open-row="${r.medicineId}">
        <div class="inv-card-top">
          <div class="inv-med-well ${isCold ? 'is-cold' : ''}">
            ${medFormSVG(r.med, r.group, { size: 'md', cold: isCold, name: r.name, genericName: r.generic, itemType: r.type })}
            <span class="inv-form-cap" title="${esc(r.form)}">${esc(r.form)}</span>
          </div>
          <div class="inv-card-id">
            <div class="inv-card-title-row">
              <strong class="inv-card-name" title="${esc(r.name)}">${highlightMatch(r.name, r._tokens)}</strong>
              ${statePillFor(r.shelfStatus)}
            </div>
            <div class="inv-card-gen" title="${esc(r.sub)}">${highlightMatch(r.sub, r._tokens)}</div>
            <div class="inv-card-meta">
              <span class="inv-meta-cat" title="${esc(r.group)}">${esc(r.group)}</span>
              <span class="inv-storage-chip is-${r.storageMeta.key}" title="${esc(r.storageMeta.label)}">${storageMiniSVG(r.storageMeta.key)}${esc(r.storageMeta.short)}</span>
            </div>
            ${r._hint ? `<div><span class="ms-match-tag">${icon('sparkles')}${esc(r._hint)}</span></div>` : ''}
          </div>
        </div>

        <div class="ss-split-box">
          <div class="ss-split-col">
            <span class="ss-col-lbl">${sells ? 'Pharmacy Shelf' : esc(pl.name)}</span>
            <strong class="ss-col-val">${fmtNum(r.qty)} ${esc(r.unit)}</strong>
            <span class="ss-col-sub">${leftSub}${minTag}</span>
          </div>
          <div class="ss-split-div" aria-hidden="true">${icon('arrow-left-right')}</div>
          <div class="ss-split-col is-dest">
            <span class="ss-col-lbl">Central Store</span>
            <strong class="ss-col-val">${fmtNum(r.storeReserve)} ${esc(r.unit)}</strong>
            <span class="ss-col-sub">${rightSub}</span>
          </div>
        </div>

        <div class="inv-card-foot">
          <div class="inv-card-foot-l">
            ${expBadgeHTML(r.nextExp)}
            <span class="inv-val-txt">${r.shelfValue ? `${sells ? 'Shelf MRP' : 'Value'} ${fmtINR(r.shelfValue, true)}` : `${r.batches.length} ${r.batches.length === 1 ? 'batch' : 'batches'}`}${heldNote}</span>
          </div>
          <div class="inv-card-actions">
            ${(!sells && R.worksAt(pl.id, user)) ? `
              <button type="button" class="btn btn-primary btn-sm" data-use="${r.medicineId}" ${r.qty ? '' : 'disabled'}>${icon('clipboard-pen')}Record use</button>
              <button type="button" class="btn btn-ghost btn-sm" data-back="${r.medicineId}" title="Send unused items back to the store" ${r.qty ? '' : 'disabled'}>${icon('undo-2')}</button>
            ` : `
              <button type="button" class="btn ${needsFromStore ? 'btn-primary' : 'btn-secondary'} btn-sm" data-inspect="${r.medicineId}">${icon('layers')}Batches (${r.batches.length})</button>
            `}
          </div>
        </div>
      </article>`;
    };

    const renderSuggestions = () => {
      const sugHost = view.querySelector('[data-suggest]');
      if (!sugHost) return;
      if (!sugOpen && !tipsVisible) { sugHost.style.display = 'none'; sugHost.innerHTML = ''; return; }

      const syntaxChips = [
        ['#low', 'Low stock'],
        ['#exp', 'Expiring'],
        ['#cold', 'Cold chain'],
        ['#store', 'In store reserve'],
        ['batch:', 'By batch'],
        ['gen:', 'By generic'],
        ['cat:', 'By category'],
        ['mfg:', 'By maker']
      ];
      const tipsHTML = `<div class="ms-sug-sec">
        <div class="ms-sug-lbl"><span>Smart search shortcuts &amp; filters</span><button type="button" class="ms-clear-q" data-close-sug>Esc</button></div>
        <div class="ms-syntax-row">${syntaxChips.map(([code, lbl]) => `<button type="button" class="ms-syntax-chip" data-insert-q="${esc(code)}"><code>${esc(code)}</code><span>${esc(lbl)}</span></button>`).join('')}</div>
      </div>`;

      const qTrim = S.q.trim();
      if (!qTrim) {
        const recents = readRecentQueries();
        const spotlight = [...inStockRows]
          .filter((r) => r.shelfStatus !== 'IN_STOCK' || r.isVault)
          .slice(0, 4);

        sugHost.innerHTML = `${tipsHTML}
          ${recents.length ? `<div class="ms-sug-sec">
            <div class="ms-sug-lbl"><span>Recent searches</span></div>
            <div class="ms-syntax-row">${recents.map((rq) => `<button type="button" class="ms-syntax-chip" data-run-q="${esc(rq)}">${icon('history')}<span>${esc(rq)}</span></button>`).join('')}</div>
          </div>` : ''}
          ${spotlight.length ? `<div class="ms-sug-sec">
            <div class="ms-sug-lbl"><span>Attention needed on shelf</span></div>
            ${spotlight.map((r, idx) => `<button type="button" class="ms-sug-row ${sugIndex === idx ? 'is-active' : ''}" data-sug-open="${r.medicineId}">
              <div class="ms-sug-l">${itemThumb(r.medicineId, 'xs')}<div style="min-width:0"><div class="ms-sug-name">${esc(r.name)}</div><div class="ms-sug-sub">${esc(r.sub)}</div></div></div>
              <div class="ms-sug-r"><strong>${fmtNum(r.qty)} ${esc(r.unit)}</strong><span>${r.nextExp ? fmtDate(r.nextExp) : 'No expiry'}</span></div>
            </button>`).join('')}
          </div>` : ''}`;
      } else {
        const top = rows
          .map((r) => ({ r, res: matchShelfQuery(r, qTrim) }))
          .filter((x) => x.res.ok)
          .sort((a, b) => b.res.score - a.res.score || a.r.name.localeCompare(b.r.name))
          .slice(0, 6);

        sugHost.innerHTML = `${top.length ? `<div class="ms-sug-sec">
            <div class="ms-sug-lbl"><span>Instant matches (${top.length})</span><span class="muted">Enter to inspect · Esc to close</span></div>
            ${top.map(({ r, res }, idx) => `<button type="button" class="ms-sug-row ${sugIndex === idx ? 'is-active' : ''}" data-sug-open="${r.medicineId}">
              <div class="ms-sug-l">
                ${itemThumb(r.medicineId, 'xs')}
                <div style="min-width:0">
                  <div class="ms-sug-name">${highlightMatch(r.name, res.plainTokens)}</div>
                  <div class="ms-sug-sub">${res.hint ? `<strong>${esc(res.hint)}</strong> · ` : ''}${esc(r.sub)}</div>
                </div>
              </div>
              <div class="ms-sug-r"><strong>${fmtNum(r.qty)} ${esc(r.unit)}</strong><span>${r.nextExp ? `FEFO ${fmtDate(r.nextExp)}` : `${r.batches.length} batch`}</span></div>
            </button>`).join('')}
          </div>` : `<div class="ms-sug-sec"><div class="muted small" style="padding:4px 6px">No shelf items match “<strong>${esc(qTrim)}</strong>”. Try generic name, <code>batch:</code>, or clear filters.</div></div>`}
          ${tipsHTML}`;
      }

      sugHost.style.display = '';
      sugHost.querySelectorAll('[data-insert-q]').forEach((btn) => {
        btn.addEventListener('mousedown', (e) => {
          e.preventDefault();
          const val = btn.dataset.insertQ;
          const qIn = view.querySelector('[data-f="q"]');
          S.q = val.endsWith(':') ? val : (S.q ? `${S.q.trim()} ${val}` : val);
          if (qIn) { qIn.value = S.q; qIn.focus(); }
          tipsVisible = false;
          updateResults();
        });
      });
      sugHost.querySelectorAll('[data-run-q]').forEach((btn) => {
        btn.addEventListener('mousedown', (e) => {
          e.preventDefault();
          const qIn = view.querySelector('[data-f="q"]');
          S.q = btn.dataset.runQ;
          if (qIn) { qIn.value = S.q; }
          sugOpen = false; tipsVisible = false;
          updateResults();
        });
      });
      sugHost.querySelectorAll('[data-sug-open]').forEach((btn) => {
        btn.addEventListener('mousedown', (e) => {
          e.preventDefault();
          saveRecentQuery(S.q);
          sugOpen = false; tipsVisible = false;
          const r = rows.find((x) => x.medicineId === btn.dataset.sugOpen);
          if (r) { renderSuggestions(); details(r, pl, user, draw); }
        });
      });
      sugHost.querySelector('[data-close-sug]')?.addEventListener('mousedown', (e) => {
        e.preventDefault();
        sugOpen = false; tipsVisible = false; renderSuggestions();
      });
      refreshIcons(sugHost);
    };

    const updateResults = () => {
      const list = computeFiltered();
      const metaEl = view.querySelector('[data-search-meta]');
      if (metaEl) metaEl.innerHTML = `Showing <strong>${fmtNum(list.length)}</strong> of <strong>${fmtNum(rows.length)}</strong> ${rows.length === 1 ? 'item' : 'items'}`;

      const clrQ = view.querySelector('[data-clear-q]');
      if (clrQ) clrQ.style.display = S.q ? '' : 'none';
      const clrAll = view.querySelector('[data-clear]');
      const anyFilter = Boolean(S.typeFilter || S.subFilter || S.groupFilter || S.storageFilter || S.quickFilter || S.q || S.zone !== 'ALL');
      if (clrAll) clrAll.style.display = anyFilter ? '' : 'none';
      view.querySelectorAll('[data-qchip]').forEach((c) => c.classList.toggle('active', c.dataset.qchip === S.quickFilter));

      if (S.mode === 'table') {
        const cols = [
          {
            key: 'name', label: 'Item', value: (r) => r.name,
            render: (r) => `<div class="inv-tbl-med"><div class="inv-tbl-ic">${itemThumb(r.medicineId, 'sm')}</div><div><div class="cell-main">${highlightMatch(r.name, r._tokens)}</div><div class="cell-sub">${highlightMatch(r.sub, r._tokens)}${r._hint ? ` · <span class="ms-match-tag">${esc(r._hint)}</span>` : ''}</div></div></div>`,
            csv: (r) => r.name
          },
          { key: 'group', label: 'Category', value: (r) => r.group, render: (r) => `<span class="type-tag t-${SEC_META[r.type]?.k || 'medicine'}">${icon(ITEM_TYPES[r.type].icon)}${typeLabel(r.type)}</span><div class="cell-sub">${esc(r.group)} · <span class="muted">${esc(r.storageMeta.short)}</span></div>`, csv: (r) => r.group },
          { key: 'qty', label: sells ? 'Pharmacy Shelf' : 'Here Now', align: 'right', value: (r) => r.qty, render: (r) => `<strong class="mono" style="font-size:14px">${fmtNum(r.qty)}</strong> ${esc(r.unit)}${r.expired ? `<div class="cell-sub text-danger">+${fmtNum(r.expired)} expired</div>` : ''}`, csv: (r) => r.qty },
          { key: 'store', label: 'Central Store', align: 'right', value: (r) => r.storeReserve, render: (r) => `<span class="mono">${fmtNum(r.storeReserve)}</span> ${esc(r.unit)}<div class="cell-sub">${r.onWay ? `${fmtNum(r.onWay)} arriving` : r.storeReserve > 0 ? 'Ready' : '—'}</div>`, csv: (r) => r.storeReserve },
          { key: 'exp', label: 'Next Expiry', value: (r) => r.nextExp || '9999', render: (r) => expCellHTML(r.nextExp), csv: (r) => r.nextExp || '' },
          { key: 'batches', label: 'Batches', sortable: false, render: (r) => `<span class="small mono">${r.batches.map((b) => `${esc(b.batchNo)}×${b.qty}`).join(', ')}</span>`, csv: (r) => r.batches.map((b) => `${b.batchNo}:${b.qty}`).join(' ') },
          { key: 'status', label: 'Shelf Status', value: (r) => r.shelfStatus, render: (r) => statePillFor(r.shelfStatus), csv: (r) => r.shelfStatus },
          {
            key: '', label: '', sortable: false, csv: false, align: 'right',
            render: (r) => (!sells && R.worksAt(pl.id, user)
              ? `<button type="button" class="btn btn-primary btn-sm" data-use="${r.medicineId}" ${r.qty ? '' : 'disabled'}>${icon('clipboard-pen')}Record use</button> <button type="button" class="btn btn-ghost btn-sm" data-back="${r.medicineId}" title="Send unused items back to the store" ${r.qty ? '' : 'disabled'}>${icon('undo-2')}</button>`
              : `<button type="button" class="btn btn-secondary btn-sm" data-inspect="${r.medicineId}">${icon('layers')}Batches</button>`)
          }
        ];
        const table = dataTable({
          rows: list, pageSize: 20,
          empty: emptyState('package-open', S.q ? `No items match “${S.q}”` : `Nothing at ${pl.name} in this filter`, S.q || anyFilter ? 'Clear search or switch quick filters to view all shelf stock.' : 'Ask the store — what it sends shows here once you confirm it arrived.'),
          columns: cols,
          onRowClick: (r) => details(r, pl, user, draw)
        });
        bodyHost.innerHTML = '';
        bodyHost.appendChild(table.el);

        const expBtn = view.querySelector('[data-export]');
        if (expBtn) expBtn.onclick = () => { exportTable(`nallam-my-stock-${pl.code?.toLowerCase() || pl.id}-${ymd()}.csv`, cols, table.getRows()); toast('My Stock CSV exported.'); };
      } else {
        if (!list.length) {
          bodyHost.innerHTML = emptyState('package-open', S.q ? `No items match “${S.q}”` : `Nothing at ${pl.name} in this filter`, S.q || anyFilter ? 'Clear search or try another filter.' : 'Ask the store — what it sends shows here once you confirm it arrived.');
        } else {
          const grouped = TYPE_ORDER
            .filter((t) => SEC_META[t])
            .map((t) => ({ t, meta: SEC_META[t], items: list.filter((r) => r.type === t) }))
            .filter((g) => g.items.length > 0);

          if (grouped.length > 1 && !S.typeFilter && !S.subFilter) {
            bodyHost.innerHTML = `<div class="card-body inv-cards-wrap">${grouped.map(({ meta, items }) => `
              <div class="inv-section-group">
                <div class="inv-sg-head">
                  <div><h3 class="inv-sg-title">${zoneSVG(meta.svg)}<span>${meta.title} (${items.length})</span></h3><p class="muted small">${meta.desc}</p></div>
                </div>
                <div class="inv-grid">${items.map(cardHTML).join('')}</div>
              </div>`).join('')}</div>`;
          } else {
            bodyHost.innerHTML = `<div class="card-body inv-cards-wrap"><div class="inv-grid">${list.map(cardHTML).join('')}</div></div>`;
          }
        }

        const csvCols = [
          { key: 'type', label: 'Type', value: (r) => typeLabel(r.type) },
          { key: 'name', label: 'Item', value: (r) => r.name },
          { key: 'sub', label: 'Details', value: (r) => r.sub },
          { key: 'group', label: 'Category', value: (r) => r.group },
          { key: 'qty', label: `${pl.name} Qty`, value: (r) => r.qty },
          { key: 'expired', label: 'Expired Qty', value: (r) => r.expired },
          { key: 'store', label: 'Central Store Qty', value: (r) => r.storeReserve },
          { key: 'nextExp', label: 'Next Expiry', value: (r) => r.nextExp || '' },
          { key: 'status', label: 'Shelf Status', value: (r) => r.shelfStatus }
        ];
        const expBtn = view.querySelector('[data-export]');
        if (expBtn) expBtn.onclick = () => { exportTable(`nallam-my-stock-${pl.code?.toLowerCase() || pl.id}-${ymd()}.csv`, csvCols, list); toast('My Stock CSV exported.'); };
      }

      bodyHost.querySelectorAll('[data-inspect], [data-open-row]').forEach((el) => {
        el.addEventListener('click', (e) => {
          if (e.target.closest('[data-use]') || e.target.closest('[data-back]') || e.target.closest('a')) return;
          const mid = el.dataset.inspect || el.dataset.openRow;
          const r = rows.find((x) => x.medicineId === mid);
          if (r) details(r, pl, user, draw);
        });
      });
      bodyHost.querySelectorAll('[data-use]').forEach((btn) => {
        btn.addEventListener('click', (e) => { e.stopPropagation(); useDialog(pl, btn.dataset.use, user, draw); });
      });
      bodyHost.querySelectorAll('[data-back]').forEach((btn) => {
        btn.addEventListener('click', (e) => { e.stopPropagation(); backDialog(pl, btn.dataset.back, user, draw); });
      });

      renderSuggestions();
      refreshIcons(bodyHost);
    };

    // Toolbar & filter bindings
    view.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => { S.mode = b.dataset.mode; draw(); }; });
    view.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => { S.typeFilter = S.typeFilter === b.dataset.t ? '' : b.dataset.t; S.subFilter = ''; draw(); }; });
    view.querySelectorAll('[data-sub]').forEach((b) => {
      b.onclick = () => {
        if (b.hasAttribute('data-type-reset')) S.typeFilter = '';
        S.subFilter = b.dataset.sub;
        draw();
      };
    });
    view.querySelectorAll('[data-qchip]').forEach((b) => {
      b.onclick = () => {
        S.quickFilter = S.quickFilter === b.dataset.qchip ? '' : b.dataset.qchip;
        updateResults();
      };
    });
    view.querySelector('[data-f="group"]')?.addEventListener('change', (e) => { S.groupFilter = e.target.value; updateResults(); });
    view.querySelector('[data-f="storage"]')?.addEventListener('change', (e) => { S.storageFilter = e.target.value; updateResults(); });
    view.querySelector('[data-f="sort"]')?.addEventListener('change', (e) => { S.sortBy = e.target.value; updateResults(); });
    view.querySelector('[data-clear]')?.addEventListener('click', () => {
      S.zone = 'ALL'; S.typeFilter = ''; S.subFilter = ''; S.groupFilter = ''; S.storageFilter = ''; S.quickFilter = ''; S.q = '';
      sugOpen = false; tipsVisible = false; sugIndex = -1;
      draw();
    });

    const qIn = view.querySelector('[data-f="q"]');
    const debouncedUpdate = debounce(() => { updateResults(); }, 110);
    qIn?.addEventListener('focus', () => { sugOpen = true; renderSuggestions(); });
    qIn?.addEventListener('blur', () => {
      setTimeout(() => { sugOpen = false; tipsVisible = false; sugIndex = -1; renderSuggestions(); }, 140);
    });
    qIn?.addEventListener('input', () => {
      S.q = qIn.value;
      sugOpen = true;
      sugIndex = -1;
      debouncedUpdate();
    });
    qIn?.addEventListener('keydown', (e) => {
      const sugRows = [...view.querySelectorAll('[data-sug-open]')];
      if (e.key === 'ArrowDown' && sugRows.length) {
        e.preventDefault();
        sugOpen = true;
        sugIndex = (sugIndex + 1) % sugRows.length;
        sugRows.forEach((el, i) => el.classList.toggle('is-active', i === sugIndex));
      } else if (e.key === 'ArrowUp' && sugRows.length) {
        e.preventDefault();
        sugIndex = sugIndex <= 0 ? sugRows.length - 1 : sugIndex - 1;
        sugRows.forEach((el, i) => el.classList.toggle('is-active', i === sugIndex));
      } else if (e.key === 'Enter') {
        if (sugIndex >= 0 && sugRows[sugIndex]) {
          e.preventDefault();
          saveRecentQuery(S.q);
          const mid = sugRows[sugIndex].dataset.sugOpen;
          const r = rows.find((x) => x.medicineId === mid);
          sugOpen = false; tipsVisible = false; sugIndex = -1;
          renderSuggestions();
          if (r) details(r, pl, user, draw);
        } else {
          saveRecentQuery(S.q);
          sugOpen = false; tipsVisible = false;
          renderSuggestions();
        }
      } else if (e.key === 'Escape') {
        if (sugOpen || tipsVisible) { sugOpen = false; tipsVisible = false; sugIndex = -1; renderSuggestions(); }
        else if (S.q) { S.q = ''; qIn.value = ''; updateResults(); }
      }
    });

    view.querySelector('[data-clear-q]')?.addEventListener('click', () => {
      S.q = '';
      if (qIn) { qIn.value = ''; qIn.focus(); }
      sugIndex = -1;
      updateResults();
    });
    view.querySelector('[data-tips-btn]')?.addEventListener('mousedown', (e) => {
      e.preventDefault();
      tipsVisible = !tipsVisible;
      sugOpen = tipsVisible;
      if (tipsVisible) qIn?.focus();
      renderSuggestions();
    });

    updateResults();
    refreshIcons(view);
  };

  draw();
}

/** Shelf & Batch breakdown inspector modal (mirrors Store Stock inspector UI). */
function details(r, pl, user, redraw) {
  const sells = pl.use === 'SELL';
  const canAct = !sells && R.worksAt(pl.id, user);
  const canReq = R.canAsk(user);

  openModal({
    title: r.name,
    subtitle: `${typeLabel(r.type)} · ${esc(r.sub)}`,
    size: 'lg',
    body: `
      <div class="inv-qt-head" style="margin-bottom:14px">
        <div class="inv-med-well ${r.storageMeta.key === 'cold' ? 'is-cold' : ''}">
          ${medFormSVG(r.med, r.group, { size: 'md', cold: r.storageMeta.key === 'cold', name: r.name, genericName: r.generic, itemType: r.type })}
        </div>
        <div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <span class="type-tag t-${SEC_META[r.type]?.k || 'medicine'}">${icon(ITEM_TYPES[r.type].icon)}${esc(typeLabel(r.type))}</span>
            <span class="inv-storage-chip is-${r.storageMeta.key}">${storageMiniSVG(r.storageMeta.key)}${esc(r.storageMeta.label)}</span>
            ${statePillFor(r.shelfStatus)}
          </div>
          <div class="muted small mt-1">${esc(r.group)}${r.manufacturer ? ` · ${esc(r.manufacturer)}` : ''}${r.code ? ` · <span class="mono">${esc(r.code)}</span>` : ''}${r.packsText ? ` · ${esc(r.packsText)}` : ''}</div>
        </div>
      </div>

      <div class="ss-split-box mb-2">
        <div class="ss-split-col">
          <span class="ss-col-lbl">Usable at ${esc(pl.name)}</span>
          <strong class="ss-col-val">${fmtNum(r.qty)} ${esc(r.unit)}</strong>
          ${r.level ? `<span class="ss-col-sub">Reorder at ${fmtNum(r.level)}</span>` : ''}
        </div>
        <div class="ss-split-div" aria-hidden="true">${icon('arrow-left-right')}</div>
        <div class="ss-split-col is-dest">
          <span class="ss-col-lbl">Central Store Reserve</span>
          <strong class="ss-col-val">${fmtNum(r.storeReserve)} ${esc(r.unit)}</strong>
          ${r.onWay ? `<span class="ss-col-sub">${fmtNum(r.onWay)} on the way</span>` : ''}
        </div>
        ${r.expired > 0 ? `<div class="ss-split-col"><span class="ss-col-lbl text-danger">Expired / Quarantined</span><strong class="ss-col-val text-danger">${fmtNum(r.expired)} ${esc(r.unit)}</strong></div>` : ''}
      </div>

      ${r.batches.length ? `<div class="table-scroll"><table class="table dense"><thead><tr><th>Batch #</th><th>Expiry</th><th class="ta-right">On shelf</th><th class="ta-right">${sells ? 'MRP' : 'PTR'}</th><th>Eligibility</th></tr></thead><tbody>
        ${r.batches.map((b) => {
          const blocked = b.status === 'EXPIRED' || b.status === 'QUARANTINED';
          return `<tr>
            <td class="mono strong">${esc(b.batchNo)}</td>
            <td>${expCellHTML(b.expiryDate)}</td>
            <td class="ta-right strong mono">${fmtNum(b.qty)} ${esc(r.unit)}</td>
            <td class="ta-right mono">${(sells ? b.mrp : b.ptr) ? fmtINR(sells ? b.mrp : b.ptr) : '—'}</td>
            <td>${blocked ? pillHTML(`Blocked — ${String(b.status).toLowerCase()}`, 'danger', 'shield-off') : pillHTML('Usable (FEFO)', 'ok', 'check-circle-2')}</td>
          </tr>`;
        }).join('')}
      </tbody></table></div>
      <p class="muted small mt-1">${sells ? 'Sales & Ward Indents issue earliest-expiry batches first (FEFO).' : 'Uses and returns pick earliest-expiry batches first (FEFO).'}</p>`
      : emptyState('package-open', 'No batches at this location', 'Request replenishment from Central Store.')}`,
    footer: [
      { label: 'Close', onClick: (c) => c() },
      ...(canAct && r.qty > 0 ? [
        { label: 'Send back', cls: 'btn-secondary', icon: 'undo-2', onClick: (c) => { c(); backDialog(pl, r.medicineId, user, redraw); } },
        { label: 'Record use', cls: 'btn-primary', icon: 'clipboard-pen', onClick: (c) => { c(); useDialog(pl, r.medicineId, user, redraw); } }
      ] : []),
      ...(sells && canReq ? [
        { label: 'Ask Central Store', cls: 'btn-primary', icon: 'plus', onClick: (c) => { c(); newRequest(user, myPlaces(user), redraw, pl.id); } }
      ] : [])
    ]
  });
}

export function useDialog(pl, medicineId, user, done) {
  const forPatient = usesForPatient(pl.id);
  const row = R.placeStock(pl.id).find((r) => r.medicineId === medicineId);
  let admissionId = '';
  openModal({
    title: `Record use — ${medName(medicineId)}`, subtitle: `${esc(pl.name)} has ${fmtNum(row?.qty || 0)} ${esc(unitOf(medicineId))}. Stock goes down, earliest expiry first.`, size: 'md',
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
    } }]
  });
}

function backDialog(pl, medicineId, user, done) {
  const row = R.placeStock(pl.id).find((r) => r.medicineId === medicineId);
  openModal({
    title: `Send back to the store — ${medName(medicineId)}`, subtitle: 'Only unused, unopened items.', size: 'sm',
    body: `<div class="field"><label>How many</label><input class="input" type="number" min="1" max="${row?.qty || 0}" step="1" data-q value="${row?.qty || 1}"></div><div class="field mt-1"><label>Reason <span class="req">*</span></label><input class="input" data-r placeholder="e.g. Not needed any more"></div>`,
    footer: [{ label: 'Cancel', onClick: (c) => c() }, { label: 'Send back', cls: 'btn-primary', icon: 'undo-2', onClick: (c, w) => {
      try { R.returnToStore({ placeId: pl.id, medicineId, qty: w.querySelector('[data-q]').value, reason: w.querySelector('[data-r]').value }, user); c(); toast('Sent back to the store.', 'success'); done?.(); } catch (e) { toast(e.message, 'error'); }
    } }]
  });
}

function usedTab(host, pl) {
  const list = R.uses((u) => u.placeId === pl.id);
  const table = dataTable({
    rows: list, pageSize: 20, sort: { key: 'at', dir: 'desc' }, empty: emptyState('clipboard-list', 'Nothing recorded yet', 'Use “Record use” on an item when it is used.'),
    columns: [
      { key: 'at', label: 'When', render: (u) => `${fmtDateTime(u.at)}<div class="cell-sub">${esc(userName(u.by))}</div>` },
      { key: 'medicineId', label: 'Item', value: (u) => medName(u.medicineId), render: (u) => `<div class="inv-tbl-med"><div class="inv-tbl-ic">${itemThumb(u.medicineId)}</div><div><div class="cell-main">${esc(medName(u.medicineId))}</div><div class="cell-sub">${u.batches.map((b) => esc(b.batchNo)).join(', ')}</div></div></div>` },
      { key: 'qty', label: 'Qty', align: 'right', render: (u) => `${fmtNum(u.qty)} ${esc(unitOf(u.medicineId))}` },
      { key: 'purpose', label: 'Used for', value: (u) => R.USE_PURPOSE[u.purpose], render: (u) => `${esc(R.USE_PURPOSE[u.purpose])}${u.patientId ? `<div class="cell-sub">${esc(patientName(u.patientId))} · ${esc(u.admissionId)}</div>` : ''}` },
      { key: 'note', label: 'Note', render: (u) => `<span class="small">${esc(u.note || '')}</span>` },
      { key: 'billed', label: 'IP bill', render: (u) => (u.purpose === 'PATIENT' ? (u.billed ? pillHTML('Charged', 'ok', 'check-circle-2') : pillHTML('Not charged yet', 'neutral', 'clock')) : '<span class="muted">—</span>') }
    ]
  });
  host.innerHTML = ''; host.appendChild(table.el);
}

function reqTab(host, pl, user, redraw) {
  const list = R.requests((r) => r.placeId === pl.id);
  const table = dataTable({
    rows: list, pageSize: 15, sort: { key: 'at', dir: 'desc' }, onRowClick: (r) => openRequest(r.id, user, redraw), empty: emptyState('inbox', 'No requests yet', 'Use “Ask the store”.'),
    columns: [
      { key: 'id', label: 'Request', render: (r) => `<span class="mono strong">${esc(r.id)}</span>` },
      { key: 'at', label: 'Asked', render: (r) => `${fmtDateTime(r.at)}<div class="cell-sub">${esc(userName(r.by))}</div>` },
      { key: 'lines', label: 'Items', sortable: false, render: (r) => `<span class="small">${esc(R.describe(r)).slice(0, 120)}</span>` },
      { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) },
      { key: '', label: '', sortable: false, align: 'right', render: (r) => (r.status === 'ISSUED' && R.worksAt(pl.id, user) ? `<button type="button" class="btn btn-primary btn-sm" data-recv="${r.id}">${icon('package-check')}Confirm arrival</button>` : '') }
    ]
  });
  host.innerHTML = ''; host.appendChild(table.el);
  host.addEventListener('click', (e) => { const b = e.target.closest('[data-recv]'); if (b) { e.stopPropagation(); receiveDialog(b.dataset.recv, user, redraw); } });
}
