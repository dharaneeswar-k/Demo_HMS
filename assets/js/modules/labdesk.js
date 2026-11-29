// Lab print & desk pages — barcode labels and request sheet, the combined SID report, the report desk (history and
// search), the waiting-room token display and the ward order form. The working screens live in ./lab/
// (workbench = the five steps, sid = one patient's visit, collect = the collection dialog).
import { store } from '../data-service.js';
import { currentUser, can } from '../auth.js';
import { userName } from '../calculations.js';
import { svc, labParams, flagFor, refText, isCritical, markPrinted, hbillBalance, CALL_OUTCOME } from '../hospital.js';
import { canSeeConfidential, signatoryText } from '../labrules.js';
import { audit } from '../services.js';
import { SOURCE, PRIORITY, VSTATUS, containers, visit, visitOrders, visitAccess, visitStatus, reportReadyAt, isUncollected, tubesFor, priorityRank, findBySid, tubeOf,
  callToken, collectTube, receiveTube, rejectTube, deliverReport, handOver, createIpOrder, criticalInVisit, visitConfidential } from '../labflow.js';
import { CHANNEL_LABEL, STATUS_LABEL } from '../messaging.js';
import { openAdmissions, currentBedId, orderLabTests } from '../ip.js';
import { bed as bedOf, ward as wardOf, doctorName } from '../clinical.js';
import { businessDate } from '../pharmacy-calc.js';
import { patientAge } from '../patients.js';
import { attachmentURL } from '../attachment-store.js';
import { badge, dataTable, openModal, confirmDialog, tabs, combo, exportTable } from '../components.js';
import { toast } from '../notifications.js';
import { barcodeSVG } from '../barcode.js';
import { letterhead, docMeta, signBlock } from '../docs.js';
import { setMeta } from '../app.js';
import { esc, fmtNum, fmtDate, fmtDateTime, relTime, refreshIcons, ymd } from '../utils.js';
import { icon, emptyState } from './lab/bi.js';
import { containerSVG, tubeInfo } from './lab/ui.js';
import { pillHTML } from '../store-svg.js';

const pat = (id) => store.get('patients', id);
const srcTag = (v) => `<span class="tag tag-${SOURCE[v.source].tone}">${icon(SOURCE[v.source].icon, 'ic-inline')} ${SOURCE[v.source].short}</span>`;
const prTag = (v) => (v.priority === 'ROUTINE' ? '' : `<span class="tag tag-${PRIORITY[v.priority].tone} strong">${PRIORITY[v.priority].label}</span>`);
const vBadge = (v) => {
  const [l, t] = VSTATUS[visitStatus(v)];
  const tone = t === 'success' ? 'ok' : t === 'warning' ? 'warn' : t === 'danger' ? 'danger' : t === 'info' ? 'info' : 'neutral';
  return pillHTML(l, tone);
};
const tubeChip = (t) => `<span class="tube-chip">${containerSVG(t.container, 'xs')}${esc(tubeInfo(t.container).name)}</span>`;
const mins = (a, b = new Date().toISOString()) => Math.round((new Date(b) - new Date(a)) / 60000);
const ageTxt = (m) => (m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} m` : `${Math.floor(m / 1440)} d`);
const byQueue = (a, b) => priorityRank(a) - priorityRank(b) || (a.token || 0) - (b.token || 0) || a.createdAt.localeCompare(b.createdAt);

// =====================================================================================================
export function renderLabels(view, params) {
  const v = visit(params.id); if (!v) { view.innerHTML = emptyState('tag', 'Not found'); return; }
  const p = pat(v.patientId);
  const activeTubes = tubesFor(v).filter((t) => t.orders.some((o) => o.status !== 'CANCELLED'));
  setMeta({ title: `Labels — SID ${v.sid}`, crumbs: [{ label: 'Laboratory', href: '#/lab' }, { label: `SID ${v.sid}`, href: `#/lab/visit/${v.id}` }, 'Labels & Sheet'] });

  let tab = 'all'; // 'all' | 'labels' | 'sheet'
  view.innerHTML = `
    <div class="lbl-bar no-print">
      <a class="btn btn-ghost btn-sm" href="#/lab/visit/${v.id}">${icon('arrow-left')}Back to SID ${esc(v.sid)}</a>
      <div class="seg" data-lbl-seg role="group" aria-label="View mode">
        <button type="button" class="seg-btn active" data-v="all">All</button>
        <button type="button" class="seg-btn" data-v="labels">Tube labels (${activeTubes.length})</button>
        <button type="button" class="seg-btn" data-v="sheet">Request sheet</button>
      </div>
      <div class="lbl-bar-acts">
        <button type="button" class="btn btn-primary" data-print-labels>${icon('printer')}Print tube labels (${activeTubes.length})</button>
        <button type="button" class="btn btn-secondary" data-print-sheet>${icon('file-text')}Print request sheet</button>
      </div>
    </div>

    <section class="lbl-section" data-sec="labels">
      <div class="lbl-sec-head no-print">
        <div><strong>Tube barcode labels</strong><span class="muted small">50 × 25 mm stickers · prints separately for barcode label printer</span></div>
        <button type="button" class="btn btn-secondary btn-sm" data-print-labels>${icon('printer')}Print labels only</button>
      </div>
      <div class="card lbl-card">
        <div class="label-sheet">${activeTubes.map((t) => `<div class="tube-label">
          <div class="tl-top"><strong>${esc(p.name.slice(0, 22))}</strong><span>${patientAge(p) ?? '—'}${esc(p.gender)}</span></div>
          ${barcodeSVG(t.code, { height: 28 })}
          <div class="tl-code mono">${t.code}</div>
          <div class="tl-bot"><span>${esc(t.orders.map((o) => svc(o.serviceId).code).join(' · '))}</span><span class="tl-c" style="--tc:${containers()[t.container].color}">${esc(t.container)}</span></div>
          <div class="tl-bot"><span>${esc(p.uhid)}</span><span>${fmtDate(v.createdAt)}${v.priority !== 'ROUTINE' ? ' · ' + v.priority : ''}</span></div>
        </div>`).join('')}</div>
      </div>
    </section>

    <section class="lbl-section" data-sec="sheet">
      <div class="lbl-sec-head no-print">
        <div><strong>Lab request sheet</strong><span class="muted small">A4 portrait · prints separately for ward &amp; bench filing</span></div>
        <button type="button" class="btn btn-secondary btn-sm" data-print-sheet>${icon('printer')}Print sheet only</button>
      </div>
      <article class="doc">${letterhead('LAB REQUEST SHEET', { sub: SOURCE[v.source].label, code: v.sid })}
        ${docMeta([['Patient', esc(p.name)], ['Patient ID', `<span class="mono">${esc(p.uhid)}</span>`], ['Age / Sex', `${patientAge(p) ?? '—'} Y / ${esc(p.gender)}`], ['Mobile', esc(p.phone)], ['Doctor', esc(v.doctor || 'Self')], ['Priority', PRIORITY[v.priority].label], ['Requested', fmtDateTime(v.createdAt)], [v.ipNo ? 'Ward / bed' : 'Token', v.ipNo ? `${esc(v.ward)} ${esc(v.bed)}` : String(v.token || '—')]])}
        <table class="rc-table"><thead><tr><th>Tube</th><th>Container</th><th>Tests</th><th>Collected by / time</th></tr></thead><tbody>${tubesFor(v).map((t) => `<tr><td class="mono">${t.code}</td><td>${esc(containers()[t.container].label)}</td><td>${t.orders.map((o) => esc(o.name)).join('<br>')}</td><td>${t.collectedAt ? esc(userName(t.collectedBy)) + ' · ' + fmtDateTime(t.collectedAt) : ''}</td></tr>`).join('')}</tbody></table>
        ${v.clinicalNotes ? `<p class="mt-2"><strong>Clinical notes:</strong> ${esc(v.clinicalNotes)}</p>` : ''}${signBlock([['Collected by', ''], ['Received in lab', '']])}</article>
    </section>`;

  const syncView = () => {
    view.querySelectorAll('[data-lbl-seg] .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.v === tab));
    view.querySelector('[data-sec="labels"]').classList.toggle('hidden', tab === 'sheet');
    view.querySelector('[data-sec="sheet"]').classList.toggle('hidden', tab === 'labels');
    if (tab === 'labels' || tab === 'sheet') document.body.dataset.printTarget = tab;
    else delete document.body.dataset.printTarget;
  };

  view.querySelectorAll('[data-lbl-seg] .seg-btn').forEach((b) => {
    b.onclick = () => { tab = b.dataset.v; syncView(); };
  });

  const clearTarget = () => {
    if (tab === 'labels' || tab === 'sheet') document.body.dataset.printTarget = tab;
    else delete document.body.dataset.printTarget;
  };
  window.addEventListener('afterprint', clearTarget);

  const printOnly = (target) => {
    document.body.dataset.printTarget = target;
    window.print();
  };
  view.querySelectorAll('[data-print-labels]').forEach((b) => { b.onclick = () => printOnly('labels'); });
  view.querySelectorAll('[data-print-sheet]').forEach((b) => { b.onclick = () => printOnly('sheet'); });
  refreshIcons(view);
  return () => {
    window.removeEventListener('afterprint', clearTarget);
    delete document.body.dataset.printTarget;
  };
}

export function renderVisitReport(view, params, query = {}) {
  const user = currentUser(); const v = visit(params.id); if (!v) { view.innerHTML = emptyState('file-x', 'Not found'); return; }
  const p = pat(v.patientId); const conf = visitConfidential(v);
  if (conf && !canSeeConfidential(user)) { view.innerHTML = emptyState('lock-fill', 'Confidential report', 'This report has a confidential test. Only lab staff can open it — the patient collects it in person at the lab.'); auditView(user, v, 'REFUSED'); return; }
  // ?asof=<time>: the report exactly as it was before an amendment (shown with a "superseded" mark, F3)
  const asof = query.asof || null;
  const asWas = (o) => { if (!asof) return { results: o.lab.results, signedBy: o.lab.amendedBy || o.lab.verifiedBy, signedAt: o.lab.amendedAt || o.lab.verifiedAt, amended: o.lab.amendments || [] };
    const later = (o.lab.amendments || []).filter((a) => a.at >= asof); const before = (o.lab.amendments || []).filter((a) => a.at < asof);
    return later.length ? { results: later[0].prev.results, signedBy: later[0].prev.signedBy, signedAt: later[0].prev.signedAt, amended: before } : { results: o.lab.results, signedBy: o.lab.amendedBy || o.lab.verifiedBy, signedAt: o.lab.amendedAt || o.lab.verifiedAt, amended: o.lab.amendments || [] }; };
  const os = visitOrders(v).filter((o) => o.status === 'COMPLETED'); const pending = visitOrders(v).filter((o) => !['COMPLETED', 'CANCELLED'].includes(o.status));
  if (!os.length) { view.innerHTML = emptyState('hourglass', 'No verified results yet', 'The report is available after verification.'); return; }
  setMeta({ title: `Report — SID ${v.sid}`, crumbs: [{ label: 'Laboratory', href: '#/lab' }, { label: 'SID ' + v.sid, href: `#/lab/visit/${v.id}` }, 'Report'] });
  const ver = os.map((o) => ({ o, ...asWas(o) }));
  const amendedNow = ver.some((x) => x.amended.length);
  const depts = [...new Set(os.map((o) => svc(o.serviceId).lab.department))];
  const first = (k) => os.map((o) => o.lab[k]).filter(Boolean).sort()[0]; const last = (k) => os.map((o) => o.lab[k]).filter(Boolean).sort().at(-1);
  const copies = Math.max(0, ...os.map((o) => o.lab.printCount || 0));
  const lab = store.hs().lab || {};
  const title = `${pending.length ? 'LABORATORY REPORT (PARTIAL)' : 'LABORATORY REPORT'}${amendedNow && !asof ? ' — AMENDED' : ''}`;
  // signatures: who tested, who signed (qualification + registration number + signature image) — F1
  const techs = [...new Set(os.map((o) => o.lab.enteredBy).filter(Boolean))].map((id) => store.get('users', id)).filter(Boolean);
  const signers = [...new Set(ver.map((x) => x.signedBy).filter(Boolean))].map((id) => store.get('users', id)).filter(Boolean);
  const sigs = `<div class="doc-signs lab-signs">${techs.map((u) => `<div><div class="sig-img"></div><div class="sig-line"></div><strong>${esc(u.name)}</strong><span>Tested by${u.qualification ? ' · ' + esc(u.qualification) : ''}</span></div>`).join('')}
    ${signers.map((u) => `<div>${u.signature ? `<img class="sig-img" src="${esc(u.signature)}" alt="">` : '<div class="sig-img"></div>'}<div class="sig-line"></div><strong>${esc(u.name)}</strong><span>${esc(signatoryText(u) || u.designation || '')}</span><span>Verified &amp; signed${u.signatory ? '' : ' (not an authorised signatory)'}</span></div>`).join('')}</div>`;
  const amendNote = (x) => x.amended.map((a) => `<p class="rep-amend"><b>Amended ${fmtDateTime(a.at)}</b> by ${esc(userName(a.by))}. Reason: ${esc(a.reason)}. Changed: ${a.changes.map((c) => `${esc(c.param)} ${esc(c.from || '—')} → ${esc(c.to)}`).join(', ')}. This report replaces the one released on ${fmtDateTime(a.prev.signedAt)}.</p>`).join('');
  const calls = (o) => (o.lab.criticalCalls || []).filter((c) => c.outcome === 'INFORMED' && c.readBack).map((c) => `<p class="rep-call">Critical value informed to ${esc(c.toName)} at ${fmtDateTime(c.at)} by ${esc(userName(c.by))} (read back).</p>`).join('');
  view.innerHTML = `<div class="row mb-2 no-print" style="justify-content:center">${asof ? `<a class="btn btn-primary" href="#/lab/visit/${v.id}/report">${icon('file-earmark-text')}Open the current report</a>` : `<button class="btn btn-primary" data-print>${icon('printer')}Print / Save PDF</button>`}<a class="btn btn-ghost" href="#/lab/visit/${v.id}">${icon('arrow-left')}SID ${v.sid}</a></div>
    <article class="doc lab-report ${asof ? 'rep-superseded' : ''}">${letterhead(title, { sub: depts.join(' · '), code: v.sid })}
      ${lab.establishmentRegNo ? `<p class="rep-reg">Clinical Establishment Reg. No. ${esc(lab.establishmentRegNo)}</p>` : ''}
      ${asof ? `<p class="rep-stamp">SUPERSEDED — this version was replaced by an amended report. Not valid for clinical use.</p>` : copies ? `<p class="rep-copy" data-copy>Duplicate copy — printed ${copies} time${copies > 1 ? 's' : ''} before</p>` : ''}
      ${docMeta([['Patient', esc(p.name)], ['Patient ID', `<span class="mono">${esc(p.uhid)}</span>`], ['Age / Sex', `${patientAge(p) ?? '—'} Y / ${esc(p.gender)}${v.pregnant ? ' · Pregnant' : ''}`], ['Referred by', esc(v.doctor || 'Self')],
        ['SID', `<span class="mono">${v.sid}</span>`], ['Collected', fmtDateTime(first('collectedAt'))], ['Received', fmtDateTime(first('receivedAt'))], ['Reported', fmtDateTime(last('verifiedAt'))], [v.ipNo ? 'IP no / bed' : 'Patient type', v.ipNo ? `${esc(v.ipNo)} · ${esc(v.bed)}` : SOURCE[v.source].short]])}
      ${ver.map((x) => { const o = x.o; const changed = new Set(x.amended.flatMap((a) => a.changes.map((c) => c.param)));
        return `<h3 class="doc-h">${esc(o.name)} <small class="muted">· ${esc(o.lab.sampleType)}${svc(o.serviceId)?.lab?.method ? ' · Method: ' + esc(svc(o.serviceId).lab.method) : ''} · ${o.lab.reportNo}${x.amended.length ? ' · AMENDED' : ''}</small></h3>
        <table class="rc-table lab-rep"><thead><tr><th>Investigation</th><th>Result</th><th>Unit</th><th>Biological reference interval</th></tr></thead><tbody>
        ${labParams(o).map((q) => { const val = x.results.find((r) => r.param === q.name)?.value; const f = flagFor(q, val); return `<tr class="${f ? 'abn' : ''}"><td>${esc(q.name)}</td><td><strong>${esc(val ?? '—')}</strong> ${f ? `<span class="rep-flag">${f === 'A' ? '*' : f}${f.length === 2 ? ' (critical)' : ''}</span>` : ''}${changed.has(q.name) ? ' <span class="rep-flag">amended</span>' : ''}</td><td>${esc(q.unit)}</td><td>${esc(refText(q))}${q.rangeLabel && q.rangeLabel !== 'Default range' ? ` <small class="rep-band">(${esc(q.rangeLabel)})</small>` : ''}</td></tr>`; }).join('')}</tbody></table>
        ${svc(o.serviceId)?.lab?.note ? `<p class="rc-small" style="text-align:left">Note: ${esc(svc(o.serviceId).lab.note)}</p>` : ''}${asof ? '' : calls(o) + amendNote(x)}`; }).join('')}
      ${pending.length ? `<p class="rep-pending">Pending: ${pending.map((o) => esc(o.name)).join(', ')} — will follow in a separate report.</p>` : ''}
      <p class="rc-small mt-2" style="text-align:left">H = above range · L = below range · HH / LL = critical · * = abnormal finding. Results relate only to the sample received. Please correlate clinically.${conf ? ' Confidential — handed to the patient in person.' : ''}</p>
      ${sigs}
      <p class="rc-thanks">— End of report —</p></article>`;
  auditView(user, v, asof ? 'OLD_VERSION' : 'VIEW');
  view.querySelector('[data-print]')?.addEventListener('click', () => { os.forEach((o) => markPrinted(o.id)); audit(user, 'LAB_REPORT_PRINTED', 'LABVISIT', v.id, `${v.sid} — ${copies ? `copy ${copies + 1} (duplicate)` : 'original'}`); window.print(); });
  refreshIcons(view);
}
/** Every report view is in the audit log (confidential: always; others: once per user per 10 minutes). */
function auditView(user, v, kind) {
  const conf = visitConfidential(v); const since = new Date(Date.now() - 600000).toISOString();
  if (!conf && kind === 'VIEW' && store.all('audit').some((a) => a.action === 'LAB_REPORT_VIEWED' && a.entityId === v.id && a.userId === user.id && a.at >= since)) return;
  audit(user, kind === 'REFUSED' ? 'LAB_REPORT_VIEW_REFUSED' : 'LAB_REPORT_VIEWED', 'LABVISIT', v.id, `${v.sid}${kind === 'OLD_VERSION' ? ' — superseded version' : ''}${conf ? ' — confidential' : ''}`); store.commit();
}
/** Older links to a single-test report open the combined SID report. */
export function renderOrderReport(view, params) { const o = store.get('orders', params.id); const v = o?.labVisitId; if (v) { location.replace(`#/lab/visit/${v}/report`); return; } view.innerHTML = emptyState('file-x', 'Report not found'); }

// =====================================================================================================
export function renderReportDesk(view, params, query) {
  let tab = query.tab || 'ready';
  view.innerHTML = `<div class="page-head inv-top-bar"><div><p class="muted" style="margin:0">Search, deliver, reprint and track lab reports across collection, verification and counter handover.</p></div>
    <div class="page-actions"><button type="button" class="btn btn-secondary" data-csv>${icon('download')}Export CSV</button></div></div>
    <section class="inv-workbench card"><div class="inv-seg-header" style="padding:10px 16px"><div data-tabs style="flex:1"></div><div class="toolbar inv-toolbar" style="border:0;padding:0"><div class="search" style="min-width:260px">${icon('search')}<input class="input" data-q placeholder="SID, patient, mobile, Patient ID"></div></div></div><div data-t></div></section>`;
  const cols = [
    { key: 'sid', label: 'SID', render: (v) => `<span class="mono strong">${v.sid}</span><div class="cell-sub">${fmtDateTime(v.createdAt)}</div>` },
    { key: 'patient', label: 'Patient', value: (v) => pat(v.patientId).name, render: (v) => `${esc(pat(v.patientId).name)}<div class="cell-sub">${esc(pat(v.patientId).phone)}</div>` },
    { key: 'tests', label: 'Tests', sortable: false, render: (v) => `<span class="small">${esc(visitOrders(v).map((o) => svc(o.serviceId).code).join(', '))}</span>${criticalInVisit(v) ? ' <span class="tag tag-danger">Critical</span>' : ''}`, csv: (v) => visitOrders(v).map((o) => o.name).join('; ') },
    { key: 'source', label: 'Came as', render: (v) => srcTag(v), csv: (v) => SOURCE[v.source].short }, { key: 'doctor', label: 'Doctor' },
    { key: 'ready', label: 'Ready', value: (v) => reportReadyAt(v) || '', render: (v) => (reportReadyAt(v) ? fmtDateTime(reportReadyAt(v)) : '—') },
    { key: 'sent', label: 'Delivered', sortable: false, render: (v) => v.deliveries.map((d) => `<span class="tag tag-neutral">${CHANNEL_LABEL[d.channel].split(' ')[0]}${d.toDoctor ? ' (Dr)' : ''}</span>`).join(' ') || '—', csv: (v) => v.deliveries.map((d) => d.channel).join('; ') },
    { key: 'status', label: 'Status', value: (v) => visitStatus(v), render: (v) => `${vBadge(v)}${isUncollected(v) ? ' <span class="tag tag-danger">Not collected</span>' : ''}` }];
  const t = dataTable({ rows: [], pageSize: 15, sort: { key: 'ready', dir: 'desc' }, columns: cols, onRowClick: (v) => { location.hash = `#/lab/visit/${v.id}`; } });
  view.querySelector('[data-t]').appendChild(t.el);
  const draw = () => {
    const q = view.querySelector('[data-q]').value.trim().toLowerCase();
    const all = store.all('labVisits').filter((v) => reportReadyAt(v) || visitOrders(v).some((o) => o.status === 'COMPLETED')).filter((v) => { const p = pat(v.patientId); return !q || [v.sid, p.name, p.phone, p.uhid].join(' ').toLowerCase().includes(q); });
    const g = { ready: all.filter((v) => visitStatus(v) === 'READY'), partial: all.filter((v) => visitStatus(v) === 'PARTIAL'), sent: all.filter((v) => visitStatus(v) === 'SENT'), handed: all.filter((v) => visitStatus(v) === 'HANDED_OVER'), uncollected: all.filter(isUncollected), all };
    tabs(view.querySelector('[data-tabs]'), [{ id: 'ready', label: 'Ready to send', icon: icon('send'), count: g.ready.length }, { id: 'partial', label: 'Partial', icon: icon('hourglass'), count: g.partial.length || null }, { id: 'sent', label: 'Sent', icon: icon('message-circle'), count: g.sent.length },
      { id: 'handed', label: 'Handed over', icon: icon('hand'), count: g.handed.length }, { id: 'uncollected', label: 'Not collected', icon: icon('alert-triangle'), count: g.uncollected.length || null }, { id: 'all', label: 'All' }], tab, (x) => { tab = x; draw(); });
    t.setRows(g[tab]);
  };
  view.querySelector('[data-q]').addEventListener('input', draw);
  view.querySelector('[data-csv]').onclick = () => exportTable(`lab-reports-${ymd()}.csv`, cols, t.getRows());
  draw(); refreshIcons(view);
}

// =====================================================================================================
export function renderDisplay(view) {
  document.body.classList.add('token-mode');
  let lastNow = null; // token shown as "Now calling" last time, to flash when it changes
  const clock = () => new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  const draw = () => {
    const today = businessDate();
    // Only patients who were given a counter token today and still have to come to the collection room.
    // Never shown: ward (IP) orders — collected at the bedside — casualty, cancelled visits, unpaid bills, patients already collected.
    const vs = store.all('labVisits').filter((v) => v.tokenDay === today && v.token && v.collectionPoint === 'OPD' && v.source !== 'IP'
      && visitStatus(v) !== 'CANCELLED' && visitAccess(v).ok && tubesFor(v).some((t) => !t.collectedAt && t.orders.some((o) => o.status !== 'CANCELLED')));
    const called = vs.filter((v) => v.tokenStatus === 'CALLED').sort((a, b) => (b.callNo || 0) - (a.callNo || 0) || (b.calledAt || '').localeCompare(a.calledAt || ''));
    const waiting = vs.filter((v) => v.tokenStatus === 'WAITING').sort(byQueue);
    const now = called[0]; const MAX = 10; const more = waiting.length - MAX;
    const flash = now && now.token !== lastNow; lastNow = now?.token ?? null;
    view.innerHTML = `<div class="tb2">
      <header class="tb2-head"><div class="tb2-brand"><b>${esc(store.settings().hospitalName)}</b><span>Laboratory · Sample collection</span></div>
        <div class="tb2-clock" data-clock>${clock()}</div>
        <button class="tb2-fs" data-fs title="Full screen (F)">⛶ Full screen</button></header>
      <main class="tb2-main">
        <section class="tb2-now ${now ? '' : 'idle'} ${flash ? 'flash' : ''}">
          <span class="tb2-label">Now calling</span>
          ${now ? `<strong class="tb2-token">${now.token}</strong><p>Please come to the <b>sample collection room</b></p>`
            : `<i class="bi bi-hourglass-split tb2-idle" aria-hidden="true"></i><p>${waiting.length ? 'Please wait — your token will be called here' : 'No one is waiting right now'}</p>`}
          ${called.length > 1 ? `<div class="tb2-also"><span>Also called</span>${called.slice(1, 4).map((v) => `<b>${v.token}</b>`).join('')}</div>` : ''}
        </section>
        <section class="tb2-next">
          <span class="tb2-label">Next in line <em>${waiting.length}</em></span>
          <div class="tb2-list">${waiting.slice(0, MAX).map((v) => `<b class="${v.priority !== 'ROUTINE' ? 'pri' : ''}">${v.token}${v.priority !== 'ROUTINE' ? '<small>Priority</small>' : ''}</b>`).join('') || '<p class="tb2-empty">No tokens waiting</p>'}
            ${more > 0 ? `<b class="more">+${more}<small>more</small></b>` : ''}</div>
        </section>
      </main>
      <footer class="tb2-foot">Keep your bill with the SID number ready · Reports can be received on WhatsApp</footer></div>`;
    view.querySelector('[data-fs]').onclick = toggleFs;
  };
  const toggleFs = () => { if (document.fullscreenElement) document.exitFullscreen?.(); else document.documentElement.requestFullscreen?.().catch(() => {}); };
  const onKey = (e) => { if (e.key === 'f' || e.key === 'F') toggleFs(); };
  const unsub = store.subscribe(draw);
  const tick = setInterval(() => { const c = view.querySelector('[data-clock]'); if (c) c.textContent = clock(); }, 5000);
  const timer = setInterval(draw, 30000); // the day can roll over and tokens age out even when nothing is saved
  document.addEventListener('keydown', onKey);
  draw();
  return () => { unsub(); clearInterval(timer); clearInterval(tick); document.removeEventListener('keydown', onKey); document.body.classList.remove('token-mode'); if (document.fullscreenElement) document.exitFullscreen?.(); };
}

// =====================================================================================================
export function renderWardOrder(view) {
  const user = currentUser();
  // admitted patients: the IP module's admissions first (tests go on their IP bill), then any MRD-only admission
  const ipAdm = openAdmissions().map((a) => { const b = bedOf(currentBedId(a)); const w = b && wardOf(b.wardId); return { id: 'A:' + a.id, patientId: a.patientId, ipNo: a.id, where: [w?.name, b?.code].filter(Boolean).join(' — '), doctor: doctorName(a.doctorId) }; });
  const admitted = [...ipAdm, ...store.all('medicalRecords').filter((r) => !r.dischargedAt && r.episodeType === 'IP' && !ipAdm.some((a) => a.patientId === r.patientId))
    .map((r) => ({ id: 'M:' + r.id, patientId: r.patientId, ipNo: r.ipNo, where: r.ward, doctor: r.doctor }))];
  let rid = ''; const sel = new Set();
  view.innerHTML = `<p class="page-intro">For admitted patients. No payment at the counter — the tests are charged to the patient's IP account and settled with the final IP bill. The lab sees the order in <strong>Ward rounds</strong> with the ward and bed.</p>
    <div class="grid grid-3-1"><section class="card"><div class="card-body"><div class="form-grid">
      <div class="field col-12"><label>Admitted patient <span class="req">*</span></label><div data-p></div><p class="field-hint">${admitted.length} patient(s) in the wards. Patients admitted in IP are listed with their bed; the tests are posted to their IP bill.</p></div>
      <div class="field col-6"><label>Ordering doctor</label><input class="input" data-doc list="wo-docs"><datalist id="wo-docs">${(store.ph().doctors || []).map((x) => `<option value="${esc(x)}">`).join('')}</datalist></div>
      <div class="field col-6"><label>Priority</label><div class="seg seg-full" data-pri>${Object.entries(PRIORITY).reverse().map(([k, x]) => `<button type="button" class="seg-btn ${k === 'ROUTINE' ? 'active' : ''}" data-v="${k}">${x.label}</button>`).join('')}</div></div>
      <div class="field col-12"><label>Tests</label><div class="svc-pick">${store.all('services').filter((s) => s.category === 'LAB' && s.active).map((s) => `<label class="check"><input type="checkbox" value="${s.id}"> ${esc(s.name)} <span class="muted small">${esc(containers()[s.lab.container].label.split(' — ')[0])}</span></label>`).join('')}</div></div>
      <div class="field col-12"><label>Clinical notes</label><input class="input" data-notes placeholder="e.g. Post-op day 1, fever spike"></div>
      <div class="field col-12"><label class="check wo-wa"><input type="checkbox" data-wa> ${icon('whatsapp')}Also send the report to the patient's WhatsApp <span class="muted small" data-wa-no>— choose a patient</span></label><p class="field-hint">The report always goes to the ward. Tick this to send a copy to the patient's (or attender's) mobile when it is verified.</p></div></div>
      <div class="row mt-2" style="justify-content:flex-end"><button class="btn btn-primary" data-save>${icon('send')}Send to lab</button></div></div></section>
      <section class="card"><header class="card-head"><h2>Today's ward orders</h2></header><div class="card-body" data-recent></div></section></div>`;
  let pri = 'ROUTINE';
  combo(view.querySelector('[data-p]'), { options: () => admitted.map((r) => ({ value: r.id, label: pat(r.patientId).name, sub: `${r.ipNo} · ${r.where}` })), placeholder: admitted.length ? 'Search admitted patient…' : 'No admitted patients', onChange: (v) => { rid = v; const r = admitted.find((x) => x.id === v); view.querySelector('[data-doc]').value = r.doctor || ''; const ph = pat(r.patientId).phone; const wa = view.querySelector('[data-wa]'); wa.disabled = !ph; wa.checked = !!ph; view.querySelector('[data-wa-no]').textContent = ph ? `— ${ph}` : '— no mobile number on the patient record'; } });
  view.querySelectorAll('[data-pri] [data-v]').forEach((b) => { b.onclick = () => { pri = b.dataset.v; view.querySelectorAll('[data-pri] [data-v]').forEach((x) => x.classList.toggle('active', x === b)); }; });
  const recent = () => { view.querySelector('[data-recent]').innerHTML = store.all('labVisits').filter((v) => v.source === 'IP').sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6).map((v) => `<a class="kv" href="#/lab/visit/${v.id}"><span>${esc(pat(v.patientId).name)}<small class="muted"> · ${esc(v.bed)}</small></span>${vBadge(v)}</a>`).join('') || '<p class="muted">None.</p>'; refreshIcons(view); };
  view.querySelector('[data-save]').onclick = () => {
    try { const form = { serviceIds: [...view.querySelectorAll('.svc-pick input:checked')].map((i) => i.value), doctor: view.querySelector('[data-doc]').value, priority: pri, notes: view.querySelector('[data-notes]').value, sendToPatient: view.querySelector('[data-wa]').checked };
      if (!rid) throw new Error('Choose an admitted patient.');
      const v = rid.startsWith('A:') ? orderLabTests(rid.slice(2), form, user).visit : createIpOrder({ recordId: rid.slice(2), ...form }, user);
      toast(`SID ${v.sid} sent to the lab — ${v.ward} ${v.bed}. Charged to ${v.ipNo}.`); location.hash = `#/lab/visit/${v.id}`; } catch (e) { toast(e.message, 'error'); }
  };
  recent();
}
