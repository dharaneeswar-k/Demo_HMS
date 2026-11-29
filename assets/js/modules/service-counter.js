// Service Counter (BRD 07): ECG, injection, nebulization and other procedures are done only after the main counter
// bills them (or credit / emergency is approved). Doctor advice is recorded as a request so nothing escapes billing,
// and the reconciliation compares requested → billed → cleared → completed.
import { store } from '../data-service.js';
import { currentUser, can } from '../auth.js';
import { userName } from '../calculations.js';
import { orderAccess, completeService, requestServices, cancelRequest, serviceReconciliation, catLabel, catIcon, patientOf } from '../hospital.js';
import { businessDate } from '../pharmacy-calc.js';
import { patientAge } from '../patients.js';
import { combo, emptyState, openModal, confirmDialog, exportTable } from '../components.js';
import { toast } from '../notifications.js';
import { esc, icon, fmtINR, fmtNum, fmtDateTime, relTime, refreshIcons, ymd } from '../utils.js';
import { zoneSVG, pillHTML } from '../store-svg.js';

const SVC_CATS = ['ECG', 'INJECTION', 'NEBULIZATION', 'OTHER'];

export function render(view, params, query) {
  const user = currentUser();
  const today = businessDate();
  let tab = query.tab || 'ready';

  view.innerHTML = `
    <div class="page-head inv-top-bar">
      <div><p class="muted" style="margin:0">Perform procedures only once cleared as <strong>Ready</strong> on billing or credit. Raise a doctor request for new bedside advice.</p></div>
      <div class="page-actions">${can('service.request') ? `<button type="button" class="btn btn-primary" data-req>${icon('clipboard-plus')}Doctor Request</button>` : ''}</div>
    </div>

    <section class="inv-zones" data-k aria-label="Service counter overview"></section>

    <section class="inv-workbench card">
      <div class="inv-seg-header">
        <div class="inv-seg-tabs" data-tabs role="tablist"></div>
        <div class="toolbar inv-toolbar" style="border:0;padding:8px 0">
          <div class="search" style="min-width:240px">${icon('search')}<input class="input" type="search" data-q placeholder="Search patient, Patient ID or procedure…"></div>
        </div>
      </div>
      <div data-list></div>
    </section>`;

  const draw = () => {
    const q = view.querySelector('[data-q]').value.trim().toLowerCase();
    const m = (o) => { const p = patientOf(o.patientId); return !q || [p?.name, p?.uhid, o.name].join(' ').toLowerCase().includes(q); };
    const os = store.all('orders').filter((o) => SVC_CATS.includes(o.category) && m(o));
    const g = {
      ready: os.filter((o) => o.status === 'READY' && orderAccess(o).ok),
      hold: os.filter((o) => ['ON_HOLD', 'READY'].includes(o.status) && o.billId && !orderAccess(o).ok),
      req: os.filter((o) => o.status === 'REQUESTED'),
      done: os.filter((o) => o.status === 'COMPLETED' && businessDate(o.performedAt) === today)
    };

    view.querySelector('[data-k]').innerHTML = `
      <button type="button" class="inv-zone-card ${tab === 'ready' ? 'active' : ''}" data-go-tab="ready">
        <div class="inv-zone-ic ${g.ready.length ? 'tone-warn' : 'tone-ok'}">${zoneSVG('services')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Ready to Perform</span><strong class="inv-zone-val">${fmtNum(g.ready.length)}</strong><span class="inv-zone-sub">Paid or credit approved</span></div>
      </button>
      <button type="button" class="inv-zone-card ${tab === 'hold' ? 'active' : ''}" data-go-tab="hold">
        <div class="inv-zone-ic tone-info">${zoneSVG('closing')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Waiting Payment</span><strong class="inv-zone-val">${fmtNum(g.hold.length)}</strong><span class="inv-zone-sub">Billed, payment pending</span></div>
      </button>
      <button type="button" class="inv-zone-card ${tab === 'req' ? 'active' : ''}" data-go-tab="req">
        <div class="inv-zone-ic ${g.req.length ? 'tone-danger' : 'tone-ok'}">${zoneSVG('requests')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Advised, Not Billed</span><strong class="inv-zone-val">${fmtNum(g.req.length)}</strong><span class="inv-zone-sub">Send patient to main counter</span></div>
      </button>
      <button type="button" class="inv-zone-card ${tab === 'done' ? 'active' : ''}" data-go-tab="done">
        <div class="inv-zone-ic tone-teal">${zoneSVG('packages')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Done Today</span><strong class="inv-zone-val">${fmtNum(g.done.length)}</strong><span class="inv-zone-sub">Completed services</span></div>
      </button>`;

    const tDefs = [
      { id: 'ready', label: 'Ready', count: g.ready.length, cls: g.ready.length ? 'warn' : '' },
      { id: 'hold', label: 'Payment pending', count: g.hold.length, cls: '' },
      { id: 'req', label: 'Not billed', count: g.req.length, cls: g.req.length ? 'danger' : '' },
      { id: 'done', label: 'Done today', count: g.done.length, cls: '' }
    ];
    view.querySelector('[data-tabs]').innerHTML = tDefs.map((t) => `<button type="button" class="inv-seg-tab ${tab === t.id ? 'active' : ''}" data-go-tab="${t.id}">${t.label} <span class="inv-cnt ${t.cls}">${t.count}</span></button>`).join('');

    view.querySelectorAll('[data-go-tab]').forEach((b) => { b.onclick = () => { tab = b.dataset.goTab; draw(); }; });

    const rows = g[tab].sort((a, b) => (a.billedAt || a.requestedAt).localeCompare(b.billedAt || b.requestedAt));
    view.querySelector('[data-list]').innerHTML = rows.length ? `<div class="work-list">${rows.map((o) => {
      const p = patientOf(o.patientId); const a = orderAccess(o);
      const tone = a.tone === 'success' ? 'ok' : a.tone === 'warning' ? 'warn' : a.tone === 'danger' ? 'danger' : 'info';
      return `<div class="work-row"><div class="wr-ic cat-${o.category.toLowerCase()}">${icon(catIcon(o.category))}</div>
        <div class="wr-main"><strong>${esc(o.name)}</strong><span>${esc(p.name)} · <span class="mono">${esc(p.uhid)}</span> · ${esc(p.gender)}/${patientAge(p) ?? '—'}${p.allergies ? ` · <span class="text-danger">Allergy: ${esc(p.allergies)}</span>` : ''}</span><small>${esc(o.doctor || 'No doctor')} · ${o.billId ? `bill <a class="mono" href="#/hbills/${o.billId}">${o.billId}</a>` : 'requested ' + relTime(o.requestedAt) + ' by ' + esc(userName(o.requestedBy))}${o.status === 'COMPLETED' ? ` · done by ${esc(userName(o.performedBy))} ${fmtDateTime(o.performedAt).split(', ')[1]}${o.notes ? ' — ' + esc(o.notes) : ''}` : ''}</small></div>
        <div class="wr-meta">${pillHTML(a.label, tone)}<small class="muted">${icon('clock', 'ic-inline')} ${relTime(o.billedAt || o.requestedAt)}</small></div>
        <div class="wr-act">${tab === 'ready' && can('service.work') ? `<button class="btn btn-primary btn-sm" data-done="${o.id}">${icon('check')}Mark done</button>` : tab === 'req' && can('service.request') ? `<button class="btn btn-ghost btn-sm" data-wd="${o.id}">Withdraw</button>` : tab === 'req' && can('hbill.create') ? `<a class="btn btn-primary btn-sm" href="#/hbill?patient=${o.patientId}">Bill now</a>` : ''}</div></div>`;
    }).join('')}</div>`
      : emptyState('check-circle-2', 'Nothing here', tab === 'ready' ? 'Billed services appear here automatically.' : '');

    view.querySelectorAll('[data-done]').forEach((b) => {
      b.onclick = () => {
        const o = store.get('orders', b.dataset.done);
        openModal({
          title: `Mark done — ${o.name}`, subtitle: esc(patientOf(o.patientId).name), size: 'sm',
          body: `<div class="field"><label>Notes / findings</label><textarea class="input" rows="3" data-n placeholder="${o.category === 'ECG' ? 'e.g. Normal sinus rhythm — report given to doctor' : o.category === 'INJECTION' ? 'e.g. Inj. Monocef 1 g IV given, no reaction' : 'e.g. Done, patient stable'}"></textarea></div>`,
          footer: [{ label: 'Cancel', onClick: (c) => c() }, { label: 'Done', cls: 'btn-primary', icon: 'check', onClick: (c, w) => { try { completeService(o.id, w.querySelector('[data-n]').value, user); c(); toast(`${o.name} completed.`); draw(); } catch (e) { toast(e.message, 'error'); } } }]
        });
      };
    });
    view.querySelectorAll('[data-wd]').forEach((b) => {
      b.onclick = async () => {
        const r = await confirmDialog({ title: 'Withdraw request?', reason: true, reasonLabel: 'Reason', confirmLabel: 'Withdraw', tone: 'danger', message: 'Use this only if the doctor cancelled the service.' });
        if (!r) return; cancelRequest(b.dataset.wd, r.reason, user); toast('Request withdrawn.'); draw();
      };
    });
    refreshIcons(view);
  };

  view.querySelector('[data-q]').addEventListener('input', draw);
  view.querySelector('[data-req]')?.addEventListener('click', () => openRequest(draw));
  const unsub = store.subscribe(draw);
  draw();
  return () => unsub();
}

export function openRequest(done, presetPatient) {
  const user = currentUser(); let pid = presetPatient || '';
  const opts = store.all('services').filter((s) => s.active && (can('lab.work') ? true : s.category !== 'LAB'));
  openModal({
    title: 'Record doctor-advised services', subtitle: 'They are sent to the main counter for billing', size: 'md',
    body: `<div class="field"><label>Patient</label><div data-p></div></div><div class="field mt-1"><label>Doctor</label><input class="input" data-d list="sr-docs" placeholder="Advising doctor"><datalist id="sr-docs">${(store.ph().doctors || []).map((x) => `<option value="${esc(x)}">`).join('')}</datalist></div>
      <div class="field mt-1"><label>Services</label><div class="svc-pick">${opts.map((s) => `<label class="check"><input type="checkbox" value="${s.id}"> ${icon(catIcon(s.category), 'ic-inline')} ${esc(s.name)} <span class="muted small">${fmtINR(s.price, true)}</span></label>`).join('')}</div></div>
      <div class="field mt-1"><label>Note</label><input class="input" data-n placeholder="Optional"></div>`,
    footer: [{ label: 'Cancel', onClick: (c) => c() }, { label: 'Send for billing', cls: 'btn-primary', icon: 'send', onClick: (c, w) => { try { requestServices({ patientId: pid, serviceIds: [...w.querySelectorAll('.svc-pick input:checked')].map((i) => i.value), doctor: w.querySelector('[data-d]').value, note: w.querySelector('[data-n]').value }, user); c(); toast('Sent to the main counter for billing.'); done?.(); } catch (e) { toast(e.message, 'error'); } } }],
    onOpen: (w) => { combo(w.querySelector('[data-p]'), { value: pid, options: () => store.all('patients').map((p) => ({ value: p.id, label: p.name, sub: `${p.uhid} · ${p.phone}`, keywords: p.uhid + p.phone })), placeholder: 'Search patient…', onChange: (v) => { pid = v; } }); }
  });
}

/** Requested → billed → cleared → completed (used in Reports and the management dashboard). */
export function renderRecon(view) {
  let from = ymd(new Date(Date.now() - 6 * 86400000)); let to = ymd();
  view.innerHTML = `
    <div class="page-head inv-top-bar">
      <div><p class="muted" style="margin:0">Every service a doctor advises should be billed, and every billed service should be done. Spot gaps or unbilled bedside procedures.</p></div>
      <div class="page-actions"><button type="button" class="btn btn-secondary" data-csv>${icon('download')}Export CSV</button></div>
    </div>
    <section class="inv-workbench card">
      <div class="toolbar inv-toolbar">
        <label class="filter-label">From <input type="date" class="input" data-from value="${from}"></label>
        <label class="filter-label">To <input type="date" class="input" data-to value="${to}"></label>
      </div>
      <div data-b></div>
    </section>`;

  const draw = () => {
    const r = serviceReconciliation(from, to);
    view.querySelector('[data-b]').innerHTML = `<div class="table-scroll"><table class="table"><thead><tr><th>Department</th><th class="ta-right">Requested / ordered</th><th class="ta-right">Not billed</th><th class="ta-right">Billed</th><th class="ta-right">Paid / approved</th><th class="ta-right">Completed</th><th class="ta-right">Still to do</th><th class="ta-right">Billed value</th></tr></thead><tbody>
      ${r.rows.map((x) => `<tr><td><strong>${icon(catIcon(x.category), 'ic-inline')} ${catLabel(x.category)}</strong></td><td class="ta-right mono">${x.requested}</td><td class="ta-right mono ${x.unbilled ? 'text-danger strong' : ''}">${x.unbilled || '—'}</td><td class="ta-right mono">${x.billed}</td><td class="ta-right mono">${x.cleared}</td><td class="ta-right mono">${x.completed}</td><td class="ta-right mono ${x.pending ? 'text-warning strong' : ''}">${x.pending || '—'}</td><td class="ta-right mono">${fmtINR(x.value, true)}</td></tr>`).join('')}</tbody></table></div>
      ${r.unbilled.length ? `<div class="card-pad"><div class="section-title">Advised but not billed</div><div class="todo-list">${r.unbilled.map((o) => `<a class="todo" href="#/hbill?patient=${o.patientId}"><span class="todo-ic sev-critical">${icon(catIcon(o.category))}</span><span class="todo-txt"><strong>${esc(o.name)} — ${esc(patientOf(o.patientId)?.name)}</strong><small>${esc(o.doctor || '')} · ${fmtDateTime(o.requestedAt)} · by ${esc(userName(o.requestedBy))}</small></span><span class="btn btn-secondary btn-sm">Bill now</span></a>`).join('')}</div></div>` : ''}`;
    view.querySelector('[data-csv]').onclick = () => exportTable(`service-reconciliation-${from}-${to}.csv`, [{ label: 'Department', csv: (x) => catLabel(x.category) }, ...['requested', 'unbilled', 'billed', 'cleared', 'completed', 'pending', 'value'].map((k) => ({ label: k, key: k }))], r.rows);
    refreshIcons(view);
  };
  view.querySelector('[data-from]').onchange = (e) => { from = e.target.value; draw(); };
  view.querySelector('[data-to]').onchange = (e) => { to = e.target.value; draw(); };
  draw();
}
