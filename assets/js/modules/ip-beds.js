// Bed Board — every ward and bed with live status; bed panel (admit here, transfer, cleaning, block, reserve).
import { store } from '../data-service.js';
import { currentUser, can } from '../auth.js';
import { patient, doctorName, bed as getBed, ward, bedCategories, categoryLabel, cbadge, label, tpaName } from '../clinical.js';
import { bedStatus, bedAdmission, bedSummary, ipSummary, ipPosition, daysAdmitted, availableBeds, transferBed, setBedState, currentBedId, pendingIndentsOf } from '../ip.js';
import { userName } from '../calculations.js';
import { patientStrip } from './clinical-ui.js';
import { openModal, confirmDialog } from '../components.js';
import { toast } from '../notifications.js';
import { esc, icon, fmtINR, fmtNum, relTime, refreshIcons, debounce } from '../utils.js';
import { navigate } from '../router.js';
import { zoneSVG } from '../store-svg.js';

const LEG = [['AVAILABLE', 'var(--success)'], ['OCCUPIED', 'var(--info)'], ['CLEANING', 'var(--warning)'], ['RESERVED', 'var(--purple)'], ['BLOCKED', '#8FA3B3']];

const BED_ACCENT = {
  AVAILABLE: ['#1E7B45', '#E8F5EC'],
  OCCUPIED: ['#1D5FB4', '#EAF2FC'],
  CLEANING: ['#A45A00', '#FFF5E0'],
  RESERVED: ['#5B3BB0', '#F0ECFA'],
  BLOCKED: ['#64748B', '#EEF2F6']
};

function bedSVG(status) {
  const [fg, bg] = BED_ACCENT[status] || BED_ACCENT.AVAILABLE;
  return `<svg class="bedc-svg" viewBox="0 0 28 20" fill="none" aria-hidden="true">
    <rect x="2" y="9" width="24" height="6" rx="2" fill="${bg}" stroke="${fg}" stroke-width="1.3"/>
    <path d="M3 4.5 V17.5 M25 8.5 V17.5" stroke="${fg}" stroke-width="1.5" stroke-linecap="round"/>
    <rect x="4.5" y="6.2" width="6.5" height="3.2" rx="1.2" fill="#FFFFFF" stroke="${fg}" stroke-width="1.1"/>
    ${status === 'OCCUPIED' ? `<path d="M11.5 9.2 H23.5 C24.6 9.2 25.5 10.1 25.5 11.2 V14.5 H11.5 Z" fill="${fg}" fill-opacity="0.22"/>` : ''}
  </svg>`;
}

export function bedCard(b, { selectable = false, selected = false } = {}) {
  const s = bedStatus(b); const adm = s === 'OCCUPIED' ? bedAdmission(b.id) : null;
  let body = '';
  if (adm) {
    const p = patient(adm.patientId); const pos = ipPosition(adm);
    body = `<span class="bedc-name">${esc(p.name)}</span><span class="bedc-sub">Day ${daysAdmitted(adm)} · ${esc(doctorName(adm.doctorId).replace('Dr. ', 'Dr '))}</span>
      <span class="bedc-flags">${adm.status !== 'ADMITTED' ? '<span class="tag tag-purple">Discharging</span>' : ''}${pos.low ? '<span class="tag tag-danger">Low deposit</span>' : ''}${adm.payer.type !== 'SELF' ? `<span class="tag tag-info">${adm.payer.type === 'INSURANCE' ? 'TPA' : 'Corp'}</span>` : ''}${pendingIndentsOf(adm.id).length ? '<span class="tag tag-warning">Indent</span>' : ''}${p.allergies ? '<span class="tag tag-danger">Allergy</span>' : ''}</span>`;
  } else {
    body = `<span class="bedc-name">${esc(label(s))}</span><span class="bedc-sub">${s === 'AVAILABLE' ? fmtINR(bedCategories()[b.category]?.rate, true) + ' / day' : esc(b.note || (b.updatedAt ? 'since ' + relTime(b.updatedAt) : ''))}</span>`;
  }
  return `<button type="button" class="bedc s-${s} ${selected ? 'sel' : ''}" data-bed="${b.id}" ${selectable && s !== 'AVAILABLE' && s !== 'RESERVED' ? 'disabled' : ''}><span class="bedc-code">${esc(b.code)}${bedSVG(s)}</span>${body}</button>`;
}

export function render(view, params, query) {
  const st = { ward: query.ward || '', status: '' };
  const draw = () => {
    const s = bedSummary(); const ip = ipSummary();
    const wards = store.all('wards').filter((w) => w.active);
    view.innerHTML = `
      <div class="page-head inv-top-bar"><div><p class="muted" style="margin:0">Live view of every ward and bed — bed &amp; nursing charges calculate automatically from each patient's stay.</p></div>
        <div class="page-actions">${can('ip.admit') ? `<a class="btn btn-primary" href="#/ip/admit">${icon('hospital')}Admit patient</a>` : ''}</div></div>
      <section class="inv-zones" aria-label="Bed board summary">
        <div class="inv-zone-card static"><div class="inv-zone-ic ${s.pct > 85 ? 'tone-danger' : 'tone-teal'}">${zoneSVG('beds')}</div><div class="inv-zone-body"><span class="inv-zone-lbl">Bed Occupancy</span><strong class="inv-zone-val">${s.pct}%</strong><span class="inv-zone-sub">${s.occupied} of ${s.total} occupied</span></div></div>
        <div class="inv-zone-card static"><div class="inv-zone-ic tone-ok">${zoneSVG('store')}</div><div class="inv-zone-body"><span class="inv-zone-lbl">Available Now</span><strong class="inv-zone-val">${fmtNum(s.available)}</strong><span class="inv-zone-sub">${s.cleaning} clean · ${s.reserved} rsv · ${s.blocked} blk</span></div></div>
        <a class="inv-zone-card" href="#/ip/admissions?tab=discharging"><div class="inv-zone-ic tone-purple">${zoneSVG('patients')}</div><div class="inv-zone-body"><span class="inv-zone-lbl">Admissions &amp; Discharges</span><strong class="inv-zone-val">${fmtNum(ip.admittedToday)} <small>in today</small></strong><span class="inv-zone-sub">${ip.discharging} discharging · ${ip.dischargedToday} out</span></div></a>
        <a class="inv-zone-card" href="#/ip/admissions?tab=low"><div class="inv-zone-ic ${ip.low ? 'tone-danger' : 'tone-ok'}">${zoneSVG('alerts')}</div><div class="inv-zone-body"><span class="inv-zone-lbl">Low Deposit Alert</span><strong class="inv-zone-val">${fmtNum(ip.low)}</strong><span class="inv-zone-sub">Bill ahead of advance deposit</span></div></a>
      </section>
      <div class="inv-workbench card mb-2" style="padding:10px 16px"><div class="row-between" style="flex-wrap:wrap;gap:10px"><div class="inv-form-strip" style="background:transparent;border:0;padding:0">${['', ...wards.map((w) => w.id)].map((id) => `<button type="button" class="inv-form-pill ${st.ward === id ? 'active' : ''}" data-w="${id}">${id ? esc(ward(id).name) : 'All wards'}</button>`).join('')}</div>
        <div class="bed-legend">${LEG.map(([k, c]) => `<span><i style="background:${c}"></i>${esc(label(k))}</span>`).join('')}</div></div></div>
      ${wards.filter((w) => !st.ward || w.id === st.ward).map((w) => {
        const beds = store.all('beds').filter((b) => b.wardId === w.id && b.active);
        const occ = beds.filter((b) => bedStatus(b) === 'OCCUPIED').length; const cat = bedCategories()[w.category];
        return `<section class="card ward-block"><header class="ward-head"><div><h2>${icon(w.category === 'ICU' ? 'heart-pulse' : 'building')}${esc(w.name)}</h2><p class="muted small">${esc(w.floor)} · ${esc(categoryLabel(w.category))} · ${fmtINR(cat.rate, true)}/day + nursing ${fmtINR(cat.nursing, true)}/day</p></div>
          <div class="row"><span class="small muted">${occ}/${beds.length} occupied</span><div class="progress"><span style="width:${beds.length ? occ / beds.length * 100 : 0}%"></span></div></div></header>
          <div class="beds">${beds.map((b) => bedCard(b)).join('')}</div></section>`;
      }).join('')}`;
    view.querySelectorAll('[data-w]').forEach((c) => { c.onclick = () => { st.ward = c.dataset.w; draw(); }; });
    refreshIcons(view);
  };
  view.onclick = (e) => { const b = e.target.closest('[data-bed]'); if (b) bedPanel(b.dataset.bed, draw); };
  draw();
  const off = store.subscribe(debounce(draw, 300));
  return () => { off(); view.onclick = null; };
}

export function bedPanel(bedId, after) {
  const u = currentUser(); const b = getBed(bedId); const s = bedStatus(b); const adm = s === 'OCCUPIED' ? bedAdmission(bedId) : null;
  const w = ward(b.wardId); const cat = bedCategories()[b.category];
  let body; const footer = [];
  if (adm) {
    const p = patient(adm.patientId); const pos = ipPosition(adm);
    body = `${patientStrip(p)}<div class="grid grid-2 mt-2"><div>${[['IP number', `<a href="#/ip/admissions/${adm.id}" class="mono">${esc(adm.id)}</a>`], ['Consultant', esc(doctorName(adm.doctorId))], ['Admitted', `${relTime(adm.admittedAt)} · day ${daysAdmitted(adm)}`], ['Diagnosis', esc(adm.provisionalDiagnosis)], ['Status', cbadge(adm.status)]].map(([k, v]) => `<div class="kv"><span>${k}</span><span>${v}</span></div>`).join('')}</div>
      <div>${[['Payer', adm.payer.type === 'INSURANCE' ? `${esc(tpaName(adm.payer.tpaId))}` : esc(label(adm.payer.type))], ['Running bill', fmtINR(pos.net)], ['Paid so far', fmtINR(pos.paid)], ['Patient balance', `<strong class="${pos.balance > 0 ? 'text-danger' : 'text-success'}">${fmtINR(pos.balance)}</strong>`], ['Attender', `${esc(adm.attender.name)} (${esc(adm.attender.relation)})`]].map(([k, v]) => `<div class="kv"><span>${k}</span><span>${v}</span></div>`).join('')}</div></div>
      ${pos.low ? `<div class="alert alert-danger mt-1">${icon('wallet')}<div>The bill is ${fmtINR(pos.balance)} ahead of the deposit. Ask the attender for an additional deposit.</div></div>` : ''}`;
    footer.push({ label: 'Open folio', cls: 'btn-primary', icon: 'folder-heart', onClick: (c) => { c(); navigate('#/ip/admissions/' + adm.id); } });
    if (can('ip.transfer') && adm.status === 'ADMITTED') footer.unshift({ label: 'Transfer bed', icon: 'arrow-right-left', onClick: (c) => { c(); openTransfer(adm.id, after); } });
  } else {
    body = `<div class="kv"><span>Ward</span><span>${esc(w.name)} · ${esc(w.floor)}</span></div><div class="kv"><span>Category</span><span>${esc(cat.label)} · ${fmtINR(cat.rate, true)}/day + nursing ${fmtINR(cat.nursing, true)}</span></div>
      <div class="kv"><span>Status</span><span>${cbadge(s)}</span></div>${b.note ? `<div class="kv"><span>Note</span><span>${esc(b.note)}</span></div>` : ''}<div class="kv"><span>Last change</span><span>${relTime(b.updatedAt)} · ${esc(userName(b.updatedBy))}</span></div>`;
    const set = (state, needNote, title) => async (c) => {
      let note = '';
      if (needNote) { const r = await confirmDialog({ title, message: `Bed ${esc(b.code)}`, confirmLabel: title, reason: true, reasonLabel: state === 'RESERVED' ? 'Reserved for' : 'Reason' }); if (!r) return; note = r.reason; }
      try { setBedState(b.id, state, note, u); toast(`Bed ${b.code}: ${label(state === 'READY' ? 'AVAILABLE' : state)}.`, 'success'); c(); after?.(); } catch (e) { toast(e.message, 'error'); }
    };
    if (can('bed.manage')) {
      if (s === 'CLEANING') footer.push({ label: 'Mark ready', cls: 'btn-primary', icon: 'sparkles', onClick: set('READY') });
      if (s === 'BLOCKED' || s === 'RESERVED') footer.push({ label: s === 'BLOCKED' ? 'Unblock' : 'Release reservation', icon: 'unlock', onClick: set('READY') });
      if (s === 'AVAILABLE') { footer.push({ label: 'Block', icon: 'wrench', onClick: set('BLOCKED', true, 'Block bed') }); footer.push({ label: 'Reserve', icon: 'bookmark', onClick: set('RESERVED', true, 'Reserve bed') }); }
    }
    if (can('ip.admit') && (s === 'AVAILABLE' || s === 'RESERVED')) footer.push({ label: 'Admit here', cls: 'btn-primary', icon: 'hospital', onClick: (c) => { c(); navigate(`#/ip/admit?bed=${b.id}`); } });
  }
  openModal({ title: `Bed ${b.code}`, subtitle: `${esc(w.name)} · ${esc(cat.label)}`, size: adm ? 'lg' : 'md', body, footer: footer.length ? [{ label: 'Close', onClick: (c) => c() }, ...footer] : [{ label: 'Close', onClick: (c) => c() }] });
}

export function openTransfer(admId, after) {
  const u = currentUser();
  const adm = store.get('ipAdmissions', admId); const from = getBed(currentBedId(adm));
  let cat = from.category; let pick = null;
  const m = openModal({ title: 'Transfer bed', subtitle: `${esc(patient(adm.patientId).name)} · now in ${esc(from.code)} (${esc(categoryLabel(from.category))})`, size: 'lg',
    body: `<div class="seg" data-cats></div><div class="bed-pick mt-2" data-beds></div><div class="field mt-2"><label>Reason <span class="req">*</span></label><input class="input" data-reason placeholder="e.g. Stepped down from ICU, patient request for private room"></div>
      <p class="muted small mt-1">From today the bill uses the new bed's rate (each day is charged at the bed the patient is in at the end of the day). The old bed goes to Cleaning.</p>`,
    footer: [{ label: 'Cancel', onClick: (c) => c() }, { label: 'Transfer', cls: 'btn-primary', icon: 'arrow-right-left', onClick: (c) => {
      if (!pick) return toast('Choose the new bed.', 'warning');
      try { transferBed(admId, pick, m.el.querySelector('[data-reason]').value, u); toast(`Moved to ${getBed(pick).code}.`, 'success'); c(); after?.(); } catch (e) { toast(e.message, 'error'); }
    } }] });
  const draw = () => {
    m.el.querySelector('[data-cats]').innerHTML = Object.entries(bedCategories()).map(([k, c]) => `<button type="button" class="seg-btn ${k === cat ? 'active' : ''}" data-c="${k}">${esc(c.label)} · ${fmtINR(c.rate, true)} (${availableBeds(k).length})</button>`).join('');
    const beds = store.all('beds').filter((b) => b.category === cat && b.active && ['AVAILABLE', 'RESERVED'].includes(bedStatus(b)));
    m.el.querySelector('[data-beds]').innerHTML = beds.length ? `<div class="beds">${beds.map((b) => bedCard(b, { selectable: true, selected: b.id === pick })).join('')}</div>` : '<p class="muted">No free bed in this category.</p>';
    m.el.querySelectorAll('[data-c]').forEach((x) => { x.onclick = () => { cat = x.dataset.c; pick = null; draw(); }; });
    m.el.querySelectorAll('[data-bed]').forEach((x) => { x.onclick = () => { pick = x.dataset.bed; draw(); }; });
    refreshIcons(m.el);
  };
  draw();
}
