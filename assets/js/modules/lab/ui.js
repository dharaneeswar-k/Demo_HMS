// Lab UI kit — small, reusable pieces every lab screen is built from, so the workbench, the SID page and the
// collection dialog all look and read the same: patient line, tube caps, test chips, wait time, the visit journey
// (stepper) and the single "next action" for a visit.
import { store } from '../../data-service.js';
import { SOURCE, PRIORITY, VSTATUS, containers, visitOrders, visitStatus, visitAccess, reportReadyAt } from '../../labflow.js';
import { svc, isCritical } from '../../hospital.js';
import { patientAge } from '../../patients.js';
import { esc, avatarTone } from '../../utils.js';
import { icon } from './bi.js';

export const pat = (id) => store.get('patients', id) || { name: 'Unknown patient', uhid: '—', gender: '', phone: '' };
export const liveOrders = (v) => visitOrders(v).filter((o) => o.status !== 'CANCELLED');
export const liveTubes = (v) => v.tubes.filter((t) => t.orderIds.some((id) => store.get('orders', id)?.status !== 'CANCELLED'));
export const initials = (name = '') => name.replace(/^(Dr|Mr|Mrs|Ms|Baby)\.?\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
export const ageSex = (p) => [p.gender === 'M' ? 'Male' : p.gender === 'F' ? 'Female' : p.gender, patientAge(p) != null ? `${patientAge(p)} y` : ''].filter(Boolean).join(' · ');

// ---------- time ----------
export const minsSince = (a, b = new Date().toISOString()) => Math.max(0, Math.round((new Date(b) - new Date(a)) / 60000));
export const dur = (m) => (m < 1 ? 'just now' : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} m` : ''}`.trim() : `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`);
export const clock = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '');
/** Waiting time with a colour: grey under 30 min, amber under 1 h, red after. */
export function waitTag(iso, { label = '' } = {}) {
  const m = minsSince(iso); const tone = m >= 60 ? 'late' : m >= 30 ? 'slow' : '';
  return `<span class="lx-wait ${tone}">${icon('clock-3')}${label ? `${esc(label)} ` : ''}${dur(m)}</span>`;
}

// ---------- pills ----------
export const srcPill = (v) => { const s = SOURCE[v.source]; return `<span class="lx-pill lx-${s.tone}">${icon(s.icon)}${esc(s.short)}</span>`; };
export const priPill = (v) => (v.priority === 'ROUTINE' ? '' : `<span class="lx-pill lx-pri-${v.priority.toLowerCase()}">${v.priority === 'STAT' ? icon('zap') : icon('alarm-clock')}${PRIORITY[v.priority].label}</span>`);
export const statusPill = (v) => { const [l, t] = VSTATUS[visitStatus(v)]; return `<span class="lx-status lx-st-${t}"><i></i>${l}</span>`; };
export const critPill = () => `<span class="lx-pill lx-crit">${icon('siren')}Critical value</span>`;

// ---------- tubes & tests ----------
export const tubeInfo = (key) => { const c = containers()[key] || { label: key, color: '#8FA3B3' }; const [name, sub] = c.label.split(' — '); return { name, sub: sub || '', color: c.color }; };

let _svgSeq = 0;
/** Studio-vector vacutainer blood tube or wide-mouth specimen cup SVG, tinted to container colour. */
export function containerSVG(key, size = '') {
  const info = tubeInfo(key);
  const c = info.color || '#8FA3B3';
  const uid = `nhc_${++_svgSeq}`;
  const isCup = /urine|stool|sputum|cup/i.test(String(key || '') + ' ' + info.name);

  if (isCup) {
    return `<svg class="lx-tube-svg is-cup ${size}" viewBox="0 0 40 48" fill="none" role="img" aria-label="${esc(info.name)}">
      <defs>
        <linearGradient id="${uid}_cap" x1="4" y1="0" x2="36" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="${c}" stop-opacity="0.92"/>
          <stop offset="28%" stop-color="#FFFFFF" stop-opacity="0.35"/>
          <stop offset="65%" stop-color="${c}"/>
          <stop offset="100%" stop-color="#000000" stop-opacity="0.22"/>
        </linearGradient>
        <linearGradient id="${uid}_liq" x1="0" y1="24" x2="0" y2="45" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="${c}" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="${c}" stop-opacity="0.68"/>
        </linearGradient>
        <linearGradient id="${uid}_glass" x1="8" y1="13" x2="32" y2="13" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.9"/>
          <stop offset="50%" stop-color="#F2F7FA" stop-opacity="0.65"/>
          <stop offset="100%" stop-color="#DCE7EF" stop-opacity="0.8"/>
        </linearGradient>
      </defs>
      <path d="M8 13 H32 L29.4 42.2 C29.1 44.4 27.3 46 25.1 46 H14.9 C12.7 46 10.9 44.4 10.6 42.2 Z" fill="url(#${uid}_glass)" stroke="#9FB3C3" stroke-width="1.35"/>
      <path d="M9.6 25.5 H30.4 L28.9 41.8 C28.7 43.5 27.2 44.8 25.5 44.8 H14.5 C12.8 44.8 11.3 43.5 11.1 41.8 Z" fill="url(#${uid}_liq)"/>
      <ellipse cx="20" cy="25.5" rx="10.4" ry="1.9" fill="${c}" fill-opacity="0.25" stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="0.7"/>
      <rect x="13.5" y="18.5" width="11.5" height="14" rx="2" fill="#FFFFFF" fill-opacity="0.72" stroke="#D2DEE7" stroke-width="0.6"/>
      <path d="M15.5 22 H23 M15.5 25 H21.5 M15.5 28 H22.5" stroke="#7A8E9E" stroke-width="0.9" stroke-linecap="round"/>
      <path d="M27.5 19 H29.8 M27.3 23.5 H29.5 M27 28 H29.2 M26.8 32.5 H29" stroke="#8CA1B2" stroke-width="0.85" stroke-linecap="round"/>
      <path d="M10.8 15.5 L12.6 41" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-opacity="0.85"/>
      <rect x="5" y="4" width="30" height="9" rx="2.8" fill="${c}"/>
      <rect x="5" y="4" width="30" height="9" rx="2.8" fill="url(#${uid}_cap)"/>
      <path d="M9 5.5 V11.5 M13 5.5 V11.5 M17 5.5 V11.5 M21 5.5 V11.5 M25 5.5 V11.5 M29 5.5 V11.5" stroke="#FFFFFF" stroke-opacity="0.24" stroke-width="1" stroke-linecap="round"/>
      <rect x="7" y="12.2" width="26" height="2" rx="1" fill="#8FA3B3" fill-opacity="0.45"/>
    </svg>`;
  }

  return `<svg class="lx-tube-svg ${size}" viewBox="0 0 32 52" fill="none" role="img" aria-label="${esc(info.name)}">
    <defs>
      <linearGradient id="${uid}_cap" x1="6" y1="0" x2="26" y2="0" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.24"/>
        <stop offset="30%" stop-color="#FFFFFF" stop-opacity="0.06"/>
        <stop offset="72%" stop-color="#000000" stop-opacity="0.04"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0.24"/>
      </linearGradient>
      <linearGradient id="${uid}_liq" x1="0" y1="28" x2="0" y2="49" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${c}" stop-opacity="0.38"/>
        <stop offset="100%" stop-color="${c}" stop-opacity="0.78"/>
      </linearGradient>
      <linearGradient id="${uid}_glass" x1="9" y1="14" x2="23" y2="14" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.92"/>
        <stop offset="55%" stop-color="#F1F7FA" stop-opacity="0.65"/>
        <stop offset="100%" stop-color="#DAE6EF" stop-opacity="0.82"/>
      </linearGradient>
    </defs>
    <path d="M9.5 14.5 H22.5 V42 C22.5 45.9 19.6 49 16 49 C12.4 49 9.5 45.9 9.5 42 Z" fill="url(#${uid}_glass)" stroke="#9FB3C3" stroke-width="1.35"/>
    <path d="M10.4 29 H21.6 V41.8 C21.6 45.1 19.1 47.8 16 47.8 C12.9 47.8 10.4 45.1 10.4 41.8 Z" fill="url(#${uid}_liq)"/>
    <ellipse cx="16" cy="29" rx="5.6" ry="1.4" fill="${c}" fill-opacity="0.32" stroke="#FFFFFF" stroke-opacity="0.6" stroke-width="0.7"/>
    <rect x="12" y="19.5" width="7.2" height="14" rx="1.6" fill="#FFFFFF" fill-opacity="0.72" stroke="#D2DEE7" stroke-width="0.55"/>
    <path d="M13.5 22.5 H17.8 M13.5 25 H17 M13.5 27.5 H17.6" stroke="#7A8E9E" stroke-width="0.85" stroke-linecap="round"/>
    <path d="M20.2 21 H21.8 M20.2 25 H21.8 M20.2 29 H21.8 M20.2 33 H21.8" stroke="#8CA1B2" stroke-width="0.8" stroke-linecap="round"/>
    <path d="M11.6 16.5 V41.5" stroke="#FFFFFF" stroke-width="1.5" stroke-linecap="round" stroke-opacity="0.88"/>
    <rect x="8.2" y="12.6" width="15.6" height="2.6" rx="1.1" fill="#445565" fill-opacity="0.55"/>
    <path d="M6.5 5.2 C6.5 3.6 7.8 2.5 9.5 2.5 H22.5 C24.2 2.5 25.5 3.6 25.5 5.2 V11.8 C25.5 12.7 24.8 13.4 23.9 13.4 H8.1 C7.2 13.4 6.5 12.7 6.5 11.8 Z" fill="${c}"/>
    <path d="M6.5 5.2 C6.5 3.6 7.8 2.5 9.5 2.5 H22.5 C24.2 2.5 25.5 3.6 25.5 5.2 V11.8 C25.5 12.7 24.8 13.4 23.9 13.4 H8.1 C7.2 13.4 6.5 12.7 6.5 11.8 Z" fill="url(#${uid}_cap)"/>
    <path d="M10.5 4.2 V11.5 M14 4.2 V11.5 M18 4.2 V11.5 M21.5 4.2 V11.5" stroke="#FFFFFF" stroke-opacity="0.24" stroke-width="0.95" stroke-linecap="round"/>
    <ellipse cx="16" cy="3.9" rx="6.5" ry="0.8" fill="#FFFFFF" fill-opacity="0.28"/>
  </svg>`;
}

/** Specimen container graphic (vacutainer tube or urine cup) in sm / md / lg sizes. */
export const cap = (key, size = '') => `<span class="lx-tube ${size}" title="${esc(tubeInfo(key).name)}">${containerSVG(key, size)}</span>`;

/** Test codes as chips, each paired with its mini specimen container SVG. */
export function testChips(v, { max = 6 } = {}) {
  const os = liveOrders(v);
  const chips = os.slice(0, max).map((o) => {
    const s = svc(o.serviceId);
    const k = s?.lab?.container;
    return `<span class="lx-chip" title="${esc(o.name)} (${esc(tubeInfo(k).name)})">${containerSVG(k, 'xs')}${esc(s?.code || o.name)}</span>`;
  });
  if (os.length > max) chips.push(`<span class="lx-chip more">+${os.length - max}</span>`);
  return `<span class="lx-chips">${chips.join('')}</span>`;
}

// ---------- the patient line used in every list ----------
export function whoBlock(v, { extra = '' } = {}) {
  const p = pat(v.patientId);
  return `<div class="lx-who"><div class="lx-name"><a href="#/lab/visit/${v.id}">${esc(p.name)}</a>${priPill(v)}${liveOrders(v).some(isCritical) ? critPill() : ''}</div>
    <div class="lx-meta">${esc(ageSex(p))}<span>·</span><span class="mono">${esc(p.uhid)}</span><span>·</span>SID <span class="mono">${v.sid}</span></div>${extra}</div>`;
}
/** Left marker of a row: OPD token, ward bed or casualty. */
export function marker(v) {
  if (v.collectionPoint === 'WARD') return `<div class="lx-mark ward">${icon('bed-double')}<strong>${esc(v.bed || '—')}</strong><small>${esc(v.ward || 'Ward')}</small></div>`;
  if (v.collectionPoint === 'CASUALTY') return `<div class="lx-mark cas">${icon('siren')}<small>Casualty</small></div>`;
  return `<div class="lx-mark tok ${v.tokenStatus === 'CALLED' ? 'called' : ''}"><small>Token</small><strong>${v.token ?? '—'}</strong></div>`;
}

// ---------- the journey of one visit ----------
const fst = (xs) => xs.filter(Boolean).sort()[0]; const lst = (xs) => xs.filter(Boolean).sort().at(-1);
/** Six steps every sample goes through; each is done, current or still to come. */
export function journey(v) {
  const os = liveOrders(v); const ts = liveTubes(v); const a = visitAccess(v); const ready = reportReadyAt(v);
  const all = (f) => os.length > 0 && os.every(f);
  const delivered = v.handover || v.deliveries.find((d) => !d.toDoctor);
  const steps = [
    { key: 'paid', label: v.billingRoute === 'IP_ACCOUNT' ? 'Ordered' : 'Paid', sub: a.ok ? a.label : 'Waiting at counter', done: a.ok, at: v.createdAt, icon: icon('receipt') },
    { key: 'collect', label: 'Collected', sub: `${ts.filter((t) => t.collectedAt).length} of ${ts.length} tubes`, done: ts.length > 0 && ts.every((t) => t.collectedAt), at: lst(ts.map((t) => t.collectedAt)), icon: icon('test-tube') },
    { key: 'receive', label: 'In lab', sub: `${ts.filter((t) => t.receivedAt).length} of ${ts.length} received`, done: ts.length > 0 && ts.every((t) => t.receivedAt), at: lst(ts.map((t) => t.receivedAt)), icon: icon('scan-barcode') },
    { key: 'results', label: 'Results', sub: `${os.filter((o) => ['RESULTED', 'COMPLETED'].includes(o.status)).length} of ${os.length} tests`, done: all((o) => ['RESULTED', 'COMPLETED'].includes(o.status)), at: lst(os.map((o) => o.lab.enteredAt)), icon: icon('keyboard') },
    { key: 'verify', label: 'Verified', sub: `${os.filter((o) => o.status === 'COMPLETED').length} of ${os.length} tests`, done: !!ready, at: ready, icon: icon('badge-check') },
    { key: 'deliver', label: v.source === 'IP' ? 'Sent to ward' : 'Delivered', sub: delivered ? (v.handover ? 'Handed over' : delivered.channel === 'WARD' ? 'IP record' : delivered.channel === 'WHATSAPP' ? 'WhatsApp' : delivered.channel === 'EMAIL' ? 'Email' : delivered.channel === 'SMS' ? 'SMS' : delivered.channel) : 'Not yet', done: !!delivered, at: delivered?.at, icon: icon('send') }
  ];
  const cur = steps.findIndex((s) => !s.done);
  steps.forEach((s, i) => { s.current = i === cur; });
  return steps;
}
export function stepper(v) {
  return `<ol class="lx-steps">${journey(v).map((s, i) => `<li class="${s.done ? 'done' : ''} ${s.current ? 'current' : ''}"><span class="lx-step-dot">${s.done ? icon('check') : i + 1}</span><div><strong>${esc(s.label)}</strong><small>${esc(s.sub)}${s.done && s.at ? ` · ${clock(s.at)}` : ''}</small></div></li>`).join('')}</ol>`;
}

/** The one thing to do next for this visit. */
export function nextAction(v) {
  const os = liveOrders(v); const ts = liveTubes(v); const st = visitStatus(v);
  if (st === 'CANCELLED') return { key: 'none', title: 'This visit was cancelled', text: 'All tests on this SID were cancelled at the counter.', tone: 'muted', icon: icon('ban') };
  if (st === 'ON_HOLD') return { key: 'hold', title: 'Waiting for payment', text: `${visitAccess(v).label}. Do not collect the sample — send the patient to the main counter.`, tone: 'warning', icon: icon('lock') };
  if (ts.some((t) => !t.collectedAt)) { const n = ts.filter((t) => !t.collectedAt).length; const re = ts.find((t) => t.rejected && !t.collectedAt);
    return { key: 'collect', title: re ? 'Collect a fresh sample' : `Collect ${n} tube${n > 1 ? 's' : ''}`, text: re ? `The earlier sample was rejected: ${re.rejected.reason}.` : `Stick the labels on the tubes in front of the patient, then scan each tube.`, tone: re ? 'danger' : 'info', icon: icon('test-tube'), btn: 'Collect sample' }; }
  if (ts.some((t) => !t.receivedAt)) { const n = ts.filter((t) => !t.receivedAt).length; return { key: 'receive', title: `Receive ${n} tube${n > 1 ? 's' : ''} in the lab`, text: 'Scan the tube label when it reaches the lab bench, or press Receive.', tone: 'info', icon: icon('scan-barcode'), btn: 'Receive all' }; }
  const toEnter = os.filter((o) => o.status === 'SAMPLE_COLLECTED');
  if (toEnter.length) return { key: 'results', title: `Enter results for ${toEnter.length} test${toEnter.length > 1 ? 's' : ''}`, text: toEnter.map((o) => o.name).join(', '), tone: 'purple', icon: icon('keyboard'), btn: 'Enter results' };
  const toVerify = os.filter((o) => o.status === 'RESULTED');
  if (toVerify.length) return { key: 'verify', title: `Check and verify ${toVerify.length} test${toVerify.length > 1 ? 's' : ''}`, text: toVerify.some(isCritical) ? 'Contains a CRITICAL value — inform the doctor after verifying.' : 'Read each value against the range, then release the report.', tone: toVerify.some(isCritical) ? 'danger' : 'purple', icon: icon('badge-check'), btn: 'Verify & release' };
  if (st === 'READY') return { key: 'send', title: 'Report ready — send it to the patient', text: 'WhatsApp, SMS or email the patient, or hand over the printed copy.', tone: 'success', icon: icon('send'), btn: 'Send report' };
  return { key: 'done', title: v.source === 'IP' ? 'Report posted to the ward' : v.handover ? `Handed over to ${v.handover.name}` : 'Report sent', text: 'Nothing left to do for this SID. You can still print or resend the report.', tone: 'success', icon: icon('check-circle-2') };
}

// ---------- lab2 look: avatar, facts, side drawer ----------
/** Round initials badge; the colour is fixed per name so a patient always looks the same. */
export function avatar(name = '', size = '') {
  return `<span class="l2-av ${size} ${avatarTone(name)}">${esc(initials(name) || '?')}</span>`;
}
/** Where the patient is: token, ward bed or casualty — as a small tag. */
export function placeTag(v) {
  if (v.collectionPoint === 'WARD') return `<span class="l2-tag">${icon('bed-double')}${esc(v.bed || 'Ward')}</span>`;
  if (v.collectionPoint === 'CASUALTY') return `<span class="l2-tag danger">${icon('siren')}Casualty</span>`;
  return `<span class="l2-tag ${v.tokenStatus === 'CALLED' ? 'ok' : ''}">${icon('ticket')}Token ${v.token ?? '—'}</span>`;
}
/** Right-hand drawer with tabs. tabs: [{ id, label, html }]. */
export function openDrawer({ head, tabs, active }) {
  document.querySelector('.l2-drawer-wrap')?.remove();
  const w = document.createElement('div'); w.className = 'l2-drawer-wrap';
  let cur = active || tabs[0].id;
  const draw = () => {
    w.innerHTML = `<div class="l2-scrim" data-close></div><aside class="l2-drawer" role="dialog" aria-modal="true">
      <header class="l2-dr-h">${head}<button class="l2-x" data-close title="Close (Esc)">${icon('x')}</button></header>
      ${tabs.length > 1 ? `<div class="l2-seg">${tabs.map((t) => `<button data-t="${t.id}" class="${t.id === cur ? 'on' : ''}">${esc(t.label)}</button>`).join('')}</div>` : ''}
      <div class="l2-dr-b">${tabs.find((t) => t.id === cur).html}</div></aside>`;
    w.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => { cur = b.dataset.t; draw(); w.classList.add('open'); }; });
    w.querySelectorAll('[data-close]').forEach((b) => { b.onclick = close; });
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => { w.classList.remove('open'); document.removeEventListener('keydown', onKey); setTimeout(() => w.remove(), 220); };
  draw(); document.body.append(w); requestAnimationFrame(() => w.classList.add('open'));
  document.addEventListener('keydown', onKey);
  return close;
}

// ---------- patient type: OP / IP / Casualty / Outside doctor / Self / Package ----------
/** Patient types in the order the worklist filter lists them. */
export const PTYPES = [
  { id: 'OP', label: 'OP', long: 'OP — hospital doctor', sub: 'OP · hospital doctor', cls: 'op', ic: 'bi-person-fill' },
  { id: 'IP', label: 'IP', long: 'IP — admitted (ward)', sub: 'IP · admitted', cls: 'ip', ic: 'bi-hospital-fill' },
  { id: 'EMERGENCY', label: 'Casualty', long: 'Casualty / emergency', sub: 'Emergency', cls: 'cas', ic: 'bi-heart-pulse-fill' },
  { id: 'REFERRAL', label: 'Outside Dr', long: 'Outside doctor (prescription)', sub: 'Outside doctor', cls: 'ref', ic: 'bi-file-earmark-medical-fill' },
  { id: 'SELF', label: 'Self', long: 'Self request', sub: 'Self request', cls: 'self', ic: 'bi-person-walking' },
  { id: 'PACKAGE', label: 'Package', long: 'Health package', sub: 'Health package', cls: 'pkg', ic: 'bi-box2-heart-fill' }
];
export const ptype = (v) => PTYPES.find((t) => t.id === v.source) || PTYPES[0];
/** Where to find the patient, as one bold line: ward bed, casualty or the counter token. */
export const ptypeWhere = (v) => (v.collectionPoint === 'WARD' ? `Bed ${esc(v.bed || '—')}` : v.collectionPoint === 'CASUALTY' ? 'Casualty' : v.token ? `Token ${v.token}` : '—');
/** Worklist cell: coloured icon tile + where (bold) + patient type (small, coloured). */
/** Short type code for the grid: OP / IP / CAS / REF / SELF / PKG (plain text). */
export const ptypeCode = (v) => ({ OP: 'OP', IP: 'IP', EMERGENCY: 'CAS', REFERRAL: 'REF', SELF: 'SELF', PACKAGE: 'PKG' })[v.source] || 'OP';
/** Token / bed cell: "10 · called", "S-4 Surgical ward", "Casualty". */
export function ptypeCell(v) {
  if (v.collectionPoint === 'WARD') return `${esc(v.bed || '—')}${v.ward ? ` <span class="h-muted">${esc(v.ward)}</span>` : ''}`;
  if (v.collectionPoint === 'CASUALTY') return 'Casualty';
  return v.token ? `${v.token}${v.tokenStatus === 'CALLED' ? ' <span class="h-muted">called</span>' : ''}` : '—';
}
/** Plain type text for the patient banner, e.g. "IP (ward)". */
export const ptypeTag = (v) => { const t = ptype(v); return `<span title="${esc(t.long)}">${esc(t.long)}</span>`; };
