// Store Log — what left the Central Store (or came back), to which place, who gave it, who received it,
// and the store stock of that item just before and just after. Read straight from the stock ledgers (see ../store-log.js).
import { storeLog, KIND } from '../store-log.js';
import { ITEM_TYPES, typeLabel, places } from '../stock-items.js';
import { emptyState, downloadCSV } from '../components.js';
import { toast } from '../notifications.js';
import { esc, icon, refreshIcons, fmtNum, fmtDate, ymd, debounce } from '../utils.js';
import { zoneSVG, pillHTML, medFormSVG, labKindSVG } from '../store-svg.js';
import { store } from '../data-service.js';

const PERIODS = [['today', 'Today'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['all', 'All time']];
const PAGE = 120;
const time = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
const dayLabel = (d) => { const t = ymd(); const y = ymd(new Date(Date.now() - 86400000)); return d === t ? 'Today' : d === y ? 'Yesterday' : fmtDate(d); };
const fromFor = (p) => (p === 'all' ? '' : p === 'today' ? ymd() : ymd(new Date(Date.now() - (Number(p) - 1) * 86400000)));

const rowThumb = (x) => {
  if (x.kitId) {
    const k = store.get('labKits', x.kitId);
    return k ? labKindSVG(k.kind, { size: 'sm', name: k.name }) : '';
  }
  const m = store.get('medicines', x.medicineId);
  return m ? medFormSVG(m, m.category, { size: 'sm', name: m.brandName, genericName: m.genericName, itemType: m.itemType }) : '';
};

export function render(view, params, query) {
  const st = { period: query.item ? 'all' : (query.period || '7'), place: query.place || '', kind: query.kind || '', q: '', item: query.item || '', limit: PAGE };
  const placeOpts = places().filter((l) => l.type !== 'TRANSIT' && l.type !== 'STORE');

  const rows = () => {
    const q = st.q.toLowerCase();
    return storeLog({ from: fromFor(st.period), item: st.item || undefined, place: st.place && st.place !== 'SUPPLIER' ? st.place : undefined, kind: st.place === 'SUPPLIER' ? 'SUPPLIER' : st.kind || undefined })
      .filter((x) => !q || [x.name, x.toName, x.givenBy, x.receivedBy, x.ref, ...(x.batches || [])].join(' ').toLowerCase().includes(q));
  };

  const qtyCell = (x) => `<strong class="mono ${x.kind === 'BACK' ? 'text-success' : ''}">${x.kind === 'BACK' ? '+' : '−'}${fmtNum(x.qty)}</strong> <span class="muted">${esc(x.unitText(x.qty).replace(/^\S+\s/, ''))}</span>${x.packs ? `<div class="cell-sub">${esc(x.packs)}</div>` : ''}`;
  const whoCell = (x) => {
    const got = x.receivedBy
      ? `${esc(x.receivedBy)}${x.receivedAt && x.kind !== 'BACK' && x.receivedAt !== x.at ? ` <span class="muted">· ${ymd(x.receivedAt) === ymd(x.at) ? time(x.receivedAt) : fmtDate(x.receivedAt) + ' ' + time(x.receivedAt)}</span>` : ''}`
      : x.status === 'On the way' ? pillHTML('On the way — not confirmed yet', 'warn', 'truck')
        : x.status ? `<span class="muted">${esc(x.status)}</span>` : '<span class="muted">—</span>';
    return `<div><span class="muted small">Gave</span> ${esc(x.givenBy)}</div><div><span class="muted small">Got</span> ${got}</div>${x.status === 'Less arrived' ? `<div class="mt-1">${pillHTML('Less arrived', 'danger', 'alert-triangle')}</div>` : ''}`;
  };
  const stockCell = (x) => `<span class="mono">${fmtNum(x.before)}</span> <span class="muted">→</span> <strong class="mono">${fmtNum(x.after)}</strong>`;
  const refCell = (x) => (x.href ? `<a class="mono small" href="${x.href}">${esc(x.ref)}</a>` : `<span class="mono small">${esc(x.ref || '—')}</span>`);
  const typeTag = (t) => (ITEM_TYPES[t] ? `<span class="type-tag t-${t.toLowerCase()}">${icon(ITEM_TYPES[t].icon)}${typeLabel(t)}</span>` : '');

  view.innerHTML = `
    <div class="page-head inv-top-bar">
      <div><p class="muted" style="margin:0">Every time stock leaves the Central Store or comes back — destination, staff handover, confirmation status, and exact store balance before and after.</p></div>
      <div class="page-actions"><button class="btn btn-secondary" data-export>${icon('download')}Export CSV</button></div>
    </div>

    <section class="inv-zones" data-zones aria-label="Store movement summary"></section>

    <section class="inv-workbench card">
      <div class="inv-seg-header">
        <div class="inv-seg-tabs" data-periods role="tablist">
          ${PERIODS.map(([v, l]) => `<button type="button" class="inv-seg-tab ${st.period === v ? 'active' : ''}" data-p="${v}">${l}</button>`).join('')}
        </div>
        <div class="small muted" data-sum style="padding:8px 0"></div>
      </div>

      <div class="toolbar inv-toolbar">
        <div class="search">${icon('search')}<input class="input" type="search" placeholder="Search item, batch/lot, staff, place or ref…" data-q></div>
        <select class="input" data-place style="max-width:200px"><option value="">All places</option>${placeOpts.map((l) => `<option value="${l.id}" ${st.place === l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}<option value="SUPPLIER" ${st.place === 'SUPPLIER' ? 'selected' : ''}>Supplier (returns)</option></select>
        <select class="input" data-kind style="max-width:190px"><option value="">Sent and returned</option>${Object.entries(KIND).map(([k, v]) => `<option value="${k}" ${st.kind === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
        <span data-itemchip></span>
      </div>
      <div data-list></div>
    </section>`;

  function draw() {
    const all = rows();
    const list = all.slice(0, st.limit);
    const out = all.filter((x) => x.kind === 'OUT');
    const back = all.filter((x) => x.kind === 'BACK');
    const placesHit = new Set(out.map((x) => x.toId)).size;
    const onWay = all.filter((x) => x.status === 'On the way').length;

    view.querySelector('[data-zones]').innerHTML = `
      <div class="inv-zone-card static">
        <div class="inv-zone-ic tone-navy">${zoneSVG('batches')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Handover Entries</span><strong class="inv-zone-val">${fmtNum(all.length)}</strong><span class="inv-zone-sub">Ledger-verified movements</span></div>
      </div>
      <div class="inv-zone-card static">
        <div class="inv-zone-ic tone-teal">${zoneSVG('store')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Sent Out</span><strong class="inv-zone-val">${fmtNum(out.length)}</strong><span class="inv-zone-sub">To ${fmtNum(placesHit)} hospital ${placesHit === 1 ? 'place' : 'places'}</span></div>
      </div>
      <div class="inv-zone-card static">
        <div class="inv-zone-ic tone-ok">${zoneSVG('refund')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Sent Back to Store</span><strong class="inv-zone-val">${fmtNum(back.length)}</strong><span class="inv-zone-sub">Unused returns logged</span></div>
      </div>
      <div class="inv-zone-card static">
        <div class="inv-zone-ic ${onWay ? 'tone-warn' : 'tone-neutral'}">${zoneSVG('inTransit')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">On the Way</span><strong class="inv-zone-val">${fmtNum(onWay)}</strong><span class="inv-zone-sub">${onWay ? 'Awaiting place confirmation' : 'All arrivals confirmed'}</span></div>
      </div>`;

    view.querySelector('[data-sum]').innerHTML = all.length
      ? `<strong>${fmtNum(all.length)}</strong> line${all.length === 1 ? '' : 's'}${onWay ? ` · <span class="text-warning"><strong>${onWay}</strong> unconfirmed</span>` : ''}`
      : '0 entries';

    const ic = view.querySelector('[data-itemchip]');
    ic.innerHTML = st.item ? `<button type="button" class="inv-form-pill active" data-clearitem title="Show all items">${esc(all[0]?.name || 'This item')} ${icon('x')}</button>` : '';
    ic.querySelector('[data-clearitem]')?.addEventListener('click', () => { st.item = ''; st.limit = PAGE; draw(); });

    const host = view.querySelector('[data-list]');
    if (!all.length) {
      host.innerHTML = emptyState('history', 'Nothing in this period', 'Stock sent from the store to the pharmacy, wards, departments or the lab shows here automatically.');
      refreshIcons(view);
      return;
    }

    let day = '';
    const body = list.map((x) => {
      const d = ymd(x.at);
      const head = d !== day ? `<tr class="slog-day"><td colspan="7">${dayLabel(d)}</td></tr>` : '';
      day = d;
      return `${head}<tr>
        <td class="mono ws-nowrap">${time(x.at)}</td>
        <td><div class="inv-tbl-med"><div class="inv-tbl-ic">${rowThumb(x)}</div><div><div class="cell-main"><a href="#/store-log?item=${encodeURIComponent(x.item)}" title="Filter to this item">${esc(x.name)}</a></div><div class="cell-sub">${typeTag(x.type)}${x.batches.length ? ` · ${x.kitId ? 'Lot' : 'Batch'} ${esc(x.batches.join(', '))}` : ''}</div></div></div></td>
        <td class="ta-right ws-nowrap">${qtyCell(x)}</td>
        <td><div class="cell-main">${x.kind === 'BACK' ? '<span class="muted small">From</span> ' : x.kind === 'SUPPLIER' ? '<span class="muted small">To supplier</span> ' : ''}${esc(x.toName)}</div>${x.kind !== 'OUT' ? `<div class="cell-sub">${KIND[x.kind].label}</div>` : ''}</td>
        <td class="small">${whoCell(x)}</td>
        <td class="ta-right ws-nowrap">${stockCell(x)}</td>
        <td>${refCell(x)}</td></tr>`;
    }).join('');

    host.innerHTML = `<div class="table-scroll"><table class="table dense slog-table"><thead><tr><th>Time</th><th>Item</th><th class="ta-right">Qty</th><th>Destination</th><th>Handover</th><th class="ta-right" title="Store stock just before and just after">Store stock</th><th>Ref</th></tr></thead><tbody>${body}</tbody></table></div>
      ${all.length > list.length ? `<div class="ta-center" style="padding:12px"><button class="btn btn-secondary btn-sm" data-more>Show ${Math.min(PAGE, all.length - list.length)} more (${fmtNum(all.length - list.length)} left)</button></div>` : ''}`;
    host.querySelector('[data-more]')?.addEventListener('click', () => { st.limit += PAGE; draw(); });
    refreshIcons(view);
  }

  view.querySelector('[data-periods]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    st.period = b.dataset.p; st.limit = PAGE;
    view.querySelectorAll('[data-p]').forEach((x) => x.classList.toggle('active', x === b));
    draw();
  });
  view.querySelector('[data-q]').addEventListener('input', debounce((e) => { st.q = e.target.value.trim(); st.limit = PAGE; draw(); }, 150));
  view.querySelector('[data-place]').onchange = (e) => { st.place = e.target.value; st.limit = PAGE; draw(); };
  view.querySelector('[data-kind]').onchange = (e) => { st.kind = e.target.value; st.limit = PAGE; draw(); };
  view.querySelector('[data-export]').onclick = () => {
    const all = rows();
    downloadCSV(`store-log-${ymd()}.csv`, ['Date', 'Time', 'Direction', 'Item', 'Type', 'Batch / lot', 'Qty', 'Unit', 'Place', 'Given by', 'Received by', 'Received at', 'Status', 'Store stock before', 'Store stock after', 'Reference'],
      all.map((x) => [ymd(x.at), time(x.at), KIND[x.kind].label, x.name, typeLabel(x.type), x.batches.join(' '), x.qty, x.unitText(x.qty).replace(/^\S+\s/, ''), x.toName, x.givenBy, x.receivedBy || '', x.receivedAt ? `${ymd(x.receivedAt)} ${time(x.receivedAt)}` : '', x.status || '', x.before, x.after, x.ref]));
    toast('Store log exported.');
  };
  draw();
}
