// Lab Supplies — the store incharge's side of lab stock. Lab requests arrive here; the store issues them
// (earliest-expiry lot first, picked automatically), receives reagents from suppliers with lot, expiry and a
// cold-chain check, and sees what to reorder.
import { store } from '../../data-service.js';
import { currentUser, can } from '../../auth.js';
import { userName } from '../../calculations.js';
import { dataTable, openModal, confirmDialog } from '../../components.js';
import { toast } from '../../notifications.js';
import { esc, fmtDateTime, fmtNum, relTime, refreshIcons } from '../../utils.js';
import {
  KINDS, MOVE, items, item, lot, storeBalance, labBalance, storeState, lotsAt, nextExpiry, unitTxt, packTxt, packInfo, storeAttention,
  planIssue, issueRequest, rejectRequest, storeDiscard, canRunStore, requestedUnits
} from '../../labstock.js';
import { coldTag, qtyBlock, levelBar, expiryTxt, lotChip, reqJourney, reqLines, openItem } from './stockui.js';
import { icon, emptyState } from './bi.js';
import { labKindSVG, zoneSVG, pillHTML, statePillFor } from '../../store-svg.js';

const labArt = (k, size = 'sm') => (k ? labKindSVG(k.kind, { size, name: k.name, cold: k.storage === 'COLD', frozen: k.storage === 'FROZEN' }) : '');

export function renderStoreLab(view, params, query) {
  const user = currentUser(); const run = canRunStore(user);
  const S = { tab: query.tab || 'requests', kind: '', q: '' };

  view.innerHTML = `
    <div class="page-head inv-top-bar">
      <div>
        <p class="muted" style="margin:0">Central Store desk for laboratory supplies. Issue kits oldest-expiry first, monitor store reorder levels, and review lab deliveries.</p>
      </div>
      <div class="page-actions">
        ${run && can('grn.create', user) ? `<a class="btn btn-primary" href="#/grn/new?add=LAB" title="Lab items are received with the supplier bill in Receive Stock">${icon('package-plus')}Receive from supplier</a>` : ''}
      </div>
    </div>

    <div class="ls st-ls-wrap">
      <section class="inv-zones" data-hello aria-label="Lab supplies overview"></section>
      <section class="inv-workbench card ls-main">
        <div class="inv-seg-header">
          <div class="inv-seg-tabs" data-tabs role="tablist"></div>
        </div>
        <div data-body></div>
      </section>
    </div>`;

  const body = view.querySelector('[data-body]');
  const drawAll = () => {
    const a = storeAttention();
    const sent = store.all('labIndents').filter((r) => r.status === 'ISSUED').length;
    const card = (id, svg, tone, n, label, sub) => `
      <button type="button" class="inv-zone-card ${S.tab === id ? 'active' : ''}" data-go="${id}">
        <div class="inv-zone-ic ${n ? tone : 'tone-ok'}">${zoneSVG(svg)}</div>
        <div class="inv-zone-body">
          <span class="inv-zone-lbl">${label}</span>
          <strong class="inv-zone-val">${fmtNum(n)}</strong>
          <span class="inv-zone-sub">${sub}</span>
        </div>
      </button>`;

    view.querySelector('[data-hello]').innerHTML = `
      ${card('requests', 'requests', 'tone-warn', a.requests.length, 'Lab Requests Waiting', a.requests.some((r) => r.urgent) ? `${a.requests.filter((r) => r.urgent).length} urgent` : a.requests.length ? 'Issue to lab oldest first' : 'All requests issued')}
      ${card('requests', 'inTransit', 'tone-teal', sent, 'On the Way to Lab', sent ? 'Lab confirms arrival' : 'Nothing in transit')}
      ${card('stock', 'lab', 'tone-danger', a.toOrder.length, 'Order from Supplier', a.toOrder.length ? 'At or below store reorder' : 'Store stock healthy')}
      ${card('stock', 'vault', 'tone-navy', a.expiring.length, 'Expiring ≤ 60 Days', a.expiring.length ? 'Issue these lots first' : 'No near-expiry lots')}`;

    const tDefs = [
      ['requests', 'Lab requests', a.requests.length],
      ['stock', 'Lab items in store', items().length],
      ['history', 'History', null]
    ];
    view.querySelector('[data-tabs]').innerHTML = tDefs.map(([id, lbl, cnt]) =>
      `<button type="button" class="inv-seg-tab ${S.tab === id ? 'active' : ''}" data-go="${id}">${lbl}${cnt ? ` <span class="inv-cnt ${id === 'requests' && a.requests.length ? 'warn' : ''}">${cnt}</span>` : ''}</button>`
    ).join('');

    view.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { S.tab = b.dataset.go; drawAll(); }; });
    drawBody();
    refreshIcons(view);
  };

  const drawBody = () => {
    ({ requests: requestsTab, stock: stockTab, history: historyTab })[S.tab](body, user, S, drawAll);
    refreshIcons(body);
  };
  drawAll();
}

// ================= Lab requests =================
function requestsTab(host, user, S, redraw) {
  const { requests } = storeAttention();
  const others = store.all('labIndents').filter((r) => r.status !== 'REQUESTED').sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12);
  host.innerHTML = `${requests.length ? `<div class="ls-reqs">${requests.map((r) => issueCard(r, user)).join('')}</div>` : `<div class="ls-allgood">${icon('badge-check')}<div class="grow"><b>No lab requests waiting.</b><span>When the lab asks for stock, it appears here with the lots to send already picked (oldest expiry first).</span></div></div>`}
    ${others.length ? `<h3 class="ls-subhead">Earlier requests</h3><div class="ls-reqs">${others.map((r) => `<article class="ls-req ls-req-${r.status.toLowerCase()}"><header><div><h3>${esc(r.id)} ${r.urgent ? pillHTML('Urgent', 'danger', 'zap') : ''}</h3><small class="muted">${r.storeInitiated ? 'sent by store' : 'from'} ${esc(userName(r.by))} · ${relTime(r.at)}</small></div>${statePillFor(r.status)}</header>${reqJourney(r)}${reqLines(r)}</article>`).join('')}</div>` : ''}`;

  host.querySelectorAll('[data-issue-card]').forEach((card) => {
    const r = store.get('labIndents', card.dataset.issueCard);
    const upd = () => {
      r.lines.forEach((l) => {
        const inp = card.querySelector(`[data-p="${l.kitId}"]`);
        const n = Math.max(0, Math.floor(+inp.value || 0));
        const pl = planIssue(l.kitId, n);
        const k = item(l.kitId);
        card.querySelector(`[data-plan="${l.kitId}"]`).innerHTML = n === 0
          ? '<span class="muted small">Not sending</span>'
          : pl.short > 0
            ? `<span class="text-danger small">${icon('alert-triangle')}Store has only ${unitTxt(k, n * k.packSize - pl.short)} — send fewer or receive from supplier first</span>`
            : pl.lines.map((x) => `<div class="small">${unitTxt(k, x.qty)} from ${lotChip(lot(x.lotId))} ${expiryTxt(lot(x.lotId), { short: true })}</div>`).join('');
      });
      refreshIcons(card);
    };
    card.querySelectorAll('[data-p]').forEach((i) => { i.oninput = upd; });
    card.querySelectorAll('[data-pm]').forEach((b) => { b.onclick = () => { const i = card.querySelector(`[data-p="${b.dataset.k}"]`); i.value = Math.max(0, (+i.value || 0) + (+b.dataset.pm)); upd(); }; });
    upd();
    card.querySelector('[data-go]')?.addEventListener('click', () => {
      const packs = Object.fromEntries(r.lines.map((l) => [l.kitId, card.querySelector(`[data-p="${l.kitId}"]`).value]));
      try { issueRequest(r.id, { packs, note: card.querySelector('[data-note]').value }, user); toast(`${r.id} issued. Store stock reduced — the lab will confirm when it arrives.`, 'success', 'Issued to lab'); redraw(); } catch (e) { toast(e.message, 'error'); }
    });
    card.querySelector('[data-no]')?.addEventListener('click', async () => {
      const res = await confirmDialog({ title: `Cannot issue ${r.id}?`, tone: 'danger', iconName: icon('x-circle'), reason: true, reasonLabel: 'Tell the lab why', reasonPlaceholder: 'e.g. Out of stock — ordered from supplier, expected Friday', confirmLabel: 'Send to lab' });
      if (!res) return; try { rejectRequest(r.id, res.reason, user); toast('The lab has been told.'); redraw(); } catch (e) { toast(e.message, 'error'); }
    });
  });
}

function issueCard(r, user) {
  const run = canRunStore(user);
  return `<article class="ls-req ls-req-requested ls-issue ${r.urgent ? 'urgent' : ''}" data-issue-card="${r.id}">
    <header><div><h3>${esc(r.id)} ${r.urgent ? pillHTML('Urgent', 'danger', 'zap') : ''}</h3><small class="muted">from ${esc(userName(r.by))} (Lab) · asked ${relTime(r.at)} · ${fmtDateTime(r.at)}</small></div>${statePillFor(r.status)}</header>
    ${r.note ? `<p class="ls-note">${icon('message-square')}<span><b>Lab:</b> ${esc(r.note)}</span></p>` : ''}
    <div class="ls-issue-lines">${r.lines.map((l) => {
      const k = item(l.kitId); const sb = storeBalance(k.id);
      return `<div class="ls-issue-line">
        <div class="st-ls-line-ic">${labArt(k, 'sm')}</div>
        <div class="ls-line-name"><b>${esc(k.name)}</b><small>${esc(packInfo(k))} ${coldTag(k)} · lab has ${unitTxt(k, labBalance(k.id))}</small></div>
        <div class="ls-asked"><small>Lab asked</small><b>${packTxt(k, l.packs)}</b></div>
        <div class="ls-asked"><small>In store</small><b class="${sb < l.packs * k.packSize ? 'text-danger' : ''}">${k.packSize > 1 ? packTxt(k, Math.floor(sb / k.packSize)) : unitTxt(k, sb)}</b></div>
        ${run ? `<div class="ls-step"><button class="icon-btn" data-pm="-1" data-k="${k.id}" aria-label="Fewer">${icon('minus')}</button><input class="input" type="number" min="0" max="${l.packs}" value="${Math.min(l.packs, Math.floor(sb / k.packSize))}" data-p="${k.id}" aria-label="Packs to send"><button class="icon-btn" data-pm="1" data-k="${k.id}" aria-label="More">${icon('plus')}</button></div>` : ''}
        <div class="ls-plan" data-plan="${k.id}"></div></div>`;
    }).join('')}</div>
    ${run ? `<footer class="ls-compose-foot"><input class="input grow" data-note placeholder="Note for the lab (needed if you send less than asked)"><button class="btn btn-ghost" data-no>${icon('x-circle')}Cannot issue</button><button class="btn btn-primary btn-lg" data-go>${icon('send')}Issue to lab</button></footer>` : ''}
  </article>`;
}

// ================= Lab items in store =================
function stockTab(host, user, S, redraw) {
  const all = items();
  const rows = all
    .filter((k) => (!S.kind || k.kind === S.kind) && (!S.q || k.name.toLowerCase().includes(S.q.toLowerCase())))
    .sort((x, y) => ({ OUT: 0, LOW: 1, OK: 2 }[storeState(x)] - { OUT: 0, LOW: 1, OK: 2 }[storeState(y)]) || x.name.localeCompare(y.name));
  const chips = [['', 'All types', all.length], ...Object.entries(KINDS).map(([k, d]) => [k, d.label, all.filter((x) => x.kind === k).length]).filter((x) => x[2])];

  host.innerHTML = `
    <div class="inv-form-strip">
      ${chips.map(([k, l, n]) => `
        <button type="button" class="inv-form-pill ${S.kind === k ? 'active' : ''}" data-kind="${k}">
          ${k ? labKindSVG(k, { size: 'xs' }) : ''}
          <span>${esc(l)}</span>
          <span class="inv-fp-n">${n}</span>
        </button>`).join('')}
    </div>
    <div class="toolbar inv-toolbar">
      <div class="search">${icon('search')}<input class="input" type="search" placeholder="Find lab item by name…" data-q value="${esc(S.q)}"></div>
    </div>
    <div class="ls-list">${rows.map((k) => {
      const sb = storeBalance(k.id); const st = storeState(k); const ne = nextExpiry(k.id, 'STORE'); const lots = lotsAt(k.id, 'STORE');
      return `<div class="ls-row ls-r-${st.toLowerCase()}" data-item="${k.id}" tabindex="0" role="button">
        <div class="st-ls-line-ic">${labArt(k, 'sm')}</div>
        <div class="ls-name"><b>${esc(k.name)}</b><small>${esc(packInfo(k))} ${coldTag(k)}${k.supplier ? ` · ${esc(k.supplier)}` : ''}</small></div>
        <div class="ls-level">${qtyBlock(k, sb)}${levelBar(k, sb, { min: k.storeMin, par: k.storeMin * 2 })}<small class="muted">reorder at ${k.storeMin}</small></div>
        <div class="ls-status">${statePillFor(st)}<small class="muted">${lots.length} lot${lots.length === 1 ? '' : 's'} · lab has ${labBalance(k.id)}</small>${requestedUnits(k.id) ? `<small class="text-warning">${icon('inbox')}Lab asked ${unitTxt(k, requestedUnits(k.id))}</small>` : ''}</div>
        <div class="ls-when">${ne ? `${lotChip(ne)}${expiryTxt(ne, { short: true })}` : '<span class="muted small">—</span>'}</div>
        <div class="ls-acts">${canRunStore(user) ? `<button class="btn btn-secondary btn-sm" data-recv="${k.id}">${icon('package-plus')}Receive</button>` : ''}${icon('chevron-right', 'ls-chev')}</div>
      </div>`;
    }).join('') || emptyState('flask-conical', 'No lab items match')}</div>`;

  host.querySelectorAll('[data-kind]').forEach((b) => { b.onclick = () => { S.kind = b.dataset.kind; stockTab(host, user, S, redraw); refreshIcons(host); }; });
  const qi = host.querySelector('[data-q]'); qi.oninput = () => { S.q = qi.value; const p = qi.selectionStart; stockTab(host, user, S, redraw); refreshIcons(host); const n = host.querySelector('[data-q]'); n.focus(); n.setSelectionRange(p, p); };
  host.querySelectorAll('[data-recv]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); location.hash = '#/grn/new?kit=' + b.dataset.recv; }; });
  host.querySelectorAll('[data-item]').forEach((r) => { r.onclick = (e) => { if (e.target.closest('[data-recv]')) return; storeItem(r.dataset.item, user, redraw); }; });
}

/** Store view of one item: its store lots, with write-off for damaged / expired stock. */
function storeItem(kitId, user, redraw) {
  openItem(kitId, user, { side: 'STORE', onChange: redraw });
  const w = [...document.querySelectorAll('.modal-backdrop')].at(-1);
  if (!canRunStore(user)) return;
  const foot = w.querySelector('.modal-foot');
  const b = document.createElement('button'); b.className = 'btn btn-secondary'; b.innerHTML = `${icon('trash-2')}Write off`; foot.prepend(b);
  const b2 = document.createElement('button'); b2.className = 'btn btn-primary'; b2.innerHTML = `${icon('package-plus')}Receive from supplier`; foot.insertBefore(b2, foot.lastChild);
  refreshIcons(foot);
  b2.onclick = () => { w.querySelector('[data-close]').click(); location.hash = '#/grn/new?kit=' + kitId; };
  if (!can('grn.create', user)) b2.remove();
  b.onclick = () => {
    const k = item(kitId); const lots = lotsAt(kitId, 'STORE'); if (!lots.length) { toast('Nothing in the store to write off.', 'error'); return; }
    openModal({
      title: `Write off ${k.name}`, subtitle: 'For damaged, warm (cold chain broken) or expired stock in the store.', size: 'sm',
      body: `<div class="field"><label>Lot</label><select class="input" data-l>${lots.map((x) => `<option value="${x.lotId}">Lot ${esc(x.lot?.lot || '—')} · ${x.qty} ${esc(k.unit)}s${x.lot?.expiry ? ' · exp ' + x.lot.expiry : ''}</option>`).join('')}</select></div>
        <div class="field mt-1"><label>Quantity (${esc(k.unit)}s)</label><input class="input" type="number" min="1" data-q value="${lots[0].qty}"></div><div class="field mt-1"><label>Reason <span class="req">*</span></label><input class="input" data-r placeholder="e.g. Expired in store / box crushed"></div>`,
      footer: [{ label: 'Cancel', onClick: (c) => c() }, { label: 'Write off', cls: 'btn-danger', onClick: (c, m) => { try { storeDiscard({ kitId, lotId: m.querySelector('[data-l]').value, qty: m.querySelector('[data-q]').value, reason: m.querySelector('[data-r]').value }, user); c(); toast('Written off.'); redraw(); w.querySelector('[data-close]').click(); } catch (e) { toast(e.message, 'error'); } } }]
    });
  };
}

// ================= History =================
function historyTab(host) {
  const rows = store.all('kitMovements').filter((m) => m.loc === 'STORE').slice();
  host.innerHTML = rows.length ? '<div data-t></div>' : emptyState('history', 'No store movements yet');
  if (!rows.length) return;
  const t = dataTable({
    rows, pageSize: 25, sort: { key: 'at', dir: 'desc' }, columns: [
      { key: 'at', label: 'When', render: (m) => fmtDateTime(m.at) },
      { key: 'item', label: 'Item', value: (m) => item(m.kitId)?.name, render: (m) => `<div class="inv-tbl-med"><div class="inv-tbl-ic">${labArt(item(m.kitId), 'sm')}</div><span>${esc(item(m.kitId)?.name)}</span></div>` },
      { key: 'type', label: 'What', value: (m) => MOVE[m.type]?.label, render: (m) => pillHTML(MOVE[m.type]?.label || m.type, MOVE[m.type]?.tone === 'success' ? 'ok' : MOVE[m.type]?.tone === 'danger' ? 'danger' : MOVE[m.type]?.tone === 'warning' ? 'warn' : 'neutral') },
      { key: 'qty', label: 'Qty', align: 'right', render: (m) => `<b class="${m.qty > 0 ? 'text-success' : ''}">${m.qty > 0 ? '+' : ''}${m.qty}</b> <span class="muted small">${esc(item(m.kitId)?.unit)}s</span>` },
      { key: 'lot', label: 'Lot', value: (m) => lot(m.lotId)?.lot || '', render: (m) => (m.lotId ? `${lotChip(lot(m.lotId))}` : '—') },
      { key: 'ref', label: 'Reference', render: (m) => `<span class="mono small">${esc(m.ref)}</span>` },
      { key: 'by', label: 'By', value: (m) => userName(m.by) }
    ]
  });
  host.querySelector('[data-t]').appendChild(t.el);
}
