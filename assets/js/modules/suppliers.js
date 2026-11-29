// Supplier management — listing, add/edit, details with purchase history
import { store } from '../data-service.js';
import { currentUser, can } from '../auth.js';
import { grnTotals, userName, batchBalance, medName } from '../calculations.js';
import { audit } from '../services.js';
import { badge, dataTable, exportTable, openModal, emptyState, card, dl, chart, destroyCharts } from '../components.js';
import { validateForm } from '../validation.js';
import { toast } from '../notifications.js';
import { esc, icon, fmtNum, fmtINR, fmtCompactINR, fmtDate, fmtDateTime, ymd, debounce, refreshIcons } from '../utils.js';
import { setMeta } from '../app.js';
import { navigate } from '../router.js';
import { zoneSVG } from '../store-svg.js';

const stats = (s) => {
  const grns = store.all('grns').filter((g) => g.supplierId === s.id);
  const posted = grns.filter((g) => g.status === 'POSTED');
  return { grns, posted, value: posted.reduce((v, g) => v + grnTotals(g).grand, 0), last: [...grns].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))[0] };
};

function supplierForm(s, done) {
  const user = currentUser();
  const v = (k) => esc(s?.[k] ?? '');
  openModal({
    title: s ? `Edit ${s.name}` : 'Add supplier', size: 'lg',
    body: `<form class="form-grid" data-sf>
      <div class="field col-3"><label>Supplier Code</label><input class="input" value="${s ? v('code') : 'Auto-generated'}" readonly></div>
      <div class="field col-9"><label>Supplier Name <span class="req">*</span></label><input class="input" name="name" value="${v('name')}" data-rules="required"></div>
      <div class="field col-6"><label>Contact Person <span class="req">*</span></label><input class="input" name="contactPerson" value="${v('contactPerson')}" data-rules="required"></div>
      <div class="field col-6"><label>Phone Number <span class="req">*</span></label><input class="input" name="phone" value="${v('phone')}" data-rules="required,phone" placeholder="+91 94430 00000"></div>
      <div class="field col-6"><label>Email</label><input class="input" name="email" value="${v('email')}" data-rules="email"></div>
      <div class="field col-6"><label>GST Number <span class="req">*</span></label><input class="input" name="gstNumber" value="${v('gstNumber')}" data-rules="required,gstin" style="text-transform:uppercase"></div>
      <div class="field col-12"><label>Address <span class="req">*</span></label><textarea class="input" name="address" rows="2" data-rules="required">${v('address')}</textarea></div>
      <div class="field col-4"><label>Status</label><select class="input" name="status"><option ${s?.status !== 'INACTIVE' ? 'selected' : ''}>ACTIVE</option><option ${s?.status === 'INACTIVE' ? 'selected' : ''}>INACTIVE</option></select></div>
      <div class="field col-8"><label>Remarks</label><input class="input" name="remarks" value="${v('remarks')}"></div></form>`,
    onOpen: (w) => { const g = w.querySelector('[name=gstNumber]'); g.addEventListener('input', () => { g.value = g.value.toUpperCase(); }); },
    footer: [{ label: 'Cancel', onClick: (c) => c() }, {
      label: s ? 'Save changes' : 'Add supplier', cls: 'btn-primary', icon: 'save', onClick: (close, wrap) => {
        const form = wrap.querySelector('[data-sf]'); if (!validateForm(form)) return;
        const d = Object.fromEntries(new FormData(form)); d.gstNumber = d.gstNumber.toUpperCase();
        const dup = store.all('suppliers').find((x) => x.gstNumber === d.gstNumber && x.id !== s?.id);
        if (dup) { toast(`GSTIN already registered for ${dup.name}.`, 'error', 'Duplicate supplier'); return; }
        store.transaction(() => {
          if (s) { store.update('suppliers', s.id, d); audit(user, 'SUPPLIER_UPDATED', 'SUPPLIER', s.id, d.name); }
          else { const id = store.nextId('suppliers', 'SUP-'); store.insert('suppliers', { id, code: id, ...d }); audit(user, 'SUPPLIER_CREATED', 'SUPPLIER', id, d.name); }
        });
        toast(s ? 'Supplier updated.' : `Supplier ${d.name} added.`); close(); done();
      }
    }]
  });
}

export function renderList(view, params, query) {
  const manage = can('supplier.manage');
  let stTab = query.status || '';
  const all = store.all('suppliers');
  const activeCount = all.filter((s) => s.status === 'ACTIVE').length;
  const inactiveCount = all.length - activeCount;
  const totalGrns = store.all('grns').filter((g) => g.status === 'POSTED').length;
  const totalVal = all.reduce((t, s) => t + stats(s).value, 0);

  view.innerHTML = `
    <div class="page-head inv-top-bar">
      <div><p class="muted" style="margin:0">Medicine, consumable, lab and general item vendors with GST verification and purchase ledger.</p></div>
      <div class="page-actions"><button class="btn btn-secondary" data-export>${icon('download')}Export CSV</button>${manage ? `<button class="btn btn-primary" data-add>${icon('plus')}Add Supplier</button>` : ''}</div>
    </div>

    <section class="inv-zones" aria-label="Supplier overview">
      <button type="button" class="inv-zone-card ${stTab === '' ? 'active' : ''}" data-st-tab="">
        <div class="inv-zone-ic tone-navy">${zoneSVG('suppliers')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Total Suppliers</span><strong class="inv-zone-val">${fmtNum(all.length)}</strong><span class="inv-zone-sub">Registered vendors</span></div>
      </button>
      <button type="button" class="inv-zone-card ${stTab === 'ACTIVE' ? 'active' : ''}" data-st-tab="ACTIVE">
        <div class="inv-zone-ic tone-ok">${zoneSVG('store')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Active Vendors</span><strong class="inv-zone-val">${fmtNum(activeCount)}</strong><span class="inv-zone-sub">${inactiveCount} inactive</span></div>
      </button>
      <div class="inv-zone-card static">
        <div class="inv-zone-ic tone-teal">${zoneSVG('batches')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Posted GRNs</span><strong class="inv-zone-val">${fmtNum(totalGrns)}</strong><span class="inv-zone-sub">Verified stock receipts</span></div>
      </div>
      <div class="inv-zone-card static">
        <div class="inv-zone-ic tone-info">${zoneSVG('analytics')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Cumulative Purchases</span><strong class="inv-zone-val">${fmtCompactINR(totalVal)}</strong><span class="inv-zone-sub">Posted GRN value</span></div>
      </div>
    </section>

    <section class="inv-workbench card">
      <div class="inv-seg-header">
        <div class="inv-seg-tabs" role="tablist">
          ${[['', 'All Suppliers', all.length], ['ACTIVE', 'Active', activeCount], ['INACTIVE', 'Inactive', inactiveCount]].map(([id, lbl, cnt]) =>
            `<button type="button" class="inv-seg-tab ${stTab === id ? 'active' : ''}" data-st-tab="${id}">${lbl} <span class="inv-cnt">${cnt}</span></button>`
          ).join('')}
        </div>
      </div>
      <div class="toolbar inv-toolbar">
        <div class="search">${icon('search')}<input class="input" type="search" placeholder="Search supplier name, code, contact person, GSTIN or city…" data-f="q"></div>
      </div>
      <div data-table></div>
    </section>`;

  const columns = [
    { key: 'code', label: 'Code', render: (s) => `<span class="mono strong">${esc(s.code)}</span>` },
    { key: 'name', label: 'Supplier Name', render: (s) => `<a class="cell-main" href="#/suppliers/${s.id}">${esc(s.name)}</a><div class="cell-sub">${esc(s.address.split(',').slice(-2).join(',').trim())}</div>` },
    { key: 'contactPerson', label: 'Contact Person' },
    { key: 'phone', label: 'Phone' },
    { key: 'email', label: 'Email', render: (s) => `<span class="cell-sub">${esc(s.email)}</span>` },
    { key: 'gstNumber', label: 'GST Number', render: (s) => `<span class="mono">${esc(s.gstNumber)}</span>` },
    { key: 'grns', label: 'GRNs', align: 'right', value: (s) => stats(s).grns.length, render: (s) => fmtNum(stats(s).grns.length) },
    { key: 'value', label: 'Purchase Value', align: 'right', value: (s) => stats(s).value, render: (s) => `<strong class="mono">${fmtINR(stats(s).value, true)}</strong>` },
    { key: 'status', label: 'Status', render: (s) => badge(s.status) },
    { key: '', label: 'Actions', sortable: false, csv: false, align: 'right', render: (s) => `<div class="row-actions"><a class="btn btn-ghost btn-sm" href="#/suppliers/${s.id}">${icon('eye')}</a>${manage ? `<button class="btn btn-ghost btn-sm" data-edit="${s.id}">${icon('pencil')}</button>` : ''}</div>` }
  ];
  const table = dataTable({ columns, sort: { key: 'name' }, onRowClick: (s) => navigate('#/suppliers/' + s.id), empty: emptyState('truck', 'No suppliers found') });
  view.querySelector('[data-table]').appendChild(table.el);

  const apply = () => {
    const q = (view.querySelector('[data-f="q"]')?.value || '').trim().toLowerCase();
    view.querySelectorAll('[data-st-tab]').forEach((b) => b.classList.toggle('active', b.dataset.stTab === stTab));
    table.setRows(all.filter((s) => (!q || [s.name, s.code, s.contactPerson, s.gstNumber, s.address, s.phone].join(' ').toLowerCase().includes(q)) && (!stTab || s.status === stTab)));
  };
  view.querySelectorAll('[data-st-tab]').forEach((b) => { b.onclick = () => { stTab = b.dataset.stTab; apply(); }; });
  view.querySelector('[data-f="q"]').addEventListener('input', debounce(apply, 120));
  const rerender = () => renderList(view, params, query);
  view.querySelector('[data-add]')?.addEventListener('click', () => supplierForm(null, rerender));
  view.querySelector('[data-table]').addEventListener('click', (e) => { const b = e.target.closest('[data-edit]'); if (b) { e.stopPropagation(); supplierForm(store.get('suppliers', b.dataset.edit), rerender); } });
  view.querySelector('[data-export]').onclick = () => { exportTable(`suppliers-${ymd()}.csv`, columns, table.getRows()); toast('Suppliers exported.'); };
  apply();
  refreshIcons(view);
}

export function renderDetails(view, params) {
  destroyCharts();
  const s = store.get('suppliers', params.id);
  if (!s) { view.innerHTML = emptyState('truck', 'Supplier not found', '', '<a class="btn btn-primary" href="#/suppliers">Back</a>'); return; }
  setMeta({ title: s.name, crumbs: [{ label: 'Suppliers', href: '#/suppliers' }, s.name] });
  const st = stats(s);
  const batches = store.all('batches').filter((b) => b.supplierId === s.id);
  const meds = {};
  st.posted.forEach((g) => g.items.forEach((it) => { meds[it.medicineId] = (meds[it.medicineId] || 0) + Number(it.receivedQty) + Number(it.freeQty || 0); }));

  view.innerHTML = `
    <div class="inv-detail-hero">
      <div class="inv-dh-left">
        <div class="inv-med-well lg">${zoneSVG('suppliers')}</div>
        <div>
          <div class="inv-dh-badges">
            <span class="mono muted">${esc(s.code)}</span>
            <span class="badge badge-neutral">GSTIN ${esc(s.gstNumber)}</span>
            ${badge(s.status)}
          </div>
          <h2 class="inv-dh-title">${esc(s.name)}</h2>
          <p class="muted" style="margin:2px 0 0">${esc(s.contactPerson)} · ${esc(s.phone)}</p>
        </div>
      </div>
      <div class="inv-dh-right">
        ${can('supplier.manage') ? `<button class="btn btn-secondary" data-edit>${icon('pencil')}Edit</button>` : ''}
        ${can('grn.create') && s.status === 'ACTIVE' ? `<a class="btn btn-primary" href="#/grn/new">${icon('plus')}New GRN</a>` : ''}
      </div>
    </div>

    <div class="inv-zones inv-detail-zones">
      <div class="inv-zone-card static"><div class="inv-zone-ic tone-navy">${zoneSVG('requests')}</div><div class="inv-zone-body"><span class="inv-zone-lbl">Total GRNs</span><strong class="inv-zone-val">${fmtNum(st.grns.length)}</strong><span class="inv-zone-sub">${st.posted.length} posted receipts</span></div></div>
      <div class="inv-zone-card static"><div class="inv-zone-ic tone-teal">${zoneSVG('analytics')}</div><div class="inv-zone-body"><span class="inv-zone-lbl">Purchase Value</span><strong class="inv-zone-val">${fmtCompactINR(st.value)}</strong><span class="inv-zone-sub">Posted invoices</span></div></div>
      <div class="inv-zone-card static"><div class="inv-zone-ic tone-info">${zoneSVG('batches')}</div><div class="inv-zone-body"><span class="inv-zone-lbl">Batches Supplied</span><strong class="inv-zone-val">${fmtNum(batches.length)}</strong><span class="inv-zone-sub">${batches.filter((b) => batchBalance(b.id) > 0).length} currently in stock</span></div></div>
      <div class="inv-zone-card static"><div class="inv-zone-ic tone-purple">${zoneSVG('inTransit')}</div><div class="inv-zone-body"><span class="inv-zone-lbl">Last Receipt</span><strong class="inv-zone-val">${st.last ? fmtDate(st.last.receivedAt) : '—'}</strong><span class="inv-zone-sub">${st.last ? esc(st.last.invoiceNo) : 'No receipts yet'}</span></div></div>
    </div>

    <div class="grid grid-1-2 mt-2">
      ${card('Supplier Profile', dl([['Contact Person', esc(s.contactPerson)], ['Phone', `<a href="tel:${esc(s.phone)}">${esc(s.phone)}</a>`], ['Email', `<a href="mailto:${esc(s.email)}">${esc(s.email)}</a>`], ['GST Number', `<span class="mono">${esc(s.gstNumber)}</span>`], ['Address', esc(s.address)], ['Remarks', esc(s.remarks || '—')]]))}
      ${card('Monthly Purchase History', '<div class="chart-box sm"><canvas id="ch-ph"></canvas></div>', { sub: 'Posted receipt value by month' })}
    </div>

    ${card('Associated GRNs', st.grns.length ? `<div class="table-scroll"><table class="table dense"><thead><tr><th>GRN</th><th>Invoice</th><th>Received</th><th>Received By</th><th class="ta-right">Items</th><th class="ta-right">Value</th><th>Status</th></tr></thead><tbody>${[...st.grns].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)).map((g) => `<tr class="clickable" onclick="location.hash='#/grn/${g.id}'"><td class="cell-main">${g.id}</td><td class="mono">${esc(g.invoiceNo)}</td><td>${fmtDateTime(g.receivedAt)}</td><td>${esc(userName(g.receivedBy))}</td><td class="ta-right">${g.items.length}</td><td class="ta-right mono">${fmtINR(grnTotals(g).grand)}</td><td>${badge(g.status)}</td></tr>`).join('')}</tbody></table></div>` : emptyState('files', 'No GRNs yet'), { cls: 'flush mt-2' })}
    ${card('Medicines Supplied (posted)', Object.keys(meds).length ? `<ul class="list-plain" style="padding:0 20px">${Object.entries(meds).sort((a, b) => b[1] - a[1]).map(([id, q]) => `<li class="list-row"><a href="#/inventory/${id}">${esc(medName(id))}</a><strong class="mono">${fmtNum(q)} units</strong></li>`).join('')}</ul>` : emptyState('pill', 'Nothing posted yet'), { cls: 'flush mt-2' })}`;

  view.querySelector('[data-edit]')?.addEventListener('click', () => supplierForm(s, () => renderDetails(view, params)));
  const months = {};
  st.posted.forEach((g) => { const k = ymd(g.postedAt || g.receivedAt).slice(0, 7); months[k] = (months[k] || 0) + grnTotals(g).grand; });
  const keys = Object.keys(months).sort();
  chart(view.querySelector('#ch-ph'), {
    type: 'bar',
    data: { labels: keys.map((k) => new Date(k + '-01T00:00').toLocaleString('en-IN', { month: 'short', year: '2-digit' })), datasets: [{ label: 'Value', data: keys.map((k) => Math.round(months[k])), backgroundColor: '#0A7C86', borderRadius: 4, maxBarThickness: 36 }] },
    options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => fmtINR(c.raw) } } }, scales: { y: { beginAtZero: true, ticks: { callback: (v) => fmtCompactINR(v) } }, x: { grid: { display: false } } } }
  });
  refreshIcons(view);
  return () => destroyCharts();
}
