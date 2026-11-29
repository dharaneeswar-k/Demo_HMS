// Approvals inbox — every decision waiting for the manager/owner in one unified queue.
import { currentUser } from '../auth.js';
import { approvalItems, APPROVAL_TYPES } from '../approvals.js';
import { emptyState } from '../components.js';
import { esc, icon, fmtINR, fmtNum, relTime, refreshIcons } from '../utils.js';
import { zoneSVG, pillHTML } from '../store-svg.js';

export function render(view, params, query) {
  const items = approvalItems(currentUser());
  const types = Object.keys(APPROVAL_TYPES).filter((t) => items.some((i) => i.type === t));
  let tab = query.type && types.includes(query.type) ? query.type : 'ALL';
  const urgCount = items.filter((i) => i.tone === 'danger').length;
  const totalAmt = items.reduce((t, i) => t + (Number(i.amount) || 0), 0);

  view.innerHTML = `
    <div class="page-head inv-top-bar">
      <div><p class="muted" style="margin:0">Every transaction waiting for owner or manager sign-off, prioritised by urgency. Open an item to review and approve or reject.</p></div>
    </div>

    <section class="inv-zones" aria-label="Approvals overview">
      <button type="button" class="inv-zone-card ${tab === 'ALL' ? 'active' : ''}" data-t="ALL">
        <div class="inv-zone-ic ${items.length ? 'tone-warn' : 'tone-ok'}">${zoneSVG('requests')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Waiting Decision</span><strong class="inv-zone-val">${fmtNum(items.length)}</strong><span class="inv-zone-sub">${items.length ? 'Across all queues' : 'Queue clear'}</span></div>
      </button>
      <div class="inv-zone-card static">
        <div class="inv-zone-ic ${urgCount ? 'tone-danger' : 'tone-neutral'}">${zoneSVG('alerts')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Urgent Items</span><strong class="inv-zone-val">${fmtNum(urgCount)}</strong><span class="inv-zone-sub">${urgCount ? 'High priority sign-offs' : 'No critical escalations'}</span></div>
      </div>
      <div class="inv-zone-card static">
        <div class="inv-zone-ic tone-teal">${zoneSVG('analytics')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Pending Exposure</span><strong class="inv-zone-val">${fmtINR(totalAmt, true)}</strong><span class="inv-zone-sub">Combined approval value</span></div>
      </div>
      <div class="inv-zone-card static">
        <div class="inv-zone-ic tone-purple">${zoneSVG('closing')}</div>
        <div class="inv-zone-body"><span class="inv-zone-lbl">Approval Streams</span><strong class="inv-zone-val">${fmtNum(types.length)}</strong><span class="inv-zone-sub">Active categories</span></div>
      </div>
    </section>

    <section class="inv-workbench card">
      <div class="inv-seg-header">
        <div class="inv-seg-tabs" data-tabs role="tablist">
          ${[{ id: 'ALL', label: 'All queues', count: items.length }, ...types.map((t) => ({ id: t, label: APPROVAL_TYPES[t].label, count: items.filter((i) => i.type === t).length }))].map((x) =>
            `<button type="button" class="inv-seg-tab ${tab === x.id ? 'active' : ''}" data-t="${x.id}">${esc(x.label)} <span class="inv-cnt ${x.id === 'ALL' && urgCount ? 'danger' : ''}">${x.count}</span></button>`
          ).join('')}
        </div>
      </div>
      <div data-list></div>
    </section>`;

  const draw = () => {
    view.querySelectorAll('[data-t]').forEach((b) => b.classList.toggle('active', b.dataset.t === tab));
    const list = items.filter((i) => tab === 'ALL' || i.type === tab);
    view.querySelector('[data-list]').innerHTML = list.length ? `<div class="todo-list">${list.map((a) => `
      <a class="todo" href="${a.href}">
        <span class="todo-ic sev-${a.tone === 'danger' ? 'critical' : a.tone}">${icon(APPROVAL_TYPES[a.type].icon)}</span>
        <span class="todo-txt">
          <strong>${esc(a.title)}</strong>
          <small>${esc(a.detail)}</small>
          <small>From ${esc(a.who)} · ${relTime(a.at)}</small>
        </span>
        ${pillHTML(APPROVAL_TYPES[a.type].label, a.tone === 'danger' ? 'danger' : a.tone === 'warning' ? 'warn' : 'info')}
        ${a.amount != null ? `<span class="todo-amt mono">${fmtINR(a.amount)}</span>` : ''}
        <span class="btn ${a.tone === 'danger' ? 'btn-primary' : 'btn-secondary'} btn-sm">${esc(a.action)}</span>
      </a>`).join('')}</div>`
      : emptyState('check-circle-2', 'All caught up', 'There is nothing waiting for your approval.');
    refreshIcons(view);
  };

  view.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => { tab = b.dataset.t; draw(); }; });
  draw();
}
