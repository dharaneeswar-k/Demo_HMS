// Vitals Queue — the nurse's list of fee-paid OP patients waiting for vitals, across all doctors.
// Reuses the existing "Record vitals" pop-up (openVitals → op.recordVitals). Vitals stay optional.
import { store } from '../data-service.js';
import { can } from '../auth.js';
import { businessDate } from '../pharmacy-calc.js';
import { doctorName, deptName, patient, cbadge } from '../clinical.js';
import { vitalsQueue } from '../op.js';
import { vitalsChips, ageSex } from './clinical-ui.js';
import { openVitals } from './op-visit.js';
import { typeTag } from './op-desk.js';
import { dataTable, emptyState } from '../components.js';
import { esc, icon, fmtNum, relTime, refreshIcons, debounce, personAv } from '../utils.js';
import { zoneSVG } from '../store-svg.js';

export function render(view, params, query) {
  const today = businessDate();
  let tab = query.tab === 'recorded' ? 'recorded' : 'pending';
  const draw = () => {
    const q = vitalsQueue(today);
    const rows = tab === 'pending' ? q.pending : q.recorded;
    const er = q.pending.filter((v) => v.priority === 'EMERGENCY').length;
    view.innerHTML = `
      <div class="page-head inv-top-bar"><div><p class="muted" style="margin:0">Fee-paid OP patients across all doctors. Emergencies first, then arrival order. Vitals are optional: the doctor can call a patient before they are recorded.</p></div>
        <div class="page-actions"><a class="btn btn-secondary" href="#/op">${icon('stethoscope')}OP Desk</a></div></div>
      <section class="inv-zones" aria-label="Vitals queue summary">
        <button type="button" class="inv-zone-card ${tab === 'pending' ? 'active' : ''}" data-t="pending"><div class="inv-zone-ic ${q.pending.length ? 'tone-warn' : 'tone-ok'}">${zoneSVG('opQueue')}</div><div class="inv-zone-body"><span class="inv-zone-lbl">Waiting for Vitals</span><strong class="inv-zone-val">${fmtNum(q.pending.length)}</strong><span class="inv-zone-sub">${er ? `${er} emergency` : 'Fee paid, in the queue'}</span></div></button>
        <button type="button" class="inv-zone-card ${tab === 'recorded' ? 'active' : ''}" data-t="recorded"><div class="inv-zone-ic tone-ok">${zoneSVG('services')}</div><div class="inv-zone-body"><span class="inv-zone-lbl">Vitals Recorded Today</span><strong class="inv-zone-val">${fmtNum(q.recorded.length)}</strong><span class="inv-zone-sub">Edit until the consultation ends</span></div></button>
        <div class="inv-zone-card static"><div class="inv-zone-ic tone-navy">${zoneSVG('cashNote')}</div><div class="inv-zone-body"><span class="inv-zone-lbl">Fee Pending</span><strong class="inv-zone-val">${fmtNum(q.unpaid.length)}</strong><span class="inv-zone-sub">Not in the queue yet</span></div></div>
      </section>
      <section class="inv-workbench card"><div class="inv-seg-header"><div class="inv-seg-tabs" role="tablist" data-chips>
          <button type="button" class="inv-seg-tab ${tab === 'pending' ? 'active' : ''}" data-t="pending">To record <span class="inv-cnt ${q.pending.length ? 'warn' : ''}">${q.pending.length}</span></button>
          <button type="button" class="inv-seg-tab ${tab === 'recorded' ? 'active' : ''}" data-t="recorded">Recorded <span class="inv-cnt">${q.recorded.length}</span></button></div>
          <p class="muted small" style="margin:0">${tab === 'pending' ? 'Click “Record vitals”. The patient leaves this list once saved.' : 'Newest first. Vitals can be edited until the consultation ends.'}</p></div>
        <div data-table></div></section>`;
    const cols = [
      { key: 'token', label: 'Token', render: (v) => `<strong class="mono">${esc(v.token)}</strong>`, value: (v) => v.at },
      { key: 'patient', label: 'Patient', value: (v) => patient(v.patientId)?.name, render: (v) => { const p = patient(v.patientId); return `<div class="who">${personAv(p.name)}<div><div class="cell-main">${esc(p.name)}</div><div class="cell-sub">${esc(ageSex(p))} · ${esc(p.uhid)}${v.chiefComplaint ? ' · ' + esc(v.chiefComplaint) : ''}</div></div></div>`; } },
      { key: 'doctor', label: 'Doctor', value: (v) => doctorName(v.doctorId), render: (v) => `<div class="cell-main">${esc(doctorName(v.doctorId))}</div><div class="cell-sub">${esc(deptName(v.departmentId))}</div>` },
      { key: 'type', label: 'Type', value: (v) => v.visitType, render: typeTag },
      tab === 'pending'
        ? { key: 'wait', label: 'Waiting', value: (v) => v.at, render: (v) => `<span class="muted">${esc(relTime(v.at))}</span>` }
        : { key: 'vit', label: 'Vitals', sortable: false, render: (v) => vitalsChips(v.vitals, { compact: true }) },
      { key: 'status', label: 'Status', value: (v) => v.status, render: (v) => cbadge(v.status) },
      { key: 'act', label: '', sortable: false, render: (v) => can('op.vitals') && ['WAITING', 'VITALS_DONE', 'IN_CONSULTATION'].includes(v.status)
        ? `<button class="btn ${tab === 'pending' ? 'btn-primary' : 'btn-secondary'} btn-sm" data-vitals="${v.id}">${icon('heart-pulse')}${v.vitals ? 'Edit vitals' : 'Record vitals'}</button>` : '' },
    ];
    const t = dataTable({ columns: cols, rows, pageSize: 15, onRowClick: (v) => { location.hash = '#/op/visits/' + v.id; },
      empty: tab === 'pending' ? emptyState('heart-pulse', 'No one is waiting for vitals', 'Patients appear here once their consultation fee is paid.') : emptyState('clipboard-list', 'No vitals recorded yet today') });
    view.querySelector('[data-table]').appendChild(t.el);
    refreshIcons(view);
  };
  view.onclick = (e) => {
    const b = e.target.closest('[data-vitals]'); if (b) { e.stopPropagation(); openVitals(b.dataset.vitals, draw); return; }
    const c = e.target.closest('[data-t]'); if (c) { tab = c.dataset.t; draw(); }
  };
  draw();
  const off = store.subscribe(debounce(draw, 300));
  const tick = setInterval(draw, 60000);
  return () => { off(); clearInterval(tick); view.onclick = null; };
}
