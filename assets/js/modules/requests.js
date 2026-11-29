// Stock Requests — one screen for everyone.
//   A place (pharmacy, ward, ICU, OT, lab, front office…) asks the Central Store for items and confirms what arrived.
//   The store sees every request in one inbox (lab requests too), gives all / less / rejects, and settles short arrivals.
import { store } from '../data-service.js';
import { currentUser } from '../auth.js';
import { medName, userName } from '../calculations.js';
import * as R from '../stock-requests.js';
import * as LS from '../labstock.js';
import { ITEM_TYPES, catalog, itemTypeOf, myPlaces, places, placeName, placeIcon, place, LAB_PLACE_ID, typeLabel } from '../stock-items.js';
import { emptyState, combo, dataTable, openModal, confirmDialog } from '../components.js';
import { toast } from '../notifications.js';
import { esc, icon, fmtNum, fmtDate, fmtDateTime, relTime, refreshIcons } from '../utils.js';
import { medFormSVG, labKindSVG, zoneSVG, pillHTML, statePillFor, classifyStorage } from '../store-svg.js';

export const statusBadge = (s) => statePillFor(s, R.STATUS[s]?.label || s);
const unitOf = (mid) => { const m = store.get('medicines', mid); return m?.dispensingUnit || m?.unit || ''; };
const typeTag = (mid) => { const t = itemTypeOf(store.get('medicines', mid)); return t ? `<span class="type-tag t-${t.toLowerCase()}">${icon(ITEM_TYPES[t].icon)}${typeLabel(t)}</span>` : ''; };
const medThumb = (mid, size = 'sm') => {
  const m = store.get('medicines', mid);
  return m ? medFormSVG(m, m.category, { size, cold: classifyStorage(m.storage).key === 'cold' }) : '';
};

export function render(view, params, query) {
  const user = currentUser();
  const store_ = R.canIssue(user);
  const mine = myPlaces(user);
  let tab = query.tab || (store_ ? 'inbox' : 'mine');

  const draw = () => {
    const inbox = store_ ? R.storeInbox() : [];
    const mineReqs = R.requests((r) => mine.some((p) => p.id === r.placeId));
    const coming = mineReqs.filter((r) => r.status === 'ISSUED');
    const open = mineReqs.filter((r) => r.status === 'REQUESTED');
    const waitCnt = inbox.filter((x) => x.kind !== 'SHORT').length;
    const shortCnt = inbox.filter((x) => x.kind === 'SHORT').length;
    const transitCnt = R.onTheWay().length;
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const monthCnt = R.requests((r) => r.at.slice(0, 7) === monthPrefix && (store_ || mine.some((p) => p.id === r.placeId))).length;

    const t = [
      ...(store_ ? [{ id: 'inbox', label: 'Inbox', icon: 'inbox', count: inbox.length }] : []),
      ...(mine.length ? [{ id: 'mine', label: store_ ? 'My places' : 'My requests', icon: 'list', count: coming.length || null }] : []),
      ...(store_ ? [{ id: 'all', label: 'All requests', icon: 'history' }] : [])
    ];
    if (!t.some((x) => x.id === tab)) tab = t[0]?.id;

    view.innerHTML = `
      <div class="page-head inv-top-bar">
        <div>
          <p class="muted" style="margin:0">${store_
            ? 'Every place asks the Central Store here. Give what you can — all, less, or reject with a reason. Anything missing comes back as <strong>short</strong>.'
            : 'Ask the Central Store for anything your place needs — medicines, consumables, general items' + (mine.some((p) => p.id === LAB_PLACE_ID) ? ' or lab items' : '') + '. Confirm when it arrives.'}</p>
        </div>
        <div class="page-actions">
          ${store_ ? `<button class="btn btn-secondary" data-direct>${icon('hand')}Issue directly</button>` : ''}
          ${mine.length && R.canAsk(user) ? `<button class="btn btn-primary" data-new>${icon('plus')}New request</button>` : ''}
        </div>
      </div>

      <section class="inv-zones" aria-label="Stock requests overview">
        ${store_ ? `
          <button type="button" class="inv-zone-card ${tab === 'inbox' ? 'active' : ''}" data-go-tab="inbox">
            <div class="inv-zone-ic ${waitCnt ? 'tone-warn' : 'tone-ok'}">${zoneSVG('requests')}</div>
            <div class="inv-zone-body">
              <span class="inv-zone-lbl">Waiting Inbox</span>
              <strong class="inv-zone-val">${fmtNum(waitCnt)}</strong>
              <span class="inv-zone-sub">${inbox.filter((x) => x.urgent).length} urgent · ${inbox.filter((x) => x.kind === 'LAB').length} lab</span>
            </div>
          </button>
          <button type="button" class="inv-zone-card ${shortCnt && tab === 'inbox' ? 'active' : ''}" data-go-tab="inbox">
            <div class="inv-zone-ic ${shortCnt ? 'tone-danger' : 'tone-ok'}">${zoneSVG('vault')}</div>
            <div class="inv-zone-body">
              <span class="inv-zone-lbl">Short Arrivals</span>
              <strong class="inv-zone-val">${fmtNum(shortCnt)}</strong>
              <span class="inv-zone-sub">${shortCnt ? 'Needs settle / write-off' : 'No short deliveries'}</span>
            </div>
          </button>
          <button type="button" class="inv-zone-card ${tab === 'all' ? 'active' : ''}" data-go-tab="all">
            <div class="inv-zone-ic tone-teal">${zoneSVG('inTransit')}</div>
            <div class="inv-zone-body">
              <span class="inv-zone-lbl">On the Way</span>
              <strong class="inv-zone-val">${fmtNum(transitCnt)}</strong>
              <span class="inv-zone-sub">${transitCnt ? 'Awaiting place confirmation' : 'None in transit'}</span>
            </div>
          </button>
        ` : `
          <button type="button" class="inv-zone-card ${tab === 'mine' ? 'active' : ''}" data-go-tab="mine">
            <div class="inv-zone-ic ${coming.length ? 'tone-warn' : 'tone-ok'}">${zoneSVG('inTransit')}</div>
            <div class="inv-zone-body">
              <span class="inv-zone-lbl">On the Way to You</span>
              <strong class="inv-zone-val">${fmtNum(coming.length)}</strong>
              <span class="inv-zone-sub">${coming.length ? 'Confirm when it arrives' : 'Nothing pending'}</span>
            </div>
          </button>
          <button type="button" class="inv-zone-card" data-go-tab="mine">
            <div class="inv-zone-ic tone-teal">${zoneSVG('requests')}</div>
            <div class="inv-zone-body">
              <span class="inv-zone-lbl">Waiting for Store</span>
              <strong class="inv-zone-val">${fmtNum(open.length)}</strong>
              <span class="inv-zone-sub">Asked, not yet issued</span>
            </div>
          </button>
        `}
        <button type="button" class="inv-zone-card" data-go-tab="${store_ ? 'all' : 'mine'}">
          <div class="inv-zone-ic tone-navy">${zoneSVG('all')}</div>
          <div class="inv-zone-body">
            <span class="inv-zone-lbl">This Month</span>
            <strong class="inv-zone-val">${fmtNum(monthCnt)}</strong>
            <span class="inv-zone-sub">Total requests</span>
          </div>
        </button>
      </section>

      <section class="inv-workbench card">
        <div class="inv-seg-header">
          <div class="inv-seg-tabs" role="tablist">
            ${t.map((x) => `<button type="button" class="inv-seg-tab ${tab === x.id ? 'active' : ''}" data-tab="${x.id}">${x.label}${x.count != null && x.count !== '' ? ` <span class="inv-cnt ${x.id === 'inbox' && inbox.length ? 'warn' : ''}">${x.count}</span>` : ''}</button>`).join('')}
          </div>
        </div>
        <div data-body></div>
      </section>`;

    view.querySelectorAll('[data-tab], [data-go-tab]').forEach((b) => {
      b.onclick = () => {
        const next = b.dataset.tab || b.dataset.goTab;
        if (next && t.some((x) => x.id === next)) { tab = next; draw(); }
      };
    });

    const body = view.querySelector('[data-body]');
    if (!t.length) body.innerHTML = emptyState('inbox', 'No place is linked to your role', 'Ask the administrator which place (ward, department) you work in.');
    else if (tab === 'inbox') inboxTab(body, inbox, user, draw);
    else if (tab === 'mine') listTab(body, mineReqs, user, draw, true);
    else listTab(body, R.requests(), user, draw, false);

    view.querySelector('[data-new]')?.addEventListener('click', () => newRequest(user, mine, draw, query.place));
    view.querySelector('[data-direct]')?.addEventListener('click', () => issueDirectDialog(user, draw));
    refreshIcons(view);
    if (query.open && R.request(query.open)) { const id = query.open; query.open = null; openRequest(id, user, draw); }
  };
  draw();
  if (query.new && mine.length) newRequest(user, mine, draw, query.place);
}

// ---------------- store inbox ----------------
function inboxTab(host, inbox, user, redraw) {
  if (!inbox.length) {
    host.innerHTML = `<div class="card-body">${emptyState('check-circle-2', 'Nothing waiting', 'New requests from wards, departments, the pharmacy and the lab appear here.')}</div>`;
    return;
  }
  host.innerHTML = `<div>${inbox.map((x) => {
    const pl = place(x.placeId);
    const lines = x.kind === 'LAB'
      ? x.rec.lines.map((l) => `${LS.packTxt(LS.item(l.kitId), l.packs)} ${LS.item(l.kitId)?.name}`)
      : x.kind === 'SHORT'
        ? x.rec.short.lines.map((l) => `${l.missing} × ${medName(l.medicineId)} missing`)
        : x.rec.lines.map((l) => `${l.qty} × ${medName(l.medicineId)}`);

    return `<div class="st-q-row ${x.urgent ? 'is-urgent' : ''}" data-open="${x.kind}:${x.id}">
      <div class="st-q-id">
        <span class="st-q-ic ${x.kind === 'SHORT' || x.urgent ? 'is-warn' : ''}">${icon(x.kind === 'SHORT' ? 'alert-triangle' : placeIcon(pl))}</span>
        <div style="min-width:0">
          <div class="st-q-title"><strong>${esc(pl?.name || '—')}</strong><span class="muted small mono">${esc(x.id)}</span></div>
          <div class="st-q-sub">Asked by ${esc(userName(x.by))} · ${relTime(x.at)}</div>
        </div>
      </div>
      <div class="st-q-items">
        <div>${esc(lines.slice(0, 4).join(' · '))}${lines.length > 4 ? ` · +${lines.length - 4} more` : ''}</div>
        ${x.rec.note ? `<div class="st-q-sub">Note: “${esc(x.rec.note)}”</div>` : ''}
      </div>
      <div class="st-q-pills">
        ${x.urgent ? pillHTML('Urgent', 'danger', 'zap') : ''}
        ${x.kind === 'LAB' ? pillHTML('Lab items', 'info', 'flask-conical') : ''}
        ${x.kind === 'SHORT' ? statusBadge('SHORT') : ''}
      </div>
      <div class="st-q-act">
        <button type="button" class="btn ${x.kind === 'SHORT' ? 'btn-secondary' : 'btn-primary'} btn-sm">${x.kind === 'SHORT' ? 'Settle' : x.kind === 'LAB' ? 'Open in Lab Supplies' : 'Issue'}</button>
      </div>
    </div>`;
  }).join('')}</div>`;
  host.querySelectorAll('[data-open]').forEach((el) => {
    el.onclick = () => {
      const [kind, id] = el.dataset.open.split(/:(.+)/);
      if (kind === 'LAB') { location.hash = '#/store/lab'; return; }
      if (kind === 'SHORT') { settleDialog(id, user, redraw); return; }
      issueDialog(id, user, redraw);
    };
  });
}

// ---------------- lists ----------------
function listTab(host, rows, user, redraw, mineView) {
  const table = dataTable({
    rows, pageSize: 15, sort: { key: 'at', dir: 'desc' }, onRowClick: (r) => openRequest(r.id, user, redraw),
    empty: emptyState('inbox', mineView ? 'You have not asked for anything yet' : 'No requests yet', mineView ? 'Use “New request” to ask the store.' : ''),
    columns: [
      { key: 'id', label: 'Request', render: (r) => `<span class="mono strong">${esc(r.id)}</span>${r.direct ? '<div class="cell-sub">Handed directly</div>' : ''}` },
      { key: 'at', label: 'Asked', render: (r) => `${fmtDateTime(r.at)}<div class="cell-sub">${esc(userName(r.by))}</div>` },
      { key: 'placeId', label: 'For', value: (r) => placeName(r.placeId), render: (r) => `<span class="row" style="gap:6px">${icon(placeIcon(place(r.placeId)))}${esc(placeName(r.placeId))}</span>` },
      { key: 'lines', label: 'Items', sortable: false, render: (r) => `<span class="small">${esc(R.describe(r)).slice(0, 120)}</span>` },
      { key: 'status', label: 'Status', render: (r) => `${statusBadge(r.status)}${r.urgent && r.status === 'REQUESTED' ? ' ' + pillHTML('Urgent', 'danger', 'zap') : ''}${r.short?.resolved ? `<div class="cell-sub">Settled: ${r.short.resolved.action === 'FOUND' ? 'back to store' : 'written off'}</div>` : ''}` },
      { key: '', label: '', sortable: false, align: 'right', render: (r) => (r.status === 'ISSUED' && R.worksAt(r.placeId, user) ? `<button class="btn btn-primary btn-sm" data-recv="${r.id}">${icon('package-check')}Confirm arrival</button>` : r.status === 'REQUESTED' && R.canIssue(user) ? `<button class="btn btn-primary btn-sm" data-issue="${r.id}">Issue</button>` : '') }
    ]
  });
  host.innerHTML = ''; host.appendChild(table.el);
  host.addEventListener('click', (e) => {
    const rv = e.target.closest('[data-recv]'); const is = e.target.closest('[data-issue]');
    if (rv) { e.stopPropagation(); receiveDialog(rv.dataset.recv, user, redraw); }
    if (is) { e.stopPropagation(); issueDialog(is.dataset.issue, user, redraw); }
  });
}

/** The journey of one request, as plain steps. */
function journey(r) {
  const st = (done, ic, label, sub) => `<li class="${done ? 'done' : ''}">${icon(done ? 'check' : ic)}<div><strong>${label}</strong>${sub ? `<div class="muted small">${sub}</div>` : ''}</div></li>`;
  const closed = ['REJECTED', 'CANCELLED'].includes(r.status);
  return `<ol class="req-journey">
    ${st(true, 'send', 'Asked', `${esc(userName(r.by))} · ${fmtDateTime(r.at)}`)}
    ${closed ? st(true, 'x', r.status === 'REJECTED' ? 'Rejected by the store' : 'Cancelled', r.reject ? esc(r.reject.reason) : '') : st(!!r.issue, 'warehouse', r.direct ? 'Handed over by the store' : r.issue?.partial ? 'Issued — less than asked' : 'Issued by the store', r.issue ? `${esc(userName(r.issue.by))} · ${fmtDateTime(r.issue.at)}${r.issue.note ? ` · ${esc(r.issue.note)}` : ''}` : 'Waiting for the store')}
    ${closed ? '' : st(!!r.receive, 'package-check', r.status === 'SHORT' ? 'Received — less arrived' : 'Received', r.receive ? `${esc(r.receive.handedTo || userName(r.receive.by))} · ${fmtDateTime(r.receive.at)}` : r.issue ? 'On the way — confirm when it arrives' : '')}
    ${r.short ? st(!!r.short.resolved, 'scale', 'Short settled', r.short.resolved ? `${r.short.resolved.action === 'FOUND' ? 'Found — back in the store' : 'Written off'}${r.short.resolved.note ? ` · ${esc(r.short.resolved.note)}` : ''}` : 'The store will find it or write it off') : ''}
  </ol>`;
}
export function openRequest(id, user, redraw) {
  const r = R.request(id); if (!r) return;
  const canRecv = r.status === 'ISSUED' && R.worksAt(r.placeId, user);
  const canIss = r.status === 'REQUESTED' && R.canIssue(user);
  const canCancel = r.status === 'REQUESTED' && (r.by === user.id || R.worksAt(r.placeId, user));
  openModal({
    title: `${r.id} · ${placeName(r.placeId)}`, subtitle: statusBadge(r.status), size: 'lg',
    body: `<div class="grid grid-3-1"><div><table class="table dense"><thead><tr><th>Item</th><th class="ta-right">Asked</th><th class="ta-right">Given</th><th class="ta-right">Arrived</th></tr></thead><tbody>
      ${r.lines.map((l) => `<tr><td><div class="inv-tbl-med"><div class="inv-tbl-ic">${medThumb(l.medicineId)}</div><div><div class="cell-main">${esc(medName(l.medicineId))}</div><div class="cell-sub">${typeTag(l.medicineId)}${l.batches?.length ? ` · ${l.batches.map((b) => esc(b.batchNo)).join(', ')}` : ''}</div></div></div></td><td class="ta-right">${fmtNum(l.qty)}</td><td class="ta-right ${l.givenQty != null && l.givenQty < l.qty ? 'text-warning strong' : ''}">${l.givenQty == null ? '—' : fmtNum(l.givenQty)}</td><td class="ta-right ${l.gotQty != null && l.gotQty < l.givenQty ? 'text-danger strong' : ''}">${l.gotQty == null ? '—' : fmtNum(l.gotQty)}</td></tr>`).join('')}
      </tbody></table>${r.note ? `<p class="small mt-1"><span class="muted">Note:</span> ${esc(r.note)}</p>` : ''}${r.labIndentId ? `<p class="small mt-1 muted">Lab items on this request went to the lab’s own request ${esc(r.labIndentId)}.</p>` : ''}</div>
      <div>${journey(r)}</div></div>`,
    footer: [{ label: 'Close', onClick: (c) => c() },
      ...(canCancel ? [{ label: 'Cancel request', cls: 'btn-ghost text-danger', onClick: async (c) => { if (!(await confirmDialog({ title: 'Cancel this request?', message: 'The store will not issue it.', confirmLabel: 'Cancel request', tone: 'danger' }))) return; try { R.cancelRequest(r.id, user); toast(`${r.id} cancelled.`); c(); redraw(); } catch (e) { toast(e.message, 'error'); } } }] : []),
      ...(canIss ? [{ label: 'Issue…', cls: 'btn-primary', icon: 'send', onClick: (c) => { c(); issueDialog(r.id, user, redraw); } }] : []),
      ...(canRecv ? [{ label: 'Confirm arrival…', cls: 'btn-primary', icon: 'package-check', onClick: (c) => { c(); receiveDialog(r.id, user, redraw); } }] : [])]
  });
}

// ---------------- asking ----------------
/** A line picker shared by "New request" and "Issue directly". */
function linePicker(host, { types, withLab, placeLabel }) {
  const lines = [];
  const opts = () => catalog({ types: withLab ? [...types, 'LAB'] : types }).filter((o) => !lines.some((l) => l.key === o.value));
  const draw = () => {
    host.innerHTML = `<div data-add class="mb-1"></div>${lines.length ? `<table class="table dense req-pick"><thead><tr><th>Item</th><th class="ta-right">In store</th><th style="width:130px">How many</th><th></th></tr></thead><tbody>
      ${lines.map((l, i) => {
        const lab = l.key.startsWith('L:'); const k = lab && LS.item(l.id); const have = lab ? LS.storeBalance(l.id) : R.storeQty(l.id);
        const svg = lab ? labKindSVG(k.kind, { size: 'sm', name: k.name, cold: k.storage === 'COLD', frozen: k.storage === 'FROZEN' }) : medThumb(l.id);
        return `<tr><td><div class="inv-tbl-med"><div class="inv-tbl-ic">${svg}</div><div><div class="cell-main">${esc(lab ? k.name : medName(l.id))}</div><div class="cell-sub">${lab ? `Lab item · ${esc(LS.packInfo(k))}` : typeTag(l.id)}</div></div></div></td>
        <td class="ta-right ${have ? '' : 'text-danger'}">${lab ? esc(LS.unitTxt(k, have)) : `${fmtNum(have)} ${esc(unitOf(l.id))}`}</td>
        <td><div class="row" style="gap:6px"><input class="input input-sm" type="number" min="1" step="1" data-q="${i}" value="${l.qty}"><span class="muted small">${lab ? esc(LS.plural(k.packLabel, 2)) : esc(unitOf(l.id))}</span></div></td>
        <td class="ta-right"><button class="btn btn-ghost btn-sm text-danger" data-x="${i}" title="Remove">${icon('x')}</button></td></tr>`;
      }).join('')}</tbody></table>` : `<p class="muted small">Search above and pick each item ${placeLabel ? `for ${esc(placeLabel)}` : ''}. You can add as many as you need.</p>`}`;
    combo(host.querySelector('[data-add]'), { options: opts, placeholder: 'Search any item to add…', onChange: (v) => { if (!v) return; const [, id] = v.split(':'); lines.push({ key: v, id, qty: '' }); draw(); setTimeout(() => host.querySelector(`[data-q="${lines.length - 1}"]`)?.focus(), 30); } });
    host.querySelectorAll('[data-q]').forEach((inp) => { inp.oninput = () => { lines[+inp.dataset.q].qty = inp.value; }; });
    host.querySelectorAll('[data-x]').forEach((b) => { b.onclick = () => { lines.splice(+b.dataset.x, 1); draw(); }; });
    refreshIcons(host);
  };
  draw();
  return { lines: () => lines.map((l) => (l.key.startsWith('L:') ? { kitId: l.id, packs: l.qty } : { medicineId: l.id, qty: l.qty })), count: () => lines.length };
}
export function newRequest(user, mine, done, preset) {
  let placeId = mine.find((p) => p.id === preset)?.id || mine[0].id; let picker;
  openModal({
    title: 'Ask the store', subtitle: 'Pick the items and how many. The store gives what it can and sends it to you.', size: 'lg',
    body: `<div class="form-grid"><div class="field col-6"><label>For</label>${mine.length > 1 ? `<select class="input" data-place>${mine.map((p) => `<option value="${p.id}" ${p.id === placeId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>` : `<input class="input" value="${esc(mine[0].name)}" readonly>`}</div>
      <div class="field col-6"><label>&nbsp;</label><label class="check"><input type="checkbox" data-urgent> <span><strong>Urgent</strong> — needed now (patient waiting)</span></label></div>
      <div class="col-12" data-pick></div>
      <div class="field col-12"><label>Note for the store</label><input class="input" data-note placeholder="Optional — e.g. for bed 12, weekend stock"></div></div>`,
    onOpen: (w) => {
      const mk = () => { picker = linePicker(w.querySelector('[data-pick]'), { types: ['MEDICINE', 'CONSUMABLE', 'GENERAL'], withLab: placeId === LAB_PLACE_ID, placeLabel: placeName(placeId) }); };
      w.querySelector('[data-place]')?.addEventListener('change', (e) => { placeId = e.target.value; mk(); });
      mk();
    },
    footer: [{ label: 'Cancel', onClick: (c) => c() }, { label: 'Send to store', cls: 'btn-primary', icon: 'send', onClick: (c, w) => {
      try {
        const res = R.raiseRequest({ placeId, lines: picker.lines(), urgent: w.querySelector('[data-urgent]').checked, note: w.querySelector('[data-note]').value }, user);
        c(); toast([res.request && `${res.request.id} sent to the store.`, res.labIndent && `Lab items sent as ${res.labIndent.id}.`].filter(Boolean).join(' '), 'success', 'Request sent'); done?.();
      } catch (e) { toast(e.message, 'error'); }
    } }]
  });
}

// ---------------- the store ----------------
export function issueDialog(id, user, done) {
  const r = R.request(id); if (!r || r.status !== 'REQUESTED') { toast('This request is already handled.', 'warning'); return; }
  openModal({
    title: `Issue ${r.id} to ${placeName(r.placeId)}`, subtitle: `Asked by ${esc(userName(r.by))} · ${fmtDateTime(r.at)}${r.urgent ? ' · <strong class="text-danger">URGENT</strong>' : ''}${r.note ? ` · “${esc(r.note)}”` : ''}`, size: 'lg',
    body: `<table class="table dense"><thead><tr><th>Item</th><th class="ta-right">Asked</th><th class="ta-right">In store</th><th style="width:120px">Give</th><th>Batches (earliest expiry first)</th></tr></thead><tbody>
      ${r.lines.map((l, i) => {
        const have = R.storeQty(l.medicineId); const give = Math.min(l.qty, have);
        return `<tr data-i="${i}"><td><div class="inv-tbl-med"><div class="inv-tbl-ic">${medThumb(l.medicineId)}</div><div><div class="cell-main">${esc(medName(l.medicineId))}</div><div class="cell-sub">${typeTag(l.medicineId)}</div></div></div></td><td class="ta-right">${fmtNum(l.qty)}</td><td class="ta-right ${have < l.qty ? 'text-danger strong' : ''}">${fmtNum(have)}</td>
        <td><input class="input input-sm" type="number" min="0" max="${have}" step="1" data-give value="${give}"></td><td class="small" data-plan></td></tr>`;
      }).join('')}
      </tbody></table>
      <div class="field mt-2"><label>Note for ${esc(placeName(r.placeId))}</label><input class="input" data-note placeholder="Optional — e.g. rest next week, gave a different pack"></div>
      <p class="muted small mt-1">Giving less is fine — write 0 for an item you cannot give. Store stock goes down now; ${place(r.placeId)?.receiveMode === 'DIRECT' ? 'this place has no login, so it is received at once.' : `${esc(placeName(r.placeId))} confirms on arrival.`}</p>`,
    onOpen: (w) => {
      const plan = (tr) => {
        const l = r.lines[+tr.dataset.i]; const q = Math.floor(Number(tr.querySelector('[data-give]').value) || 0); const p = R.planFrom(l.medicineId, q);
        tr.querySelector('[data-plan]').innerHTML = q > 0 ? p.lines.map((b) => `<span class="mono">${esc(b.batchNo)}</span>${b.expiryDate ? ` <span class="muted">exp ${fmtDate(b.expiryDate)}</span>` : ''} × ${b.qty}`).join('<br>') + (p.short ? `<div class="text-danger">Only ${q - p.short} in store</div>` : '') : `<span class="muted">${q === 0 ? 'Not given' : ''}</span>`;
      };
      w.querySelectorAll('tr[data-i]').forEach((tr) => { tr.querySelector('[data-give]').oninput = () => plan(tr); plan(tr); });
    },
    footer: [{ label: 'Close', onClick: (c) => c() },
      { label: 'Reject…', cls: 'btn-ghost text-danger', onClick: async (c) => {
        const res = await confirmDialog({ title: `Reject ${r.id}?`, message: `${placeName(r.placeId)} will be told the reason.`, confirmLabel: 'Reject', tone: 'danger', reason: true, reasonLabel: 'Reason', reasonPlaceholder: 'e.g. Not stocked — buy locally / ask the pharmacy' });
        if (!res) return; try { R.rejectRequest(r.id, typeof res === 'string' ? res : res.reason, user); toast(`${r.id} rejected.`); c(); done?.(); } catch (e) { toast(e.message, 'error'); }
      } },
      { label: 'Issue', cls: 'btn-primary', icon: 'send', onClick: (c, w) => {
        const give = {}; w.querySelectorAll('tr[data-i]').forEach((tr) => { give[r.lines[+tr.dataset.i].medicineId] = tr.querySelector('[data-give]').value; });
        try { const x = R.issueRequest(r.id, { give, note: w.querySelector('[data-note]').value }, user); c(); toast(x.status === 'ISSUED' ? `${x.id} is on the way to ${placeName(x.placeId)}.` : `${x.id} handed over to ${placeName(x.placeId)}.`, 'success'); done?.(); } catch (e) { toast(e.message, 'error'); }
      } }]
  });
}
export function receiveDialog(id, user, done) {
  const r = R.request(id); if (!r || r.status !== 'ISSUED') { toast('Nothing on the way for this request.', 'warning'); return; }
  openModal({
    title: `What arrived? — ${r.id}`, subtitle: 'Count the items before you confirm. If less came, enter what you actually got — the store is told at once.', size: 'md',
    body: `<table class="table dense"><thead><tr><th>Item</th><th class="ta-right">Sent</th><th style="width:120px">Arrived</th></tr></thead><tbody>
      ${r.lines.filter((l) => l.givenQty > 0).map((l) => `<tr><td><div class="inv-tbl-med"><div class="inv-tbl-ic">${medThumb(l.medicineId)}</div><div><div class="cell-main">${esc(medName(l.medicineId))}</div><div class="cell-sub">${l.batches.map((b) => esc(b.batchNo)).join(', ')}${l.givenQty < l.qty ? ` · you asked ${l.qty}` : ''}</div></div></div></td><td class="ta-right">${fmtNum(l.givenQty)}</td><td><input class="input input-sm" type="number" min="0" max="${l.givenQty}" step="1" data-got="${l.medicineId}" value="${l.givenQty}"></td></tr>`).join('')}
      </tbody></table><div class="field mt-2"><label>Note</label><input class="input" data-note placeholder="Optional"></div>`,
    footer: [{ label: 'Not yet', onClick: (c) => c() }, { label: 'Confirm arrival', cls: 'btn-primary', icon: 'package-check', onClick: (c, w) => {
      const got = {}; w.querySelectorAll('[data-got]').forEach((i) => { got[i.dataset.got] = i.value; });
      try { const x = R.receiveRequest(r.id, got, user, w.querySelector('[data-note]').value); c(); toast(x.status === 'SHORT' ? 'Received. The missing items were reported to the store.' : 'Received — the items are now in your stock.', x.status === 'SHORT' ? 'warning' : 'success'); done?.(); } catch (e) { toast(e.message, 'error'); }
    } }]
  });
}
export function settleDialog(id, user, done) {
  const r = R.request(id); if (!r?.short || r.short.resolved) return;
  openModal({
    title: `Short arrival — ${r.id}`, subtitle: `${placeName(r.placeId)} got less than the store sent.`, size: 'md',
    body: `<ul class="small" style="margin:0 0 10px 18px;line-height:1.8">${r.short.lines.map((x) => `<li><strong>${x.missing}</strong> × ${esc(medName(x.medicineId))}</li>`).join('')}</ul>
      <div class="field"><label>What happened?</label><select class="input" data-a><option value="FOUND">Found — it never left the store (put it back)</option><option value="LOST">Lost / broken on the way (write it off)</option></select></div>
      <div class="field mt-1"><label>Note</label><input class="input" data-n placeholder="Required for a write-off"></div>`,
    footer: [{ label: 'Later', onClick: (c) => c() }, { label: 'Settle', cls: 'btn-primary', icon: 'check', onClick: (c, w) => {
      try { R.resolveShort(r.id, w.querySelector('[data-a]').value, w.querySelector('[data-n]').value, user); c(); toast('Settled.'); done?.(); } catch (e) { toast(e.message, 'error'); }
    } }]
  });
}
export function issueDirectDialog(user, done, presetPlace) {
  const all = places().filter((p) => p.use !== 'SELL'); let picker;
  openModal({
    title: 'Issue directly', subtitle: 'Hand items to a place without a request — for Housekeeping (no login) or an emergency. Write who took them.', size: 'lg',
    body: `<div class="form-grid"><div class="field col-6"><label>To</label><select class="input" data-place>${all.map((p) => `<option value="${p.id}" ${p.id === (presetPlace || 'LOC-08') ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
      <div class="field col-6"><label>Taken by <span class="req">*</span></label><input class="input" data-who placeholder="Name of the person"></div>
      <div class="col-12" data-pick></div><div class="field col-12"><label>Note</label><input class="input" data-note placeholder="Optional"></div></div>`,
    onOpen: (w) => { picker = linePicker(w.querySelector('[data-pick]'), { types: ['MEDICINE', 'CONSUMABLE', 'GENERAL'], withLab: false }); },
    footer: [{ label: 'Cancel', onClick: (c) => c() }, { label: 'Hand over', cls: 'btn-primary', icon: 'hand', onClick: (c, w) => {
      try { const r = R.issueDirect({ placeId: w.querySelector('[data-place]').value, lines: picker.lines(), handedTo: w.querySelector('[data-who]').value, note: w.querySelector('[data-note]').value }, user); c(); toast(`${r.id}: handed to ${r.receive.handedTo}.`, 'success'); done?.(); } catch (e) { toast(e.message, 'error'); }
    } }]
  });
}
