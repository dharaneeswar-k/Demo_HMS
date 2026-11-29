// Module 1 — Stock Receiving / Goods Receipt Note (GRN)
// Supports all 4 hospital item types (Medicine, Consumable, Lab item, General item) in one clean flow.
import { store } from '../data-service.js';
import { currentUser, can } from '../auth.js';
import { grnTotals, lineCalc, supplierName, userName, medName, locationName, daysUntil, batchStatus, grnDocsPending, batchBalance, STORE_LOC } from '../calculations.js';
import { validateGrn } from '../validation.js';
import { newGrnDraft, saveGrn, submitGrn, verifyAndPost, approveGrn, rejectGrn, cancelGrn, sendBackGrn, supplierReturn, attachGrnDocs, rememberItemNames } from '../services.js';
import { parseInvoiceFile, supplierBills, linesFromBill, aliasKey, downloadSampleInvoice } from '../grn-import.js';
import { saveBlob, deleteBlob, attachmentURL } from '../attachment-store.js';
import { parseEInvoiceQR, demoEInvoiceQR, qrDetector } from '../einvoice-qr.js';
import { ITEM_TYPES, TYPE_ORDER, catalog, lineType, lineName, itemTypeOf, typeLabel, splitKey } from '../stock-items.js';
import * as LS from '../labstock.js';
import { card, dataTable, exportTable, confirmDialog, openModal, combo, dropzone, emptyState, dl } from '../components.js';
import { toast } from '../notifications.js';
import { esc, icon, refreshIcons, fmtINR, fmtNum, fmtDate, fmtDateTime, fmtCompactINR, fileSize, ymd, clone, titleCase, debounce } from '../utils.js';
import { setMeta } from '../app.js';
import { navigate } from '../router.js';
import { medFormSVG, labKindSVG, classifyStorage, grnZoneSVG, grnActionSVG } from '../store-svg.js';

// Dot-free icon status pills used across Receive Stock list, workbench, and detail screens
const GRN_STATUS_META = {
  DRAFT: ['Draft', 'neutral', 'file-edit'],
  VALIDATION_REQUIRED: ['Needs Fix', 'warn', 'alert-circle'],
  SUBMITTED: ['Needs Check', 'info', 'clock'],
  PENDING_APPROVAL: ['Owner Approval', 'purple', 'shield-alert'],
  POSTED: ['Stock Added', 'ok', 'check-circle-2'],
  REJECTED: ['Rejected', 'danger', 'x-circle'],
  CANCELLED: ['Cancelled', 'neutral', 'ban'],
  ACTIVE: ['Usable', 'ok', 'check-circle-2'],
  NEAR_EXPIRY: ['Near Expiry', 'warn', 'calendar-clock'],
  EXPIRED: ['Expired', 'danger', 'calendar-x'],
  QUARANTINED: ['Quarantined', 'danger', 'shield-off'],
  RETURNED: ['Returned', 'neutral', 'undo-2'],
  DEPLETED: ['Depleted', 'neutral', 'minus-circle'],
  INACTIVE: ['Inactive', 'neutral', 'pause-circle']
};

function statusPill(st, customLabel) {
  const [label, tone, ic] = GRN_STATUS_META[st] || [titleCase(st || 'Active'), 'neutral', 'tag'];
  return `<span class="grn-pill is-${tone}">${icon(ic)}<span>${esc(customLabel || label)}</span></span>`;
}

const VALIDATION_META = {
  WAITING: ['Queued', 'neutral', 'clock'],
  CHECKING: ['Validating…', 'info', 'loader'],
  INVOICE_DETECTED: ['Invoice verified', 'ok', 'file-check'],
  INVOICE_REVIEW: ['Check document', 'warn', 'file-warning'],
  PHOTO_UPLOADED: ['Photo attached', 'ok', 'image-plus'],
  NEEDS_MANUAL_REVIEW: ['Low resolution', 'warn', 'alert-triangle'],
  FAILED: ['Upload error', 'danger', 'alert-circle']
};

const docPill = (s) => {
  const [label, tone, ic] = VALIDATION_META[s] || [titleCase(s || 'Uploaded'), 'neutral', 'file'];
  return `<span class="grn-pill is-${tone}">${s === 'CHECKING' ? '<span class="spinner spinner-dark" style="width:11px;height:11px;border-width:2px"></span>' : icon(ic)}<span>${esc(label)}</span></span>`;
};

function grnZoneKind(g) {
  if (grnDocsPending(g)) return 'docs';
  if (g.status === 'POSTED') return 'posted';
  if (['SUBMITTED', 'PENDING_APPROVAL'].includes(g.status)) return 'pending';
  if (['DRAFT', 'VALIDATION_REQUIRED'].includes(g.status)) return 'draft';
  return 'all';
}

function lineItemSVG(it, size = 'sm') {
  if (it?.kitId) {
    const k = store.get('labKits', it.kitId);
    return labKindSVG(k?.kind || 'REAGENT', { size, cold: k?.storage === 'COLD', frozen: k?.storage === 'FROZEN', name: k?.name });
  }
  const m = it?.medicineId && store.get('medicines', it.medicineId);
  if (!m) return '';
  return medFormSVG(m, m.category, { size, cold: classifyStorage(m.storage).key === 'cold' });
}

// =====================================================================
// LIST — STRUCTURED DELIVERY RECEIVING REGISTER
// =====================================================================
export function renderList(view, params, query) {
  let stage = query.docs ? 'DOCS' : (query.status ? (['DRAFT', 'VALIDATION_REQUIRED'].includes(query.status) ? 'DRAFTS' : query.status) : '');
  let supFilter = query.supplier || '';
  let searchQ = '';
  let fromDate = '';
  let toDate = '';
  let datesOpen = false;
  let viewMode = 'queue'; // 'queue' | 'table'

  const GROUPS = {
    DRAFTS: ['DRAFT', 'VALIDATION_REQUIRED'],
    VERIFY: ['SUBMITTED', 'PENDING_APPROVAL'],
    CLOSED: ['REJECTED', 'CANCELLED']
  };
  const inStage = (g, s) => !s || (s === 'DOCS' ? grnDocsPending(g) : GROUPS[s] ? GROUPS[s].includes(g.status) : g.status === s);

  const columns = [
    { key: 'id', label: 'GRN No.', render: (g) => `<a class="cell-main" href="#/grn/${g.id}">${esc(g.id)}</a>${g.requiresOwnerApproval ? `<div class="cell-sub text-warning">Owner exception</div>` : ''}${grnDocsPending(g) ? `<div class="cell-sub text-warning">Docs due</div>` : ''}` },
    { key: 'supplier', label: 'Supplier', value: (g) => supplierName(g.supplierId), render: (g) => `${esc(supplierName(g.supplierId))}` },
    { key: 'invoiceNo', label: 'Invoice No.', render: (g) => `<span class="mono">${esc(g.invoiceNo || '—')}</span>` },
    { key: 'receivedAt', label: 'Received Date', value: (g) => g.receivedAt, render: (g) => fmtDateTime(g.receivedAt), csv: (g) => fmtDateTime(g.receivedAt) },
    { key: 'receivedBy', label: 'Received By', value: (g) => userName(g.receivedBy), render: (g) => esc(userName(g.receivedBy)) },
    { key: 'items', label: 'Items', align: 'right', value: (g) => g.items.length, render: (g) => g.items.length },
    { key: 'qty', label: 'Units', align: 'right', value: (g) => grnTotals(g).totalQty, render: (g) => fmtNum(grnTotals(g).totalQty) },
    { key: 'value', label: 'Value', align: 'right', value: (g) => grnTotals(g).grand, render: (g) => `<strong>${fmtINR(grnTotals(g).grand)}</strong>` },
    { key: 'status', label: 'Status', render: (g) => statusPill(g.status) },
    {
      key: '', label: 'Action', sortable: false, csv: false, align: 'right',
      render: (g) => `<div class="row-actions">
        ${['DRAFT', 'VALIDATION_REQUIRED'].includes(g.status) && can('grn.create') ? `<a class="btn btn-secondary btn-sm" href="#/grn/${g.id}/edit">Resume</a>`
          : g.status === 'SUBMITTED' && can('grn.verify') ? `<a class="btn btn-primary btn-sm" href="#/grn/${g.id}">Verify</a>`
          : g.status === 'PENDING_APPROVAL' && can('grn.approve.exceptional') ? `<a class="btn btn-primary btn-sm" href="#/grn/${g.id}">Review</a>`
          : `<a class="btn btn-ghost btn-sm" href="#/grn/${g.id}">Open</a>`}
      </div>`
    }
  ];

  const render = () => {
    const all = [...store.all('grns')].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
    const sumVal = (list) => list.reduce((acc, g) => acc + grnTotals(g).grand, 0);

    const drafts = all.filter((g) => GROUPS.DRAFTS.includes(g.status));
    const verify = all.filter((g) => GROUPS.VERIFY.includes(g.status));
    const posted = all.filter((g) => g.status === 'POSTED');
    const docsDue = all.filter((g) => grnDocsPending(g));

    const filtered = all.filter((g) => {
      if (!inStage(g, stage)) return false;
      if (supFilter && g.supplierId !== supFilter) return false;
      if (fromDate && ymd(g.receivedAt) < fromDate) return false;
      if (toDate && ymd(g.receivedAt) > toDate) return false;
      if (searchQ) {
        const needle = searchQ.toLowerCase();
        const hay = [g.id, g.invoiceNo, supplierName(g.supplierId), g.poRef, userName(g.receivedBy)].join(' ').toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    const STAGES = [
      ['', 'All Deliveries', all.length, fmtCompactINR(sumVal(all)), ''],
      ['VERIFY', 'Needs Check / Approval', verify.length, verify.length ? 'Awaiting sign-off' : 'Queue clear', verify.length ? 'warn' : ''],
      ['DRAFTS', 'Unfinished Drafts', drafts.length, drafts.length ? 'Saved work in progress' : 'None saved', ''],
      ['POSTED', 'Posted to Store', posted.length, fmtCompactINR(sumVal(posted)), 'ok'],
      ['DOCS', 'Bills / Photos Due', docsDue.length, docsDue.length ? 'Invoice upload pending' : 'All bills complete', docsDue.length ? 'danger' : '']
    ];

    view.innerHTML = `
      <div class="page-head grn-desk-top">
        <div class="grn-desk-id">
          <div class="grn-desk-ic">${grnZoneSVG('all')}</div>
          <div>
            <h2 style="margin:0;font-size:17px">Receiving Desk</h2>
            <p class="muted small" style="margin:2px 0 0">Log incoming supplier bills (medicines, consumables, lab kits &amp; general items) and post verified stock to <strong>Central Store</strong>.</p>
          </div>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn-secondary" data-export>${icon('download')}Export CSV</button>
          ${can('grn.create') ? `<a class="btn btn-primary" href="#/grn/new">${icon('plus')}Receive New Delivery</a>` : ''}
        </div>
      </div>

      <section class="grn-pipe-bar" role="tablist" aria-label="Receiving workflow stages">
        ${STAGES.map(([id, title, count, sub, tone]) => `
          <button type="button" class="grn-pipe-seg ${stage === id ? 'active' : ''}" data-stage="${id}">
            <div class="grn-pipe-row">
              <span class="grn-pipe-title">${title}</span>
              <strong class="grn-pipe-num ${tone ? `is-${tone}` : ''}">${fmtNum(count)}</strong>
            </div>
            <span class="grn-pipe-sub">${sub}</span>
          </button>`).join('')}
      </section>

      <section class="card grn-ledger-card">
        <div class="toolbar grn-ledger-tb">
          <div class="search">${icon('search')}<input class="input" type="search" placeholder="Search GRN #, invoice number, supplier, PO or staff…" data-f="q" value="${esc(searchQ)}"></div>
          <select class="input" data-f="supplier">
            <option value="">All suppliers</option>
            ${store.all('suppliers').map((s) => `<option value="${s.id}" ${supFilter === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
          </select>
          <button type="button" class="more-toggle" data-more>${icon('calendar')}Date range</button>
          <span class="collapsible ${datesOpen ? '' : 'closed'} row" data-dates>
            <span class="filter-label">From</span><input type="date" class="input" data-f="from" value="${esc(fromDate)}">
            <span class="filter-label">To</span><input type="date" class="input" data-f="to" value="${esc(toDate)}">
          </span>
          ${(searchQ || supFilter || fromDate || toDate || stage) ? `<button type="button" class="btn btn-ghost btn-sm" data-clear>${icon('x')}Reset</button>` : ''}
          <span class="spacer"></span>
          <div class="inv-view-toggle" role="group" aria-label="Display format">
            <button type="button" class="inv-vt-btn ${viewMode === 'queue' ? 'active' : ''}" data-mode="queue">${icon('rows-3')}Queue</button>
            <button type="button" class="inv-vt-btn ${viewMode === 'table' ? 'active' : ''}" data-mode="table">${icon('table')}Table</button>
          </div>
        </div>
        <div data-host></div>
      </section>`;

    const host = view.querySelector('[data-host]');

    if (viewMode === 'table') {
      const table = dataTable({
        columns, rows: filtered, pageSize: 15, sort: { key: 'receivedAt', dir: 'desc' },
        onRowClick: (g) => navigate('#/grn/' + g.id),
        empty: emptyState('package-search', 'No receipts match these filters', 'Clear filters or receive a new supplier delivery.', can('grn.create') ? `<a class="btn btn-primary" href="#/grn/new">${icon('plus')}Receive New Delivery</a>` : '')
      });
      host.innerHTML = '';
      host.appendChild(table.el);
      view.querySelector('[data-export]').onclick = () => {
        exportTable(`grn-list-${ymd()}.csv`, columns, table.getRows());
        toast('GRN list exported as CSV.');
      };
    } else {
      renderQueue(host, filtered);
      view.querySelector('[data-export]').onclick = () => {
        exportTable(`grn-list-${ymd()}.csv`, columns, filtered);
        toast('GRN list exported as CSV.');
      };
    }

    view.querySelectorAll('[data-stage]').forEach((b) => { b.onclick = () => { stage = b.dataset.stage; render(); }; });
    view.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => { viewMode = b.dataset.mode; render(); }; });
    const qIn = view.querySelector('[data-f="q"]');
    qIn?.addEventListener('input', debounce(() => {
      searchQ = qIn.value.trim();
      render();
      const r = view.querySelector('[data-f="q"]');
      if (r) { r.focus(); r.setSelectionRange(r.value.length, r.value.length); }
    }, 150));
    view.querySelector('[data-f="supplier"]')?.addEventListener('change', (e) => { supFilter = e.target.value; render(); });
    view.querySelector('[data-f="from"]')?.addEventListener('change', (e) => { fromDate = e.target.value; render(); });
    view.querySelector('[data-f="to"]')?.addEventListener('change', (e) => { toDate = e.target.value; render(); });
    view.querySelector('[data-more]')?.addEventListener('click', () => { datesOpen = !datesOpen; view.querySelector('[data-dates]').classList.toggle('closed', !datesOpen); });
    view.querySelector('[data-clear]')?.addEventListener('click', () => { stage = ''; supFilter = ''; searchQ = ''; fromDate = ''; toDate = ''; render(); });
    view.querySelectorAll('[data-open-grn]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('a, button')) return;
        navigate('#/grn/' + el.dataset.openGrn);
      });
    });
    refreshIcons(view);
  };

  function rowHTML(g) {
    const t = grnTotals(g);
    const sup = supplierName(g.supplierId);
    const kind = grnZoneKind(g);
    const docsDue = grnDocsPending(g);

    let cta = `<a class="btn btn-secondary btn-sm" href="#/grn/${g.id}">Open${icon('chevron-right')}</a>`;
    if (['DRAFT', 'VALIDATION_REQUIRED'].includes(g.status) && can('grn.create')) {
      cta = `<a class="btn btn-secondary btn-sm" href="#/grn/${g.id}/edit">${icon('pencil')}Resume</a>`;
    } else if (g.status === 'SUBMITTED' && can('grn.verify')) {
      cta = `<a class="btn btn-primary btn-sm" href="#/grn/${g.id}">${icon('clipboard-check')}Verify</a>`;
    } else if (g.status === 'PENDING_APPROVAL' && can('grn.approve.exceptional')) {
      cta = `<a class="btn btn-primary btn-sm" href="#/grn/${g.id}">${icon('shield-check')}Review</a>`;
    }

    const flags = [];
    if (g.einvoice) flags.push('<span class="grn-mini-flag ok">QR verified</span>');
    if (docsDue) flags.push('<span class="grn-mini-flag warn">Bill upload due</span>');
    if (g.requiresOwnerApproval && g.status !== 'POSTED') flags.push('<span class="grn-mini-flag warn">Owner review</span>');

    return `<div class="grn-list-row" data-open-grn="${g.id}">
      <div class="grn-lr-sup">
        <div class="grn-lr-ic">${grnZoneSVG(kind)}</div>
        <div class="grn-lr-id">
          <a class="grn-lr-name" href="#/grn/${g.id}">${esc(sup)}</a>
          <div class="grn-lr-sub"><span class="mono">${esc(g.id)}</span> · ${esc(locationName(g.locationId))} · By ${esc(userName(g.receivedBy))}</div>
        </div>
      </div>

      <div class="grn-lr-inv">
        <strong class="mono">${esc(g.invoiceNo || 'Invoice pending')}</strong>
        <div class="grn-lr-sub">${g.invoiceDate ? fmtDate(g.invoiceDate) : fmtDate(g.receivedAt)}${flags.length ? ` · ${flags.join(' ')}` : ''}</div>
      </div>

      <div class="grn-lr-qty">
        <strong>${fmtNum(t.lines)} ${t.lines === 1 ? 'item' : 'items'}</strong>
        <div class="grn-lr-sub">${fmtNum(t.qty)}${t.free ? ` + ${fmtNum(t.free)} free` : ''} units</div>
      </div>

      <div class="grn-lr-val">
        <strong>${fmtINR(t.grand)}</strong>
        <div class="grn-lr-sub">${fmtDate(g.receivedAt)}</div>
      </div>

      <div class="grn-lr-st">${statusPill(g.status)}</div>

      <div class="grn-lr-act">${cta}</div>
    </div>`;
  }

  function renderQueue(host, list) {
    if (!list.length) {
      host.innerHTML = emptyState('package-search', 'No deliveries match your filter', 'Switch stage above or start receiving a supplier invoice.', can('grn.create') ? `<a class="btn btn-primary" href="#/grn/new">${icon('plus')}Receive New Delivery</a>` : '');
      return;
    }

    const colHeader = `<div class="grn-list-head">
      <span>Supplier &amp; Receipt</span>
      <span>Tax Invoice</span>
      <span class="ta-right">Consignment</span>
      <span class="ta-right">Grand Total</span>
      <span>Stage</span>
      <span class="ta-right">Action</span>
    </div>`;

    if (!stage) {
      const actionItems = list.filter((g) => ['DRAFT', 'VALIDATION_REQUIRED', 'SUBMITTED', 'PENDING_APPROVAL'].includes(g.status));
      const historyItems = list.filter((g) => !actionItems.includes(g));
      host.innerHTML = `<div class="grn-ledger-wrap">
        ${colHeader}
        ${actionItems.length ? `<div class="grn-grp-lbl">In Progress &amp; Pending Sign-Off (${actionItems.length})</div>${actionItems.map(rowHTML).join('')}` : ''}
        ${historyItems.length ? `<div class="grn-grp-lbl">${actionItems.length ? `Posted &amp; Completed Receipts (${historyItems.length})` : `All Receipts (${historyItems.length})`}</div>${historyItems.map(rowHTML).join('')}` : ''}
      </div>`;
      return;
    }

    host.innerHTML = `<div class="grn-ledger-wrap">${colHeader}${list.map(rowHTML).join('')}</div>`;
  }

  render();
}

// =====================================================================
// 3-STEP RECEIVE STOCK WORKBENCH
// =====================================================================
const STEPS = [
  { n: 1, t: 'Supplier, Invoice & Proofs', s: 'Bill details, GST QR & photos' },
  { n: 2, t: 'Items, Batches & Lots', s: 'Medicines, consumables, lab & general' },
  { n: 3, t: 'Review & Post Stock', s: 'Count verification & submit' }
];
const LATER_REASONS = ['Supplier did not send the invoice with the carton', 'Invoice arrives separately by email / WhatsApp', 'Delivered on delivery challan only', 'Scanner or camera temporarily unavailable', 'Other'];

export function renderWizard(view, params, query = {}) {
  const user = currentUser();
  let g;
  if (params.id) {
    const ex = store.get('grns', params.id);
    if (!ex) { view.innerHTML = emptyState('file-question', 'GRN not found', '', '<a class="btn btn-primary" href="#/grn">Back to Receive Stock</a>'); return; }
    if (!['DRAFT', 'VALIDATION_REQUIRED', 'SUBMITTED'].includes(ex.status)) {
      view.innerHTML = emptyState('lock', `${ex.id} is ${titleCase(ex.status)}`, 'Posted, rejected or cancelled GRNs cannot be edited. Use Supplier Return or Stock Adjustment for corrections.', `<a class="btn btn-primary" href="#/grn/${ex.id}">View Receipt</a>`);
      return;
    }
    if (ex.status === 'SUBMITTED' && !can('grn.verify') && ex.receivedBy !== user.id) { view.innerHTML = emptyState('lock', 'Submitted GRNs can only be edited by the submitter or a manager'); return; }
    g = clone(ex);
    setMeta({ title: `Edit ${g.id}`, crumbs: [{ label: 'Receive Stock', href: '#/grn' }, g.id] });
  } else {
    g = newGrnDraft(user);
  }
  const pending = new Map();
  const openMore = new Set();
  const metaOf = (id) => pending.get(id) || store.get('attachments', id);
  let step = 1; let dirty = false; let confirmed = false; let finished = null;
  const markDirty = () => { dirty = true; };
  const beforeUnload = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', beforeUnload);

  // Map validation step (1, 2, 3, 4) -> unified 3-step flow (1=Invoice+Docs, 2=Items, 3=Review/Post)
  const uiStepFor = (valStep) => (valStep === 2 ? 2 : valStep === 4 ? 3 : 1);

  view.innerHTML = `
    <div class="page-head inv-top-bar">
      <div class="grn-wiz-meta">
        <span class="mono strong">${esc(g.id)}</span>
        <span class="inv-cat-chip">${esc(userName(g.receivedBy))}</span>
        <span class="muted small">${fmtDateTime(g.receivedAt)}</span>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-ghost btn-sm" data-act="discard">${icon('x')}${g.isNew ? 'Discard' : 'Close'}</button>
        <button type="button" class="btn btn-secondary btn-sm" data-act="draft">${icon('save')}Save Draft</button>
      </div>
    </div>
    <div class="stepper grn-stepper" data-stepper></div>
    <div data-step></div>
    <div class="wizard-foot grn-wiz-foot" data-foot>
      <div class="row"><button type="button" class="btn btn-ghost" data-act="discard">${icon('x')}${g.isNew ? 'Discard' : 'Close'}</button><span class="muted small" data-dirty></span></div>
      <div class="row">
        <button type="button" class="btn btn-secondary" data-act="draft">${icon('save')}Save Draft</button>
        <button type="button" class="btn btn-secondary" data-act="back">${icon('arrow-left')}Back</button>
        <button type="button" class="btn btn-primary" data-act="next">Next Step${icon('arrow-right')}</button>
      </div>
    </div>`;
  const stepHost = view.querySelector('[data-step]');

  function drawStepper() {
    const v = validateGrn(g);
    view.querySelector('[data-stepper]').innerHTML = STEPS.map((s) => {
      const err = v.errors.some((e) => uiStepFor(e.step) === s.n) && (s.n < step || step === 3);
      const done = s.n < step && !err;
      return `<button type="button" class="step ${s.n === step ? 'active' : ''} ${done ? 'done' : ''} ${err ? 'err' : ''}" data-go="${s.n}" ${finished ? 'disabled' : ''}>
        <span class="step-num">${done ? icon('check') : err ? icon('alert-triangle') : s.n}</span>
        <span class="step-txt"><strong>${s.t}</strong><small>${s.s}</small></span>
      </button>`;
    }).join('');
    view.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => go(+b.dataset.go); });
    refreshIcons(view.querySelector('[data-stepper]'));
  }
  function drawFoot() {
    const foot = view.querySelector('[data-foot]');
    foot.classList.toggle('hidden', !!finished);
    foot.querySelector('[data-act=back]').disabled = step === 1;
    const nextBtn = foot.querySelector('[data-act=next]');
    nextBtn.classList.toggle('hidden', step === 3);
    if (step === 1) nextBtn.innerHTML = `Next: Add Items${icon('arrow-right')}`;
    else if (step === 2) nextBtn.innerHTML = `Next: Review &amp; Post${icon('arrow-right')}`;
    foot.querySelector('[data-dirty]').textContent = dirty ? 'Unsaved changes' : (g.isNew ? 'Not saved yet' : `Saved · ${fmtDateTime(g.updatedAt)}`);
  }
  function go(n) {
    if (finished) return;
    step = Math.max(1, Math.min(3, n));
    drawStepper(); drawFoot();
    stepHost.innerHTML = '';
    [null, renderStep1, renderStep2, renderStep3][step]();
    refreshIcons(stepHost);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  view.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'back') go(step - 1);
    if (a === 'next') {
      const v = validateGrn(g);
      const errs = v.errors.filter((x) => uiStepFor(x.step) === step);
      if (errs.length && step < 3) toast(`${errs.length} required detail(s) still missing — you can fill them before submitting.`, 'warning', errs[0].msg);
      go(step + 1);
    }
    if (a === 'draft') doSave();
    if (a === 'discard') {
      if (dirty && !(await confirmDialog({ title: 'Leave without saving?', message: 'Unsaved details on this receipt will be discarded.', confirmLabel: 'Leave', tone: 'danger', iconName: 'alert-triangle' }))) return;
      dirty = false;
      for (const id of pending.keys()) deleteBlob(id).catch(() => {});
      navigate(g.isNew ? '#/grn' : '#/grn/' + g.id);
    }
  });

  function persistPending() {
    const refs = new Set([g.attachments.invoice, ...g.attachments.photos].filter(Boolean));
    for (const [id, m] of pending) {
      if (refs.has(id) && !['WAITING', 'CHECKING'].includes(m.validation)) { store.insert('attachments', { ...m, grnId: g.id }); pending.delete(id); }
    }
  }
  function doSave(silent) {
    if ([...pending.values()].some((m) => ['WAITING', 'CHECKING'].includes(m.validation))) { toast('Please wait for uploads to finish validating.', 'warning'); return null; }
    try {
      persistPending();
      const saved = saveGrn(g, user, 'Draft saved from wizard');
      const wasNew = g.isNew;
      g = clone(saved); dirty = false;
      if (!silent) toast(`${g.id} saved as ${titleCase(g.status)}.`, 'success', 'Draft saved');
      if (wasNew) history.replaceState(null, '', `#/grn/${g.id}/edit`);
      setMeta({ title: `Edit ${g.id}`, crumbs: [{ label: 'Receive Stock', href: '#/grn' }, g.id] });
      drawFoot(); drawStepper();
      return g;
    } catch (err) { toast(err.message, 'error'); return null; }
  }

  // ---------------- Step 1: Supplier, Tax Invoice & Supporting Proofs ----------------
  function renderStep1() {
    const sups = store.all('suppliers');
    const locs = store.all('locations').filter((l) => (l.active && l.type === 'STORE') || l.id === g.locationId); // the Central Store is the only door for supplier stock
    stepHost.innerHTML = `<div data-qr></div>
      <div class="grn-s1-grid">
        <div class="grn-s1-main">
          ${card('Supplier & Tax Invoice Details', `
            <div class="form-grid">
              <div class="field col-8" data-fld="supplier"><label>Supplier <span class="req">*</span></label><div data-sup></div></div>
              <div class="field col-4"><label>Receiving Dock <span class="req">*</span></label><select class="input" data-k="locationId">${locs.map((l) => `<option value="${l.id}" ${l.id === g.locationId ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></div>
              <div class="field col-4" data-fld="invoiceNo"><label>Supplier Invoice No. <span class="req">*</span></label><input class="input mono" data-k="invoiceNo" value="${esc(g.invoiceNo)}" placeholder="e.g. SMP/26-27/1500"></div>
              <div class="field col-4" data-fld="invoiceDate"><label>Invoice Date <span class="req">*</span></label><input class="input" type="date" data-k="invoiceDate" max="${ymd()}" value="${esc(g.invoiceDate)}"></div>
              <div class="field col-4"><label>Billed Total on Invoice (₹)</label><input class="input ta-right mono" type="number" min="0" step="0.01" data-k="invoiceAmount" value="${esc(g.invoiceAmount)}" placeholder="0.00"></div>
              <div class="field col-4"><label>PO / Reference No.</label><input class="input" data-k="poRef" value="${esc(g.poRef)}" placeholder="Optional e.g. PO-NH-0123"></div>
              <div class="field col-8"><label>Delivery Remarks / Temperature Note</label><input class="input" data-k="remarks" value="${esc(g.remarks)}" placeholder="Cold box seal, transporter name, short packs…"></div>
            </div>
            <div data-s1-errs class="mt-2"></div>`)}
          <div data-supinfo></div>
        </div>

        <div class="grn-s1-docs">
          ${card('Invoice PDF & Box Photos', `
            <div class="grn-doc-stack">
              <div>
                <div class="grn-doc-lbl"><span>A. Tax Invoice</span><small class="muted">PDF or image (max ${store.settings().maxFileSizeMB} MB)</small></div>
                <div data-inv></div>
              </div>
              <div>
                <div class="grn-doc-lbl"><span>B. Delivery Parcel Photos</span><small class="muted">Up to ${store.settings().maxDeliveryPhotos} photos</small></div>
                <div data-photos></div>
              </div>
              <div data-later></div>
            </div>`)}
        </div>
      </div>`;

    combo(stepHost.querySelector('[data-sup]'), {
      options: sups.map((s) => ({ value: s.id, label: s.name, sub: `${s.code} · ${s.status === 'ACTIVE' ? s.contactPerson : 'INACTIVE'}`, disabled: s.status !== 'ACTIVE' && s.id !== g.supplierId, keywords: s.gstNumber })),
      value: g.supplierId, placeholder: 'Search supplier by name, code or GSTIN…',
      onChange: (v) => { g.supplierId = v; markDirty(); drawSupInfo(); drawFoot(); checkS1(); }
    });
    stepHost.querySelectorAll('[data-k]').forEach((inp) => inp.addEventListener('input', () => { g[inp.dataset.k] = inp.value; markDirty(); drawFoot(); checkS1(); }));
    drawSupInfo(); checkS1(true); drawQR(); drawInvoice(); drawPhotos(); drawLater();
  }
  function drawQR() {
    const host = stepHost.querySelector('[data-qr]'); if (!host) return;
    const q = g.einvoice;
    host.innerHTML = q
      ? `<div class="grn-qr-card is-read">
          <div class="grn-qr-ic">${grnActionSVG('qr')}</div>
          <div class="grow">
            <strong>GST e-Invoice QR Verified</strong> · Invoice <span class="mono">${esc(q.docNo)}</span> · ${fmtDate(q.docDate)} · <strong>${fmtINR(q.total)}</strong>${q.itemCount ? ` · ${q.itemCount} billed lines` : ''}
            <div class="small muted">Supplier GSTIN <span class="mono">${esc(q.sellerGstin)}</span>${q.irn ? ` · IRN ${esc(q.irn.slice(0, 14))}…` : ''}</div>
          </div>
          <div class="row"><button type="button" class="btn btn-secondary btn-sm" data-qr-scan>${icon('scan-line')}Re-scan</button><button type="button" class="btn btn-ghost btn-sm" data-qr-clear title="Clear QR">${icon('x')}</button></div>
        </div>`
      : `<div class="grn-qr-card">
          <div class="grn-qr-ic">${grnActionSVG('qr')}</div>
          <div class="grow">
            <strong>Have a GST Tax Invoice QR code?</strong>
            <div class="muted small">Scan with a barcode gun, camera, or photo to auto-fill supplier, invoice number, date, and amount in 1 second.</div>
          </div>
          <button type="button" class="btn btn-secondary" data-qr-scan>${icon('scan-line')}Scan GST QR</button>
        </div>`;
    host.querySelectorAll('[data-qr-scan]').forEach((b) => { b.onclick = scanQR; });
    const clr = host.querySelector('[data-qr-clear]');
    if (clr) clr.onclick = () => { g.einvoice = null; markDirty(); drawQR(); drawFoot(); };
    refreshIcons(host);
  }
  function useQR(q) {
    const sup = store.all('suppliers').find((x) => String(x.gstNumber || '').toUpperCase() === q.sellerGstin);
    g.einvoice = { ...q, scannedAt: new Date().toISOString(), scannedBy: user.id };
    g.invoiceNo = q.docNo;
    if (q.docDate && q.docDate <= ymd()) g.invoiceDate = q.docDate;
    if (q.total) g.invoiceAmount = q.total;
    if (sup && !g.supplierId) g.supplierId = sup.id;
    markDirty(); go(1);
    if (!sup) toast(`No supplier with GSTIN ${q.sellerGstin} in Masters. Pick manually or add it.`, 'warning', 'Supplier not found');
    else if (g.supplierId !== sup.id) toast(`This QR belongs to ${sup.name}, not ${supplierName(g.supplierId)}.`, 'warning', 'Different supplier');
    else toast(`Loaded invoice ${q.docNo} (${fmtINR(q.total)}) from ${sup.name}.`, 'success', 'GST QR applied');
  }
  async function scanQR() {
    const det = await qrDetector();
    let stream = null; let timer = null;
    const stop = () => { clearInterval(timer); timer = null; stream?.getTracks().forEach((t) => t.stop()); stream = null; };
    openModal({
      title: 'Scan GST Invoice QR Code', size: 'md', onClose: stop,
      subtitle: 'Reads the official tax invoice QR code to fill Supplier, Invoice No., Date, and Grand Total.',
      body: `<div class="field"><label>Barcode scanner or paste QR string</label><input class="input mono" data-qr-in placeholder="Focus here and scan QR with USB/Bluetooth scanner…" autocomplete="off" autofocus>
          <span class="field-hint">Hand-held scanners type the payload and press Enter automatically.</span></div>
        ${det ? `<div class="row mt-2"><button class="btn btn-secondary" data-cam>${icon('camera')}Use Camera</button><label class="btn btn-secondary">${icon('image')}Pick Photo of Bill<input type="file" accept="image/*" hidden data-qr-img></label></div>
          <video data-vid playsinline muted style="display:none;width:100%;max-height:280px;margin-top:10px;border-radius:8px;background:#000"></video>`
          : `<p class="muted small mt-2">${icon('info')} Live camera QR scanning requires Chrome on Android/Desktop; use a USB scanner or try the sample below.</p>`}
        <div data-qr-err class="mt-2"></div>
        <p class="small muted mt-2" style="border-top:1px solid var(--border);padding-top:10px">Demo shortcut: <button class="link small" data-demo>fill sample GST QR${g.supplierId ? ` for ${esc(supplierName(g.supplierId))}` : ''}</button></p>`,
      footer: [{ label: 'Close', onClick: (c) => c() }],
      onOpen: (wrap, close) => {
        const err = (m) => { wrap.querySelector('[data-qr-err]').innerHTML = m ? `<div class="alert alert-danger">${icon('alert-circle')}<span>${esc(m)}</span></div>` : ''; refreshIcons(wrap); };
        const tryText = (t) => { try { const q = parseEInvoiceQR(t); close(); useQR(q); return true; } catch (e) { err(e.message); return false; } };
        const inp = wrap.querySelector('[data-qr-in]');
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); tryText(inp.value); } });
        inp.addEventListener('paste', () => setTimeout(() => tryText(inp.value), 0));
        wrap.querySelector('[data-demo]').onclick = () => {
          const sup = store.get('suppliers', g.supplierId) || store.all('suppliers').find((x) => x.status === 'ACTIVE');
          tryText(demoEInvoiceQR({ sellerGstin: sup.gstNumber, docNo: `${sup.code}/${String(new Date().getFullYear()).slice(2)}-${Math.floor(1000 + Math.random() * 9000)}`, docDate: ymd(), total: Math.round(8000 + Math.random() * 30000), itemCount: 4 }));
        };
        const vid = wrap.querySelector('[data-vid]');
        wrap.querySelector('[data-cam]')?.addEventListener('click', async () => {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
            vid.srcObject = stream; vid.style.display = 'block'; await vid.play(); err('');
            timer = setInterval(async () => { try { const r = await det.detect(vid); if (r[0]) { stop(); tryText(r[0].rawValue); } } catch { /* retry */ } }, 350);
          } catch { err('Camera unavailable. Allow browser camera permission or use a scanner.'); }
        });
        wrap.querySelector('[data-qr-img]')?.addEventListener('change', async (e) => {
          const f = e.target.files[0]; if (!f) return;
          try { const r = await det.detect(await createImageBitmap(f)); if (!r[0]) err('No QR code found in image.'); else tryText(r[0].rawValue); }
          catch { err('Could not read that image.'); }
        });
      }
    });
  }
  function checkS1(initial) {
    const host = stepHost.querySelector('[data-s1-errs]'); if (!host) return;
    const errs = validateGrn(g).errors.filter((e) => e.step === 1);
    const dup = errs.find((e) => e.msg.startsWith('Duplicate'));
    host.innerHTML = dup ? `<div class="alert alert-danger">${icon('copy-x')}<div>${esc(dup.msg)}</div></div>` : (!initial && errs.length ? '' : '');
    refreshIcons(host);
  }
  function drawSupInfo() {
    const host = stepHost.querySelector('[data-supinfo]'); if (!host) return;
    const s = store.get('suppliers', g.supplierId);
    if (!s) { host.innerHTML = ''; return; }
    const last = store.all('grns').filter((x) => x.supplierId === s.id && x.status === 'POSTED').sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))[0];
    host.innerHTML = `<div class="grn-sup-strip mt-2">
      <div><strong>${esc(s.name)}</strong><div class="muted small">${esc(s.contactPerson)} · ${esc(s.phone)} · GSTIN <span class="mono">${esc(s.gstNumber)}</span></div></div>
      <div class="row" style="gap:8px">${statusPill(s.status)}${last ? `<a class="btn btn-ghost btn-sm" href="#/grn/${last.id}">Last GRN: ${last.id}</a>` : ''}</div>
    </div>`;
    refreshIcons(host);
  }

  function drawLater() {
    const host = stepHost.querySelector('[data-later]'); if (!host) return;
    const on = !!g.docsLater; const hasAll = g.attachments.invoice && g.attachments.photos.length;
    if (hasAll && !on) { host.innerHTML = ''; return; }
    host.innerHTML = `<div class="later-box ${on ? 'on' : ''}">
      <label class="check"><input type="checkbox" data-later-on ${on ? 'checked' : ''}> <span><strong>Upload invoice / photos later</strong> — marks receipt <strong>Invoice pending</strong> so store can still check stock in now.</span></label>
      ${on ? `<div class="field mt-2"><label>Reason <span class="req">*</span></label><select class="input" data-later-reason><option value="">Choose reason…</option>${LATER_REASONS.map((r) => `<option ${g.docsLaterReason === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></div>` : ''}
    </div>`;
    host.querySelector('[data-later-on]').onchange = (e) => { g.docsLater = e.target.checked; if (!g.docsLater) g.docsLaterReason = ''; markDirty(); drawLater(); drawStepper(); drawFoot(); };
    const r = host.querySelector('[data-later-reason]');
    if (r) r.onchange = () => { g.docsLaterReason = r.value; markDirty(); drawStepper(); drawFoot(); };
    refreshIcons(host);
  }
  function nextAttId(offset = 0) {
    const all = [...store.all('attachments').map((a) => a.id), ...pending.keys()];
    const max = all.reduce((m, id) => Math.max(m, +(id.split('-')[1]) || 0), 0);
    return 'ATT-' + String(max + 1 + offset).padStart(4, '0');
  }
  function acceptFile(file, category) {
    const s = store.settings();
    const okTypes = category === 'INVOICE' ? ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'application/pdf'] : ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'image/heic'];
    if (!okTypes.includes(file.type)) return `${file.name}: unsupported file type (${file.type || 'unknown'}).`;
    if (file.size > s.maxFileSizeMB * 1048576) return `${file.name}: exceeds ${s.maxFileSizeMB} MB limit.`;
    if (file.size === 0) return `${file.name}: file is empty.`;
    return null;
  }
  async function ingest(file, category, onTick) {
    const id = nextAttId();
    const meta = { id, grnId: 'PENDING', category, name: file.name, type: file.type, size: file.size, src: null, storage: 'idb', validation: 'WAITING', uploadedBy: user.id, uploadedAt: new Date().toISOString(), progress: 0 };
    pending.set(id, meta);
    await saveBlob(id, file);
    for (let p = 20; p <= 100; p += 20) { await new Promise((r) => setTimeout(r, 110)); meta.progress = p; onTick(); }
    meta.validation = 'CHECKING'; onTick();
    await new Promise((r) => setTimeout(r, 600));
    let result;
    if (category === 'INVOICE') result = file.type === 'application/pdf' || /inv|bill|tax/i.test(file.name) ? 'INVOICE_DETECTED' : 'INVOICE_REVIEW';
    else {
      result = 'PHOTO_UPLOADED';
      if (file.type.startsWith('image/') && file.type !== 'image/svg+xml') {
        const dims = await new Promise((r) => { const img = new Image(); img.onload = () => r([img.naturalWidth, img.naturalHeight]); img.onerror = () => r([0, 0]); img.src = URL.createObjectURL(file); });
        if (Math.min(...dims) < 480) result = 'NEEDS_MANUAL_REVIEW';
      }
    }
    meta.validation = result; delete meta.progress; markDirty(); onTick();
    return id;
  }
  function fileCard(id, removable = true) {
    const m = metaOf(id); if (!m) return '';
    const isPdf = m.type === 'application/pdf';
    return `<div class="file-card"><div class="file-thumb" data-preview="${id}">${isPdf ? icon('file-text') : `<img data-src="${id}" alt="">`}</div>
      <div class="file-meta"><strong title="${esc(m.name)}">${esc(m.name)}</strong><div class="muted small">${isPdf ? 'PDF' : 'Image'} · ${fileSize(m.size)}</div>
      <div class="ai-status mt-1">${m.progress != null && m.progress < 100 ? `<div class="progress grow"><span style="width:${m.progress}%"></span></div><span class="small muted">${m.progress}%</span>` : docPill(m.validation)}</div></div>
      <div class="row" style="flex-direction:column">${removable ? `<button type="button" class="btn btn-ghost btn-sm" data-preview="${id}" title="Preview">${icon('maximize-2')}</button><button type="button" class="btn btn-ghost btn-sm text-danger" data-remove="${id}" title="Remove">${icon('trash-2')}</button>` : ''}</div></div>`;
  }
  async function hydrateThumbs(host) {
    for (const img of host.querySelectorAll('img[data-src]')) { const url = await attachmentURL(metaOf(img.dataset.src)); if (url) img.src = url; }
  }
  function drawInvoice() {
    const host = stepHost.querySelector('[data-inv]'); if (!host) return;
    const id = g.attachments.invoice;
    host.innerHTML = '';
    if (id) {
      host.innerHTML = fileCard(id) + `<button type="button" class="btn btn-secondary btn-sm mt-1" data-replace>${icon('replace')}Replace invoice</button>`;
      host.querySelector('[data-replace]').onclick = pickReplace;
    } else {
      host.appendChild(dropzone({ label: 'Drop supplier invoice PDF / photo', hint: 'PDF, JPG, PNG', onFiles: (files) => handleInvoice(files[0]) }));
    }
    wireFileActions(host, 'INVOICE'); refreshIcons(host); hydrateThumbs(host); drawLater();
  }
  function pickReplace() {
    const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*,application/pdf' });
    inp.onchange = () => inp.files[0] && handleInvoice(inp.files[0]);
    inp.click();
  }
  async function handleInvoice(file) {
    const err = acceptFile(file, 'INVOICE');
    if (err) { toast(err, 'error', 'Upload rejected'); return; }
    const old = g.attachments.invoice;
    if (old && pending.has(old)) { pending.delete(old); deleteBlob(old).catch(() => {}); }
    const p = ingest(file, 'INVOICE', () => drawInvoice());
    g.attachments.invoice = [...pending.keys()].at(-1);
    drawInvoice();
    await p; drawInvoice(); drawStepper(); drawFoot();
    toast(`${file.name} uploaded.`, 'success', 'Invoice attached');
  }
  function drawPhotos() {
    const host = stepHost.querySelector('[data-photos]'); if (!host) return;
    const max = store.settings().maxDeliveryPhotos;
    const ids = g.attachments.photos;
    host.innerHTML = `${ids.length ? `<div class="photo-grid mb-2">${ids.map((id) => { const m = metaOf(id); return `<div class="photo" data-preview="${id}">${m?.type === 'application/pdf' ? icon('file-text') : `<img data-src="${id}" alt="${esc(m?.name)}">`}
      <button type="button" class="photo-x" data-remove="${id}" title="Remove photo">${icon('x')}</button><div class="photo-status">${m?.progress != null && m.progress < 100 ? `<div class="progress"><span style="width:${m.progress}%"></span></div>` : docPill(m?.validation)}</div></div>`; }).join('')}</div>` : ''}`;
    host.appendChild(dropzone({ label: ids.length >= max ? 'Photo limit reached' : 'Drop delivery photos', hint: `${ids.length}/${max} uploaded`, multiple: true, disabled: ids.length >= max, onFiles: handlePhotos }));
    wireFileActions(host, 'PHOTO'); refreshIcons(host); hydrateThumbs(host); drawLater();
  }
  async function handlePhotos(files) {
    const max = store.settings().maxDeliveryPhotos;
    const room = max - g.attachments.photos.length;
    if (files.length > room) toast(`Only ${room} more photo(s) fit.`, 'warning');
    const jobs = [];
    for (const f of files.slice(0, Math.max(0, room))) {
      const err = acceptFile(f, 'PHOTO');
      if (err) { toast(err, 'error', 'Upload rejected'); continue; }
      const p = ingest(f, 'DELIVERY_PHOTO', () => drawPhotos());
      g.attachments.photos.push([...pending.keys()].at(-1));
      jobs.push(p);
    }
    drawPhotos();
    if (jobs.length) { await Promise.all(jobs); drawPhotos(); drawStepper(); drawFoot(); toast(`${jobs.length} photo(s) uploaded.`, 'success'); }
  }
  function wireFileActions(host, kind) {
    host.querySelectorAll('[data-remove]').forEach((b) => {
      b.onclick = async (e) => {
        e.stopPropagation();
        const id = b.dataset.remove;
        if (!(await confirmDialog({ title: 'Remove file?', message: `Remove <strong>${esc(metaOf(id)?.name)}</strong>?`, confirmLabel: 'Remove', tone: 'danger', iconName: 'trash-2' }))) return;
        if (kind === 'INVOICE') g.attachments.invoice = null; else g.attachments.photos = g.attachments.photos.filter((x) => x !== id);
        if (pending.has(id)) { pending.delete(id); deleteBlob(id).catch(() => {}); }
        markDirty(); kind === 'INVOICE' ? drawInvoice() : drawPhotos(); drawStepper(); drawFoot();
      };
    });
    host.querySelectorAll('[data-preview]').forEach((b) => { b.onclick = (e) => { if (e.target.closest('[data-remove]')) return; previewAttachment(metaOf(b.dataset.preview)); }; });
  }

  // ---------------- Step 2: Items (Medicines, Consumables, Lab Kits & General) ----------------
  function renderStep2() {
    const sup = store.get('suppliers', g.supplierId);
    const last = g.supplierId ? supplierBills(g.supplierId)[0] : null;
    const empty = !g.items.length;
    const copyHint = !sup ? 'Pick a supplier on Step 1 first.' : last ? `Repeats items & pricing from ${last.id} (${fmtDate(last.invoiceDate)}, ${last.items.length} items).` : `No prior GRN from ${sup.name} yet.`;
    stepHost.innerHTML = `<div class="grid grid-3-1"><div>
        ${empty ? `
          <div class="mb-2"><h2 style="margin-bottom:4px">Add items from this delivery</h2>
            <p class="muted small">One bill can include <strong>medicines, consumables, lab items and general items</strong> — each line asks only for what that type requires.</p></div>
          <div class="grn-choice-grid mb-2">
            <button type="button" class="grn-choice-card" data-pick="import">
              <div class="grn-choice-head">${grnActionSVG('import')}<span class="grn-pill is-ok"><span>Fastest</span></span></div>
              <strong>Import Supplier Excel / CSV</strong>
              <span class="muted small">Auto-matches item names${sup ? ` &amp; saves mappings for ${esc(sup.name)}` : ''}.</span>
            </button>
            <button type="button" class="grn-choice-card" data-pick="copy" ${last ? '' : 'disabled'}>
              <div class="grn-choice-head">${grnActionSVG('copy')}</div>
              <strong>Copy Previous Bill</strong>
              <span class="muted small">${esc(copyHint)}</span>
            </button>
            <button type="button" class="grn-choice-card" data-pick="manual">
              <div class="grn-choice-head">${grnActionSVG('manual')}</div>
              <strong>Enter Items Manually</strong>
              <span class="muted small">Add medicines, consumables, lab kits or general items with last PTR &amp; MRP pre-filled.</span>
            </button>
          </div>
          <p class="small muted mb-2">${icon('info')} Tally, Marg &amp; Busy export GST bills as CSV/Excel. <button type="button" class="link small" data-sample>Download sample CSV</button></p>`
        : `<div class="grn-items-bar">
            <span class="grow" data-bar-txt>${barText()}</span>
            <button type="button" class="btn btn-secondary btn-sm" data-pick="import">${icon('file-spreadsheet')}Import file</button>
            <button type="button" class="btn btn-secondary btn-sm" data-pick="copy" ${last ? '' : 'disabled'} title="${esc(copyHint)}">${icon('copy')}Copy last bill</button>
            <button type="button" class="btn btn-primary btn-sm" data-add>${icon('plus')}Add item</button>
            <button type="button" class="btn btn-ghost btn-sm text-danger" data-clear-lines title="Clear all lines">${icon('trash-2')}</button>
          </div>`}
        <div data-lines></div>
        ${empty ? '' : `<button type="button" class="btn btn-secondary btn-block mt-1" data-add>${icon('plus')}Add another item line</button>`}
        <input type="file" hidden accept=".xlsx,.xls,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-import>
      </div><div><div class="sticky-side" data-summary></div></div></div>`;
    drawLines(); drawSummary();
    stepHost.querySelectorAll('[data-add]').forEach((b) => { b.onclick = () => addLine(); });
    stepHost.querySelector('[data-sample]')?.addEventListener('click', () => downloadSampleInvoice());
    const fileIn = stepHost.querySelector('[data-import]');
    stepHost.querySelectorAll('[data-pick]').forEach((b) => { b.onclick = () => ({ import: () => fileIn.click(), copy: copyDialog, manual: () => addLine() })[b.dataset.pick](); });
    fileIn.onchange = async (e) => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try { importDialog(f.name, await parseInvoiceFile(f, g.supplierId)); } catch (err) { toast(err.message, 'error', 'Could not read the file'); }
    };
    stepHost.querySelector('[data-clear-lines]')?.addEventListener('click', async () => {
      if (!(await confirmDialog({ title: 'Remove all lines?', message: `Remove all ${g.items.length} line(s) from this receipt?`, confirmLabel: 'Remove all', tone: 'danger', iconName: 'trash-2' }))) return;
      g.items = []; g.itemSource = ''; openMore.clear(); markDirty(); refreshItems();
    });
  }
  function barText() {
    const by = {}; g.items.forEach((it) => { const t = lineType(it); if (t) by[t] = (by[t] || 0) + 1; });
    const mix = TYPE_ORDER.filter((t) => by[t]).map((t) => `<span class="type-tag t-${t.toLowerCase()}">${icon(ITEM_TYPES[t].icon)}${by[t]} ${by[t] === 1 ? ITEM_TYPES[t].label.toLowerCase() : ITEM_TYPES[t].many.toLowerCase()}</span>`).join(' ');
    return `<strong>${g.items.length}</strong> line${g.items.length === 1 ? '' : 's'}${mix ? ' · ' + mix : ''}${g.itemSource ? ` · <span class="muted">${esc(g.itemSource)}</span>` : ''}`;
  }
  function refreshItems() {
    const choice = !!stepHost.querySelector('.grn-choice-grid');
    if (step === 2 && (choice ? g.items.length : !g.items.length)) { renderStep2(); refreshIcons(stepHost); }
    else { drawLines(); drawSummary(); const b = stepHost.querySelector('[data-bar-txt]'); if (b) { b.innerHTML = barText(); refreshIcons(b); } }
    drawFoot();
  }

  const HOW_TXT = { remembered: 'Remembered from last bill', code: 'Matched by item code', name: 'Matched by item name', chosen: 'Linked manually' };
  const lastMedRates = (medicineId) => {
    if (!medicineId) return null;
    return [...store.all('batches')].filter((b) => b.medicineId === medicineId).sort((a, b) => String(b.receivedAt).localeCompare(String(a.receivedAt)))[0] || null;
  };
  function importDialog(fileName, { lines, unmatched }) {
    const sup = store.get('suppliers', g.supplierId);
    const rows = [...lines, ...unmatched].sort((a, b) => a.row - b.row).map((l) => ({ ...l, use: true, auto: l.key }));
    // r.key = "M:<medicine id>" (medicine, consumable, general item) or "L:<kitId>" (lab item)
    const medOf = (r) => (r.key?.startsWith('M:') ? store.get('medicines', r.key.slice(2)) : null);
    const kitOf = (r) => (r.key?.startsWith('L:') ? store.get('labKits', r.key.slice(2)) : null);
    const sum = () => {
      const used = rows.filter((r) => r.use);
      return { used: used.length, mapped: used.filter((r) => r.key).length, missing: used.filter((r) => !r.key).length };
    };
    const medMetaHTML = (r) => {
      if (!r.key) return `<span class="grn-imp-unpicked">Select hospital item</span>`;
      const m = medOf(r); const k = kitOf(r);
      const source = HOW_TXT[r.key === r.auto ? r.how : 'chosen'] || 'Linked';
      const what = m ? `${esc(typeLabel(itemTypeOf(m)))}${m.packSize ? ` · ${esc(m.packSize)}` : ''}` : k ? `${esc(typeLabel('LAB'))} · ${esc(LS.packInfo(k))}${k.storage === 'COLD' ? ' · cold' : ''}` : '';
      return `<span class="grn-imp-sub">${what ? what + ' · ' : ''}${source}</span>`;
    };
    const medThumbHTML = (r) => {
      const m = medOf(r);
      const k = kitOf(r); if (k) return `<div class="grn-imp-thumb">${labKindSVG(k.kind || 'REAGENT', { size: 'sm', cold: k.storage === 'COLD', frozen: k.storage === 'FROZEN', name: k.name })}</div>`;
      if (!m) return `<div class="grn-imp-thumb is-empty">${icon('pill')}</div>`;
      return `<div class="grn-imp-thumb">${medFormSVG(m, m.category, { size: 'sm', cold: classifyStorage(m.storage).key === 'cold' })}</div>`;
    };
    const lastRates = (r) => { const m = medOf(r); const b = m && lastMedRates(m.id); return b && itemTypeOf(m) === 'GENERAL' ? { ptr: b.ptr } : b; }; // general items have no MRP
    const rateCellHTML = (val, fallback) => {
      if (val) return `<strong>${fmtINR(val)}</strong>`;
      if (fallback) return `<span class="muted small" title="Pre-filled from last batch">Est. ${fmtINR(fallback)}</span>`;
      return '<span class="muted">—</span>';
    };

    openModal({
      title: 'Review Imported Supplier Bill', size: 'xl',
      subtitle: `${esc(fileName)} · ${rows.length} row(s)${sup ? ` · ${esc(sup.name)}` : ''}`,
      body: `
        <div class="grn-imp-bar" data-imp-summary></div>
        <div class="table-scroll grn-imp-scroll">
          <table class="table dense grn-imp-table">
            <thead>
              <tr>
                <th style="width:36px"><input type="checkbox" data-all checked title="Select all"></th>
                <th style="width:40px">#</th>
                <th>Supplier Bill Item</th>
                <th style="min-width:290px">Hospital Item Match</th>
                <th>Batch / Lot</th>
                <th>Expiry</th>
                <th class="ta-right">Qty</th>
                <th class="ta-right">Free</th>
                <th class="ta-right">Rate</th>
                <th class="ta-right">MRP</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map((r, i) => {
                const last = lastRates(r);
                return `<tr data-r="${i}" class="${r.key ? '' : 'is-unmatched'}">
                  <td><input type="checkbox" data-use checked></td>
                  <td class="muted mono">${r.row}</td>
                  <td><div class="grn-imp-src">${esc(r.name)}</div>${r.code && r.code !== r.name ? `<div class="cell-sub mono">${esc(r.code)}</div>` : ''}</td>
                  <td><div class="grn-imp-med"><div data-thumb>${medThumbHTML(r)}</div><div class="grn-imp-picker"><div data-med></div><div data-how>${medMetaHTML(r)}</div></div></div></td>
                  <td class="mono strong">${esc(r.batchNo || '—')}</td>
                  <td class="ws-nowrap">${r.expiryDate ? fmtDate(r.expiryDate) : '<span class="text-warning">—</span>'}</td>
                  <td class="ta-right mono">${fmtNum(r.receivedQty)}</td>
                  <td class="ta-right mono muted">${fmtNum(r.freeQty)}</td>
                  <td class="ta-right mono ws-nowrap" data-ptr>${rateCellHTML(r.ptr, last?.ptr)}</td>
                  <td class="ta-right mono ws-nowrap" data-mrp>${rateCellHTML(r.mrp, last?.mrp)}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
        <label class="grn-imp-rem">
          <input type="checkbox" data-remember ${sup ? 'checked' : 'disabled'}>
          <span>${sup ? `<strong>Remember name mappings for ${esc(sup.name)}</strong> — future imports match automatically.` : 'Select a supplier on Step 1 if you want to save supplier item aliases for next time.'}</span>
        </label>`,
      footer: [{ label: 'Cancel', onClick: (c) => c() }, {
        label: 'Add lines', cls: 'btn-primary', icon: 'check',
        onClick: (close, wrap) => {
          const used = rows.filter((r) => r.use);
          const miss = used.find((r) => !r.key);
          if (!used.length) { toast('Tick at least one row to import.', 'warning'); return; }
          if (miss) { toast(`Row ${miss.row} (“${miss.name}”): select a hospital item or untick the row.`, 'warning'); wrap.querySelector(`[data-r="${rows.indexOf(miss)}"] .combo input`)?.focus(); return; }
          const remember = wrap.querySelector('[data-remember]').checked && sup;
          const pairs = {};
          used.forEach((r) => { if (r.key !== r.auto) pairs[aliasKey(r.name)] = r.key.startsWith('L:') ? r.key : r.key.slice(2); }); // only what the user picked or corrected
          const startAt = g.items.length;
          used.forEach((r) => {
            // Each line keeps only what its type needs: a general item has no batch / expiry / MRP; a lab item reads Qty as packs and Rate as rate per pack.
            const base = blankLine(r.key); const t = lineType(base); const m = base.medicineId && store.get('medicines', base.medicineId);
            g.items.push({ ...base, batchNo: t === 'GENERAL' ? '' : r.batchNo, mfgDate: t === 'MEDICINE' || t === 'CONSUMABLE' ? r.mfgDate : '', expiryDate: t === 'GENERAL' ? '' : r.expiryDate,
              invoiceQty: r.invoiceQty, receivedQty: r.receivedQty, freeQty: r.freeQty,
              ptr: r.ptr || base.ptr, mrp: t === 'LAB' || t === 'GENERAL' ? '' : (r.mrp || base.mrp), discountPct: r.discountPct, gstPct: r.gstGiven ? r.gstPct : (m?.gstPct ?? base.gstPct ?? r.gstPct), src: `Row ${r.row}` });
          });
          let saved = 0;
          if (remember && Object.keys(pairs).length) { try { saved = rememberItemNames(sup.id, pairs, user); } catch (e) { toast(e.message, 'error'); } }
          g.itemSource = g.items.length > used.length ? `${g.itemSource ? g.itemSource + ' + ' : ''}${fileName}` : `Imported: ${fileName}`;
          close(); markDirty(); refreshItems();
          toast(`${used.length} line(s) added.${saved ? ` Remembered ${saved} mapping(s).` : ''}`, 'success', 'Bill imported');
          setTimeout(() => stepHost.querySelectorAll('.grn-line-card, .line-card')[startAt]?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
        }
      }],
      onOpen: (wrap) => {
        const btn = wrap.querySelector('[data-fi="1"]');
        const sumHost = wrap.querySelector('[data-imp-summary]');
        const upd = () => {
          const t = sum();
          btn.lastChild.textContent = `Add ${t.used} line${t.used === 1 ? '' : 's'}`;
          sumHost.innerHTML = t.missing
            ? `<div class="grn-imp-stat is-warn">${icon('alert-circle')}<span><strong>${t.mapped} of ${t.used}</strong> matched · <strong>${t.missing}</strong> ${t.missing === 1 ? 'row needs' : 'rows need'} item selection</span></div><span class="muted small">Untick rows not delivered. Quantities &amp; rates stay editable after import.</span>`
            : `<div class="grn-imp-stat is-ok">${icon('check-circle-2')}<span><strong>${t.used} of ${t.used}</strong> ${t.used === 1 ? 'item' : 'items'} matched and ready to add</span></div><span class="muted small">Untick rows not delivered. Quantities &amp; rates stay editable after import.</span>`;
          refreshIcons(sumHost);
        };
        wrap.querySelectorAll('[data-r]').forEach((tr) => {
          const r = rows[+tr.dataset.r];
          combo(tr.querySelector('[data-med]'), {
            options: itemOptions, value: r.key, placeholder: 'Search hospital item — any type…',
            onChange: (v) => {
              r.key = v;
              tr.classList.toggle('is-unmatched', !v);
              tr.querySelector('[data-thumb]').innerHTML = medThumbHTML(r);
              tr.querySelector('[data-how]').innerHTML = medMetaHTML(r);
              const last = lastRates(r);
              tr.querySelector('[data-ptr]').innerHTML = rateCellHTML(r.ptr, last?.ptr);
              tr.querySelector('[data-mrp]').innerHTML = rateCellHTML(r.mrp, last?.mrp);
              upd(); refreshIcons(tr);
            }
          });
          tr.querySelector('[data-use]').onchange = (e) => { r.use = e.target.checked; tr.style.opacity = r.use ? '' : '.45'; upd(); };
        });
        wrap.querySelector('[data-all]').onchange = (e) => { wrap.querySelectorAll('[data-use]').forEach((c) => { c.checked = e.target.checked; c.onchange({ target: c }); }); };
        upd(); refreshIcons(wrap);
      }
    });
  }
  function copyDialog() {
    const bills = supplierBills(g.supplierId).slice(0, 6);
    if (!bills.length) { toast(g.supplierId ? 'No prior GRN found for this supplier.' : 'Choose a supplier on Step 1 first.', 'warning'); return; }
    const have = new Set(g.items.map(lineKey));
    let picks = [];
    openModal({
      title: 'Copy from Previous Delivery', size: 'lg', subtitle: `${esc(supplierName(g.supplierId))} · copies items & pricing; batch/expiry/qty start blank.`,
      body: `<div class="field"><label>Source GRN</label><select class="input" data-bill>${bills.map((b) => `<option value="${b.id}">${b.id} · inv ${esc(b.invoiceNo)} · ${fmtDate(b.invoiceDate)} · ${b.items.length} lines · ${fmtINR(grnTotals(b).grand)}</option>`).join('')}</select></div><div data-blines class="mt-2"></div>`,
      footer: [{ label: 'Cancel', onClick: (c) => c() }, {
        label: 'Copy lines', cls: 'btn-primary', icon: 'copy',
        onClick: (close, wrap) => {
          const chosen = picks.filter((x) => x.use);
          if (!chosen.length) { toast('Tick at least one item.', 'warning'); return; }
          const startAt = g.items.length; const from = wrap.querySelector('[data-bill]').value;
          chosen.forEach((l) => { g.items.push({ ...blankLine(l.key), ptr: l.ptr, mrp: l.mrp, discountPct: l.discountPct, gstPct: l.gstPct, src: `From ${from}` }); });
          g.itemSource = g.items.length > chosen.length ? `${g.itemSource ? g.itemSource + ' + ' : ''}copied ${from}` : `Copied from ${from}`;
          close(); markDirty(); refreshItems();
          toast(`${chosen.length} item(s) copied. Enter batch, expiry & qty from packs.`, 'success');
          setTimeout(() => { const el = stepHost.querySelectorAll('.grn-line-card')[startAt]; el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); el?.querySelector('[data-k=batchNo]')?.focus(); }, 80);
        }
      }],
      onOpen: (wrap) => {
        const btn = wrap.querySelector('[data-fi="1"]');
        const upd = () => { const n = picks.filter((x) => x.use).length; btn.lastChild.textContent = `Copy ${n} item${n === 1 ? '' : 's'}`; };
        const draw = () => {
          picks = linesFromBill(wrap.querySelector('[data-bill]').value).map((l) => ({ ...l, use: !have.has(l.key) }));
          const host = wrap.querySelector('[data-blines]');
          host.innerHTML = `<div class="table-scroll" style="max-height:46vh"><table class="table dense"><thead><tr><th><input type="checkbox" data-all ${picks.every((x) => x.use) ? 'checked' : ''}></th><th>Item</th><th class="ta-right">PTR</th><th class="ta-right">MRP</th><th class="ta-right">Disc%</th><th class="ta-right">GST%</th></tr></thead>
            <tbody>${picks.map((l, i) => { const t = lineType(l); return `<tr><td><input type="checkbox" data-c="${i}" ${l.use ? 'checked' : ''}></td><td><div class="cell-main">${esc(lineName(l))}</div><div class="cell-sub">${typeLabel(t)}${have.has(l.key) ? ' · <span class="text-warning">on draft</span>' : ''}</div></td>
              <td class="ta-right">${fmtINR(l.ptr)}</td><td class="ta-right">${l.mrp ? fmtINR(l.mrp) : '—'}</td><td class="ta-right">${l.discountPct || 0}</td><td class="ta-right">${l.gstPct}</td></tr>`; }).join('')}</tbody></table></div>`;
          host.querySelectorAll('[data-c]').forEach((c) => { c.onchange = () => { picks[+c.dataset.c].use = c.checked; upd(); }; });
          host.querySelector('[data-all]').onchange = (e) => { picks.forEach((x) => { x.use = e.target.checked; }); host.querySelectorAll('[data-c]').forEach((c) => { c.checked = e.target.checked; }); upd(); };
          upd();
        };
        wrap.querySelector('[data-bill]').onchange = draw; draw();
      }
    });
  }
  /** A new empty line. `key` = medicine id, "M:<id>" or "L:<kitId>" (lab item). Rate / MRP / GST come from the last receipt. */
  const blankLine = (key = '') => {
    const ref = String(key).includes(':') ? splitKey(key) : { medicineId: key };
    const lineId = g.id + '-L' + (Math.max(0, ...g.items.map((i) => +(String(i.lineId).split('-L')[1]) || 0)) + 1);
    const base = { lineId, medicineId: '', batchNo: '', mfgDate: '', expiryDate: '', invoiceQty: '', receivedQty: '', freeQty: 0, ptr: '', mrp: '', discountPct: 0, gstPct: 12, remarks: '', batchId: null };
    if (ref.kitId) {
      const k = store.get('labKits', ref.kitId);
      const lastRate = [...store.all('grns')].filter((x) => x.status === 'POSTED').flatMap((x) => x.items).filter((x) => x.kitId === ref.kitId).at(-1)?.ptr;
      return { ...base, kitId: ref.kitId, coldOk: false, ptr: lastRate || (k?.unitCost && k.packSize ? Math.round(k.unitCost * k.packSize * 100) / 100 : ''), gstPct: 12 };
    }
    const m = ref.medicineId && store.get('medicines', ref.medicineId);
    const last = m && [...store.all('batches')].filter((b) => b.medicineId === m.id).sort((a, b) => String(b.receivedAt).localeCompare(String(a.receivedAt)))[0];
    return { ...base, medicineId: ref.medicineId || '', ptr: last ? last.ptr : '', mrp: last && itemTypeOf(m) !== 'GENERAL' ? last.mrp : '', gstPct: m ? m.gstPct : 12 };
  };
  function addLine(key = '', afterIndex) {
    const line = blankLine(key);
    if (afterIndex != null) g.items.splice(afterIndex + 1, 0, line); else g.items.push(line);
    markDirty(); refreshItems();
    const idx = afterIndex != null ? afterIndex + 1 : g.items.length - 1;
    setTimeout(() => { const el = stepHost.querySelectorAll('.grn-line-card')[idx]; el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); (key ? el?.querySelector('[data-k]') : el?.querySelector('.combo input'))?.focus(); }, 60);
  }
  function lineHTML(it, i) {
    const type = lineType(it);
    const m = it.medicineId && store.get('medicines', it.medicineId);
    const k = it.kitId && store.get('labKits', it.kitId);
    const c = lineCalc(it);
    const isCold = k ? k.storage === 'COLD' : m ? classifyStorage(m.storage).key === 'cold' : false;
    const dExp = it.expiryDate ? daysUntil(it.expiryDate) : null;
    const f = (fk, label, inpType = 'text', extra = '', col = 'col-3', req) => `<div class="field ${col}"><label>${label}${req ? ' <span class="req">*</span>' : ''}</label><input class="input" type="${inpType}" data-k="${fk}" value="${esc(it[fk] ?? '')}" ${extra}></div>`;
    const same = type ? g.items.filter((x) => (k ? x.kitId === k.id : x.medicineId === m?.id)).length : 0;
    const lotWord = type === 'LAB' ? 'lot' : 'batch';
    const margin = Number(it.mrp) > 0 && Number(it.ptr) > 0 ? (((it.mrp - it.ptr) / it.mrp) * 100).toFixed(1) : null;
    const sub = m ? (itemTypeOf(m) === 'GENERAL' ? [m.category, m.packSize, m.unit] : [m.genericName, m.strength, m.form, m.packSize]).filter(Boolean).map(esc).join(' · ')
      : k ? `${esc(LS.KINDS[k.kind]?.one || 'Lab item')} · ${esc(LS.packInfo(k))} · ${esc(LS.STORAGE[k.storage] || '')}` : '';
    const svgThumb = lineItemSVG(it, 'sm');
    const expBadge = dExp != null ? `<span class="grn-exp-tag ${dExp < 0 ? 'bad' : dExp <= store.settings().expiryThresholdDays ? 'warn' : 'ok'}" data-exptag>${dExp < 0 ? 'Expired' : `${dExp}d`}</span>` : '<span class="grn-exp-tag" data-exptag></span>';

    const fields = !type ? '' : type === 'MEDICINE' ? `
        ${f('batchNo', 'Batch No.', 'text', 'placeholder="As printed on pack" style="text-transform:uppercase"', 'col-3', true)}
        ${f('mfgDate', 'Mfg. Date', 'date', `max="${ymd()}"`, 'col-3', true)}
        <div class="field col-3"><label>Expiry Date <span class="req">*</span> ${expBadge}</label><input class="input" type="date" data-k="expiryDate" value="${esc(it.expiryDate ?? '')}"></div>
        ${f('receivedQty', 'Received Qty', 'number', 'min="1" step="1" placeholder="Counted"', 'col-3', true)}
        ${f('freeQty', 'Free Qty', 'number', 'min="0" step="1"', 'col-3')}
        ${f('ptr', 'Purchase Rate (PTR) ₹', 'number', 'min="0" step="0.01"', 'col-3', true)}
        ${f('mrp', 'MRP ₹', 'number', 'min="0" step="0.01"', 'col-3', true)}
        <div class="field col-3"><label>Margin / Stock Credit</label><div class="grn-calc-badge" data-margin>${margin !== null ? `${margin}% margin` : '—'}${m && c.totalQty ? ` · ${fmtNum(c.totalQty)} ${esc(m.unit)}` : ''}</div></div>`
      : type === 'CONSUMABLE' ? `
        ${f('batchNo', 'Batch No.', 'text', 'placeholder="As on pack" style="text-transform:uppercase"', 'col-3', true)}
        <div class="field col-3"><label>Expiry Date (optional) ${expBadge}</label><input class="input" type="date" data-k="expiryDate" value="${esc(it.expiryDate ?? '')}"></div>
        ${f('receivedQty', 'Received Qty', 'number', 'min="1" step="1" placeholder="Counted"', 'col-3', true)}
        ${f('freeQty', 'Free Qty', 'number', 'min="0" step="1"', 'col-3')}
        ${f('ptr', 'Purchase Rate ₹', 'number', 'min="0" step="0.01"', 'col-3', true)}
        ${f('mrp', 'MRP ₹', 'number', 'min="0" step="0.01"', 'col-3', true)}
        <div class="field col-6"><label>Margin / Stock Credit</label><div class="grn-calc-badge" data-margin>${margin !== null ? `${margin}% margin` : '—'}${m && c.totalQty ? ` · ${fmtNum(c.totalQty)} ${esc(m.unit)}` : ''}</div></div>`
      : type === 'LAB' ? `
        ${f('batchNo', 'Lot No.', 'text', 'placeholder="As on box" style="text-transform:uppercase"', 'col-3', true)}
        <div class="field col-3"><label>Expiry Date <span class="req">*</span> ${expBadge}</label><input class="input" type="date" data-k="expiryDate" value="${esc(it.expiryDate ?? '')}"></div>
        ${f('receivedQty', `${esc(LS.plural(k?.packLabel || 'pack', 2).replace(/^./, (x) => x.toUpperCase()))} received`, 'number', 'min="1" step="1" placeholder="Counted"', 'col-3', true)}
        ${f('freeQty', 'Free packs', 'number', 'min="0" step="1"', 'col-3')}
        ${f('ptr', `Rate per ${esc(k?.packLabel || 'pack')} ₹`, 'number', 'min="0" step="0.01"', 'col-3', true)}
        <div class="field col-3"><label>Units into Store</label><div class="grn-calc-badge" data-margin>${k && c.totalQty ? `${fmtNum(c.totalQty * (k.packSize || 1))} ${esc(LS.plural(k.unit, 2))}` : '—'}</div></div>
        <div class="field col-6 lab-cold"><label>Cold chain check</label>${k?.storage === 'COLD' ? `<label class="check"><input type="checkbox" data-cold ${it.coldOk ? 'checked' : ''}> <span><strong>Arrived cold (2–8 °C)</strong> — ice packs intact. Reject if warm.</span></label>` : `<span class="muted small" style="line-height:36px">${esc(LS.STORAGE[k?.storage] || 'Room temperature')} — no cold check needed</span>`}</div>`
      : `
        ${f('receivedQty', 'Received Qty', 'number', 'min="1" step="1" placeholder="Counted"', 'col-3', true)}
        ${f('freeQty', 'Free Qty', 'number', 'min="0" step="1"', 'col-3')}
        ${f('ptr', `Rate per ${esc(m?.unit?.toLowerCase() || 'unit')} ₹`, 'number', 'min="0" step="0.01"', 'col-3', true)}
        <div class="field col-3"><label>Batch / Expiry</label><div class="grn-calc-badge muted">Not required</div></div>`;

    return `<div class="line-card grn-line-card ${type ? 'lt-' + type.toLowerCase() : ''}" data-line="${i}">
      <div class="grn-lc-head">
        <div class="row" style="gap:10px;min-width:0">
          <span class="line-no">${i + 1}</span>
          ${svgThumb ? `<div class="inv-med-well sm ${isCold ? 'is-cold' : ''}">${svgThumb}</div>` : ''}
          <div style="min-width:0">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <strong>${type ? esc(lineName(it)) : 'Select an item'}</strong>
              ${type ? `<span class="type-tag t-${type.toLowerCase()}">${icon(ITEM_TYPES[type].icon)}${typeLabel(type)}</span>` : ''}
              ${same > 1 ? `<span class="tag tag-info">${same} ${lotWord === 'lot' ? 'lots' : 'batches'}</span>` : ''}
              ${isCold ? `<span class="inv-storage-chip is-cold">2–8°C Cold</span>` : ''}
              ${it.src ? `<span class="tag">${esc(it.src)}</span>` : ''}
            </div>
            ${sub ? `<div class="cell-sub">${sub}</div>` : ''}
          </div>
        </div>
        <div class="row" style="gap:8px;flex:none">
          <div class="grn-lt-pill">
            <span class="muted tiny">Line Total</span>
            <strong class="mono" data-lt>${fmtINR(c.total)}</strong>
          </div>
          ${type && type !== 'GENERAL' ? `<button type="button" class="btn btn-ghost btn-sm" data-dup title="Add another ${lotWord}">${icon('copy-plus')}${lotWord === 'lot' ? 'Lot' : 'Batch'}</button>` : ''}
          <button type="button" class="btn btn-ghost btn-sm text-danger" data-del title="Remove line">${icon('trash-2')}</button>
        </div>
      </div>

      <div class="line-body">
        <div class="field col-12"><label>Item <span class="req">*</span></label><div data-med></div></div>
        ${fields}
        ${type ? `<div class="col-12"><button type="button" class="more-toggle" data-linemore>${icon(openMore.has(i) ? 'minus' : 'plus')}${openMore.has(i) ? 'Hide tax, invoice qty &amp; remarks' : `Invoice billed qty, discount %, GST %${type === 'CONSUMABLE' ? ', mfg date' : ''} &amp; remarks`}</button></div>
        <div class="col-12 line-extra ${openMore.has(i) ? '' : 'collapsible closed'}"><div class="line-body" style="padding:0">
          ${type === 'CONSUMABLE' ? f('mfgDate', 'Mfg. Date', 'date', `max="${ymd()}"`, 'col-2') : ''}
          ${f('invoiceQty', type === 'LAB' ? 'Packs on Invoice' : 'Qty on Invoice', 'number', 'min="0" step="1" placeholder="Billed"', 'col-2')}
          ${f('discountPct', 'Discount %', 'number', 'min="0" max="100" step="0.1"', 'col-2')}
          <div class="field col-2"><label>GST %</label><select class="input" data-k="gstPct">${[0, 5, 12, 18, 28].map((r) => `<option ${Number(it.gstPct) === r ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
          <div class="field col-2"><label>Total Units</label><input class="input mono" data-tq value="${c.totalQty}" readonly></div>
          <div class="field col-2"><label>Tax Total ₹</label><input class="input strong mono" data-ltv value="${c.total.toFixed(2)}" readonly></div>
          ${f('remarks', 'Remarks', 'text', 'placeholder="Optional"', 'col-2')}
          <div class="line-meta" data-meta>${metaLine(it, m)}</div>
        </div></div>` : ''}
      </div>
      <div class="line-issues" data-issues></div>
    </div>`;
  }
  function metaLine(it, m) {
    const c = lineCalc(it);
    const k = it.kitId && store.get('labKits', it.kitId);
    return `<span>Gross <b>${fmtINR(c.gross)}</b></span><span>Discount <b>${fmtINR(c.discount)}</b></span><span>Taxable <b>${fmtINR(c.taxable)}</b></span><span>GST <b>${fmtINR(c.gst)}</b></span>
      ${m ? `<span>Stock credit: <b>${fmtNum(c.totalQty)} ${esc(m.unit)}(s)</b></span>` : ''}
      ${k ? `<span>Into store: <b>${fmtNum(c.totalQty * (k.packSize || 1))} ${esc(LS.plural(k.unit, 2))}</b> (${fmtNum(c.totalQty)} × ${k.packSize})</span>` : ''}`;
  }
  function drawLines() {
    const host = stepHost.querySelector('[data-lines]'); if (!host) return;
    host.innerHTML = g.items.map(lineHTML).join('');
    host.querySelectorAll('[data-line]').forEach((el) => wireLine(el, +el.dataset.line));
    refreshIcons(host);
    drawIssues();
  }
  /** Every item of every type (for a line). value = "M:<id>" or "L:<kitId>". */
  const itemOptions = () => catalog();
  const lineKey = (it) => (it.kitId ? 'L:' + it.kitId : it.medicineId ? 'M:' + it.medicineId : '');
  function wireLine(el, i) {
    const it = g.items[i];
    el.querySelector('[data-linemore]')?.addEventListener('click', () => { openMore.has(i) ? openMore.delete(i) : openMore.add(i); drawLines(); });
    combo(el.querySelector('[data-med]'), {
      options: itemOptions, value: lineKey(it), placeholder: 'Search item — medicine, consumable, lab item or general…',
      footer: can('grn.create') ? { html: `${icon('plus-circle')} Add new item`, onClick: () => newItemDialog((key) => { setMedicine(i, key); }) } : null,
      onChange: (v) => setMedicine(i, v)
    });
    el.querySelector('[data-cold]')?.addEventListener('change', (e) => { it.coldOk = e.target.checked; markDirty(); debIssues(); drawFoot(); });
    el.querySelectorAll('[data-k]').forEach((inp) => {
      inp.addEventListener('input', () => {
        let v = inp.value;
        if (inp.dataset.k === 'batchNo') v = v.toUpperCase();
        it[inp.dataset.k] = inp.type === 'number' || inp.tagName === 'SELECT' ? (v === '' ? '' : Number(v)) : v;
        markDirty();
        const m = it.medicineId && store.get('medicines', it.medicineId);
        const k = it.kitId && store.get('labKits', it.kitId);
        const c = lineCalc(it);
        const lt = el.querySelector('[data-lt]'); if (lt) lt.textContent = fmtINR(c.total);
        const ltv = el.querySelector('[data-ltv]'); if (ltv) ltv.value = c.total.toFixed(2);
        const tq = el.querySelector('[data-tq]'); if (tq) tq.value = c.totalQty;
        const meta = el.querySelector('[data-meta]'); if (meta) meta.innerHTML = metaLine(it, m);
        const mgEl = el.querySelector('[data-margin]');
        if (mgEl) {
          if (k) mgEl.textContent = c.totalQty ? `${fmtNum(c.totalQty * (k.packSize || 1))} ${LS.plural(k.unit, 2)}` : '—';
          else if (m && itemTypeOf(m) !== 'GENERAL') {
            const mg = Number(it.mrp) > 0 && Number(it.ptr) > 0 ? `${(((it.mrp - it.ptr) / it.mrp) * 100).toFixed(1)}% margin` : '—';
            mgEl.textContent = `${mg}${c.totalQty ? ` · ${fmtNum(c.totalQty)} ${m.unit}` : ''}`;
          }
        }
        const expTag = el.querySelector('[data-exptag]');
        if (expTag) {
          const dExp = it.expiryDate ? daysUntil(it.expiryDate) : null;
          expTag.className = 'grn-exp-tag ' + (dExp == null ? '' : dExp < 0 ? 'bad' : dExp <= store.settings().expiryThresholdDays ? 'warn' : 'ok');
          expTag.textContent = dExp == null ? '' : dExp < 0 ? 'Expired' : `${dExp}d`;
        }
        drawSummary(); drawFoot(); debIssues();
      });
      if (inp.dataset.k === 'batchNo') inp.addEventListener('blur', () => { inp.value = inp.value.trim().toUpperCase(); it.batchNo = inp.value; });
    });
    el.querySelector('[data-del]').onclick = async () => {
      if ((lineType(it) || it.batchNo) && !(await confirmDialog({ title: 'Remove line?', message: `Remove line ${i + 1}${lineType(it) ? ` (${esc(lineName(it))})` : ''} from this receipt?`, confirmLabel: 'Remove', tone: 'danger', iconName: 'trash-2' }))) return;
      g.items.splice(i, 1); openMore.clear(); markDirty(); refreshItems();
    };
    el.querySelector('[data-dup]')?.addEventListener('click', () => addLine(lineKey(it), i));
  }
  /** Pick the item of a line. Switching the type (say medicine → lab item) clears fields that no longer apply. */
  function setMedicine(i, key) {
    const old = g.items[i]; if (!key) return;
    const fresh = blankLine(key);
    const keepQty = { receivedQty: old.receivedQty, freeQty: old.freeQty, invoiceQty: old.invoiceQty, remarks: old.remarks, src: old.src, lineId: old.lineId };
    const sameType = lineType(old) && lineType(old) === lineType(fresh);
    g.items[i] = sameType ? { ...old, medicineId: fresh.medicineId, kitId: fresh.kitId, gstPct: fresh.gstPct, ptr: old.ptr || fresh.ptr, mrp: old.mrp || fresh.mrp } : { ...fresh, ...keepQty };
    if (!g.items[i].kitId) delete g.items[i].kitId;
    markDirty(); drawLines(); drawSummary(); drawFoot();
    const b = stepHost.querySelector('[data-bar-txt]'); if (b) { b.innerHTML = barText(); refreshIcons(b); }
    setTimeout(() => stepHost.querySelectorAll('.grn-line-card')[i]?.querySelector('[data-k]')?.focus(), 30);
  }
  const debIssues = debounce(drawIssues, 350);
  function drawIssues() {
    const v = validateGrn(g);
    stepHost.querySelectorAll('[data-line]').forEach((el) => {
      const L = +el.dataset.line + 1;
      const errs = v.errors.filter((e) => e.line === L); const warns = v.warnings.filter((w) => w.line === L);
      const row = g.items[L - 1];
      const touched = row.batchNo || row.receivedQty !== '' || (row.coldOk === false && row.receivedQty);
      el.classList.toggle('has-err', touched && errs.length > 0);
      el.querySelector('[data-issues]').innerHTML = (touched ? errs : []).map((e) => `<div class="alert alert-danger">${icon('alert-circle')}<span>${esc(e.msg.replace(/^Line \d+ \([^)]*\): /, ''))}</span></div>`).join('')
        + warns.map((w) => `<div class="alert alert-warning">${icon('alert-triangle')}<span>${esc(w.msg.replace(/^Line \d+ \([^)]*\): /, ''))}</span></div>`).join('');
      refreshIcons(el.querySelector('[data-issues]'));
    });
  }
  function receiptSummaryHTML(title, t, inv = 0) {
    const diff = t.grand - inv;
    const mismatch = inv > 0 && Math.abs(diff) > Math.max(1, inv * 0.01);
    const typeRows = TYPE_ORDER.filter((x) => t.byType?.[x]).map((x) => `<div class="is-sub"><span>· ${ITEM_TYPES[x].many} (${t.byType[x].lines})</span><strong>${fmtINR(t.byType[x].total)}</strong></div>`).join('');
    return `<div class="grn-sum-card">
      ${title ? `<div class="grn-sum-head"><strong>${title}</strong></div>` : ''}
      <div class="grn-sum-rows">
        <div><span>Lines / Distinct Items</span><strong>${t.lines} / ${t.items ?? t.medicines}</strong></div>
        ${typeRows}
        <div><span>Received${t.free ? ' + Free' : ''}</span><strong>${fmtNum(t.qty)}${t.free ? ` + ${fmtNum(t.free)}` : ''}</strong></div>
        ${t.gross ? `<div><span>Gross Subtotal</span><strong>${fmtINR(t.gross)}</strong></div>` : ''}
        ${t.discount ? `<div><span>Trade Discount</span><strong>− ${fmtINR(t.discount)}</strong></div>` : ''}
        <div><span>Taxable</span><strong>${fmtINR(t.taxable)}</strong></div>
        <div><span>GST</span><strong>${fmtINR(t.gst)}</strong></div>
      </div>
      <div class="grn-sum-total"><span>Grand Total</span><strong>${fmtINR(t.grand)}</strong></div>
      ${inv ? `<div class="grn-sum-var ${mismatch ? 'is-warn' : 'is-ok'}"><span>vs Billed ${fmtINR(inv)}</span><strong>${diff >= 0 ? '+' : ''}${fmtINR(diff)}</strong></div>` : ''}
    </div>`;
  }
  function drawSummary() {
    const host = stepHost.querySelector('[data-summary]'); if (!host) return;
    const t = grnTotals(g);
    const inv = Number(g.invoiceAmount) || 0;
    host.innerHTML = `${receiptSummaryHTML('Live Receipt Totals', t, inv)}
    <div class="ai-note mt-2">${icon('calculator')}<span>Total = (Received Qty × Rate − Discount) + GST. Free qty adds stock at ₹0 cost. Lab items post to Lab Store lots; other items to batches.</span></div>`;
    refreshIcons(host);
  }
  /** Add an item not yet in masters directly on the receipt. */
  function newItemDialog(done) {
    openModal({
      title: 'Add New Item', subtitle: 'Choose what kind of item this is — the receipt line will only ask for fields that type needs.', size: 'md',
      body: `<div class="type-switch four">${TYPE_ORDER.map((t) => `<button type="button" class="type-opt" data-nt="${t}">${icon(ITEM_TYPES[t].icon)}<span><strong>${ITEM_TYPES[t].label}</strong><small>${esc(ITEM_TYPES[t].hint)}</small></span></button>`).join('')}</div>`,
      footer: [{ label: 'Cancel', onClick: (c) => c() }],
      onOpen: (wrap, close) => wrap.querySelectorAll('[data-nt]').forEach((btn) => {
        btn.onclick = async () => {
          const t = btn.dataset.nt; close();
          if (t === 'LAB') { labItemDialog((kid) => done('L:' + kid)); return; }
          const { openMedicineForm } = await import('./medicines.js');
          openMedicineForm(null, (id) => done('M:' + id), { type: t, lockType: true });
        };
      })
    });
  }
  function labItemDialog(done) {
    const kinds = Object.entries(LS.KINDS);
    openModal({
      title: 'Add New Lab Item', subtitle: 'Store can receive it immediately; the lab links it to tests later in Lab Stock.', size: 'lg',
      body: `<form class="form-grid" data-li>
        <div class="field col-8"><label>Item name <span class="req">*</span></label><input class="input" name="name" placeholder="e.g. Dengue NS1 rapid card"></div>
        <div class="field col-4"><label>Kind</label><select class="input" name="kind">${kinds.map(([kk, v]) => `<option value="${kk}">${esc(v.one || v.label || kk)}</option>`).join('')}</select></div>
        <div class="field col-3"><label>One unit is a</label><input class="input" name="unit" value="test" placeholder="test, card, strip, tube"></div>
        <div class="field col-3"><label>Comes in a</label><input class="input" name="packLabel" value="box" placeholder="box, kit, pack"></div>
        <div class="field col-3"><label>Units per pack</label><input class="input" type="number" min="1" name="packSize" value="25"></div>
        <div class="field col-3"><label>Storage</label><select class="input" name="storage">${Object.entries(LS.STORAGE).map(([kk, v]) => `<option value="${kk}">${esc(v)}</option>`).join('')}</select></div>
        <div class="field col-4"><label>Lab asks for more at</label><input class="input" type="number" min="0" name="reorderLevel" value="10"></div>
        <div class="field col-4"><label>Keep in lab</label><input class="input" type="number" min="1" name="parLevel" value="40"></div>
        <div class="field col-4"><label>Store reorder level</label><input class="input" type="number" min="0" name="storeMin" value="50"></div>
        <div class="field col-12"><label>Supplier</label><input class="input" name="supplier" value="${esc(supplierName(g.supplierId) === '—' ? '' : supplierName(g.supplierId))}"></div>
      </form>`,
      footer: [{ label: 'Cancel', onClick: (c) => c() }, {
        label: 'Add lab item', cls: 'btn-primary', icon: 'plus',
        onClick: (close, wrap) => {
          const d = Object.fromEntries(new FormData(wrap.querySelector('[data-li]')));
          try { const k = LS.addItemFromReceipt(d, user); toast(`${k.name} added to lab item list (${k.id}).`); close(); done(k.id); } catch (e) { toast(e.message, 'error'); }
        }
      }]
    });
  }

  // ---------------- Step 3: Review & Post Stock ----------------
  function renderStep3() {
    const v = validateGrn(g); const t = grnTotals(g); const s = store.get('suppliers', g.supplierId);
    const inv = g.attachments.invoice; const photos = g.attachments.photos;
    const canPost = can('grn.post');
    const needsOwner = v.exceptions.length > 0 && !can('grn.approve.exceptional');

    stepHost.innerHTML = `
      ${v.errors.length ? `<div class="alert alert-danger mb-2">${icon('octagon-x')}<div><strong>${v.errors.length} issue(s) need attention before posting</strong><ul>${v.errors.map((e) => `<li>${esc(e.msg)} <button type="button" class="link small" data-go="${uiStepFor(e.step)}">Fix on step ${uiStepFor(e.step)}</button></li>`).join('')}</ul></div></div>`
        : `<div class="inv-prompt is-info mb-2"><div class="inv-prompt-txt">${icon('check-circle-2')}<div><strong>All validations passed.</strong> Confirm physical pack verification below and choose Submit or Post Stock.</div></div></div>`}
      ${v.warnings.length ? `<div class="alert alert-warning mb-2">${icon('alert-triangle')}<div><strong>${v.warnings.length} notice(s)</strong><ul>${v.warnings.map((w) => `<li>${esc(w.msg)}</li>`).join('')}</ul></div></div>` : ''}
      ${v.exceptions.length ? `<div class="alert alert-info mb-2">${icon('shield-alert')}<div><strong>Owner approval required at posting:</strong><ul>${v.exceptions.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></div>` : ''}

      <div class="grid grid-3">
        ${card('Supplier', s ? `<div class="cell-main">${esc(s.name)}</div><div class="cell-sub">${esc(s.address)}</div><div class="kv mt-1"><span>GSTIN</span><span class="mono">${esc(s.gstNumber)}</span></div><div class="kv"><span>Contact</span><span>${esc(s.contactPerson)} · ${esc(s.phone)}</span></div>` : '<span class="text-danger">Not selected</span>', { actions: `<button type="button" class="btn btn-ghost btn-sm" data-go="1">${icon('pencil')}Edit</button>` })}
        ${card('Invoice & Dock', `<div class="kv"><span>GRN</span><strong class="mono">${esc(g.id)}</strong></div><div class="kv"><span>Invoice No.</span><span class="mono">${esc(g.invoiceNo || '—')}</span></div><div class="kv"><span>Invoice Date</span><span>${fmtDate(g.invoiceDate)}</span></div><div class="kv"><span>Invoice Amount</span><span>${g.invoiceAmount ? fmtINR(g.invoiceAmount) : '—'}</span></div><div class="kv"><span>Location</span><span>${esc(locationName(g.locationId))}</span></div><div class="kv"><span>GST QR</span><span>${g.einvoice ? `<span class="grn-pill is-ok">${icon('qr-code')}Verified</span>` : '—'}</span></div>`, { actions: `<button type="button" class="btn btn-ghost btn-sm" data-go="1">${icon('pencil')}Edit</button>` })}
        ${card('Attached Proof', `<div class="kv"><span>Tax Invoice</span><span>${inv ? docPill(metaOf(inv)?.validation) : g.docsLater ? '<span class="grn-pill is-warn">Upload later</span>' : '<span class="grn-pill is-danger">Missing</span>'}</span></div><div class="kv"><span>Parcel Photos</span><span>${photos.length ? `<strong>${photos.length}</strong> attached` : g.docsLater ? '<span class="grn-pill is-warn">Upload later</span>' : '<span class="grn-pill is-danger">Missing</span>'}</span></div>
          ${g.docsLater && (!inv || !photos.length) ? `<div class="kv"><span>Reason</span><span class="small">${esc(g.docsLaterReason || '—')}</span></div>` : ''}
          <div class="photo-grid mt-1" style="grid-template-columns:repeat(4,1fr)">${[inv, ...photos].filter(Boolean).slice(0, 8).map((id) => `<div class="photo" data-preview="${id}">${metaOf(id)?.type === 'application/pdf' ? icon('file-text') : `<img data-src="${id}" alt="">`}</div>`).join('')}</div>`, { actions: `<button type="button" class="btn btn-ghost btn-sm" data-go="1">${icon('pencil')}Edit</button>` })}
      </div>

      ${card('Items & Batch Verification', reviewTable(g, v), { cls: 'flush mt-2', actions: `<button type="button" class="btn btn-ghost btn-sm" data-go="2">${icon('pencil')}Edit lines</button>` })}

      <div class="grid grid-3-1 mt-2">
        <section class="card grn-signoff-card ${confirmed ? 'is-confirmed' : ''}" data-signoff>
          <div class="grn-signoff-top">
            <div class="grn-signoff-head">
              <div class="grn-signoff-title">
                <div class="grn-signoff-ic">${icon('clipboard-check')}</div>
                <div>
                  <strong style="display:block">Physical Verification Sign-Off</strong>
                  <span class="muted small">Inspecting as ${esc(userName(user.id))}</span>
                </div>
              </div>
              <span class="grn-pill ${confirmed ? 'is-ok' : 'is-neutral'}" data-sign-tag>${icon(confirmed ? 'check' : 'clock')}<span>${confirmed ? 'Signed off' : 'Sign-off required'}</span></span>
            </div>
            <div class="grn-signoff-checks">
              <div class="grn-signoff-pt"><span>Pack Count</span><strong>${fmtNum(t.qty)}${t.free ? ` + ${fmtNum(t.free)} free` : ''} units</strong></div>
              <div class="grn-signoff-pt"><span>Batches &amp; Lots</span><strong>${t.lines} ${t.lines === 1 ? 'line' : 'lines'} checked</strong></div>
              <div class="grn-signoff-pt"><span>Carton MRP / Temp</span><strong>Matched to packs</strong></div>
            </div>
          </div>
          <label class="grn-signoff-toggle">
            <input type="checkbox" data-confirm ${confirmed ? 'checked' : ''}>
            <span><strong>I confirm the physical count &amp; pack labels</strong> match all batch/lot numbers, expiry dates, cold checks, and MRPs entered above.</span>
          </label>
        </section>

        <div class="grn-finish-col">
          ${receiptSummaryHTML('Receipt Valuation', t, Number(g.invoiceAmount) || 0)}
          <div class="grn-post-deck mt-2">
            ${canPost ? `<button type="button" class="btn btn-primary btn-block btn-lg" data-do="post" ${!v.ok || !confirmed ? 'disabled' : ''}>${icon('package-check')}${needsOwner ? 'Verify &amp; Escalate to Owner' : 'Verify &amp; Post to Store'}</button>` : ''}
            <button type="button" class="btn ${canPost ? 'btn-secondary' : 'btn-primary'} btn-block" data-do="submit" ${!v.ok || !confirmed ? 'disabled' : ''}>${icon('send')}Submit for Manager Verification</button>
            <div class="grn-post-row">
              <button type="button" class="btn btn-secondary btn-sm" data-do="draft">${icon('save')}Save Draft</button>
              <button type="button" class="btn btn-ghost btn-sm text-danger" data-do="cancel">${icon('circle-slash')}${g.isNew ? 'Discard' : 'Cancel GRN'}</button>
            </div>
          </div>
        </div>
      </div>`;

    stepHost.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => go(+b.dataset.go); });
    stepHost.querySelector('[data-confirm]').onchange = (e) => {
      confirmed = e.target.checked;
      stepHost.querySelector('[data-signoff]')?.classList.toggle('is-confirmed', confirmed);
      const tag = stepHost.querySelector('[data-sign-tag]');
      if (tag) {
        tag.className = `grn-pill ${confirmed ? 'is-ok' : 'is-neutral'}`;
        tag.innerHTML = `${icon(confirmed ? 'check' : 'clock')}<span>${confirmed ? 'Signed off' : 'Sign-off required'}</span>`;
        refreshIcons(tag);
      }
      stepHost.querySelectorAll('[data-do="post"], [data-do="submit"]').forEach((btn) => { btn.disabled = !v.ok || !confirmed; });
    };
    stepHost.querySelectorAll('[data-do]').forEach((b) => { b.onclick = () => finish(b.dataset.do, b); });
    stepHost.querySelectorAll('[data-preview]').forEach((b) => { b.onclick = () => previewAttachment(metaOf(b.dataset.preview)); });
    hydrateThumbs(stepHost);
  }

  async function finish(action, btn) {
    if (action === 'draft') { if (doSave()) navigate('#/grn/' + g.id); return; }
    if (action === 'cancel') {
      if (g.isNew) { if (await confirmDialog({ title: 'Discard receipt?', message: 'Unsaved details will be discarded.', confirmLabel: 'Discard', tone: 'danger', iconName: 'trash-2' })) { dirty = false; for (const id of pending.keys()) deleteBlob(id).catch(() => {}); navigate('#/grn'); } return; }
      const r = await confirmDialog({ title: `Cancel ${g.id}?`, message: 'This GRN will be marked CANCELLED in audit history.', confirmLabel: 'Cancel GRN', tone: 'danger', reason: true, reasonLabel: 'Cancellation reason', iconName: 'circle-slash' });
      if (!r) return;
      try { cancelGrn(g.id, user, r.reason); dirty = false; toast(`${g.id} cancelled.`, 'info'); navigate('#/grn/' + g.id); } catch (e) { toast(e.message, 'error'); }
      return;
    }
    const v = validateGrn(g);
    if (action === 'post') {
      const t = grnTotals(g);
      const needsOwner = v.exceptions.length && !can('grn.approve.exceptional');
      const ok = await confirmDialog({
        title: needsOwner ? 'Verify and escalate?' : 'Post stock to Central Store?', iconName: needsOwner ? 'shield-alert' : 'package-check',
        message: needsOwner ? `Escalating to Hospital Owner because:<ul>${v.exceptions.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : `<strong>${t.lines}</strong> line(s) · <strong>${fmtNum(t.totalQty)}</strong> units (${fmtINR(t.grand)}) will enter Central Store stock.`,
        confirmLabel: needsOwner ? 'Verify & Escalate' : 'Post Stock'
      });
      if (!ok) return;
    }
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>Working…';
    await new Promise((r) => setTimeout(r, 320));
    if ([...pending.values()].some((m) => ['WAITING', 'CHECKING'].includes(m.validation))) { toast('Uploads still validating.', 'warning'); go(1); return; }
    persistPending();
    const res = submitGrn(g, user);
    g = clone(res.grn); dirty = false;
    if (!res.ok) { toast(`${res.validation.errors.length} issue(s) remain.`, 'error', 'Submission blocked'); go(3); return; }
    if (action === 'submit') { finished = { kind: 'submitted' }; drawDone(); return; }
    try {
      const r = verifyAndPost(g.id, user);
      g = clone(r.grn); finished = { kind: r.posted ? 'posted' : 'escalated', exceptions: r.exceptions };
      drawDone();
    } catch (e) { toast(e.message, 'error'); navigate('#/grn/' + g.id); }
  }
  function drawDone() {
    window.removeEventListener('beforeunload', beforeUnload);
    history.replaceState(null, '', `#/grn/${g.id}/edit`);
    drawStepper(); drawFoot();
    const t = grnTotals(g);
    const conf = {
      submitted: ['Submitted for Verification', `${g.id} was sent to the Store in-charge. Central Store balances update once verified and posted.`, 'pending'],
      posted: ['Stock Added to Central Store', `${g.id} posted cleanly: ${t.lines} line(s) and ${fmtNum(t.totalQty)} units (${fmtINR(t.grand)}) are now in Central Store reserve.`, 'posted'],
      escalated: ['Escalated for Owner Approval', `${g.id} verified and routed to the Hospital Owner due to policy exception thresholds.`, 'pending']
    }[finished.kind];
    stepHost.innerHTML = `<section class="card"><div class="card-body"><div class="empty" style="padding:44px 20px">
      <div class="inv-zone-ic tone-${conf[2] === 'posted' ? 'ok' : 'navy'}" style="width:68px;height:68px">${grnZoneSVG(conf[2])}</div>
      <h2 style="font-size:20px;margin-top:12px">${conf[0]}</h2><p style="max-width:560px">${esc(conf[1])}</p>
      ${finished.kind === 'posted' ? `<div class="row mt-2" style="justify-content:center;flex-wrap:wrap">${g.items.map((it) => `<a class="chip" href="${it.lotId ? '#/store/lab' : '#/batches/' + it.batchId}">${icon(it.lotId ? 'flask-conical' : 'layers')}${esc(lineName(it))} · ${esc(it.batchNo)}</a>`).join('')}</div>` : ''}
      <div class="row mt-3" style="justify-content:center;flex-wrap:wrap"><a class="btn btn-primary" href="#/grn/${g.id}">${icon('eye')}View Receipt</a>
      ${finished.kind === 'posted' ? `<a class="btn btn-secondary" href="#/store/stock">${icon('warehouse')}Store Stock</a><a class="btn btn-secondary" href="#/inventory">${icon('boxes')}Stock List</a>` : ''}
      <a class="btn btn-ghost" href="#/grn/new" data-new>${icon('plus')}Receive Another</a></div></div></div></section>`;
    stepHost.querySelector('[data-new]').onclick = (e) => { e.preventDefault(); navigate('#/grn/new'); };
    refreshIcons(stepHost);
    toast(conf[0], conf[2] === 'posted' ? 'success' : 'info');
  }

  // Opened from Lab Supplies / an item page: pre-add that item's line ready
  if (!params.id && !g.items.length) {
    const key = query.kit && store.get('labKits', query.kit) ? 'L:' + query.kit : query.item && store.get('medicines', query.item) ? 'M:' + query.item : query.add ? '' : null;
    if (key !== null) { g.items.push(blankLine(key)); g.itemSource = key ? `Started from ${lineName(g.items[0])}` : ''; }
  }

  go(1);
  return () => window.removeEventListener('beforeunload', beforeUnload);
}

function reviewTable(g, v) {
  if (!g.items.length) return emptyState('pill', 'No item lines added');
  return `<div class="table-scroll"><table class="table dense"><thead><tr><th>#</th><th>Item &amp; Type</th><th>Batch / Lot</th><th>Mfg</th><th>Expiry</th><th class="ta-right">Inv Qty</th><th class="ta-right">Rcvd</th><th class="ta-right">Free</th><th class="ta-right">PTR</th><th class="ta-right">MRP</th><th class="ta-right">Disc%</th><th class="ta-right">GST%</th><th class="ta-right">Line Total</th>${g.status === 'POSTED' ? '<th>Batch</th>' : '<th>Status</th>'}</tr></thead><tbody>
    ${g.items.map((it, i) => {
      const m = store.get('medicines', it.medicineId); const k = it.kitId && store.get('labKits', it.kitId); const type = lineType(it); const c = lineCalc(it); const d = it.expiryDate ? daysUntil(it.expiryDate) : null;
      const thumb = lineItemSVG(it, 'sm');
      const errs = v ? v.errors.filter((e) => e.line === i + 1).length : 0; const warns = v ? v.warnings.filter((w) => w.line === i + 1).length : 0;
      const mismatch = it.invoiceQty !== '' && it.invoiceQty != null && Number(it.invoiceQty) !== Number(it.receivedQty);
      return `<tr class="${errs ? 'row-danger' : warns ? 'row-warning' : ''}"><td>${i + 1}</td>
        <td><div class="inv-tbl-med">${thumb ? `<div class="inv-tbl-ic">${thumb}</div>` : ''}<div><div class="cell-main">${esc(type ? lineName(it) : '—')}</div><div class="cell-sub">${type ? `<span class="type-tag t-${type.toLowerCase()}">${icon(ITEM_TYPES[type].icon)}${typeLabel(type)}</span>` : ''}${k ? ` · ${esc(LS.packInfo(k))}${k.storage === 'COLD' ? ` · ${it.coldOk ? 'arrived cold' : '<span class="text-danger">cold not confirmed</span>'}` : ''}` : m && type !== 'GENERAL' ? ` · ${esc(`${m.strength} ${m.form}`.trim())}` : ''}</div></div></div></td>
        <td class="mono">${esc(it.batchNo || (type === 'GENERAL' ? 'auto' : '—'))}</td><td>${it.mfgDate ? fmtDate(it.mfgDate) : type === 'MEDICINE' ? '<span class="text-warning">—</span>' : '—'}</td><td>${it.expiryDate ? fmtDate(it.expiryDate) : type === 'GENERAL' || type === 'CONSUMABLE' ? '<span class="muted">none</span>' : '—'}${d != null ? `<div class="cell-sub ${d < 0 ? 'text-danger' : d <= store.settings().expiryThresholdDays ? 'text-warning' : ''}">${d < 0 ? 'Expired' : d + ' d'}</div>` : ''}</td>
        <td class="ta-right">${it.invoiceQty === '' || it.invoiceQty == null ? '—' : fmtNum(it.invoiceQty)}</td><td class="ta-right ${mismatch ? 'text-warning strong' : ''}">${fmtNum(it.receivedQty)}</td><td class="ta-right">${fmtNum(it.freeQty || 0)}</td>
        <td class="ta-right">${fmtINR(it.ptr)}${k ? `<div class="cell-sub">per ${esc(k.packLabel)}</div>` : ''}</td><td class="ta-right">${k || type === 'GENERAL' || !(Number(it.mrp) > 0) ? '—' : fmtINR(it.mrp)}</td><td class="ta-right">${it.discountPct || 0}</td><td class="ta-right">${it.gstPct}</td><td class="ta-right strong">${fmtINR(c.total)}</td>
        <td>${g.status === 'POSTED' && it.lotId ? `<a href="#/store/lab" class="grn-pill is-ok">${icon('flask-conical')}In lab stock</a>` : g.status === 'POSTED' && it.batchId ? `<a href="#/batches/${it.batchId}">${statusPill(batchStatus(store.get('batches', it.batchId)))}</a>` : errs ? `<span class="grn-pill is-danger">${icon('alert-circle')}${errs} error</span>` : warns ? `<span class="grn-pill is-warn">${icon('alert-triangle')}${warns} warn</span>` : `<span class="grn-pill is-ok">${icon('check')}OK</span>`}</td></tr>`;
    }).join('')}</tbody></table></div>`;
}

export async function previewAttachment(m) {
  if (!m) return;
  const url = await attachmentURL(m);
  if (!url) { toast('File unavailable in browser cache.', 'warning'); return; }
  const isPdf = m.type === 'application/pdf';
  openModal({
    title: m.name, subtitle: `${m.category === 'INVOICE' ? 'Supplier invoice' : 'Delivery photo'} · ${fileSize(m.size)} · uploaded ${fmtDateTime(m.uploadedAt)} by ${esc(userName(m.uploadedBy))}`, size: 'xl',
    body: isPdf ? `<iframe class="preview-frame" src="${url}" title="${esc(m.name)}"></iframe>` : `<img class="preview-img" src="${url}" alt="${esc(m.name)}">`,
    footer: [{ label: 'Open in new tab', icon: 'external-link', onClick: () => window.open(url, '_blank') }, { label: 'Close', cls: 'btn-primary', onClick: (c) => c() }]
  });
}

// =====================================================================
// DETAILS
// =====================================================================
export function renderDetails(view, params) {
  const g = store.get('grns', params.id);
  if (!g) { view.innerHTML = emptyState('file-question', 'GRN not found', `No receipt ${esc(params.id)}.`, '<a class="btn btn-primary" href="#/grn">Back to Receive Stock</a>'); return; }
  const user = currentUser();
  setMeta({ title: g.id, crumbs: [{ label: 'Receive Stock', href: '#/grn' }, g.id] });
  const t = grnTotals(g); const s = store.get('suppliers', g.supplierId);
  const v = !['POSTED', 'CANCELLED', 'REJECTED'].includes(g.status) ? validateGrn(g) : null;
  const editable = ['DRAFT', 'VALIDATION_REQUIRED'].includes(g.status) || (g.status === 'SUBMITTED' && (can('grn.verify') || g.receivedBy === user.id));
  const canDocs = (can('grn.create') || can('grn.verify')) && !['CANCELLED', 'REJECTED'].includes(g.status) && !editable;

  const actions = [];
  if (editable && can('grn.create')) actions.push(`<a class="btn btn-secondary" href="#/grn/${g.id}/edit">${icon('pencil')}${g.status === 'SUBMITTED' ? 'Edit' : 'Continue editing'}</a>`);
  if (g.status === 'SUBMITTED' && can('grn.verify')) actions.push(`<button class="btn btn-secondary" data-a="sendback">${icon('undo-2')}Return</button>`, `<button class="btn btn-danger-outline" data-a="reject">${icon('x-circle')}Reject</button>`, `<button class="btn btn-primary" data-a="post">${icon('package-check')}Verify &amp; Post</button>`);
  if (g.status === 'PENDING_APPROVAL' && can('grn.approve.exceptional')) actions.push(`<button class="btn btn-danger-outline" data-a="reject">${icon('x-circle')}Reject</button>`, `<button class="btn btn-primary" data-a="approve">${icon('shield-check')}Approve &amp; Post</button>`);
  if (['DRAFT', 'VALIDATION_REQUIRED', 'SUBMITTED'].includes(g.status) && (g.receivedBy === user.id || can('grn.verify'))) actions.push(`<button class="btn btn-ghost" data-a="cancel">${icon('circle-slash')}Cancel</button>`);
  if (g.status === 'POSTED' && can('labels.print')) actions.push(`<a class="btn btn-secondary" href="#/labels?grn=${g.id}">${icon('barcode')}Print labels</a>`);
  actions.push(`<button class="btn btn-ghost" data-a="print">${icon('printer')}Print</button>`);

  const flow = ['DRAFT', 'SUBMITTED', ...(g.requiresOwnerApproval || g.status === 'PENDING_APPROVAL' ? ['PENDING_APPROVAL'] : []), 'POSTED'];
  const reached = new Set(g.history.map((h) => h.status === 'APPROVED' ? 'PENDING_APPROVAL' : h.status));
  const bad = ['REJECTED', 'CANCELLED'].includes(g.status);
  const flowHTML = `<div class="status-flow">${flow.map((st, i) => {
    const done = reached.has(st) && st !== g.status; const cur = st === g.status || (st === 'DRAFT' && g.status === 'VALIDATION_REQUIRED');
    return `${i ? `<span class="sf-line ${reached.has(st) ? 'done' : ''}"></span>` : ''}<span class="sf-step ${done ? 'done' : ''} ${cur ? 'current' : ''}"><span class="sf-dot">${done ? icon('check') : i + 1}</span>${titleCase(st === 'PENDING_APPROVAL' ? 'Owner approval' : st)}</span>`;
  }).join('')}
    ${bad ? `<span class="sf-line"></span><span class="sf-step bad"><span class="sf-dot">${icon('x')}</span>${titleCase(g.status)}</span>` : ''}</div>`;

  const auditRows = store.all('audit').filter((a) => a.entityId === g.id).sort((a, b) => b.at.localeCompare(a.at));
  const tlIcon = { DRAFT: ['file-plus', ''], SUBMITTED: ['send', 'info'], VALIDATION_REQUIRED: ['alert-triangle', 'warning'], PENDING_APPROVAL: ['shield-alert', 'purple'], APPROVED: ['shield-check', 'success'], POSTED: ['package-check', 'success'], REJECTED: ['x', 'danger'], CANCELLED: ['circle-slash', 'danger'] };

  view.innerHTML = `
    <div class="page-head inv-top-bar">
      <div style="display:flex;align-items:center;gap:14px">
        <div class="inv-med-well sm">${grnZoneSVG(grnZoneKind(g))}</div>
        <div>
          <div class="row" style="gap:8px;flex-wrap:wrap"><h1 style="margin:0">${esc(g.id)}</h1>${statusPill(g.status)}${g.requiresOwnerApproval ? '<span class="grn-pill is-purple">Exception</span>' : ''}${grnDocsPending(g) ? '<span class="grn-pill is-warn">Docs pending</span>' : ''}</div>
          <p class="muted" style="margin:2px 0 0">${esc(s?.name || '—')} · Invoice <span class="mono">${esc(g.invoiceNo)}</span> · ${fmtDateTime(g.receivedAt)}</p>
        </div>
      </div>
      <div class="page-actions">${actions.join('')}</div>
    </div>

    <section class="card mb-2"><div class="card-body row-between" style="flex-wrap:wrap;gap:14px">${flowHTML}<div class="row"><span class="muted small">Grand Total</span><strong style="font-size:20px;color:var(--h-title);font-variant-numeric:tabular-nums">${fmtINR(t.grand)}</strong></div></div></section>
    ${grnDocsPending(g) ? `<div class="alert alert-warning mb-2">${icon('file-clock')}<div class="grow"><strong>Documents pending.</strong> ${[!g.attachments.invoice && 'Tax invoice', !g.attachments.photos.length && 'parcel photos'].filter(Boolean).join(' &amp; ')} due. Reason: ${esc(g.docsLaterReason || '—')}.${g.einvoice ? ` GST QR verified (${esc(g.einvoice.docNo)}, ${fmtINR(g.einvoice.total)}).` : ''}</div>${canDocs ? `<button class="btn btn-primary btn-sm" data-a="docs">${icon('upload')}Upload now</button>` : ''}</div>` : ''}
    ${g.status === 'PENDING_APPROVAL' ? `<div class="alert alert-info mb-2">${icon('shield-alert')}<div><strong>Awaiting owner approval.</strong> ${(g.exceptionReasons || []).map(esc).join('; ')}</div></div>` : ''}
    ${g.status === 'REJECTED' ? `<div class="alert alert-danger mb-2">${icon('x-circle')}<div><strong>Rejected:</strong> ${esc(g.rejectedReason)}</div></div>` : ''}
    ${g.status === 'POSTED' ? `<div class="alert alert-success mb-2">${icon('lock')}<div>Posted GRNs are locked. For corrections use <strong>Supplier return</strong> or a <a href="#/adjustments">stock adjustment</a>.</div></div>` : ''}
    ${v && (v.errors.length || v.warnings.length) ? `<div class="alert ${v.errors.length ? 'alert-danger' : 'alert-warning'} mb-2">${icon('alert-triangle')}<div><strong>${v.errors.length} error(s), ${v.warnings.length} warning(s)</strong><ul>${[...v.errors, ...v.warnings].slice(0, 6).map((x) => `<li>${esc(x.msg)}</li>`).join('')}</ul></div></div>` : ''}

    <div class="grid grid-3-1">
      <div>
        ${card('Receipt Summary', dl([
          ['GRN Number', esc(g.id)], ['Received Date', fmtDateTime(g.receivedAt)], ['Received By', esc(userName(g.receivedBy))], ['Dock Location', esc(locationName(g.locationId))],
          ['Supplier Invoice', `<span class="mono">${esc(g.invoiceNo)}</span>`], ['Invoice Date', fmtDate(g.invoiceDate)], ['GST QR', g.einvoice ? `Verified · ${fmtINR(g.einvoice.total)}` : '—'], ['Invoice Amount', g.invoiceAmount ? fmtINR(g.invoiceAmount) : '—'], ['PO Reference', esc(g.poRef || '—')],
          ['Verified By', g.verifiedBy ? `${esc(userName(g.verifiedBy))}<div class="cell-sub">${fmtDateTime(g.verifiedAt)}</div>` : '—'],
          ['Approved By', g.approvedBy ? `${esc(userName(g.approvedBy))}<div class="cell-sub">${fmtDateTime(g.approvedAt)}</div>` : g.requiresOwnerApproval ? 'Pending' : 'Not required'],
          ['Posted By', g.postedBy ? `${esc(userName(g.postedBy))}<div class="cell-sub">${fmtDateTime(g.postedAt)}</div>` : '—'], ['Remarks', esc(g.remarks || '—')]
        ]))}
        ${card(`Items & Batches (${t.lines})`, reviewTable(g, v) + `<div class="row-between" style="padding:14px 20px;border-top:1px solid var(--border)"><div class="row small muted"><span>Received <b>${fmtNum(t.qty)}</b></span><span>Free <b>${fmtNum(t.free)}</b></span><span>Subtotal <b>${fmtINR(t.gross)}</b></span><span>Discount <b>${fmtINR(t.discount)}</b></span><span>GST <b>${fmtINR(t.gst)}</b></span></div><strong>Grand Total ${fmtINR(t.grand)}</strong></div>`,
          { cls: 'flush', actions: g.status === 'POSTED' && can('batch.manage') ? `<button class="btn btn-secondary btn-sm" data-a="return">${icon('undo-2')}Supplier return</button>` : '' })}
        <div class="grid grid-2">
          ${card('Supplier Invoice', `<div data-inv>${g.attachments?.invoice ? '' : emptyState('file-x', 'No invoice uploaded')}</div>`, { actions: canDocs && !g.attachments?.invoice ? `<button class="btn btn-secondary btn-sm" data-a="docs">${icon('upload')}Upload</button>` : '' })}
          ${card(`Delivery Photos (${g.attachments?.photos?.length || 0})`, `<div data-ph>${g.attachments?.photos?.length ? '' : emptyState('image-off', 'No photos uploaded')}</div>`, { actions: canDocs && (g.attachments?.photos?.length || 0) < (store.settings().maxDeliveryPhotos || 10) ? `<button class="btn btn-secondary btn-sm" data-a="docs">${icon('upload')}${g.attachments?.photos?.length ? 'Add' : 'Upload'}</button>` : '' })}
        </div>
      </div>
      <div>
        ${card('Supplier', s ? `<a class="cell-main" href="#/suppliers/${s.id}">${esc(s.name)}</a><div class="cell-sub mb-2">${esc(s.address)}</div><div class="kv"><span>Contact</span><span>${esc(s.contactPerson)}</span></div><div class="kv"><span>Phone</span><span>${esc(s.phone)}</span></div><div class="kv"><span>GSTIN</span><span class="mono">${esc(s.gstNumber)}</span></div><div class="kv"><span>Status</span><span>${statusPill(s.status)}</span></div>` : '—')}
        ${card('Status Timeline', `<ul class="timeline">${[...g.history].reverse().map((h) => { const [ic, tone] = tlIcon[h.status] || ['dot', '']; return `<li><span class="tl-dot ${tone}">${icon(ic)}</span><strong>${titleCase(h.status)}</strong><p>${esc(h.note || '')}</p><p class="tiny">${esc(userName(h.by))} · ${fmtDateTime(h.at)}</p></li>`; }).join('')}</ul>`)}
        ${card('Activity Log', auditRows.length ? `<ul class="list-plain small">${auditRows.map((a) => `<li class="list-row" style="align-items:flex-start"><div><strong>${titleCase(a.action)}</strong><div class="muted">${esc(a.details)}</div></div><div class="ta-right tiny muted" style="white-space:nowrap">${esc(userName(a.userId))}<br>${fmtDateTime(a.at)}</div></li>`).join('')}</ul>` : '<p class="muted small">No activity recorded.</p>')}
      </div>
    </div>`;

  (async () => {
    const inv = store.get('attachments', g.attachments?.invoice);
    const ih = view.querySelector('[data-inv]');
    if (inv && ih) {
      const url = await attachmentURL(inv);
      ih.innerHTML = `<div class="file-card"><div class="file-thumb" data-pv="${inv.id}">${inv.type === 'application/pdf' ? icon('file-text') : `<img src="${url || ''}" alt="">`}</div><div class="file-meta"><strong>${esc(inv.name)}</strong><div class="muted small">${fileSize(inv.size)} · ${fmtDateTime(inv.uploadedAt)}</div><div class="mt-1">${docPill(inv.validation)}</div></div><button class="btn btn-secondary btn-sm" data-pv="${inv.id}">${icon('maximize-2')}Preview</button></div>`;
    }
    const ph = view.querySelector('[data-ph]');
    if (ph && g.attachments?.photos?.length) {
      const items = await Promise.all(g.attachments.photos.map(async (id) => { const m = store.get('attachments', id); return m ? `<div class="photo" data-pv="${id}"><img src="${(await attachmentURL(m)) || ''}" alt="${esc(m.name)}"><div class="photo-status">${docPill(m.validation)}</div></div>` : ''; }));
      ph.innerHTML = `<div class="photo-grid">${items.join('')}</div>`;
    }
    view.querySelectorAll('[data-pv]').forEach((b) => { b.onclick = () => previewAttachment(store.get('attachments', b.dataset.pv)); });
    refreshIcons(view);
  })();

  const rerender = () => renderDetails(view, params);
  view.querySelectorAll('[data-a]').forEach((b) => {
    b.onclick = async () => {
      const a = b.dataset.a;
      try {
        if (a === 'print') window.print();
        if (a === 'post') {
          const vv = validateGrn(g);
          if (!vv.ok) { toast(vv.errors[0].msg, 'error', 'Validation errors block posting'); return; }
          const needsOwner = vv.exceptions.length && !can('grn.approve.exceptional');
          if (!(await confirmDialog({ title: needsOwner ? 'Verify & escalate?' : 'Verify & post stock?', iconName: 'package-check',
            message: needsOwner ? `Exceptions:<ul>${vv.exceptions.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>Routes to Hospital Owner.` : `<strong>${fmtNum(t.totalQty)}</strong> units (${fmtINR(t.grand)}) will enter Central Store inventory.`,
            confirmLabel: needsOwner ? 'Verify & Escalate' : 'Post Stock' }))) return;
          const r = verifyAndPost(g.id, user);
          toast(r.posted ? `${g.id} posted cleanly.` : `${g.id} escalated to Owner.`, r.posted ? 'success' : 'info');
          rerender();
        }
        if (a === 'approve') {
          if (!(await confirmDialog({ title: 'Approve & post?', iconName: 'shield-check', message: `Approve exceptions:<ul>${(g.exceptionReasons || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`, confirmLabel: 'Approve & Post' }))) return;
          approveGrn(g.id, user); toast(`${g.id} approved and posted.`); rerender();
        }
        if (a === 'reject') {
          const r = await confirmDialog({ title: `Reject ${g.id}?`, message: 'Stock will not be added.', confirmLabel: 'Reject GRN', tone: 'danger', reason: true, reasonLabel: 'Reason', iconName: 'x-circle' });
          if (!r) return; rejectGrn(g.id, user, r.reason); toast(`${g.id} rejected.`, 'info'); rerender();
        }
        if (a === 'sendback') {
          const r = await confirmDialog({ title: 'Return for correction?', message: 'Returns GRN to submitter.', confirmLabel: 'Return', reason: true, reasonLabel: 'Correction note', iconName: 'undo-2' });
          if (!r) return; sendBackGrn(g.id, user, r.reason); toast(`${g.id} returned.`, 'info'); rerender();
        }
        if (a === 'cancel') {
          const r = await confirmDialog({ title: `Cancel ${g.id}?`, message: 'Keeps GRN in audit log as CANCELLED.', confirmLabel: 'Cancel GRN', tone: 'danger', reason: true, reasonLabel: 'Reason', iconName: 'circle-slash' });
          if (!r) return; cancelGrn(g.id, user, r.reason); toast(`${g.id} cancelled.`, 'info'); rerender();
        }
        if (a === 'return') supplierReturnDialog(g, user, rerender);
        if (a === 'docs') docsDialog(g, user, rerender);
      } catch (e) { toast(e.message, 'error'); }
    };
  });
}

function docsDialog(g, user, done) {
  const s = store.settings(); const files = { invoice: null, photos: [] };
  const needInv = !g.attachments.invoice; const room = (s.maxDeliveryPhotos || 10) - g.attachments.photos.length;
  const okType = (f, inv) => (inv ? /^(image\/(jpeg|png|webp)|application\/pdf)$/ : /^image\/(jpeg|png|webp|heic)$/).test(f.type);
  const check = (f, inv) => !okType(f, inv) ? `${f.name}: unsupported format.` : f.size > s.maxFileSizeMB * 1048576 ? `${f.name}: exceeds ${s.maxFileSizeMB} MB.` : !f.size ? `${f.name}: empty file.` : null;
  openModal({
    title: `Upload Documents — ${g.id}`, size: 'lg', subtitle: `${esc(supplierName(g.supplierId))} · invoice ${esc(g.invoiceNo)}`,
    body: `<div class="grid grid-2">${needInv ? `<div><h3 class="mb-1">Supplier Invoice</h3><div data-zi></div><div data-li class="mt-1"></div></div>` : `<div><h3 class="mb-1">Supplier Invoice</h3><p class="muted small">${icon('check')} Uploaded.</p></div>`}
      <div><h3 class="mb-1">Parcel Photos</h3>${room > 0 ? `<div data-zp></div><div data-lp class="mt-1"></div>` : '<p class="muted small">Limit reached.</p>'}</div></div>`,
    footer: [{ label: 'Cancel', onClick: (c) => c() }, {
      label: 'Save Documents', cls: 'btn-primary', icon: 'upload',
      onClick: async (close, wrap, btn) => {
        if (!files.invoice && !files.photos.length) { toast('Choose at least one file.', 'warning'); return; }
        btn.disabled = true;
        const base = store.all('attachments').reduce((m, a) => Math.max(m, +(a.id.split('-')[1]) || 0), 0); let k = 0; const made = [];
        try {
          const put = async (f, cat) => {
            const id = 'ATT-' + String(base + ++k).padStart(4, '0'); await saveBlob(id, f);
            store.insert('attachments', { id, grnId: g.id, category: cat, name: f.name, type: f.type, size: f.size, src: null, storage: 'idb', validation: cat === 'INVOICE' ? (f.type === 'application/pdf' || /inv|bill|tax/i.test(f.name) ? 'INVOICE_DETECTED' : 'INVOICE_REVIEW') : 'PHOTO_UPLOADED', uploadedBy: user.id, uploadedAt: new Date().toISOString() });
            made.push(id); return id;
          };
          const inv = files.invoice ? await put(files.invoice, 'INVOICE') : null;
          const ph = []; for (const f of files.photos) ph.push(await put(f, 'DELIVERY_PHOTO'));
          const r = attachGrnDocs(g.id, { invoice: inv, photos: ph }, user);
          close(); toast(grnDocsPending(r) ? 'Saved. Reminder clears once remaining file is uploaded.' : 'All documents complete.', 'success'); done();
        } catch (e) {
          made.forEach((id) => { const i = store.all('attachments').findIndex((a) => a.id === id); if (i >= 0) store.all('attachments').splice(i, 1); deleteBlob(id).catch(() => {}); });
          btn.disabled = false; toast(e.message, 'error');
        }
      }
    }],
    onOpen: (wrap) => {
      const list = (sel, arr) => { const h = wrap.querySelector(sel); if (h) { h.innerHTML = arr.map((f) => `<div class="small">${icon('paperclip')} ${esc(f.name)} · ${fileSize(f.size)}</div>`).join(''); refreshIcons(h); } };
      wrap.querySelector('[data-zi]')?.appendChild(dropzone({ label: 'Drop invoice PDF or image', hint: 'PDF, JPG, PNG', onFiles: (fs) => { const e = check(fs[0], true); if (e) return toast(e, 'error'); files.invoice = fs[0]; list('[data-li]', [fs[0]]); } }));
      wrap.querySelector('[data-zp]')?.appendChild(dropzone({ label: 'Drop parcel photos', hint: 'JPG, PNG, WEBP', accept: 'image/*', multiple: true, onFiles: (fs) => {
        for (const f of fs) { const e = check(f, false); if (e) { toast(e, 'error'); continue; } if (files.photos.length >= room) { toast(`Only ${room} more fit.`, 'warning'); break; } files.photos.push(f); }
        list('[data-lp]', files.photos);
      } }));
    }
  });
}

function supplierReturnDialog(g, user, done) {
  const lines = g.items.filter((it) => it.batchId && batchBalance(it.batchId, STORE_LOC()) > 0);
  if (!lines.length) { toast('No remaining stock in Central Store to return.', 'info'); return; }
  openModal({
    title: `Supplier Return — ${g.id}`, subtitle: 'Creates SUPPLIER_RETURN ledger entry.', size: 'md',
    body: `<form class="form-grid" data-sr>
      <div class="field col-12"><label>Batch Line <span class="req">*</span></label><select class="input" name="batchId">${lines.map((it) => { const b = store.get('batches', it.batchId); return `<option value="${b.id}">${esc(medName(it.medicineId))} — ${esc(b.batchNo)} (store ${batchBalance(b.id, STORE_LOC())})</option>`; }).join('')}</select></div>
      <div class="field col-4"><label>Return Qty <span class="req">*</span></label><input class="input" type="number" min="1" step="1" name="qty" data-rules="required,positive"></div>
      <div class="field col-8"><label>Reason <span class="req">*</span></label><input class="input" name="reason" data-rules="required" placeholder="e.g. Damaged pack, short expiry"></div></form>`,
    footer: [{ label: 'Cancel', onClick: (c) => c() }, {
      label: 'Record Return', cls: 'btn-primary', icon: 'undo-2',
      onClick: async (close, wrap) => {
        const { validateForm } = await import('../validation.js');
        const form = wrap.querySelector('[data-sr]'); if (!validateForm(form)) return;
        const d = Object.fromEntries(new FormData(form));
        try { supplierReturn(d.batchId, Number(d.qty), d.reason, user, STORE_LOC()); toast('Supplier return recorded.'); close(); done(); } catch (e) { toast(e.message, 'error'); }
      }
    }]
  });
}
