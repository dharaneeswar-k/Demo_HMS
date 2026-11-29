import { store } from '../data-service.js';
import { currentUser, can, roleLabel } from '../auth.js';
import { inventoryKPIs, grnKPIs, monthlyInOut, categoryDistribution, fastMovers, medicineStockMap, stockStatus, batchStatus, batchBalance, daysUntil, medName, supplierName, userName, grnTotals, ledger } from '../calculations.js';
import { card, badge, chart, destroyCharts, PALETTE, movementBadge, emptyState } from '../components.js';
import { esc, icon, fmtNum, fmtCompactINR, fmtINR, fmtDate, relTime, refreshIcons } from '../utils.js';
import { daySummary, businessDate, pendingClosings } from '../pharmacy-calc.js';
import { zoneSVG, medFormSVG, classifyStorage } from '../store-svg.js';

export function render(view) {
  destroyCharts();
  const u = currentUser();
  const k = inventoryKPIs();
  const g = grnKPIs();
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const tasks = [];
  const myDrafts = store.all('grns').filter((x) => ['DRAFT', 'VALIDATION_REQUIRED'].includes(x.status) && (x.receivedBy === u.id || can('grn.verify')));
  if (myDrafts.length) tasks.push({ n: myDrafts.length, t: 'GRN draft(s) to complete', href: '#/grn?status=DRAFT', ic: 'file-pen-line' });
  if (can('grn.verify') && g.pendingVerification) tasks.push({ n: g.pendingVerification, t: 'GRN(s) awaiting verification', href: '#/grn?status=SUBMITTED', ic: 'clipboard-check' });
  if (can('grn.approve.exceptional') && g.pendingApproval) tasks.push({ n: g.pendingApproval, t: 'exceptional GRN(s) need approval', href: '#/grn?status=PENDING_APPROVAL', ic: 'shield-alert' });
  const pendAdj = store.all('adjustments').filter((a) => a.status.startsWith('PENDING') && (a.requiresOwner ? can('adjustment.approve.exceptional') : can('adjustment.approve')) && a.requestedBy !== u.id);
  if (pendAdj.length) tasks.push({ n: pendAdj.length, t: 'stock adjustment(s) to approve', href: '#/adjustments?status=PENDING', ic: 'scale' });
  if (k.expired) tasks.push({ n: k.expired, t: 'expired batch(es) to segregate', href: '#/batches?status=EXPIRED', ic: 'calendar-x' });

  view.innerHTML = `
    <div class="page-head inv-top-bar">
      <div>
        <h2 style="margin:0;font-size:18px">${greet}, ${esc(u.name.split(' ').slice(0, u.name.startsWith('Dr') ? 2 : 1).join(' '))}</h2>
        <p class="muted small" style="margin:2px 0 0">${esc(roleLabel())} · ${tasks.length ? `<strong>${tasks.reduce((s, t) => s + t.n, 0)}</strong> operational item(s) awaiting action.` : 'All stock workflows are up to date.'}</p>
      </div>
      <div class="page-actions">
        ${can('pharmacy.bill') ? `<a class="btn btn-primary" href="#/pharmacy/bill">${icon('receipt')}Pharmacy Sale</a>` : ''}
        ${can('grn.create') ? `<a class="btn btn-secondary" href="#/grn/new">${icon('plus')}Receive Stock</a>` : ''}
        <a class="btn btn-secondary" href="#/inventory">${icon('boxes')}Stock Overview</a>
      </div>
    </div>

    ${tasks.length ? `<div class="inv-form-strip mb-2" style="border-radius:12px;border:1px solid var(--h-line-2)">${tasks.map((t) => `<a class="inv-form-pill" href="${t.href}">${icon(t.ic)}<strong>${t.n}</strong><span>${esc(t.t)}</span></a>`).join('')}</div>` : ''}

    <section class="inv-zones" aria-label="Hospital stock metrics">
      <a class="inv-zone-card" href="#/inventory">
        <div class="inv-zone-ic tone-teal">${zoneSVG('store')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Issuable Stock</span><strong class="inv-zone-val">${fmtNum(k.available)} <small>units</small></strong><span class="inv-zone-sub">${fmtNum(k.medicines)} active items · ${fmtNum(k.onHand)} on hand</span></div>
      </a>
      <a class="inv-zone-card" href="#/reports?r=current-stock">
        <div class="inv-zone-ic tone-info">${zoneSVG('analytics')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Inventory Value</span><strong class="inv-zone-val">${fmtCompactINR(k.value)}</strong><span class="inv-zone-sub">At purchase rate (PTR)</span></div>
      </a>
      <a class="inv-zone-card" href="#/inventory?status=LOW_STOCK">
        <div class="inv-zone-ic ${k.low + k.out ? 'tone-warn' : 'tone-ok'}">${zoneSVG('refill')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Low / Out of Stock</span><strong class="inv-zone-val">${fmtNum(k.low + k.out)}</strong><span class="inv-zone-sub">${k.low} low · ${k.out} out of stock</span></div>
      </a>
      <a class="inv-zone-card" href="#/batches?status=NEAR_EXPIRY">
        <div class="inv-zone-ic ${k.expired ? 'tone-danger' : k.near ? 'tone-warn' : 'tone-ok'}">${zoneSVG('vault')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Expiry Attention</span><strong class="inv-zone-val">${fmtNum(k.near + k.expired)} <small>batches</small></strong><span class="inv-zone-sub">${k.near} near (${store.settings().expiryThresholdDays}d) · ${k.expired} expired</span></div>
      </a>
    </section>

    <section class="inv-zones" aria-label="Receiving pipeline">
      <a class="inv-zone-card" href="#/grn">
        <div class="inv-zone-ic tone-teal">${zoneSVG('batches')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Today's GRNs</span><strong class="inv-zone-val">${fmtNum(g.today)}</strong><span class="inv-zone-sub">Supplier receipts logged</span></div>
      </a>
      <a class="inv-zone-card" href="#/grn?status=SUBMITTED">
        <div class="inv-zone-ic ${g.pendingVerification ? 'tone-warn' : 'tone-neutral'}">${zoneSVG('requests')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Pending Verification</span><strong class="inv-zone-val">${fmtNum(g.pendingVerification)}</strong><span class="inv-zone-sub">Awaiting manager review</span></div>
      </a>
      <a class="inv-zone-card" href="#/grn?status=PENDING_APPROVAL">
        <div class="inv-zone-ic ${g.pendingApproval ? 'tone-purple' : 'tone-neutral'}">${zoneSVG('closing')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Owner Approval</span><strong class="inv-zone-val">${fmtNum(g.pendingApproval)}</strong><span class="inv-zone-sub">Exceptional GRN variances</span></div>
      </a>
      <a class="inv-zone-card" href="#/grn?status=POSTED">
        <div class="inv-zone-ic tone-ok">${zoneSVG('cashNote')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Posted GRN Value</span><strong class="inv-zone-val">${fmtCompactINR(g.receivedValue)}</strong><span class="inv-zone-sub">${fmtNum(g.posted)} posted invoices</span></div>
      </a>
    </section>

    ${can('pharmacy.dashboard') ? (() => {
      const ps = daySummary(businessDate());
      const pc = pendingClosings();
      const last = [...store.all('closings')].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0];
      return `<section class="inv-zones" aria-label="Pharmacy today">
        <a class="inv-zone-card" href="#/pharmacy"><div class="inv-zone-ic tone-teal">${zoneSVG('posCart')}</div><div class="inv-zone-body"><span class="inv-zone-lbl">Pharmacy Sales Today</span><strong class="inv-zone-val">${fmtINR(ps.sales, true)}</strong><span class="inv-zone-sub">${ps.liveBills} live bills</span></div></a>
        <a class="inv-zone-card" href="#/pharmacy"><div class="inv-zone-ic tone-ok">${zoneSVG('upiScan')}</div><div class="inv-zone-body"><span class="inv-zone-lbl">Net Collection</span><strong class="inv-zone-val">${fmtINR(ps.netCollection, true)}</strong><span class="inv-zone-sub">Cash ${fmtINR(ps.byMode.CASH.net, true)} · UPI ${fmtINR(ps.byMode.UPI.net, true)}</span></div></a>
        <a class="inv-zone-card" href="${can('pharmacy.closing.report') ? '#/pharmacy/closing-report' : '#/pharmacy/closing'}"><div class="inv-zone-ic ${pc.length ? 'tone-warn' : 'tone-ok'}">${zoneSVG('closing')}</div><div class="inv-zone-body"><span class="inv-zone-lbl">Pending Closings</span><strong class="inv-zone-val">${fmtNum(pc.length)}</strong><span class="inv-zone-sub">Earlier business days</span></div></a>
        <a class="inv-zone-card" href="${can('pharmacy.closing.report') ? '#/pharmacy/closing-report?focus=' + (last?.id || '') : '#/pharmacy/closing'}"><div class="inv-zone-ic ${last && Math.abs(last.cashDifference) > store.ph().cashVarianceTolerance ? 'tone-danger' : 'tone-navy'}">${zoneSVG('cashNote')}</div><div class="inv-zone-body"><span class="inv-zone-lbl">Latest Closing</span><strong class="inv-zone-val">${last ? fmtDate(last.businessDate) : '—'}</strong><span class="inv-zone-sub">${last ? `${esc(userName(last.cashierId))} · var ${fmtINR(last.cashDifference)}` : 'No closing yet'}</span></div></a>
      </section>`;
    })() : ''}

    <div class="grid grid-3-1">
      ${card('Stock In vs Stock Out', '<div class="chart-box"><canvas id="ch-inout"></canvas></div>', { sub: 'Units moved per month (from the stock ledger)', actions: `<a class="btn btn-ghost btn-sm" href="#/movements">View ledger ${icon('arrow-right')}</a>` })}
      ${card('Stock Value by Category', '<div class="chart-box"><canvas id="ch-cat"></canvas></div>', { sub: 'Purchase value of on-hand stock' })}
    </div>
    <div class="grid grid-2">
      ${card('Low Stock Items', '<div id="tb-low"></div>', { cls: 'flush', actions: `<a class="btn btn-ghost btn-sm" href="#/inventory?status=LOW_STOCK">View all ${icon('arrow-right')}</a>` })}
      ${card('Near Expiry & Expired Batches', '<div id="tb-exp"></div>', { cls: 'flush', actions: `<a class="btn btn-ghost btn-sm" href="#/reports?r=near-expiry">Expiry report ${icon('arrow-right')}</a>` })}
    </div>
    <div class="grid grid-3-1">
      ${card('Recent Stock Movements', '<div id="tb-mov"></div>', { cls: 'flush', actions: `<a class="btn btn-ghost btn-sm" href="#/movements">All movements ${icon('arrow-right')}</a>` })}
      ${card('Fast Moving Medicines', '<div id="fast"></div>', { sub: 'Units issued in the last 30 days' })}
    </div>
    <div class="grid grid-1-2">
      ${card('GRN Pipeline Status', '<div class="chart-box sm"><canvas id="ch-grn"></canvas></div>')}
      ${card('Recent Stock Receipts', '<div id="tb-grn"></div>', { cls: 'flush', actions: `<a class="btn btn-ghost btn-sm" href="#/grn">All GRNs ${icon('arrow-right')}</a>` })}
    </div>`;

  const io = monthlyInOut(6);
  chart(view.querySelector('#ch-inout'), { type: 'bar', data: { labels: io.labels, datasets: [
    { label: 'Stock In', data: io.inn, backgroundColor: '#0A7C86', borderRadius: 4, maxBarThickness: 28 },
    { label: 'Stock Out', data: io.out, backgroundColor: '#0F2C44', borderRadius: 4, maxBarThickness: 28 }] },
  options: { scales: { y: { beginAtZero: true, grid: { color: '#EEF2F5' } }, x: { grid: { display: false } } }, plugins: { legend: { position: 'top', align: 'end' } } } });
  const cat = categoryDistribution();
  chart(view.querySelector('#ch-cat'), { type: 'doughnut', data: { labels: cat.map((c) => c[0]), datasets: [{ data: cat.map((c) => Math.round(c[1])), backgroundColor: PALETTE, borderWidth: 2, borderColor: '#fff' }] },
    options: { cutout: '62%', plugins: { legend: { position: 'bottom', labels: { font: { size: 11 } } }, tooltip: { callbacks: { label: (c) => ` ${c.label}: ${fmtINR(c.raw, true)}` } } } } });
  const sc = grnKPIs().statusCounts;
  const order = ['DRAFT', 'VALIDATION_REQUIRED', 'SUBMITTED', 'PENDING_APPROVAL', 'POSTED', 'REJECTED', 'CANCELLED'];
  chart(view.querySelector('#ch-grn'), { type: 'bar', data: { labels: order.map((s) => s.replace('_', ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())), datasets: [{ data: order.map((s) => sc[s]), backgroundColor: ['#8FA3B3', '#C27C0E', '#1D5FB4', '#6E56CF', '#1E7B45', '#C4281C', '#C3CED6'], borderRadius: 5 }] },
    options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#EEF2F5' } }, y: { grid: { display: false } } } } });

  const map = medicineStockMap();
  const low = store.all('medicines').filter((m) => m.active && stockStatus(m, map[m.id].available) !== 'IN_STOCK')
    .sort((a, b) => map[a.id].available / (a.reorderLevel || 1) - map[b.id].available / (b.reorderLevel || 1)).slice(0, 7);
  view.querySelector('#tb-low').innerHTML = low.length ? `<div class="table-scroll"><table class="table dense"><thead><tr><th>Item</th><th class="ta-right">Available</th><th>Level</th><th>Status</th></tr></thead><tbody>
    ${low.map((m) => { const a = map[m.id].available; const pct = Math.min(100, a / (m.reorderLevel || 1) * 100); return `<tr class="clickable" onclick="location.hash='#/inventory/${m.id}'"><td><div class="inv-tbl-med"><div class="inv-tbl-ic">${medFormSVG(m, m.category, { size: 'sm', cold: classifyStorage(m.storage).key === 'cold' })}</div><div><div class="cell-main">${esc(m.brandName)}</div><div class="cell-sub">${esc(m.genericName || m.category)}</div></div></div></td>
      <td class="ta-right"><span class="qty-pill">${fmtNum(a)}<small>/ ${m.reorderLevel} ${esc(m.unit)}</small></span></td><td style="width:110px"><div class="bar ${a === 0 ? 'danger' : 'warning'}"><span style="width:${pct}%"></span></div></td><td>${badge(stockStatus(m, a))}</td></tr>`; }).join('')}</tbody></table></div>`
    : emptyState('check-circle-2', 'No low-stock medicines', 'All items are above reorder levels.');

  const exp = store.all('batches').filter((b) => ['NEAR_EXPIRY', 'EXPIRED'].includes(batchStatus(b))).sort((a, b) => a.expiryDate.localeCompare(b.expiryDate)).slice(0, 7);
  view.querySelector('#tb-exp').innerHTML = exp.length ? `<div class="table-scroll"><table class="table dense"><thead><tr><th>Batch / Item</th><th>Expiry</th><th class="ta-right">Qty</th><th>Status</th></tr></thead><tbody>
    ${exp.map((b) => { const d = daysUntil(b.expiryDate); const m = store.get('medicines', b.medicineId); return `<tr class="clickable" onclick="location.hash='#/batches/${b.id}'"><td><div class="inv-tbl-med"><div class="inv-tbl-ic">${m ? medFormSVG(m, m.category, { size: 'sm' }) : ''}</div><div><div class="cell-main mono">${esc(b.batchNo)}</div><div class="cell-sub">${esc(medName(b.medicineId))}</div></div></div></td>
      <td>${fmtDate(b.expiryDate)}<div class="cell-sub ${d < 0 ? 'text-danger' : 'text-warning'}">${d < 0 ? `${-d} days ago` : `in ${d} days`}</div></td><td class="ta-right mono">${fmtNum(batchBalance(b.id))}</td><td>${badge(batchStatus(b))}</td></tr>`; }).join('')}</tbody></table></div>`
    : emptyState('calendar-check', 'No expiry risks', 'No batch is within the expiry threshold.');

  const mv = ledger().slice(-8).reverse();
  view.querySelector('#tb-mov').innerHTML = `<div class="table-scroll"><table class="table dense"><thead><tr><th>When</th><th>Item / Batch</th><th>Type</th><th class="ta-right">In</th><th class="ta-right">Out</th><th class="ta-right">Balance</th></tr></thead><tbody>
    ${mv.map((m) => `<tr><td class="cell-sub">${relTime(m.at)}</td><td><div class="cell-main">${esc(medName(m.medicineId))}</div><div class="cell-sub mono">${esc(store.get('batches', m.batchId)?.batchNo || '')} · ${esc(m.reference)}</div></td><td>${movementBadge(m.type)}</td>
      <td class="ta-right text-success mono">${m.qtyIn ? '+' + fmtNum(m.qtyIn) : ''}</td><td class="ta-right text-danger mono">${m.qtyOut ? '−' + fmtNum(m.qtyOut) : ''}</td><td class="ta-right strong mono">${fmtNum(m.newBalance)}</td></tr>`).join('')}</tbody></table></div>`;

  const fm = fastMovers(30, 8); const max = fm[0]?.[1] || 1;
  view.querySelector('#fast').innerHTML = fm.length ? `<ul class="list-plain">${fm.map(([id, q]) => { const m = store.get('medicines', id); return `<li class="list-row"><div style="flex:1;min-width:0"><a href="#/inventory/${id}" class="cell-main">${esc(m.brandName)}</a><div class="bar mt-1"><span style="width:${q / max * 100}%"></span></div></div><span class="qty-pill">${fmtNum(q)}<small>${esc(m.unit)}</small></span></li>`; }).join('')}</ul>`
    : emptyState('activity', 'No issues in the last 30 days');

  const rg = [...store.all('grns')].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)).slice(0, 6);
  view.querySelector('#tb-grn').innerHTML = `<div class="table-scroll"><table class="table dense"><thead><tr><th>GRN</th><th>Supplier</th><th>Received</th><th class="ta-right">Value</th><th>Status</th></tr></thead><tbody>
    ${rg.map((x) => `<tr class="clickable" onclick="location.hash='#/grn/${x.id}'"><td class="cell-main">${esc(x.id)}</td><td>${esc(supplierName(x.supplierId))}<div class="cell-sub">by ${esc(userName(x.receivedBy))}</div></td><td>${fmtDate(x.receivedAt)}</td><td class="ta-right mono">${fmtINR(grnTotals(x).grand)}</td><td>${badge(x.status)}</td></tr>`).join('')}</tbody></table></div>`;

  refreshIcons(view);
  return () => destroyCharts();
}
