// Ward Indents — nurses raise medicine requests for admitted patients; pharmacy issues them FEFO from pharmacy stock
// (IP_ISSUE movements) and takes back unused units (IP_RETURN). Charges post to the patient's IP bill at batch MRP.
import { store } from '../data-service.js';
import { currentUser, can } from '../auth.js';
import { businessDate } from '../pharmacy-calc.js';
import { patient, bedCode, label } from '../clinical.js';
import { openAdmissions, issueIndent, cancelIndent, currentBedId, finalBill } from '../ip.js';
import { indentCard, openIndent, openReturn } from './ip-folio.js';
import { emptyState, openModal, confirmDialog } from '../components.js';
import { toast } from '../notifications.js';
import { esc, icon, fmtINR, fmtNum, refreshIcons, debounce } from '../utils.js';
import { zoneSVG } from '../store-svg.js';

export function render(view, params, query) {
  const u = currentUser();
  let tab = query.tab || 'pending';

  const draw = () => {
    const all = store.all('ipIndents');
    const pending = all.filter((i) => i.status === 'RAISED').sort((a, b) => (a.priority === 'STAT' ? -1 : 0) - (b.priority === 'STAT' ? -1 : 0) || a.raisedAt.localeCompare(b.raisedAt));
    const today = all.filter((i) => i.issuedAt && businessDate(i.issuedAt) === businessDate());
    const valueToday = store.all('ipCharges').filter((c) => c.source === 'INDENT' && c.businessDate === businessDate()).reduce((t, c) => t + c.amount, 0);
    const statCount = pending.filter((i) => i.priority === 'STAT').length;

    view.innerHTML = `
      <div class="page-head inv-top-bar">
        <div>
          <p class="muted" style="margin:0">${can('ip.indent.issue') ? 'Issue ward requests from pharmacy shelf stock. Batches are picked first-expiry-first-out and posted to each patient’s IP bill.' : 'Request medicines from pharmacy for admitted patients. STAT requests appear first.'}</p>
        </div>
        <div class="page-actions">${can('ip.indent.raise') ? `<button type="button" class="btn btn-primary" data-new>${icon('plus')}Raise indent</button>` : ''}</div>
      </div>

      <section class="inv-zones" aria-label="Ward indents summary">
        <button type="button" class="inv-zone-card ${tab === 'pending' ? 'active' : ''}" data-go-tab="pending">
          <div class="inv-zone-ic ${pending.length ? 'tone-warn' : 'tone-ok'}">${zoneSVG('requests')}</div>
          <div class="inv-zone-body">
            <span class="inv-zone-lbl">Waiting for Pharmacy</span>
            <strong class="inv-zone-val">${fmtNum(pending.length)}</strong>
            <span class="inv-zone-sub">${statCount ? `${statCount} STAT priority` : 'Standard ward requests'}</span>
          </div>
        </button>
        <button type="button" class="inv-zone-card ${tab === 'today' ? 'active' : ''}" data-go-tab="today">
          <div class="inv-zone-ic tone-teal">${zoneSVG('inTransit')}</div>
          <div class="inv-zone-body">
            <span class="inv-zone-lbl">Issued Today</span>
            <strong class="inv-zone-val">${fmtNum(today.length)}</strong>
            <span class="inv-zone-sub">Delivered to wards</span>
          </div>
        </button>
        <div class="inv-zone-card static">
          <div class="inv-zone-ic tone-navy">${zoneSVG('posCart')}</div>
          <div class="inv-zone-body">
            <span class="inv-zone-lbl">Issued Value Today</span>
            <strong class="inv-zone-val">${fmtINR(valueToday, true)}</strong>
            <span class="inv-zone-sub">At MRP, charged to IP bills</span>
          </div>
        </div>
        <button type="button" class="inv-zone-card ${tab === 'all' ? 'active' : ''}" data-go-tab="all">
          <div class="inv-zone-ic tone-neutral">${zoneSVG('batches')}</div>
          <div class="inv-zone-body">
            <span class="inv-zone-lbl">All Ward Indents</span>
            <strong class="inv-zone-val">${fmtNum(all.length)}</strong>
            <span class="inv-zone-sub">Complete indent ledger</span>
          </div>
        </button>
      </section>

      <section class="inv-workbench card">
        <div class="inv-seg-header">
          <div class="inv-seg-tabs" role="tablist">
            ${[['pending', 'Pending', pending.length], ['today', 'Issued today', today.length], ['all', 'All indents', null]].map(([id, lbl, cnt]) =>
              `<button type="button" class="inv-seg-tab ${tab === id ? 'active' : ''}" data-go-tab="${id}">${lbl}${cnt != null ? ` <span class="inv-cnt ${id === 'pending' && cnt ? 'warn' : ''}">${cnt}</span>` : ''}</button>`
            ).join('')}
          </div>
        </div>
        <div data-body></div>
      </section>`;

    const body = () => {
      const list = tab === 'pending' ? pending : tab === 'today' ? today : [...all].sort((a, b) => b.raisedAt.localeCompare(a.raisedAt)).slice(0, 60);
      view.querySelectorAll('[data-go-tab]').forEach((b) => b.classList.toggle('active', b.dataset.goTab === tab));
      const h = view.querySelector('[data-body]');
      h.innerHTML = list.length
        ? `<div class="ph-ind-grid">${list.map((i) => indentCard(i, { issue: can('ip.indent.issue'), canReturn: can('ip.indent.issue') && store.get('ipAdmissions', i.admissionId).status !== 'DISCHARGED' && !finalBill(store.get('ipAdmissions', i.admissionId)) })).join('')}</div>`
        : emptyState(tab === 'pending' ? 'party-popper' : 'pill', tab === 'pending' ? 'No pending indents' : 'Nothing here yet');
      refreshIcons(h);
    };

    view.querySelectorAll('[data-go-tab]').forEach((b) => { b.onclick = () => { tab = b.dataset.goTab; body(); }; });
    body();
    refreshIcons(view);
  };

  view.onclick = async (e) => {
    const iss = e.target.closest('[data-issue]'); const can_ = e.target.closest('[data-cancel]'); const ret = e.target.closest('[data-ret]'); const nw = e.target.closest('[data-new]');
    try {
      if (iss) { const i = issueIndent(iss.dataset.issue, u); toast(i.status === 'ISSUED' ? `${i.id} issued in full.` : `${i.id} part issued — some items are short on the shelf.`, i.status === 'ISSUED' ? 'success' : 'warning'); draw(); }
      if (can_) { const r = await confirmDialog({ title: 'Cancel indent?', message: 'The ward will be told the request was cancelled.', confirmLabel: 'Cancel indent', tone: 'danger', reason: true }); if (r) { cancelIndent(can_.dataset.cancel, r.reason, u); toast('Indent cancelled.', 'success'); draw(); } }
      if (ret) openReturn(ret.dataset.ret, draw);
      if (nw) pickPatient();
    } catch (err) { toast(err.message, 'error'); }
  };

  const pickPatient = () => {
    const adms = openAdmissions().filter((a) => !finalBill(a));
    openModal({
      title: 'Raise indent for…',
      body: adms.length ? `<div class="list-plain">${adms.map((a) => `<button class="ps-item" data-adm="${a.id}"><span class="avatar">${esc(bedCode(currentBedId(a)))}</span><span class="grow"><strong>${esc(patient(a.patientId).name)}</strong><small>${esc(a.id)} · ${esc(a.provisionalDiagnosis)} · ${esc(label(a.status))}</small></span></button>`).join('')}</div>` : emptyState('bed', 'No admitted patients'),
      footer: [{ label: 'Close', onClick: (c) => c() }],
      onOpen: (w, close) => { w.querySelectorAll('[data-adm]').forEach((b) => { b.onclick = () => { close(); openIndent(b.dataset.adm, draw); }; }); }
    });
  };
  draw();
  const off = store.subscribe(debounce(() => { if (!document.querySelector('.modal-backdrop')) draw(); }, 400));
  return () => { off(); view.onclick = null; };
}
