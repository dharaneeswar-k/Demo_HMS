// Pharmacy Dashboard — counter KPIs from bills/payments plus stock alerts from inventory.
import { store } from '../data-service.js';
import { currentUser, can } from '../auth.js';
import { medicineStockMap, stockStatus, batchStatus, batchBalance, daysUntil, medName, userName } from '../calculations.js';
import { daySummary, businessDate, dailySalesSeries, hourlySeries, topSelling, outstandingBills, billModeLabel, closingFor, pendingClosings } from '../pharmacy-calc.js';
import { card, chart, emptyState, destroyCharts } from '../components.js';
import { esc, icon, fmtINR, fmtNum, fmtDate, refreshIcons } from '../utils.js';
import { canDecideReturn } from '../pharmacy-services.js';
import { medFormSVG, zoneSVG, pillHTML, statePillFor, classifyStorage } from '../store-svg.js';

export function render(view, params, query) {
  const user = currentUser();
  let date = query.date || businessDate();
  const draw = () => {
    destroyCharts();
    const s = daySummary(date);
    const outstanding = outstandingBills();
    const myClose = closingFor(date, user.id);
    const tasks = [];
    const pc = store.all('cancellations').filter((c) => c.status === 'PENDING');
    const pr = store.all('pReturns').filter((r) => canDecideReturn(r, user));
    if (can('pharmacy.cancel') && pc.length) tasks.push(`<a class="inv-prompt is-warn" style="margin:0" href="#/pharmacy/bills/${pc[0].billId}">${icon('circle-slash')}<span><strong>${pc.length}</strong> cancellation request(s)</span></a>`);
    if (pr.length) tasks.push(`<a class="inv-prompt is-warn" style="margin:0" href="#/pharmacy/returns?focus=${pr[0].id}">${icon('undo-2')}<span><strong>${pr.length}</strong> refund(s) to verify</span></a>`);
    const myPend = pendingClosings().filter((p) => can('pharmacy.closing.all') || p.cashierId === user.id);
    if (myPend.length) tasks.push(`<a class="inv-prompt is-warn" style="margin:0" href="#/pharmacy/closing?date=${myPend[0].date}&cashier=${myPend[0].cashierId}">${icon('calendar-x')}<span><strong>${myPend.length}</strong> pending closing(s)</span></a>`);

    const digitalNet = s.byMode.UPI.net + s.byMode.CARD.net + s.byMode.OTHER.net;

    view.innerHTML = `
      <div class="page-head inv-top-bar">
        <div>
          <p class="muted" style="margin:0"><strong>${fmtDate(date)}</strong> · ${date === businessDate() ? 'Live business day' : 'Historical business day'} · ${myClose ? `Counter closed (${esc(myClose.id)})` : 'Counter open'}</p>
        </div>
        <div class="page-actions">
          <input type="date" class="input" style="width:auto" data-date value="${date}" max="${businessDate()}">
          ${can('pharmacy.bill') ? `<a class="btn btn-primary" href="#/pharmacy/bill">${icon('plus')}Pharmacy Sale</a>` : ''}
          <a class="btn btn-secondary" href="#/pharmacy/closing?date=${date}">${icon('lock')}Daily Closing</a>
        </div>
      </div>

      ${tasks.length ? `<div class="row mb-2" style="gap:10px;flex-wrap:wrap">${tasks.join('')}</div>` : ''}

      <section class="inv-zones" aria-label="Sales overview">
        <a class="inv-zone-card" href="#/pharmacy/bills?date=${date}">
          <div class="inv-zone-ic tone-teal">${zoneSVG('posCart')}</div>
          <div class="inv-zone-body">
            <span class="inv-zone-lbl">Total Sales</span>
            <strong class="inv-zone-val">${fmtINR(s.sales, true)}</strong>
            <span class="inv-zone-sub">Net of returns ${fmtINR(s.netSales, true)}</span>
          </div>
        </a>
        <div class="inv-zone-card static">
          <div class="inv-zone-ic tone-ok">${zoneSVG('cashNote')}</div>
          <div class="inv-zone-body">
            <span class="inv-zone-lbl">Cash Collections</span>
            <strong class="inv-zone-val">${fmtINR(s.byMode.CASH.net, true)}</strong>
            <span class="inv-zone-sub">${s.byMode.CASH.refunds ? `After ${fmtINR(s.byMode.CASH.refunds)} refunds` : 'Counter drawer net'}</span>
          </div>
        </div>
        <div class="inv-zone-card static">
          <div class="inv-zone-ic tone-navy">${zoneSVG('upiScan')}</div>
          <div class="inv-zone-body">
            <span class="inv-zone-lbl">UPI, Card &amp; Other</span>
            <strong class="inv-zone-val">${fmtINR(digitalNet, true)}</strong>
            <span class="inv-zone-sub">UPI ${fmtINR(s.byMode.UPI.net, true)} · Card ${fmtINR(s.byMode.CARD.net, true)}</span>
          </div>
        </div>
        <a class="inv-zone-card" href="#/pharmacy/bills?status=PENDING">
          <div class="inv-zone-ic ${s.pending || s.refunds ? 'tone-warn' : 'tone-ok'}">${zoneSVG('refund')}</div>
          <div class="inv-zone-body">
            <span class="inv-zone-lbl">Pending &amp; Refunds</span>
            <strong class="inv-zone-val">${fmtINR(s.pending + s.refunds, true)}</strong>
            <span class="inv-zone-sub">Due ${fmtINR(outstanding.reduce((t, b) => t + b.balanceDue, 0), true)} · ${s.returnCount} return(s)</span>
          </div>
        </a>
      </section>

      <section class="grn-pipe-bar ph-mode-bar" aria-label="Daily counter counters">
        <a class="grn-pipe-seg" href="#/pharmacy/bills?date=${date}"><span class="grn-pipe-title">Active Bills</span><div class="grn-pipe-row"><strong class="grn-pipe-num">${fmtNum(s.liveBills)}</strong><span class="muted tiny">${s.billCount} total</span></div></a>
        <div class="grn-pipe-seg"><span class="grn-pipe-title">Units Dispensed</span><div class="grn-pipe-row"><strong class="grn-pipe-num">${fmtNum(s.unitsDispensed)}</strong><span class="muted tiny">On live bills</span></div></div>
        <div class="grn-pipe-seg"><span class="grn-pipe-title">UPI Net</span><div class="grn-pipe-row"><strong class="grn-pipe-num">${fmtINR(s.byMode.UPI.net, true)}</strong></div></div>
        <div class="grn-pipe-seg"><span class="grn-pipe-title">Card Net</span><div class="grn-pipe-row"><strong class="grn-pipe-num">${fmtINR(s.byMode.CARD.net, true)}</strong></div></div>
        <a class="grn-pipe-seg" href="#/pharmacy/returns"><span class="grn-pipe-title">Returns Value</span><div class="grn-pipe-row"><strong class="grn-pipe-num ${s.returns ? 'is-warn' : ''}">${fmtINR(s.returns, true)}</strong></div></a>
        <a class="grn-pipe-seg" href="#/pharmacy/bills?status=CANCELLED"><span class="grn-pipe-title">Cancelled Bills</span><div class="grn-pipe-row"><strong class="grn-pipe-num ${s.cancelledBills ? 'is-warn' : ''}">${fmtNum(s.cancelledBills)}</strong><span class="muted tiny">${fmtINR(s.cancelledValue, true)}</span></div></a>
      </section>

      <section class="inv-workbench card mb-2">
        <header class="card-head">
          <div><h2>Purchase Cost vs Sales Margin</h2><p class="muted small">PTR cost of dispensed units against billed value (net of returns).</p></div>
          <a class="btn btn-secondary btn-sm" href="#/reports?r=purchase-vs-sales">Daily report ${icon('arrow-right')}</a>
        </header>
        <div class="ph-pvs-grid">
          <div class="ph-pvs-tile"><span>Stock Received Today</span><strong>${fmtINR(s.purchases, true)}</strong><small>Posted supplier bills</small></div>
          <div class="ph-pvs-tile"><span>Cost of Goods Sold</span><strong>${fmtINR(s.cost, true)}</strong><small>At purchase rate (PTR)</small></div>
          <div class="ph-pvs-tile"><span>Billed Sales (MRP)</span><strong>${fmtINR(s.salesIncGst, true)}</strong><small>${fmtINR(s.salesExGst, true)} excl. GST</small></div>
          <div class="ph-pvs-tile is-margin"><span>Gross Margin</span><strong>${fmtINR(s.margin, true)}</strong><small>${s.marginPct}% of sales excl. GST</small></div>
        </div>
        <div class="ph-split-bar">
          ${[['PATIENT', 'Registered Patients', 'id-card'], ['WALKIN', 'Walk-in Customers', 'footprints']].map(([k, l, ic]) =>
            `<div class="ph-split-chip">${icon(ic)}<div class="grow"><span>${l}</span><strong>${fmtINR(s.bySale[k].sales)}</strong></div><span class="grn-pill is-neutral">${s.bySale[k].bills} bill(s)</span></div>`
          ).join('')}
        </div>
      </section>

      <div class="grid grid-3-1">
        ${card('Daily Sales — last 14 days', '<div class="chart-box"><canvas id="ph-daily"></canvas></div>')}
        ${card('Payment Mode Distribution', '<div class="chart-box"><canvas id="ph-modes"></canvas></div>', { sub: 'Net collections for the day' })}
      </div>
      <div class="grid grid-3-1 mt-2">
        ${card('Hourly Billing Trend', '<div class="chart-box sm"><canvas id="ph-hour"></canvas></div>')}
        ${card('Top-Selling Items', '<div data-top></div>', { sub: 'Last 30 days by value' })}
      </div>

      ${card('Recent Pharmacy Bills', '<div data-recent></div>', { cls: 'flush mt-2', actions: `<a class="btn btn-ghost btn-sm" href="#/pharmacy/bills">All bills ${icon('arrow-right')}</a>` })}

      <div class="grid grid-3 mt-2">
        ${card('Low-Stock Items', '<div data-low></div>', { cls: 'flush' })}
        ${card('Out-of-Stock Items', '<div data-oos></div>', { cls: 'flush' })}
        ${card('Near-Expiry Alerts', '<div data-nex></div>', { cls: 'flush' })}
      </div>`;

    view.querySelector('[data-date]').onchange = (e) => { date = e.target.value || businessDate(); draw(); };

    const ds = dailySalesSeries(14, date);
    chart(view.querySelector('#ph-daily'), {
      type: 'bar', data: {
        labels: ds.map((x) => fmtDate(x.date).slice(0, 6)),
        datasets: [
          { type: 'bar', label: 'Sales (₹)', data: ds.map((x) => x.sales), backgroundColor: ds.map((x) => (x.date === date ? '#0F2C44' : '#0A7C86')), borderRadius: 2, yAxisID: 'y' },
          { type: 'line', label: 'Bills', data: ds.map((x) => x.bills), borderColor: '#C27C0E', backgroundColor: '#C27C0E', tension: 0.3, yAxisID: 'y1', pointRadius: 3 }
        ]
      },
      options: { scales: { y: { beginAtZero: true, ticks: { callback: (v) => '₹' + fmtNum(v) } }, y1: { beginAtZero: true, position: 'right', grid: { display: false }, ticks: { precision: 0 } }, x: { grid: { display: false } } }, plugins: { legend: { position: 'top', align: 'end' } } }
    });

    const modes = ['CASH', 'UPI', 'CARD', 'OTHER'].filter((m) => s.byMode[m].net > 0);
    chart(view.querySelector('#ph-modes'), {
      type: 'doughnut',
      data: { labels: modes.map((m) => m[0] + m.slice(1).toLowerCase()), datasets: [{ data: modes.map((m) => s.byMode[m].net), backgroundColor: ['#1E7B45', '#1D5FB4', '#6E56CF', '#C27C0E'], borderColor: '#fff', borderWidth: 2 }] },
      options: { cutout: '60%', plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: (c) => ` ${c.label}: ${fmtINR(c.raw)}` } } } }
    });

    const hs = hourlySeries(date); const hrs = Array.from({ length: 15 }, (_, i) => i + 8);
    chart(view.querySelector('#ph-hour'), {
      type: 'line',
      data: { labels: hrs.map((h) => `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`), datasets: [{ label: 'Bills', data: hrs.map((h) => hs[h].bills), borderColor: '#0A7C86', backgroundColor: 'rgba(4,151,148,.12)', fill: true, tension: 0.3 }, { label: 'Sales ₹', data: hrs.map((h) => hs[h].sales), borderColor: '#0F2C44', yAxisID: 'y1', tension: 0.3, pointRadius: 2 }] },
      options: { scales: { y: { beginAtZero: true, ticks: { precision: 0 } }, y1: { beginAtZero: true, position: 'right', grid: { display: false } }, x: { grid: { display: false } } }, plugins: { legend: { position: 'top', align: 'end' } } }
    });

    const top = topSelling(30, 8); const max = top[0]?.[1].value || 1;
    view.querySelector('[data-top]').innerHTML = top.length ? `<ul class="list-plain">${top.map(([id, x]) => {
      const m = store.get('medicines', id);
      return `<li class="list-row"><div class="inv-tbl-ic" style="margin-right:8px">${m ? medFormSVG(m, m.category, { size: 'sm' }) : ''}</div><div style="flex:1;min-width:0"><a class="cell-main" href="#/inventory/${id}">${esc(medName(id))}</a><div class="bar mt-1"><span style="width:${x.value / max * 100}%"></span></div></div><div class="ta-right"><strong>${fmtINR(x.value, true)}</strong><div class="cell-sub">${fmtNum(x.qty)} units</div></div></li>`;
    }).join('')}</ul>` : emptyState('pill', 'No sales yet');

    const recent = [...store.all('bills')].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8);
    view.querySelector('[data-recent]').innerHTML = `<table class="table dense"><thead><tr><th>Bill</th><th>Time</th><th>Customer</th><th>Patient ID</th><th>Cashier</th><th>Mode</th><th class="ta-right">Amount</th><th>Status</th></tr></thead><tbody>${recent.map((b) => `<tr class="clickable" onclick="location.hash='#/pharmacy/bills/${b.id}'"><td class="mono strong">${b.id}</td><td>${new Date(b.at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</td><td>${esc(b.patientName)}</td><td class="mono small">${esc(b.uhid || 'Walk-in')}</td><td>${esc(userName(b.cashierId))}</td><td class="small">${esc(billModeLabel(b))}</td><td class="ta-right strong mono">${fmtINR(b.grandTotal)}</td><td>${statePillFor(b.status)}</td></tr>`).join('')}</tbody></table>`;

    const map = medicineStockMap(); const meds = store.all('medicines').filter((m) => m.active);
    const list = (rows, empty) => (rows.length ? `<ul class="list-plain" style="padding:0 16px">${rows.join('')}</ul>` : emptyState('check-circle-2', empty));
    view.querySelector('[data-low]').innerHTML = list(meds.filter((m) => stockStatus(m, map[m.id].available) === 'LOW_STOCK').slice(0, 8).map((m) => `<li class="list-row"><div class="inv-tbl-med"><div class="inv-tbl-ic">${medFormSVG(m, m.category, { size: 'sm' })}</div><a href="#/inventory/${m.id}">${esc(m.brandName)}</a></div><span class="text-warning strong">${map[m.id].available} / ${m.reorderLevel}</span></li>`), 'No low-stock items');
    view.querySelector('[data-oos]').innerHTML = list(meds.filter((m) => stockStatus(m, map[m.id].available) === 'OUT_OF_STOCK').slice(0, 8).map((m) => `<li class="list-row"><div class="inv-tbl-med"><div class="inv-tbl-ic">${medFormSVG(m, m.category, { size: 'sm' })}</div><a href="#/inventory/${m.id}">${esc(m.brandName)}</a></div>${statePillFor('OUT_OF_STOCK')}</li>`), 'Nothing out of stock');
    view.querySelector('[data-nex]').innerHTML = list(store.all('batches').filter((b) => ['NEAR_EXPIRY', 'EXPIRED'].includes(batchStatus(b))).sort((a, b) => (a.expiryDate || '9999').localeCompare(b.expiryDate || '9999')).slice(0, 8).map((b) => {
      const m = store.get('medicines', b.medicineId);
      const d = b.expiryDate ? daysUntil(b.expiryDate) : 999;
      return `<li class="list-row"><div class="inv-tbl-med"><div class="inv-tbl-ic">${m ? medFormSVG(m, m.category, { size: 'sm', cold: classifyStorage(m.storage).key === 'cold' }) : ''}</div><div><a class="mono" href="#/batches/${b.id}">${esc(b.batchNo)}</a><div class="cell-sub">${esc(medName(b.medicineId))} · ${batchBalance(b.id)} units</div></div></div>${pillHTML(d < 0 ? 'Expired' : d + ' d', d < 0 ? 'danger' : 'warn')}</li>`;
    }), 'No expiry risks');

    refreshIcons(view);
  };
  draw();
}
