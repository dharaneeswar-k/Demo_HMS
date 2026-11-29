// Alerts & Tasks — live alerts derived from data + stored notifications
import { store } from '../data-service.js';
import { currentUser, can } from '../auth.js';
import { userName } from '../calculations.js';
import { alertsFor, ALERT_ICON } from '../alert-rules.js';
import { visibleNotifications, isRead, markRead, markAllRead, notificationLink, toast } from '../notifications.js';
import { badge, dataTable, emptyState } from '../components.js';
import { esc, icon, fmtDate, fmtDateTime, fmtNum, relTime, refreshIcons } from '../utils.js';
import { zoneSVG } from '../store-svg.js';

const CATS = Object.entries(ALERT_ICON);
const SEV_ORDER = { critical: 0, warning: 1, info: 2, success: 3 };
const ackKey = (u) => 'nallam_hms_acks_' + u.id;
const getAcks = (u) => new Set(JSON.parse(localStorage.getItem(ackKey(u)) || '[]'));

function alertLink(a) {
  if (a.href) return a.href;
  if (a.refType === 'TRANSFER') return '#/transfers';
  if (a.refType === 'STOCKCOUNT') return '#/stock-count?focus=' + a.refId;
  if (a.refType === 'LABVISIT') return `#/lab/visit/${a.refId}${a.step ? '?step=' + a.step : ''}`;
  if (a.refType === 'PATIENT_BILL') return `#/hbill?patient=${a.refId}`;
  if (a.refType === 'CLOSING_PENDING') { const [d, c] = a.refId.split('|'); return `#/pharmacy/closing?date=${d}&cashier=${c}`; }
  return { MEDICINE: '#/inventory/' + a.refId, BATCH: '#/batches/' + a.refId, GRN: '#/grn/' + a.refId, ADJUSTMENT: '#/adjustments?focus=' + a.refId, RETURN: '#/pharmacy/returns?focus=' + a.refId, BILL: '#/pharmacy/bills/' + a.refId, CLOSING: '#/pharmacy/closing-report?focus=' + a.refId, KIT: '#/lab/kits', HBILL: '#/hbills/' + a.refId, MRD: '#/mrd/' + a.refId }[a.refType] || '#/alerts';
}
const refLabel = (a) => (a.label ? a.label : a.refType === 'CLOSING_PENDING' ? a.refId.split('|')[0] : a.refType === 'MEDICINE' ? store.get('medicines', a.refId)?.brandName : a.refType === 'BATCH' ? store.get('batches', a.refId)?.batchNo : a.refId);

export function render(view, params, query) {
  const u = currentUser();
  let tab = query.tab || 'alerts';
  let catFilter = '';
  const alerts = alertsFor(u);
  const notes = visibleNotifications(u);
  const acks = getAcks(u);
  const mine = alerts.filter((a) => a.assignee === u.id);
  const critCount = alerts.filter((a) => a.severity === 'critical').length;
  const openMine = mine.filter((a) => !acks.has(a.key)).length;
  const unreadNotes = notes.filter((n) => !isRead(n, u)).length;

  view.innerHTML = `
    <div class="page-head inv-top-bar">
      <div><p class="muted" style="margin:0">Live exceptions and workflow messages scoped to your role. Acknowledge tasks cleanly once handled.</p></div>
    </div>

    <section class="inv-zones" aria-label="Alerts overview">
      <button type="button" class="inv-zone-card ${tab === 'alerts' ? 'active' : ''}" data-go-tab="alerts">
        <div class="inv-zone-ic ${critCount ? 'tone-danger' : alerts.length ? 'tone-warn' : 'tone-ok'}">${zoneSVG('alerts')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Live Alerts</span><strong class="inv-zone-val">${fmtNum(alerts.length)}</strong><span class="inv-zone-sub">${critCount} critical priority</span></div>
      </button>
      <div class="inv-zone-card static">
        <div class="inv-zone-ic ${critCount ? 'tone-danger' : 'tone-ok'}">${zoneSVG('vault')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Critical Issues</span><strong class="inv-zone-val">${fmtNum(critCount)}</strong><span class="inv-zone-sub">${critCount ? 'Needs prompt action' : 'No critical blockers'}</span></div>
      </div>
      <button type="button" class="inv-zone-card ${tab === 'tasks' ? 'active' : ''}" data-go-tab="tasks">
        <div class="inv-zone-ic ${openMine ? 'tone-warn' : 'tone-teal'}">${zoneSVG('requests')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Assigned to Me</span><strong class="inv-zone-val">${fmtNum(openMine)}</strong><span class="inv-zone-sub">${mine.length} total open tasks</span></div>
      </button>
      <button type="button" class="inv-zone-card ${tab === 'notifications' ? 'active' : ''}" data-go-tab="notifications">
        <div class="inv-zone-ic ${unreadNotes ? 'tone-info' : 'tone-neutral'}">${zoneSVG('inTransit')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Notifications</span><strong class="inv-zone-val">${fmtNum(unreadNotes)}</strong><span class="inv-zone-sub">${notes.length} activity log entries</span></div>
      </button>
    </section>

    <section class="inv-workbench card">
      <div class="inv-seg-header">
        <div class="inv-seg-tabs" data-tabs role="tablist"></div>
      </div>
      ${CATS.some(([c]) => alerts.some((a) => a.category === c)) ? `
        <div class="inv-form-strip" data-cats>
          <button type="button" class="inv-form-pill ${!catFilter ? 'active' : ''}" data-cat=""><span>All categories</span><span class="inv-fp-n">${alerts.length}</span></button>
          ${CATS.filter(([c]) => alerts.some((a) => a.category === c)).map(([c, ic]) => {
            const n = alerts.filter((a) => a.category === c).length;
            return `<button type="button" class="inv-form-pill ${catFilter === c ? 'active' : ''}" data-cat="${esc(c)}">${icon(ic)}<span>${esc(c)}</span><span class="inv-fp-n">${n}</span></button>`;
          }).join('')}
        </div>` : ''}
      <div data-body></div>
    </section>`;

  const body = view.querySelector('[data-body]');

  function drawTabs() {
    const tHost = view.querySelector('[data-tabs]');
    const defs = [
      { id: 'alerts', label: 'Live Alerts', count: alerts.length, cls: critCount ? 'danger' : '' },
      { id: 'tasks', label: 'My Tasks', count: mine.filter((a) => !acks.has(a.key)).length, cls: 'warn' },
      { id: 'notifications', label: 'Notifications', count: notes.filter((n) => !isRead(n, u)).length, cls: '' }
    ];
    tHost.innerHTML = defs.map((d) => `<button type="button" class="inv-seg-tab ${tab === d.id ? 'active' : ''}" data-go-tab="${d.id}">${d.label} <span class="inv-cnt ${d.count && d.cls ? d.cls : ''}">${d.count}</span></button>`).join('');
    view.querySelectorAll('[data-go-tab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.goTab === tab);
      b.onclick = () => { tab = b.dataset.goTab; catFilter = ''; draw(); };
    });
    view.querySelectorAll('[data-cat]').forEach((b) => { b.classList.toggle('active', b.dataset.cat === catFilter); });
  }

  function alertTable(rows) {
    body.innerHTML = `<div class="toolbar inv-toolbar"><select class="input" data-fc><option value="">All categories</option>${CATS.filter(([c]) => alerts.some((a) => a.category === c) || c === catFilter).map(([c]) => `<option ${c === catFilter ? 'selected' : ''}>${c}</option>`).join('')}</select>
      <select class="input" data-fs><option value="">All severities</option><option value="critical">Critical</option><option value="warning">Warning</option><option value="info">Info</option></select>
      <label class="check small"><input type="checkbox" data-fa> Hide acknowledged</label><span class="spacer"></span><span class="muted small">Acknowledging hides an alert from your task list until recurring.</span></div><div data-t></div>`;
    const t = dataTable({
      pageSize: 25, sort: { key: 'sev', dir: 'asc' },
      empty: emptyState('check-circle-2', 'No alerts', 'Nothing needs attention right now.'),
      columns: [
        { key: 'sev', label: 'Severity', value: (a) => SEV_ORDER[a.severity], render: (a) => badge(a.severity, a.severity[0].toUpperCase() + a.severity.slice(1)) },
        { key: 'category', label: 'Category', render: (a) => `<span class="cell-main">${esc(a.category)}</span>` },
        { key: 'message', label: 'Message', render: (a) => `<span class="${acks.has(a.key) ? 'muted' : ''}">${esc(a.message)}</span>` },
        { key: 'ref', label: 'Reference', value: refLabel, render: (a) => `<a href="${alertLink(a)}" class="mono">${esc(refLabel(a))}</a>` },
        { key: 'date', label: 'When', value: (a) => a.date || '', render: (a) => (a.date ? (a.date.length === 10 ? fmtDate(a.date) : relTime(a.date)) : '<span class="cell-sub">Live</span>') },
        { key: 'assignee', label: 'Assigned To', value: (a) => userName(a.assignee), render: (a) => esc(userName(a.assignee)) },
        { key: 'status', label: 'Status', value: (a) => (acks.has(a.key) ? 'Acknowledged' : 'Open'), render: (a) => (acks.has(a.key) ? badge('RESOLVED', 'Acknowledged') : badge('OPEN', 'Open')) },
        { key: '', label: '', sortable: false, align: 'right', render: (a) => `<div class="row-actions"><a class="btn btn-secondary btn-sm" href="${alertLink(a)}">Open ${icon('arrow-right')}</a>${acks.has(a.key) ? '' : `<button class="btn btn-ghost btn-sm" data-ack="${a.key}" title="Acknowledge">${icon('check')}</button>`}</div>` }
      ]
    });
    body.querySelector('[data-t]').appendChild(t.el);
    const apply = () => {
      const c = body.querySelector('[data-fc]').value;
      const s = body.querySelector('[data-fs]').value;
      const h = body.querySelector('[data-fa]').checked;
      t.setRows(rows.filter((a) => (!c || a.category === c) && (!s || a.severity === s) && (!h || !acks.has(a.key))));
    };
    body.querySelectorAll('[data-fc],[data-fs],[data-fa]').forEach((el) => { el.onchange = apply; });
    body.onclick = (e) => {
      const b = e.target.closest('[data-ack]'); if (!b) return;
      acks.add(b.dataset.ack); localStorage.setItem(ackKey(u), JSON.stringify([...acks])); toast('Alert acknowledged.', 'info'); apply(); drawTabs();
    };
    apply();
  }

  function notificationsList() {
    let unreadOnly = false;
    const draw2 = () => {
      const list = visibleNotifications(u).filter((n) => !unreadOnly || !isRead(n, u));
      body.innerHTML = `<div class="toolbar inv-toolbar"><label class="check small"><input type="checkbox" data-uo ${unreadOnly ? 'checked' : ''}> Unread only</label><span class="spacer"></span>
        ${can('alerts.all') ? '<span class="tag tag-purple">Owner view — all notifications</span>' : ''}<button class="btn btn-secondary btn-sm" data-all>${icon('check-check')}Mark all as read</button></div>
        <div class="np-list" style="max-height:none">${list.length ? list.map((n) => `<div class="np-item ${isRead(n, u) ? '' : 'unread'}" style="align-items:center">
          <span class="np-ic sev-${n.severity}">${icon({ success: 'check-circle-2', critical: 'alert-octagon', warning: 'alert-triangle', info: 'info' }[n.severity] || 'bell')}</span>
          <div class="grow"><strong>${esc(n.title)}</strong><p style="-webkit-line-clamp:unset">${esc(n.message)}</p><small>${fmtDateTime(n.createdAt)} · ${esc(n.category)}${n.performedBy ? ' · performed by ' + esc(userName(n.performedBy)) : ''}${n.assignedTo ? ' · assigned to ' + esc(userName(n.assignedTo)) : ''}</small></div>
          <div class="row">${n.refType ? `<a class="btn btn-secondary btn-sm" href="${notificationLink(n)}" data-open="${n.id}">Open ${icon('arrow-right')}</a>` : ''}${isRead(n, u) ? '<span class="muted small">Read</span>' : `<button class="btn btn-ghost btn-sm" data-read="${n.id}">Mark read</button>`}</div></div>`).join('') : emptyState('bell-off', 'No notifications')}</div>`;
      refreshIcons(body);
      body.querySelector('[data-uo]').onchange = (e) => { unreadOnly = e.target.checked; draw2(); };
      body.querySelector('[data-all]').onclick = () => { markAllRead(u); toast('All notifications marked as read.', 'info'); draw2(); drawTabs(); };
      body.querySelectorAll('[data-read]').forEach((b) => { b.onclick = () => { markRead(b.dataset.read, u); draw2(); drawTabs(); }; });
      body.querySelectorAll('[data-open]').forEach((b) => { b.addEventListener('click', () => markRead(b.dataset.open, u)); });
    };
    draw2();
  }

  function draw() {
    drawTabs();
    body.onclick = null;
    if (tab === 'notifications') notificationsList();
    else alertTable((tab === 'tasks' ? mine : alerts).slice().sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity]));
    if (catFilter) { const s = body.querySelector('[data-fc]'); if (s) { s.value = catFilter; s.onchange(); } }
    refreshIcons(view);
  }

  view.querySelector('[data-cats]')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]'); if (!b) return;
    catFilter = b.dataset.cat;
    if (tab === 'notifications') tab = 'alerts';
    draw();
  });
  draw();
}
