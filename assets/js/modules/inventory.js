// Module 2 — Store Stocks: Segregated inventory workbench & medicine-level detail
import { store } from '../data-service.js';
import { currentUser, can } from '../auth.js';
import { PHARMACY, STORE_LOC, inventoryKPIs, medicineStockMap, stockStatus, batchStatus, batchBalance, daysUntil, fefoBatches, supplierName, userName, ledger, locationName, expiryThreshold } from '../calculations.js';
import { transferStock } from '../services.js';
import { badge, dataTable, exportTable, emptyState, openModal, movementBadge, dl } from '../components.js';
import { toast } from '../notifications.js';
import { esc, icon, fmtNum, fmtINR, fmtCompactINR, fmtDate, fmtDateTime, debounce, refreshIcons } from '../utils.js';
import { setMeta } from '../app.js';
import { navigate } from '../router.js';
import { medFormSVG, zoneSVG, classifyStorage, storageMiniSVG } from '../store-svg.js';

const FORM_ORDER = ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Drops', 'Cream', 'IV Fluid', 'Consumable'];

function safePurchasePacks(med, qty) {
  const conv = Number(med.conversion) || 0;
  if (conv <= 1 || !qty) return '';
  const unitLabel = String(med.purchaseUnit || 'Box').split('(')[0].trim();
  const packs = qty / conv;
  const formatted = packs >= 10 ? Math.round(packs) : Math.round(packs * 10) / 10;
  return `≈ ${fmtNum(formatted)} ${unitLabel}${formatted === 1 ? '' : unitLabel.endsWith('x') ? 'es' : 's'}`;
}

function storeBatchesFEFO(mid) {
  return fefoBatches(mid, STORE_LOC()).filter((b) => batchStatus(b) !== 'EXPIRED');
}

export function renderOverview(view, params, query) {
  let zone = query.zone || 'all';
  if (query.status === 'LOW_STOCK' || query.status === 'OUT_OF_STOCK') zone = 'refill';
  let formFilter = '';
  let storageFilter = '';
  let statusFilter = query.status || '';
  let catFilter = query.category || '';
  let searchQ = query.q || '';
  let displayMode = 'cards'; // 'cards' | 'table'

  const user = currentUser();

  const computeSnapshot = () => {
    const k = inventoryKPIs();
    const map = medicineStockMap();
    const allMeds = store.all('medicines').filter((m) => m.active);
    const PH = PHARMACY();
    const ST = STORE_LOC();

    let storeUnits = 0, storeSkus = 0, storeVal = 0;
    let pharmUnits = 0, pharmSkus = 0, pharmVal = 0, pharmLowRefill = 0;
    let vaultUnits = 0, vaultVal = 0, vaultSkus = 0;

    const enriched = allMeds.map((m) => {
      const s = map[m.id] || { onHand: 0, available: 0, pharmacy: 0, store: 0, expired: 0, quarantined: 0, batchCount: 0, value: 0, nearestExpiry: null, nearExpiryQty: 0 };
      const st = stockStatus(m, s.available);
      const storageMeta = classifyStorage(m.storage);
      const needsShelfRefill = s.pharmacy <= Number(m.reorderLevel || 0) && s.store > 0;
      const needsSupplierReorder = (st === 'LOW_STOCK' || st === 'OUT_OF_STOCK') && s.store <= 0;
      const blockedQty = (s.expired || 0) + (s.quarantined || 0);
      const hasVaultRisk = blockedQty > 0 || (s.nearExpiryQty || 0) > 0;

      // Compute PTR split across Pharmacy vs Central Store vs Held-Back
      let mStoreVal = 0, mPharmVal = 0, mVaultVal = 0;
      for (const b of store.all('batches')) {
        if (b.medicineId !== m.id) continue;
        const bs = batchStatus(b);
        const tot = batchBalance(b.id);
        if (tot <= 0) continue;
        if (bs === 'EXPIRED' || bs === 'QUARANTINED') {
          mVaultVal += tot * b.ptr;
        } else if (bs !== 'RETURNED') {
          mStoreVal += batchBalance(b.id, ST) * b.ptr;
          mPharmVal += batchBalance(b.id, PH) * b.ptr;
          if (bs === 'NEAR_EXPIRY') mVaultVal += tot * b.ptr;
        }
      }

      if (s.store > 0) { storeUnits += s.store; storeSkus++; storeVal += mStoreVal; }
      if (s.pharmacy > 0) { pharmUnits += s.pharmacy; pharmSkus++; pharmVal += mPharmVal; }
      if (needsShelfRefill) pharmLowRefill++;
      if (hasVaultRisk) { vaultUnits += blockedQty + (s.nearExpiryQty || 0); vaultSkus++; vaultVal += mVaultVal; }

      return {
        m, s, st, storageMeta,
        needsShelfRefill,
        needsSupplierReorder,
        blockedQty,
        hasVaultRisk,
        storeVal: mStoreVal,
        pharmVal: mPharmVal,
        vaultVal: mVaultVal
      };
    });

    const formsCount = {};
    for (const item of enriched) {
      const f = item.m.form || 'Other';
      formsCount[f] = (formsCount[f] || 0) + 1;
    }

    return {
      k, enriched, formsCount,
      storeUnits, storeSkus, storeVal,
      pharmUnits, pharmSkus, pharmVal, pharmLowRefill,
      vaultUnits, vaultSkus, vaultVal,
      refillCount: enriched.filter((x) => x.needsShelfRefill || x.st === 'LOW_STOCK' || x.st === 'OUT_OF_STOCK').length,
      outCount: enriched.filter((x) => x.st === 'OUT_OF_STOCK').length
    };
  };

  function quickTransferModal(med, onDone) {
    const batches = storeBatchesFEFO(med.id);
    if (!batches.length) {
      toast(`${med.brandName} has no usable batches in the Central Store.`, 'error');
      return;
    }
    const s = medicineStockMap()[med.id] || { pharmacy: 0, store: 0 };
    const suggestedQty = Math.min(s.store, Math.max((med.reorderLevel || 10) * 2 - s.pharmacy, med.reorderLevel || 10, 1));
    let selectedBatchId = batches[0].id;
    let qtyVal = suggestedQty;

    const staff = store.all('users').filter((u) => u.active && u.role === 'PHARMACY_STAFF');
    openModal({
      title: `Transfer to Pharmacy · ${esc(med.brandName)}`,
      size: 'md',
      body: `
        <div class="inv-qt-head">
          <div class="inv-med-well sm">${medFormSVG(med.form, med.category, { size: 'sm', cold: classifyStorage(med.storage).key === 'cold' })}</div>
          <div>
            <strong>${esc(med.brandName)}</strong>
            <div class="muted small">${esc(med.genericName)} · ${esc(med.packSize || med.dispensingUnit)}</div>
          </div>
        </div>
        <div class="inv-qt-split">
          <div><span class="muted small">Central Store</span><strong>${fmtNum(s.store)} ${esc(med.dispensingUnit)}</strong></div>
          <div class="inv-qt-arrow">${icon('arrow-right')}</div>
          <div><span class="muted small">Pharmacy Shelf</span><strong>${fmtNum(s.pharmacy)} ${esc(med.dispensingUnit)}</strong></div>
        </div>
        <div class="form-grid mt-2">
          <div class="field col-12">
            <label>Source batch (Central Store FEFO)</label>
            <select class="input" data-qt-batch>
              ${batches.map((b) => `<option value="${b.id}">${esc(b.batchNo)} · Exp ${fmtDate(b.expiryDate)} · Store bal ${fmtNum(batchBalance(b.id, STORE_LOC()))}</option>`).join('')}
            </select>
          </div>
          <div class="field col-6">
            <label>Transfer qty (${esc(med.dispensingUnit)})</label>
            <input class="input" type="number" min="1" max="${batchBalance(selectedBatchId, STORE_LOC())}" step="1" data-qt-qty value="${qtyVal}">
          </div>
          <div class="field col-6">
            <label>Received at pharmacy by</label>
            <select class="input" data-qt-rcv>
              <option value="">Select staff (optional)…</option>
              ${staff.map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field col-12">
            <label>Remarks</label>
            <input class="input" data-qt-rem value="Shelf refill from Store Stocks">
          </div>
        </div>`,
      footer: [
        { label: 'Cancel', cls: 'btn-ghost', onClick: (c) => c() },
        {
          label: 'Transfer to Pharmacy',
          icon: 'arrow-right-left',
          cls: 'btn-primary',
          onClick: (close) => {
            const bid = document.querySelector('[data-qt-batch]')?.value;
            const q = Number(document.querySelector('[data-qt-qty]')?.value || 0);
            const rcv = document.querySelector('[data-qt-rcv]')?.value || '';
            const rem = document.querySelector('[data-qt-rem]')?.value || '';
            if (q <= 0) { toast('Enter a valid transfer quantity.', 'error'); return; }
            try {
              const t = transferStock({ items: [{ batchId: bid, qty: q }], receivedBy: rcv, remarks: rem }, user);
              toast(`${t.id} completed · moved ${fmtNum(q)} ${med.dispensingUnit} to Pharmacy Shelf.`);
              close();
              onDone();
            } catch (err) {
              toast(err.message, 'error');
            }
          }
        }
      ]
    });
    const batchSel = document.querySelector('[data-qt-batch]');
    const qtyInput = document.querySelector('[data-qt-qty]');
    batchSel?.addEventListener('change', () => {
      const avail = batchBalance(batchSel.value, STORE_LOC());
      if (qtyInput) {
        qtyInput.max = String(avail);
        if (Number(qtyInput.value) > avail) qtyInput.value = String(avail);
      }
    });
  }

  function render() {
    const snap = computeSnapshot();
    const categories = store.all('categories');
    const orderedForms = [
      ...FORM_ORDER.filter((f) => snap.formsCount[f]),
      ...Object.keys(snap.formsCount).filter((f) => !FORM_ORDER.includes(f))
    ];

    // Apply 3-axis filtering
    let list = snap.enriched.filter((x) => {
      if (zone === 'store' && x.s.store <= 0) return false;
      if (zone === 'pharmacy' && x.s.pharmacy <= 0 && x.s.store <= 0) return false;
      if (zone === 'refill' && !x.needsShelfRefill && x.st !== 'LOW_STOCK' && x.st !== 'OUT_OF_STOCK') return false;
      if (zone === 'vault' && !x.hasVaultRisk) return false;
      if (formFilter && x.m.form !== formFilter) return false;
      if (storageFilter && x.storageMeta.key !== storageFilter) return false;
      if (catFilter && x.m.category !== catFilter) return false;
      if (statusFilter && x.st !== statusFilter) return false;
      if (searchQ) {
        const needle = searchQ.toLowerCase();
        const hay = `${x.m.brandName} ${x.m.genericName} ${x.m.composition || ''} ${x.m.code} ${x.m.barcode || ''} ${x.m.manufacturer || ''}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    // Zone-specific intuitive sorting
    if (zone === 'store') list.sort((a, b) => b.storeVal - a.storeVal || b.s.store - a.s.store);
    else if (zone === 'pharmacy') list.sort((a, b) => (a.needsShelfRefill ? -1 : 1) - (b.needsShelfRefill ? -1 : 1) || a.s.pharmacy - b.s.pharmacy);
    else if (zone === 'refill') list.sort((a, b) => (a.needsShelfRefill ? -1 : 1) - (b.needsShelfRefill ? -1 : 1) || a.s.available - b.s.available);
    else if (zone === 'vault') list.sort((a, b) => b.blockedQty - a.blockedQty || (a.s.nearestExpiry || '9999').localeCompare(b.s.nearestExpiry || '9999'));
    else list.sort((a, b) => (a.st === 'OUT_OF_STOCK' ? 0 : a.st === 'LOW_STOCK' ? 1 : 2) - (b.st === 'OUT_OF_STOCK' ? 0 : b.st === 'LOW_STOCK' ? 1 : 2) || a.m.brandName.localeCompare(b.m.brandName));

    // Single guided prompt banner (calm, high-signal)
    let promptHtml = '';
    if (snap.pharmLowRefill > 0 && zone !== 'refill') {
      promptHtml = `<div class="inv-prompt is-warn">
        <div class="inv-prompt-txt">${icon('arrow-right-left')}<div><strong>${fmtNum(snap.pharmLowRefill)} ${snap.pharmLowRefill === 1 ? 'medicine is' : 'medicines are'} low on the Pharmacy Shelf</strong> — bulk packs are already available in the Central Store to transfer.</div></div>
        <button class="btn btn-secondary btn-sm" data-goto-zone="refill">Review refill queue</button>
      </div>`;
    } else if (snap.outCount > 0 && zone !== 'refill') {
      promptHtml = `<div class="inv-prompt is-danger">
        <div class="inv-prompt-txt">${icon('alert-triangle')}<div><strong>${fmtNum(snap.outCount)} ${snap.outCount === 1 ? 'medicine has' : 'medicines have'} zero sellable stock</strong> across both Central Store &amp; Pharmacy Shelf.</div></div>
        <button class="btn btn-secondary btn-sm" data-goto-zone="refill">View shortages</button>
      </div>`;
    }

    const totalStoreAndPharm = Math.max(snap.storeUnits + snap.pharmUnits, 1);
    const storeSharePct = Math.round((snap.storeUnits / totalStoreAndPharm) * 100);
    const pharmSharePct = 100 - storeSharePct;

    view.innerHTML = `
      <div class="page-head inv-top-bar">
        <div>
          <p class="muted" style="margin:0">Segregated live stock across <strong>Central Store</strong> (bulk reserve), <strong>Pharmacy Counter</strong> (sellable shelf), and <strong>Quarantine / Expiry Vault</strong>.</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary" data-export>${icon('download')}Export CSV</button>
          ${can('store.transfer') ? `<a class="btn btn-secondary" href="#/transfers">${icon('arrow-right-left')}Transfers</a>` : ''}
          ${can('pharmacy.bill') ? `<a class="btn btn-secondary" href="#/pharmacy/bill">${icon('shopping-bag')}Pharmacy Sale</a>` : ''}
          ${can('grn.create') ? `<a class="btn btn-primary" href="#/grn/new">${icon('plus')}Receive Stock</a>` : ''}
        </div>
      </div>

      <section class="inv-zones" aria-label="Stock segregation zones">
        <button type="button" class="inv-zone-card ${zone === 'all' ? 'active' : ''}" data-zone="all">
          <div class="inv-zone-ic tone-teal">${zoneSVG('all')}</div>
          <div class="inv-zone-body">
            <span class="inv-zone-lbl">All Sellable Stock</span>
            <strong class="inv-zone-val">${fmtNum(snap.k.available)} <small>units</small></strong>
            <span class="inv-zone-sub">${fmtNum(snap.k.medicines)} active items · ${fmtCompactINR(snap.k.value)}</span>
          </div>
        </button>

        <button type="button" class="inv-zone-card ${zone === 'store' ? 'active' : ''}" data-zone="store">
          <div class="inv-zone-ic tone-navy">${zoneSVG('store')}</div>
          <div class="inv-zone-body">
            <span class="inv-zone-lbl">Central Store Reserve</span>
            <strong class="inv-zone-val">${fmtNum(snap.storeUnits)} <small>units</small></strong>
            <span class="inv-zone-sub">${fmtNum(snap.storeSkus)} items in bulk · ${fmtCompactINR(snap.storeVal)}</span>
          </div>
        </button>

        <button type="button" class="inv-zone-card ${zone === 'pharmacy' ? 'active' : ''}" data-zone="pharmacy">
          <div class="inv-zone-ic tone-ok">${zoneSVG('pharmacy')}</div>
          <div class="inv-zone-body">
            <span class="inv-zone-lbl">Pharmacy Counter</span>
            <strong class="inv-zone-val">${fmtNum(snap.pharmUnits)} <small>units</small></strong>
            <span class="inv-zone-sub">${snap.pharmLowRefill ? `<span class="inv-txt-warn">${snap.pharmLowRefill} low on shelf</span> · ` : ''}${fmtCompactINR(snap.pharmVal)}</span>
          </div>
        </button>

        <button type="button" class="inv-zone-card ${zone === 'vault' ? 'active' : ''}" data-zone="vault">
          <div class="inv-zone-ic tone-danger">${zoneSVG('vault')}</div>
          <div class="inv-zone-body">
            <span class="inv-zone-lbl">Expiring &amp; Held Back</span>
            <strong class="inv-zone-val">${fmtNum(snap.k.near + snap.k.expired)} <small>batches</small></strong>
            <span class="inv-zone-sub">${snap.k.near} expiring · ${snap.k.expired} expired / held · ${fmtCompactINR(snap.vaultVal)}</span>
          </div>
        </button>
      </section>

      <div class="inv-distribution card-flat">
        <div class="inv-dist-head">
          <span><strong>Stock Segregation Split</strong> · Only Pharmacy Counter stock can be billed to patients</span>
          <span class="inv-dist-nums">
            <span class="inv-dot store"></span>Central Store <strong>${storeSharePct}%</strong> (${fmtNum(snap.storeUnits)})
            <span class="inv-sep">·</span>
            <span class="inv-dot pharm"></span>Pharmacy Shelf <strong>${pharmSharePct}%</strong> (${fmtNum(snap.pharmUnits)})
          </span>
        </div>
        <div class="inv-dist-bar">
          <div class="inv-dist-seg store" style="width:${storeSharePct}%"></div>
          <div class="inv-dist-seg pharm" style="width:${pharmSharePct}%"></div>
        </div>
      </div>

      ${promptHtml}

      <section class="inv-workbench card">
        <div class="inv-seg-header">
          <div class="inv-seg-tabs" role="tablist">
            <button type="button" class="inv-seg-tab ${zone === 'all' ? 'active' : ''}" data-zone="all">All Stock <span class="inv-cnt">${snap.enriched.length}</span></button>
            <button type="button" class="inv-seg-tab ${zone === 'store' ? 'active' : ''}" data-zone="store">Central Store <span class="inv-cnt">${snap.storeSkus}</span></button>
            <button type="button" class="inv-seg-tab ${zone === 'pharmacy' ? 'active' : ''}" data-zone="pharmacy">Pharmacy Counter <span class="inv-cnt">${snap.pharmSkus}</span></button>
            <button type="button" class="inv-seg-tab ${zone === 'refill' ? 'active' : ''}" data-zone="refill">Refill &amp; Shortage <span class="inv-cnt ${snap.refillCount ? 'warn' : ''}">${snap.refillCount}</span></button>
            <button type="button" class="inv-seg-tab ${zone === 'vault' ? 'active' : ''}" data-zone="vault">Expiring &amp; Vault <span class="inv-cnt ${snap.vaultSkus ? 'danger' : ''}">${snap.vaultSkus}</span></button>
          </div>
          <div class="inv-view-toggle" role="group" aria-label="View mode">
            <button type="button" class="inv-vt-btn ${displayMode === 'cards' ? 'active' : ''}" data-mode="cards">${icon('layout-grid')}Cards</button>
            <button type="button" class="inv-vt-btn ${displayMode === 'table' ? 'active' : ''}" data-mode="table">${icon('list')}Table</button>
          </div>
        </div>

        <div class="inv-form-strip" role="group" aria-label="Filter by dosage form">
          <button type="button" class="inv-form-pill ${formFilter === '' ? 'active' : ''}" data-form="">
            <span>All forms</span>
            <span class="inv-fp-n">${snap.enriched.length}</span>
          </button>
          ${orderedForms.map((f) => `
            <button type="button" class="inv-form-pill ${formFilter === f ? 'active' : ''}" data-form="${esc(f)}">
              ${medFormSVG(f, '', { size: 'xs' })}
              <span>${esc(f)}</span>
              <span class="inv-fp-n">${snap.formsCount[f]}</span>
            </button>`).join('')}
        </div>

        <div class="toolbar inv-toolbar">
          <div class="search">${icon('search')}<input class="input" type="search" placeholder="Search brand, generic, composition, code or barcode…" data-f="q" value="${esc(searchQ)}"></div>
          <select class="input" data-f="category">
            <option value="">All therapeutic categories</option>
            ${categories.map((c) => `<option value="${esc(c)}" ${catFilter === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
          <select class="input" data-f="storage">
            <option value="">All storage zones</option>
            <option value="cold" ${storageFilter === 'cold' ? 'selected' : ''}>Cold chain (2–8°C)</option>
            <option value="cool" ${storageFilter === 'cool' ? 'selected' : ''}>Cool / Light-protected (&lt;25°C)</option>
            <option value="ambient" ${storageFilter === 'ambient' ? 'selected' : ''}>Room / Dry (&lt;30°C)</option>
          </select>
          <select class="input" data-f="status">
            <option value="">Any stock level</option>
            <option value="IN_STOCK" ${statusFilter === 'IN_STOCK' ? 'selected' : ''}>In stock</option>
            <option value="LOW_STOCK" ${statusFilter === 'LOW_STOCK' ? 'selected' : ''}>Low stock</option>
            <option value="OUT_OF_STOCK" ${statusFilter === 'OUT_OF_STOCK' ? 'selected' : ''}>Out of stock</option>
          </select>
          ${(formFilter || storageFilter || catFilter || statusFilter || searchQ) ? `<button class="btn btn-ghost btn-sm" data-clear>${icon('x')}Reset</button>` : ''}
        </div>

        <div data-results></div>
      </section>`;

    renderResults(list, zone);
    bindEvents(list);
    refreshIcons(view);
  }

  function cardHTML(x, activeZone) {
    const { m, s, st, storageMeta, needsShelfRefill, blockedQty } = x;
    const totalLoc = Math.max(s.store + s.pharmacy, 1);
    const storePct = Math.round((s.store / totalLoc) * 100);
    const pharmPct = s.store + s.pharmacy > 0 ? 100 - storePct : 0;
    const dExp = s.nearestExpiry ? daysUntil(s.nearestExpiry) : null;
    const isCold = storageMeta.key === 'cold';
    const bulkPacks = safePurchasePacks(m, s.store);
    const showTransfer = can('store.transfer') && s.store > 0;

    let expHtml = '<span class="muted small">No active batches</span>';
    if (s.nearestExpiry) {
      if (dExp !== null && dExp <= expiryThreshold()) {
        expHtml = `<span class="inv-exp-pill warn">${icon('calendar-clock')}Exp in ${dExp}d (${fmtDate(s.nearestExpiry)})</span>`;
      } else {
        expHtml = `<span class="inv-exp-pill ok">FEFO Exp ${fmtDate(s.nearestExpiry)}</span>`;
      }
    }

    const heldNote = blockedQty > 0 ? ` · <span class="text-danger">${fmtNum(blockedQty)} held</span>` : '';

    return `<article class="inv-card ${st === 'OUT_OF_STOCK' ? 'is-out' : needsShelfRefill ? 'is-refill' : ''}" data-open-med="${m.id}">
      <div class="inv-card-top">
        <div class="inv-med-well ${isCold ? 'is-cold' : ''}">
          ${medFormSVG(m.form, m.category, { size: 'md', cold: isCold })}
          <span class="inv-form-cap" title="${esc(m.form)}">${esc(m.form)}</span>
        </div>
        <div class="inv-card-id">
          <div class="inv-card-title-row">
            <a class="inv-card-name" href="#/inventory/${m.id}" title="${esc(m.brandName)}">${esc(m.brandName)}</a>
            ${badge(st)}
          </div>
          <div class="inv-card-gen" title="${esc(m.genericName)}${m.packSize ? ` · ${esc(m.packSize)}` : ''}">${esc(m.genericName)}${m.packSize ? ` · ${esc(m.packSize)}` : ''}</div>
          <div class="inv-card-meta">
            <span class="inv-meta-cat" title="${esc(m.category)}">${esc(m.category)}</span>
            <span class="inv-storage-chip is-${storageMeta.key}" title="${esc(m.storage || '')}">${storageMiniSVG(storageMeta.key)}${esc(storageMeta.short)}</span>
          </div>
        </div>
      </div>

      <div class="inv-alloc">
        <div class="inv-alloc-labels">
          <span>
            <span class="inv-dot store"></span>Store <strong>${fmtNum(s.store)}</strong>
            ${bulkPacks ? `<small class="muted">(${esc(bulkPacks)})</small>` : ''}
          </span>
          <span>
            <span class="inv-dot pharm"></span>Pharmacy <strong>${fmtNum(s.pharmacy)}</strong>
            ${needsShelfRefill ? `<span class="inv-shelf-flag">Low</span>` : ''}
          </span>
        </div>
        <div class="inv-alloc-bar">
          ${s.store + s.pharmacy > 0
            ? `<div class="inv-alloc-seg store" style="width:${storePct}%"></div><div class="inv-alloc-seg pharm" style="width:${pharmPct}%"></div>`
            : `<div class="inv-alloc-empty"></div>`}
        </div>
      </div>

      <div class="inv-card-foot">
        <div class="inv-card-foot-l">
          ${expHtml}
          <span class="inv-val-txt">PTR ${fmtINR(activeZone === 'store' ? x.storeVal : activeZone === 'pharmacy' ? x.pharmVal : s.value, true)}${heldNote}</span>
        </div>
        <div class="inv-card-actions">
          ${showTransfer ? `<button type="button" class="btn btn-secondary btn-sm" data-qt="${m.id}">${icon('arrow-right-left')}Transfer</button>` : ''}
          ${can('pharmacy.bill') && s.pharmacy > 0 && !showTransfer ? `<a class="btn btn-secondary btn-sm" href="#/pharmacy/bill">${icon('shopping-bag')}Bill</a>` : ''}
          ${st === 'OUT_OF_STOCK' && can('grn.create') ? `<a class="btn btn-primary btn-sm" href="#/grn/new">${icon('plus')}Order</a>` : ''}
        </div>
      </div>
    </article>`;
  }

  function renderVaultView(host, items) {
    const batches = [];
    for (const x of items) {
      for (const b of store.all('batches')) {
        if (b.medicineId !== x.m.id) continue;
        const bs = batchStatus(b);
        const tot = batchBalance(b.id);
        if (tot <= 0) continue;
        if (!['QUARANTINED', 'EXPIRED', 'NEAR_EXPIRY'].includes(bs)) continue;
        const stQty = batchBalance(b.id, STORE_LOC());
        const phQty = batchBalance(b.id, PHARMACY());
        batches.push({ x, b, bs, tot, stQty, phQty, days: daysUntil(b.expiryDate) });
      }
    }
    batches.sort((a, b) => (a.bs === 'QUARANTINED' ? 0 : a.bs === 'EXPIRED' ? 1 : 2) - (b.bs === 'QUARANTINED' ? 0 : b.bs === 'EXPIRED' ? 1 : 2) || (a.days ?? 999) - (b.days ?? 999));

    if (!batches.length) {
      host.innerHTML = emptyState('shield-check', 'Quarantine & Expiry Vault is clean', 'No batches matching your filters are quarantined, expired, or nearing expiry.');
      return;
    }

    const quarantined = batches.filter((r) => r.bs === 'QUARANTINED');
    const expired = batches.filter((r) => r.bs === 'EXPIRED');
    const nearExp = batches.filter((r) => r.bs === 'NEAR_EXPIRY');

    const groupHTML = (title, badgeCls, desc, rows) => !rows.length ? '' : `
      <div class="inv-section-group">
        <div class="inv-sg-head">
          <div><h3 class="inv-sg-title"><span class="inv-sg-dot ${badgeCls}"></span>${title}</h3><p class="muted small">${desc}</p></div>
          <span class="badge badge-neutral">${rows.length} ${rows.length === 1 ? 'batch' : 'batches'}</span>
        </div>
        <div class="inv-vault-grid">
          ${rows.map((r) => `
            <article class="inv-vault-card is-${r.bs.toLowerCase()}" data-open-med="${r.x.m.id}">
              <div class="inv-vault-l">
                <div class="inv-med-well sm">${medFormSVG(r.x.m.form, r.x.m.category, { size: 'sm', cold: r.x.storageMeta.key === 'cold' })}</div>
                <div>
                  <a class="inv-card-name" href="#/inventory/${r.x.m.id}">${esc(r.x.m.brandName)}</a>
                  <div class="muted small">Batch <strong class="mono">${esc(r.b.batchNo)}</strong> · ${esc(supplierName(r.b.supplierId))}</div>
                  <div class="inv-vault-locs">
                    ${r.stQty > 0 ? `<span>Central Store: <strong>${fmtNum(r.stQty)}</strong></span>` : ''}
                    ${r.phQty > 0 ? `<span>Pharmacy: <strong>${fmtNum(r.phQty)}</strong></span>` : ''}
                  </div>
                </div>
              </div>
              <div class="inv-vault-r">
                ${badge(r.bs)}
                <strong>${fmtNum(r.tot)} ${esc(r.x.m.dispensingUnit)}</strong>
                <span class="muted small">${r.bs === 'EXPIRED' ? `Expired ${Math.abs(r.days)}d ago` : r.b.expiryDate ? `Exp ${fmtDate(r.b.expiryDate)} (${r.days}d)` : 'No expiry'} · ${fmtINR(r.tot * r.b.ptr, true)}</span>
              </div>
            </article>`).join('')}
        </div>
      </div>`;

    host.innerHTML = `<div class="card-body inv-cards-wrap">
      ${groupHTML('Quarantined Stock (Blocked)', 'danger', 'Frozen from billing and transfer until quality review or supplier return.', quarantined)}
      ${groupHTML('Expired Batches (Non-Sellable)', 'danger', 'Excluded from sellable stock — schedule supplier return or expiry write-off.', expired)}
      ${groupHTML(`Expiring Within ${expiryThreshold()} Days (FEFO Priority)`, 'warn', 'Move to front of pharmacy dispensing queue or return to distributor.', nearExp)}
    </div>`;
  }

  function renderResults(list, activeZone) {
    const host = view.querySelector('[data-results]');
    if (!host) return;

    if (displayMode === 'table') {
      const rows = list.map((x) => ({
        id: x.m.id,
        m: x.m,
        s: x.s,
        st: x.st,
        store: x.s.store,
        pharmacy: x.s.pharmacy,
        available: x.s.available,
        value: x.s.value,
        nearestExpiry: x.s.nearestExpiry || '9999-12-31',
        storageKey: x.storageMeta.key
      }));
      const tbl = dataTable({
        rows,
        pageSize: 20,
        empty: emptyState('package-open', 'No matching stock', 'Adjust your location zone, dosage form or search filter.'),
        onRowClick: (r) => navigate(`/inventory/${r.id}`),
        columns: [
          {
            key: 'brandName',
            label: 'Medicine & Form',
            value: (r) => r.m.brandName,
            render: (r) => `<div class="inv-tbl-med">
              <div class="inv-tbl-ic">${medFormSVG(r.m.form, r.m.category, { size: 'sm', cold: r.storageKey === 'cold' })}</div>
              <div>
                <div class="cell-main">${esc(r.m.brandName)}</div>
                <div class="cell-sub">${esc(r.m.genericName)} · ${esc(r.m.form)} · ${esc(r.m.packSize)}</div>
              </div>
            </div>`
          },
          { key: 'category', label: 'Category', value: (r) => r.m.category, render: (r) => `<span class="badge badge-neutral">${esc(r.m.category)}</span>` },
          {
            key: 'store',
            label: 'Central Store',
            align: 'right',
            render: (r) => `<strong class="mono">${fmtNum(r.store)}</strong><div class="cell-sub">${esc(safePurchasePacks(r.m, r.store) || r.m.dispensingUnit)}</div>`
          },
          {
            key: 'pharmacy',
            label: 'Pharmacy Shelf',
            align: 'right',
            render: (r) => `<strong class="mono">${fmtNum(r.pharmacy)}</strong><div class="cell-sub">Reorder ${fmtNum(r.m.reorderLevel)}</div>`
          },
          { key: 'available', label: 'Sellable Total', align: 'right', render: (r) => `<strong>${fmtNum(r.available)}</strong>` },
          {
            key: 'nearestExpiry',
            label: 'Next Expiry',
            render: (r) => {
              if (!r.s.nearestExpiry) return '<span class="muted">—</span>';
              const d = daysUntil(r.s.nearestExpiry);
              return `<span class="${d <= expiryThreshold() ? 'text-warning strong' : ''}">${fmtDate(r.s.nearestExpiry)}</span>`;
            }
          },
          { key: 'value', label: 'PTR Value', align: 'right', render: (r) => fmtINR(r.value, true) },
          { key: 'status', label: 'Status', value: (r) => r.st, render: (r) => badge(r.st) }
        ]
      });
      host.innerHTML = '';
      host.appendChild(tbl.el);
      return;
    }

    // Special rich segregation layout when in Vault or Refill modes
    if (activeZone === 'vault') {
      renderVaultView(host, list);
      return;
    }

    if (!list.length) {
      host.innerHTML = emptyState('package-open', 'No stock matches this segregation view', 'Try switching to All Stock or clearing the dosage form / storage filter.');
      return;
    }

    if (activeZone === 'refill') {
      const storeReady = list.filter((x) => x.needsShelfRefill);
      const supplierOrder = list.filter((x) => !x.needsShelfRefill);
      host.innerHTML = `<div class="card-body inv-cards-wrap">
        ${storeReady.length ? `<div class="inv-section-group">
          <div class="inv-sg-head">
            <div><h3 class="inv-sg-title"><span class="inv-sg-dot warn"></span>Ready to Transfer from Central Store (${storeReady.length})</h3><p class="muted small">Pharmacy shelf is below reorder level, while Central Store has sellable bulk ready to move.</p></div>
            ${can('store.transfer') ? `<a class="btn btn-secondary btn-sm" href="#/transfers">${icon('arrow-right-left')}Batch Transfer Workbench</a>` : ''}
          </div>
          <div class="inv-grid">${storeReady.map((x) => cardHTML(x, 'refill')).join('')}</div>
        </div>` : ''}
        ${supplierOrder.length ? `<div class="inv-section-group">
          <div class="inv-sg-head">
            <div><h3 class="inv-sg-title"><span class="inv-sg-dot danger"></span>Reorder from Supplier (${supplierOrder.length})</h3><p class="muted small">Low or depleted across both Central Store &amp; Pharmacy Shelf — generate GRN upon delivery.</p></div>
            ${can('grn.create') ? `<a class="btn btn-primary btn-sm" href="#/grn/new">${icon('plus')}New GRN Receipt</a>` : ''}
          </div>
          <div class="inv-grid">${supplierOrder.map((x) => cardHTML(x, 'refill')).join('')}</div>
        </div>` : ''}
      </div>`;
      return;
    }

    host.innerHTML = `<div class="card-body inv-cards-wrap">
      <div class="inv-grid">${list.map((x) => cardHTML(x, activeZone)).join('')}</div>
    </div>`;
  }

  function bindEvents(currentList) {
    view.querySelectorAll('[data-zone]').forEach((el) => {
      el.addEventListener('click', () => {
        zone = el.dataset.zone;
        render();
      });
    });
    view.querySelectorAll('[data-goto-zone]').forEach((el) => {
      el.addEventListener('click', () => {
        zone = el.dataset.gotoZone;
        render();
      });
    });
    view.querySelectorAll('[data-mode]').forEach((el) => {
      el.addEventListener('click', () => {
        displayMode = el.dataset.mode;
        render();
      });
    });
    view.querySelectorAll('[data-form]').forEach((el) => {
      el.addEventListener('click', () => {
        formFilter = el.dataset.form;
        render();
      });
    });
    const qInput = view.querySelector('[data-f="q"]');
    qInput?.addEventListener('input', debounce(() => {
      searchQ = qInput.value.trim();
      render();
      const restored = view.querySelector('[data-f="q"]');
      if (restored) { restored.focus(); restored.setSelectionRange(restored.value.length, restored.value.length); }
    }, 180));
    view.querySelector('[data-f="category"]')?.addEventListener('change', (e) => { catFilter = e.target.value; render(); });
    view.querySelector('[data-f="storage"]')?.addEventListener('change', (e) => { storageFilter = e.target.value; render(); });
    view.querySelector('[data-f="status"]')?.addEventListener('change', (e) => { statusFilter = e.target.value; render(); });
    view.querySelector('[data-clear]')?.addEventListener('click', () => {
      formFilter = ''; storageFilter = ''; catFilter = ''; statusFilter = ''; searchQ = '';
      render();
    });
    view.querySelector('[data-export]')?.addEventListener('click', () => {
      exportTable(`nallam-store-stock-${zone}.csv`, [
        { key: 'code', label: 'Code', value: (r) => r.m.code },
        { key: 'brand', label: 'Medicine', value: (r) => r.m.brandName },
        { key: 'generic', label: 'Generic Name', value: (r) => r.m.genericName },
        { key: 'form', label: 'Dosage Form', value: (r) => r.m.form },
        { key: 'category', label: 'Category', value: (r) => r.m.category },
        { key: 'storage', label: 'Storage', value: (r) => r.m.storage || '' },
        { key: 'store', label: 'Central Store', value: (r) => r.s.store },
        { key: 'pharmacy', label: 'Pharmacy Counter', value: (r) => r.s.pharmacy },
        { key: 'available', label: 'Sellable Total', value: (r) => r.s.available },
        { key: 'blocked', label: 'Expired/Quarantined', value: (r) => r.blockedQty },
        { key: 'value', label: 'PTR Value', value: (r) => r.s.value },
        { key: 'status', label: 'Status', value: (r) => r.st }
      ], currentList);
    });

    view.querySelectorAll('[data-qt]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const med = store.get('medicines', btn.dataset.qt);
        if (med) quickTransferModal(med, render);
      });
    });

    view.querySelectorAll('[data-open-med]').forEach((cardEl) => {
      cardEl.addEventListener('click', (e) => {
        if (e.target.closest('a, button')) return;
        navigate(`/inventory/${cardEl.dataset.openMed}`);
      });
    });
  }

  render();
}

export function renderMedicine(view, params) {
  const m = store.get('medicines', params.id);
  if (!m) {
    view.innerHTML = emptyState('package-x', 'Medicine not found', 'This item may have been removed.', { label: 'Back to Stock List', href: '#/inventory' });
    return;
  }
  setMeta(m.brandName, `${m.genericName} · ${m.code} · ${m.category}`);
  const s = medicineStockMap()[m.id] || { onHand: 0, available: 0, store: 0, pharmacy: 0, expired: 0, quarantined: 0, value: 0 };
  const st = stockStatus(m, s.available);
  const storageMeta = classifyStorage(m.storage);
  const medBatches = store.all('batches').filter((b) => b.medicineId === m.id);
  const fefoOrder = fefoBatches(m.id);
  const movs = ledger(m.id);
  const PH = PHARMACY();
  const ST = STORE_LOC();

  view.innerHTML = `
    <div class="inv-detail-hero card-flat">
      <div class="inv-dh-left">
        <div class="inv-med-well lg ${storageMeta.key === 'cold' ? 'is-cold' : ''}">
          ${medFormSVG(m.form, m.category, { size: 'lg', cold: storageMeta.key === 'cold' })}
        </div>
        <div>
          <div class="inv-dh-badges">
            <span class="mono muted">${esc(m.code)}</span>
            <span class="badge badge-neutral">${esc(m.form)}</span>
            <span class="inv-storage-chip is-${storageMeta.key}">${storageMiniSVG(storageMeta.key)}${esc(m.storage || storageMeta.label)}</span>
            ${badge(st)}
          </div>
          <h2 class="inv-dh-title">${esc(m.brandName)}</h2>
          <p class="muted" style="margin:2px 0 0">${esc(m.genericName)} · ${esc(m.packSize || m.dispensingUnit)} · ${esc(m.manufacturer)}</p>
        </div>
      </div>
      <div class="inv-dh-right">
        ${can('medicine.manage') ? `<a class="btn btn-secondary" href="#/masters/medicines?edit=${m.id}">${icon('pencil')}Edit medicine</a>` : ''}
        ${can('store.transfer') && s.store > 0 ? `<a class="btn btn-secondary" href="#/transfers">${icon('arrow-right-left')}Transfer to Pharmacy</a>` : ''}
        ${can('adjustment.request') ? `<a class="btn btn-secondary" href="#/adjustments?medicine=${m.id}">${icon('sliders-horizontal')}Adjust stock</a>` : ''}
        ${can('pharmacy.bill') ? `<a class="btn btn-primary" href="#/pharmacy/bill">${icon('shopping-bag')}Bill</a>` : ''}
      </div>
    </div>

    <div class="inv-zones inv-detail-zones">
      <div class="inv-zone-card static"><div class="inv-zone-ic tone-teal">${zoneSVG('all')}</div><div class="inv-zone-body"><span class="inv-zone-lbl">Sellable Total</span><strong class="inv-zone-val">${fmtNum(s.available)} <small>${esc(m.dispensingUnit)}</small></strong><span class="inv-zone-sub">Value ${fmtINR(s.value, true)}</span></div></div>
      <div class="inv-zone-card static"><div class="inv-zone-ic tone-navy">${zoneSVG('store')}</div><div class="inv-zone-body"><span class="inv-zone-lbl">Central Store</span><strong class="inv-zone-val">${fmtNum(s.store)} <small>${esc(m.dispensingUnit)}</small></strong><span class="inv-zone-sub">${esc(safePurchasePacks(m, s.store) || 'Bulk reserve')}</span></div></div>
      <div class="inv-zone-card static"><div class="inv-zone-ic tone-ok">${zoneSVG('pharmacy')}</div><div class="inv-zone-body"><span class="inv-zone-lbl">Pharmacy Counter</span><strong class="inv-zone-val">${fmtNum(s.pharmacy)} <small>${esc(m.dispensingUnit)}</small></strong><span class="inv-zone-sub">Reorder level ${fmtNum(m.reorderLevel)}</span></div></div>
      <div class="inv-zone-card static"><div class="inv-zone-ic tone-danger">${zoneSVG('vault')}</div><div class="inv-zone-body"><span class="inv-zone-lbl">Held Back / Expired</span><strong class="inv-zone-val">${fmtNum((s.expired || 0) + (s.quarantined || 0))} <small>units</small></strong><span class="inv-zone-sub">Excluded from sales</span></div></div>
    </div>

    <section class="card mt-2"><div class="tabs">
      <button class="tab active" data-t="batches">${icon('layers')}Stock by Batch<span class="tab-count">${medBatches.length}</span></button>
      <button class="tab" data-t="ledger">${icon('history')}Stock Ledger<span class="tab-count">${movs.length}</span></button>
      <button class="tab" data-t="sup">${icon('truck')}Supplier History</button>
      <button class="tab" data-t="info">${icon('info')}Details</button>
    </div><div class="card-body" data-tab></div></section>`;

  const tabBody = view.querySelector('[data-tab]');
  const renderBatches = () => {
    const tbl = dataTable({
      rows: medBatches, pageSize: 15, sort: { key: 'expiryDate', dir: 'asc' },
      columns: [
        { key: 'batchNo', label: 'Batch #', render: (b) => `<span class="mono strong">${esc(b.batchNo)}</span>${fefoOrder[0]?.id === b.id ? ' <span class="badge badge-info">Sell first (FEFO)</span>' : ''}` },
        { key: 'expiryDate', label: 'Expiry', value: (b) => b.expiryDate || '9999-12-31', render: (b) => { if (!b.expiryDate) return '<span class="muted">No expiry</span>'; const d = daysUntil(b.expiryDate); return `<span>${fmtDate(b.expiryDate)}</span><div class="cell-sub">${d < 0 ? `<span class="text-danger">Expired ${Math.abs(d)}d ago</span>` : `in ${d} days`}</div>`; } },
        { key: 'store', label: 'Store', align: 'right', value: (b) => batchBalance(b.id, ST), render: (b) => fmtNum(batchBalance(b.id, ST)) },
        { key: 'pharm', label: 'Pharmacy', align: 'right', value: (b) => batchBalance(b.id, PH), render: (b) => `<strong class="mono">${fmtNum(batchBalance(b.id, PH))}</strong>` },
        { key: 'ptr', label: 'PTR', align: 'right', render: (b) => fmtINR(b.ptr) },
        { key: 'mrp', label: 'MRP', align: 'right', render: (b) => fmtINR(b.mrp) },
        { key: 'status', label: 'Status', value: (b) => batchStatus(b), render: (b) => badge(batchStatus(b)) }
      ]
    });
    tabBody.innerHTML = '';
    if (medBatches.length) tabBody.appendChild(tbl.el);
    else tabBody.innerHTML = emptyState('layers', 'No batches yet', 'Receive a GRN to add batches for this medicine.');
  };
  const renderLedger = () => {
    const tbl = dataTable({
      rows: movs, pageSize: 20, sort: { key: 'at', dir: 'desc' }, empty: emptyState('history', 'No stock movements'),
      columns: [
        { key: 'at', label: 'Date & Time', render: (x) => fmtDateTime(x.at) },
        { key: 'type', label: 'Movement', render: (x) => movementBadge(x.type) },
        { key: 'batchNo', label: 'Batch', render: (x) => `<span class="mono">${esc(x.batchNo)}</span>` },
        { key: 'loc', label: 'Location', render: (x) => `<span class="small">${esc(locationName(x.locationId || PH))}</span>` },
        { key: 'delta', label: 'Qty', align: 'right', value: (x) => x.qtyIn - x.qtyOut, render: (x) => x.qtyIn ? `<strong class="text-success">+${x.qtyIn}</strong>` : `<strong class="text-danger">−${x.qtyOut}</strong>` },
        { key: 'refId', label: 'Reference', render: (x) => refLink(x.refId) },
        { key: 'by', label: 'By', value: (x) => userName(x.performedBy), render: (x) => esc(userName(x.performedBy)) }
      ]
    });
    tabBody.innerHTML = ''; tabBody.appendChild(tbl.el);
  };
  const renderSuppliers = () => {
    const bySup = {};
    for (const b of medBatches) { const k = b.supplierId || 'OPEN'; (bySup[k] = bySup[k] || []).push(b); }
    const keys = Object.keys(bySup);
    if (!keys.length) { tabBody.innerHTML = emptyState('truck', 'No purchase history'); return; }
    tabBody.innerHTML = `<div class="table-scroll"><table class="table"><thead><tr><th>Supplier</th><th>Batches</th><th>Last Rate (PTR)</th><th>Last Received</th></tr></thead><tbody>${keys.map((k) => { const list = bySup[k].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)); return `<tr><td class="cell-main">${esc(supplierName(k))}</td><td>${list.length}</td><td class="mono">${fmtINR(list[0].ptr)}</td><td>${fmtDate(list[0].receivedAt)}</td></tr>`; }).join('')}</tbody></table></div>`;
  };
  const renderInfo = () => {
    tabBody.innerHTML = dl([
      ['Code', `<span class="mono">${esc(m.code)}</span>`], ['Barcode', `<span class="mono">${esc(m.barcode || '—')}</span>`],
      ['Generic Name', esc(m.genericName)], ['Composition', esc(m.composition)],
      ['Form / Pack Size', `${esc(m.form)} · ${esc(m.packSize)}`], ['Purchase → Dispensing', `1 ${esc(m.purchaseUnit)} = ${m.conversion} ${esc(m.dispensingUnit)}`],
      ['Manufacturer', esc(m.manufacturer)], ['HSN / GST', `<span class="mono">${esc(m.hsnCode)}</span> · ${m.gstPct}%`],
      ['Reorder / Min Level', `${m.reorderLevel} / ${m.minStockLevel} ${esc(m.dispensingUnit)}`], ['Storage', esc(m.storage || 'Room temperature')]
    ]);
  };
  const panes = { batches: renderBatches, ledger: renderLedger, sup: renderSuppliers, info: renderInfo };
  view.querySelectorAll('.tab').forEach((t) => { t.onclick = () => { view.querySelectorAll('.tab').forEach((x) => x.classList.remove('active')); t.classList.add('active'); panes[t.dataset.t](); }; });
  renderBatches();
  refreshIcons(view);
}

export function refLink(ref) {
  if (!ref) return '—';
  const r = String(ref);
  if (r.startsWith('BILL-')) return `<a class="mono" href="#/pharmacy/bills/${r}">${r}</a>`;
  if (r.startsWith('GRN-')) return `<a class="mono" href="#/grn/${r}">${r}</a>`;
  if (r.startsWith('TRN-')) return `<a class="mono" href="#/transfers?focus=${r}">${r}</a>`;
  return `<span class="mono">${esc(r)}</span>`;
}
