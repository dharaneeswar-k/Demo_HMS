// Item List (was Medicine Master) — stable item information only. Batch, expiry, MRP and PTR live on batch records.
// Every item has a Type: Medicine, Consumable or General item. Lab items have their own list in Lab Stock.
import { store } from '../data-service.js';
import { currentUser, can } from '../auth.js';
import { medicineStockMap, stockStatus } from '../calculations.js';
import { audit } from '../services.js';
import { dataTable, exportTable, openModal, confirmDialog, emptyState } from '../components.js';
import { validateForm } from '../validation.js';
import { toast } from '../notifications.js';
import { esc, icon, fmtNum, ymd, debounce, refreshIcons } from '../utils.js';
import { navigate } from '../router.js';
import { ITEM_TYPES, GENERAL_GROUPS, itemTypeOf, typeLabel } from '../stock-items.js';
import { medFormSVG, zoneSVG, statePillFor, classifyStorage, storageMiniSVG } from '../store-svg.js';

const FORMS = ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Cream', 'Ointment', 'Drops', 'IV Fluid', 'Powder', 'Inhaler', 'Consumable'];
const UNITS = ['Strip', 'Bottle', 'Vial', 'Ampoule', 'Tube', 'Piece', 'Pair', 'Box', 'Roll', 'Sachet', 'Pack', 'Can', 'Ream', 'Litre', 'Kg', 'Set'];
const LIST_TYPES = ['MEDICINE', 'CONSUMABLE', 'GENERAL'];

/** Add an item to the list. `d.itemType` = MEDICINE (default) | CONSUMABLE | GENERAL. */
export function createMedicine(d, user) {
  const type = LIST_TYPES.includes(d.itemType) ? d.itemType : 'MEDICINE';
  const gen = type === 'GENERAL';
  if (!String(d.brandName || '').trim()) throw new Error('Enter the item name.');
  if (!gen && !String(d.genericName || '').trim()) throw new Error('Enter the generic name.');
  return store.transaction(() => {
    const id = store.nextId('medicines', 'MED-');
    const dup = store.all('medicines').find((m) => m.brandName.trim().toLowerCase() === d.brandName.trim().toLowerCase() && String(m.strength || '').toLowerCase() === String(d.strength || '').toLowerCase());
    if (dup) throw new Error(`${dup.brandName}${dup.strength ? ' ' + dup.strength : ''} already exists (${dup.code}).`);
    const m = store.insert('medicines', {
      id, code: id, itemType: type, brandName: d.brandName.trim(), genericName: gen ? (d.genericName?.trim() || `${d.category || 'General'} item`) : d.genericName.trim(),
      composition: gen ? '' : (d.composition || d.genericName), strength: d.strength || '', form: gen ? 'General' : type === 'CONSUMABLE' && !d.form ? 'Consumable' : d.form,
      manufacturer: d.manufacturer || (gen ? 'Local supplier' : ''), category: d.category || (gen ? 'Other' : type === 'CONSUMABLE' ? 'Medical Consumables' : ''), unit: d.unit, packSize: d.packSize || '', purchaseUnit: d.purchaseUnit || d.unit, dispensingUnit: d.unit,
      conversion: Number(d.conversion) || 1, hsnCode: d.hsnCode || '', gstPct: Number(d.gstPct) || 0, reorderLevel: Number(d.reorderLevel) || 0,
      minStockLevel: Number(d.minStockLevel) || Math.floor((Number(d.reorderLevel) || 0) / 2), storage: d.storage || '', barcode: d.barcode || (gen ? '' : ('20' + id.replace(/\D/g, '').padStart(11, '0'))), active: true, createdAt: new Date().toISOString()
    });
    audit(user, 'MEDICINE_CREATED', 'MEDICINE', id, `${typeLabel(type)}: ${m.brandName} ${m.strength}`.trim());
    return m;
  });
}

/** The type switch at the top of the item form (Medicine / Consumable / General item). */
export const typeSwitchHTML = (cur, name = 'itemType') => `<div class="type-switch" role="radiogroup" aria-label="Item type">${LIST_TYPES.map((t) => `<label class="type-opt ${t === cur ? 'on' : ''}"><input type="radio" name="${name}" value="${t}" ${t === cur ? 'checked' : ''}>${icon(ITEM_TYPES[t].icon)}<span><strong>${ITEM_TYPES[t].label}</strong><small>${esc(ITEM_TYPES[t].hint)}</small></span></label>`).join('')}</div>`;

function formHTML(m = {}, type = itemTypeOf(m) || 'MEDICINE', locked = false) {
  const v = (k, d = '') => esc(m[k] ?? d);
  const sel = (name, opts, cur) => `<select class="input" name="${name}">${opts.map((o) => `<option ${String(o) === String(cur) ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  const gen = type === 'GENERAL';
  const cats = gen ? GENERAL_GROUPS : store.all('categories');
  const defCat = gen ? 'Housekeeping' : type === 'CONSUMABLE' ? 'Medical Consumables' : undefined;
  return `<form class="form-grid" data-mf>
    <div class="col-12">${locked ? `<input type="hidden" name="itemType" value="${type}"><div class="kv"><span>Type</span><span class="tag">${icon(ITEM_TYPES[type].icon)}${ITEM_TYPES[type].label}</span></div>` : typeSwitchHTML(type)}</div>
    <div class="col-12 section-title">Identification</div>
    <div class="field col-3"><label>Item Code</label><input class="input" value="${v('code', 'Auto-generated')}" readonly></div>
    <div class="field ${gen ? 'col-9' : 'col-5'}"><label>${gen ? 'Item name' : 'Brand Name'} <span class="req">*</span></label><input class="input" name="brandName" value="${v('brandName')}" data-rules="required" placeholder="${gen ? 'e.g. Phenyl 5 L can' : ''}"></div>
    ${gen ? '' : `<div class="field col-4"><label>Generic Name <span class="req">*</span></label><input class="input" name="genericName" value="${v('genericName')}" data-rules="required"></div>
    <div class="field col-8"><label>Composition</label><input class="input" name="composition" value="${v('composition')}" placeholder="${type === 'CONSUMABLE' ? 'e.g. Sterile, single use' : 'e.g. Paracetamol IP 650 mg'}"></div>
    <div class="field col-4"><label>${type === 'CONSUMABLE' ? 'Size' : 'Strength'} ${type === 'MEDICINE' ? '<span class="req">*</span>' : ''}</label><input class="input" name="strength" value="${v('strength')}" ${type === 'MEDICINE' ? 'data-rules="required"' : ''} placeholder="${type === 'CONSUMABLE' ? 'e.g. 5 ml, 20G, 7.5' : ''}"></div>
    <div class="field col-4"><label>Dosage Form</label>${sel('form', FORMS, m.form || (type === 'CONSUMABLE' ? 'Consumable' : 'Tablet'))}</div>`}
    <div class="field col-4"><label>${gen ? 'Group' : 'Category'}</label>${sel('category', cats, m.category || defCat)}</div>
    <div class="field col-4"><label>${gen ? 'Brand / maker' : 'Manufacturer'} ${gen ? '' : '<span class="req">*</span>'}</label><input class="input" name="manufacturer" value="${v('manufacturer')}" ${gen ? '' : 'data-rules="required"'}></div>
    <div class="col-12 section-title mt-1">Units & packing</div>
    <div class="field col-3"><label>Unit</label>${sel('unit', UNITS, m.unit || (type === 'MEDICINE' ? 'Strip' : 'Piece'))}</div>
    <div class="field col-3"><label>Pack Size</label><input class="input" name="packSize" value="${v('packSize')}" placeholder="${gen ? '5 litre can' : '10 tablets/strip'}"></div>
    <div class="field col-3"><label>Purchase Unit</label><input class="input" name="purchaseUnit" value="${v('purchaseUnit')}" placeholder="Box (10 strips)"></div>
    <div class="field col-3"><label>Unit Conversion</label><input class="input" type="number" min="1" name="conversion" value="${v('conversion', 1)}" data-rules="nonNegInt"><span class="field-hint">Units per purchase unit</span></div>
    <div class="col-12 section-title mt-1">Tax & stock control</div>
    <div class="field col-3"><label>HSN Code</label><input class="input" name="hsnCode" value="${v('hsnCode')}"></div>
    <div class="field col-3"><label>GST %</label>${sel('gstPct', [0, 5, 12, 18, 28], m.gstPct ?? (gen ? 18 : 12))}</div>
    <div class="field col-3"><label>Reorder Level <span class="req">*</span></label><input class="input" type="number" min="0" name="reorderLevel" value="${v('reorderLevel', gen ? 5 : 20)}" data-rules="required,nonNegInt"></div>
    <div class="field col-3"><label>Minimum Stock</label><input class="input" type="number" min="0" name="minStockLevel" value="${v('minStockLevel', gen ? 2 : 10)}" data-rules="nonNegInt"></div>
    ${gen ? '' : `<div class="field col-8"><label>Storage Instructions</label><input class="input" name="storage" value="${v('storage')}" placeholder="Store below 25°C"></div>
    <div class="field col-4"><label>Barcode (optional)</label><input class="input" name="barcode" value="${v('barcode')}"></div>`}
    <div class="col-12"><div class="ai-note">${icon('info')}<span>${gen ? 'General items have no batch or expiry. They are never sold on the pharmacy bill — the store issues them to wards and departments on request.'
      : type === 'CONSUMABLE' ? 'Consumables can be sold by the pharmacy and also requested by wards, the lab or any department. Expiry is optional on the receipt.'
      : 'Batch number, expiry date, MRP and purchase rate are recorded per batch when stock is received — they are intentionally not part of the item list.'}</span></div></div>
  </form>`;
}

/** Open the add / edit form. `opts.type` presets the type for a new item; `opts.lockType` hides the switch. done(id) runs after saving. */
export function openMedicineForm(m, done, opts = {}) {
  const user = currentUser();
  let type = m ? itemTypeOf(m) : opts.type || 'MEDICINE';
  const keep = {}; // what was typed survives a type switch
  openModal({
    title: m ? `Edit ${m.brandName}` : 'Add item', size: 'lg', body: formHTML(m || {}, type, !!opts.lockType),
    onOpen: (wrap) => {
      const wire = () => wrap.querySelectorAll('[name=itemType]').forEach((r) => r.addEventListener('change', () => {
        const form = wrap.querySelector('[data-mf]');
        Object.assign(keep, Object.fromEntries(new FormData(form)));
        type = r.value; delete keep.category; delete keep.itemType; delete keep.form; delete keep.unit;
        form.outerHTML = formHTML({ ...(m || {}), ...keep }, type, false);
        refreshIcons(wrap); wire();
      }));
      wire();
    },
    footer: [{ label: 'Cancel', onClick: (c) => c() }, { label: m ? 'Save changes' : 'Add item', cls: 'btn-primary', icon: 'save', onClick: (close, wrap) => {
      const form = wrap.querySelector('[data-mf]'); if (!validateForm(form)) return;
      const d = Object.fromEntries(new FormData(form));
      try {
        if (m) {
          store.transaction(() => {
            store.update('medicines', m.id, { ...d, itemType: type, dispensingUnit: d.unit, conversion: Number(d.conversion) || 1, gstPct: Number(d.gstPct), reorderLevel: Number(d.reorderLevel), minStockLevel: Number(d.minStockLevel) });
            audit(user, 'MEDICINE_UPDATED', 'MEDICINE', m.id, `${d.brandName} updated`);
          });
          toast(`${d.brandName} updated.`); close(); done?.(m.id);
        } else { const nm = createMedicine({ ...d, itemType: type }, user); toast(`${nm.brandName} added as ${nm.code} (${typeLabel(type)}).`); close(); done?.(nm.id); }
      } catch (e) { toast(e.message, 'error'); }
    } }]
  });
}

export function render(view, params, query) {
  const manage = can('medicine.manage');
  const map = medicineStockMap();
  let tf = LIST_TYPES.includes(query.type) ? query.type : '';
  let viewMode = 'table'; // 'table' | 'cards'
  const count = (t) => store.all('medicines').filter((m) => m.active && (!t || itemTypeOf(m) === t)).length;
  const labCount = store.all('labKits').filter((k) => k.active !== false).length;

  view.innerHTML = `
    <div class="page-head inv-top-bar">
      <div>
        <p class="muted" style="margin:0">Everything the hospital buys, in one catalog. Each item’s type decides what Receive Stock asks for and where the item can go. ${manage ? '' : '<span class="grn-pill is-neutral">Read-only</span>'}</p>
      </div>
      <div class="page-actions">
        <a class="btn btn-secondary" href="#/lab/stock" title="Lab items are kept with the lab's tests">${icon('flask-conical')}Lab items (${labCount})</a>
        <button class="btn btn-secondary" data-export>${icon('download')}Export CSV</button>
        ${manage ? `<button class="btn btn-primary" data-add>${icon('plus')}Add item</button>` : ''}
      </div>
    </div>

    <section class="inv-zones" aria-label="Catalog item types">
      ${[
        ['', 'all', 'tone-teal', 'All Items', 'Full catalog'],
        ['MEDICINE', 'meds', 'tone-navy', 'Medicines', 'Tablets, syrups, IV'],
        ['CONSUMABLE', 'consumables', 'tone-ok', 'Consumables', 'Syringes, gloves, cotton'],
        ['GENERAL', 'general', 'tone-neutral', 'General Items', 'Stationery, linen, cleaning']
      ].map(([t, svg, tone, label, sub]) => `
        <button type="button" class="inv-zone-card ${tf === t ? 'active' : ''}" data-tf="${t}">
          <div class="inv-zone-ic ${tone}">${zoneSVG(svg)}</div>
          <div class="inv-zone-body">
            <span class="inv-zone-lbl">${label}</span>
            <strong class="inv-zone-val">${fmtNum(count(t))} <small>items</small></strong>
            <span class="inv-zone-sub">${sub}</span>
          </div>
        </button>`).join('')}
    </section>

    <section class="inv-workbench card">
      <div class="inv-seg-header">
        <div class="inv-seg-tabs" role="tablist">
          <button type="button" class="inv-seg-tab ${tf === '' ? 'active' : ''}" data-tf="">All <span class="inv-cnt">${count('')}</span></button>
          ${LIST_TYPES.map((t) => `<button type="button" class="inv-seg-tab ${tf === t ? 'active' : ''}" data-tf="${t}">${ITEM_TYPES[t].many} <span class="inv-cnt">${count(t)}</span></button>`).join('')}
        </div>
        <div class="inv-view-toggle" role="group" aria-label="View mode">
          <button type="button" class="inv-vt-btn active" data-vmode="table">${icon('list')}Table</button>
          <button type="button" class="inv-vt-btn" data-vmode="cards">${icon('layout-grid')}Cards</button>
        </div>
      </div>

      <div class="toolbar inv-toolbar">
        <div class="search">${icon('search')}<input class="input" type="search" placeholder="Search name, generic, code, maker…" data-f="q"></div>
        <select class="input" data-f="category"><option value="">All categories</option>${[...store.all('categories'), ...GENERAL_GROUPS].map((c) => `<option>${esc(c)}</option>`).join('')}</select>
        <select class="input" data-f="form"><option value="">All forms</option>${FORMS.map((f) => `<option>${f}</option>`).join('')}</select>
        <select class="input" data-f="active"><option value="">Active & inactive</option><option value="1" selected>Active only</option><option value="0">Inactive only</option></select>
      </div>
      <div data-table></div>
    </section>`;

  const columns = [
    { key: 'code', label: 'Code', render: (m) => `<span class="mono">${esc(m.code)}</span>` },
    {
      key: 'brandName', label: 'Item',
      render: (m) => `<div class="inv-tbl-med"><div class="inv-tbl-ic">${medFormSVG(m, m.category, { size: 'sm', cold: classifyStorage(m.storage).key === 'cold' })}</div><div><div class="cell-main">${esc(m.brandName)}</div><div class="cell-sub">${esc(m.composition || m.packSize || m.genericName || '')}</div></div></div>`,
      csv: (m) => m.brandName
    },
    { key: 'itemType', label: 'Type', value: (m) => typeLabel(itemTypeOf(m)), render: (m) => `<span class="type-tag t-${itemTypeOf(m).toLowerCase()}">${icon(ITEM_TYPES[itemTypeOf(m)].icon)}${typeLabel(itemTypeOf(m))}</span>` },
    { key: 'genericName', label: 'Generic / Role' },
    { key: 'strength', label: 'Strength / Size' },
    { key: 'category', label: 'Category' },
    { key: 'unit', label: 'Unit', render: (m) => `${esc(m.unit)}<div class="cell-sub">${esc(m.packSize)}</div>`, csv: (m) => m.unit },
    { key: 'gstPct', label: 'GST %', align: 'right' },
    { key: 'reorderLevel', label: 'Reorder', align: 'right' },
    { key: 'stock', label: 'Stock', value: (m) => map[m.id].available, render: (m) => `<strong>${fmtNum(map[m.id].available)}</strong> ${statePillFor(stockStatus(m, map[m.id].available))}`, csv: (m) => map[m.id].available },
    { key: 'active', label: 'Status', value: (m) => (m.active ? 'Active' : 'Inactive'), render: (m) => statePillFor(m.active ? 'ACTIVE' : 'INACTIVE') },
    { key: '', label: 'Actions', sortable: false, csv: false, align: 'right', render: (m) => `<div class="row-actions"><a class="btn btn-ghost btn-sm" href="#/inventory/${m.id}" title="View">${icon('eye')}</a>${manage ? `<button class="btn btn-ghost btn-sm" data-edit="${m.id}" title="Edit">${icon('pencil')}</button><button class="btn btn-ghost btn-sm" data-toggle="${m.id}" title="${m.active ? 'Deactivate' : 'Activate'}">${icon(m.active ? 'toggle-right' : 'toggle-left')}</button>` : ''}</div>` }
  ];

  const f = (n) => view.querySelector(`[data-f="${n}"]`);
  const getFiltered = () => {
    const q = f('q').value.trim().toLowerCase();
    return store.all('medicines')
      .filter((m) => (!tf || itemTypeOf(m) === tf) && (!q || [m.brandName, m.genericName, m.code, m.manufacturer, m.composition].join(' ').toLowerCase().includes(q))
        && (!f('category').value || m.category === f('category').value) && (!f('form').value || m.form === f('form').value)
        && (f('active').value === '' || String(+m.active) === f('active').value))
      .sort((a, b) => a.brandName.localeCompare(b.brandName));
  };

  let lastRows = [];
  const host = view.querySelector('[data-table]');
  const apply = () => {
    lastRows = getFiltered();
    view.querySelectorAll('[data-tf]').forEach((x) => x.classList.toggle('active', x.dataset.tf === tf));
    if (viewMode === 'table') {
      const table = dataTable({ rows: lastRows, columns, pageSize: 25, sort: { key: 'brandName' }, onRowClick: (m) => navigate('#/inventory/' + m.id), empty: emptyState('pill', 'No items found') });
      host.innerHTML = ''; host.appendChild(table.el);
    } else {
      host.innerHTML = lastRows.length ? `<div class="st-med-grid">${lastRows.map((m) => {
        const sm = classifyStorage(m.storage); const st = stockStatus(m, map[m.id].available); const t = itemTypeOf(m);
        return `<article class="inv-card ss-card" data-open-med="${m.id}">
          <div class="inv-card-top">
            <div class="inv-med-well ${sm.key === 'cold' ? 'is-cold' : ''}">
              ${medFormSVG(m, m.category, { size: 'md', cold: sm.key === 'cold' })}
              <span class="inv-form-cap">${esc(m.form || typeLabel(t))}</span>
            </div>
            <div class="inv-card-id">
              <div class="inv-card-title-row">
                <strong class="inv-card-name" title="${esc(m.brandName)}">${esc(m.brandName)}</strong>
                ${statePillFor(st)}
              </div>
              <div class="inv-card-gen" title="${esc(m.genericName)}">${esc(m.genericName || m.packSize || '')}</div>
              <div class="inv-card-meta">
                <span class="inv-meta-cat">${esc(m.category)}</span>
                <span class="inv-storage-chip is-${sm.key}">${storageMiniSVG(sm.key)}${esc(sm.short)}</span>
              </div>
            </div>
          </div>
          <div class="ss-split-box">
            <div class="ss-split-col">
              <span class="ss-col-lbl">On Hand</span>
              <strong class="ss-col-val">${fmtNum(map[m.id].available)} <small>${esc(m.unit)}</small></strong>
              <span class="ss-col-sub">Reorder at ${fmtNum(m.reorderLevel)}</span>
            </div>
            <div class="ss-split-col is-dest">
              <span class="ss-col-lbl">Tax / Code</span>
              <strong class="ss-col-val mono">${esc(m.code)}</strong>
              <span class="ss-col-sub">GST ${m.gstPct}% · ${esc(m.packSize || m.unit)}</span>
            </div>
          </div>
          <div class="inv-card-foot">
            <span class="muted small">${m.active ? 'Active in catalog' : 'Inactive'}</span>
            <div class="row" style="gap:6px">
              <a class="btn btn-ghost btn-sm" href="#/inventory/${m.id}">${icon('eye')}</a>
              ${manage ? `<button class="btn btn-secondary btn-sm" data-edit="${m.id}">${icon('pencil')}Edit</button>` : ''}
            </div>
          </div>
        </article>`;
      }).join('')}</div>` : emptyState('pill', 'No items found');
    }
    refreshIcons(host);
  };

  view.querySelectorAll('[data-f]').forEach((el) => el.addEventListener(el.type === 'search' ? 'input' : 'change', debounce(apply, 120)));
  const rerender = () => render(view, params, { type: tf });
  view.querySelectorAll('[data-tf]').forEach((b) => { b.onclick = () => { tf = b.dataset.tf; apply(); }; });
  view.querySelectorAll('[data-vmode]').forEach((b) => {
    b.onclick = () => {
      viewMode = b.dataset.vmode;
      view.querySelectorAll('[data-vmode]').forEach((x) => x.classList.toggle('active', x === b));
      apply();
    };
  });
  view.querySelector('[data-add]')?.addEventListener('click', () => openMedicineForm(null, rerender, { type: tf || 'MEDICINE' }));
  view.querySelector('[data-export]').onclick = () => { exportTable(`item-list-${ymd()}.csv`, columns, lastRows); toast('Item list exported.'); };
  host.addEventListener('click', async (e) => {
    const ed = e.target.closest('[data-edit]'); const tg = e.target.closest('[data-toggle]');
    if (ed) { e.stopPropagation(); openMedicineForm(store.get('medicines', ed.dataset.edit), rerender); return; }
    if (tg) {
      e.stopPropagation();
      const m = store.get('medicines', tg.dataset.toggle);
      const stock = map[m.id].onHand;
      if (!(await confirmDialog({ title: `${m.active ? 'Deactivate' : 'Activate'} ${m.brandName}?`, iconName: m.active ? 'toggle-left' : 'toggle-right', tone: m.active ? 'danger' : 'primary',
        message: m.active ? `Inactive medicines cannot be added to new GRNs.${stock ? ` Existing stock (${fmtNum(stock)} units) remains visible.` : ''}` : 'The medicine will be available for new GRNs again.', confirmLabel: m.active ? 'Deactivate' : 'Activate' }))) return;
      store.transaction(() => { m.active = !m.active; audit(currentUser(), m.active ? 'MEDICINE_ACTIVATED' : 'MEDICINE_DEACTIVATED', 'MEDICINE', m.id, m.brandName); });
      toast(`${m.brandName} ${m.active ? 'activated' : 'deactivated'}.`); rerender();
      return;
    }
    const card = e.target.closest('[data-open-med]');
    if (card && !e.target.closest('a, button')) navigate('#/inventory/' + card.dataset.openMed);
  });
  apply();
  if (query.edit && manage && store.get('medicines', query.edit)) openMedicineForm(store.get('medicines', query.edit), rerender);
}
