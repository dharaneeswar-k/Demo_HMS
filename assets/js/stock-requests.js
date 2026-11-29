// One request flow for the whole hospital — any place can ask the Central Store for any item.
//
//   Place asks ──► Store decides (give all / give less / reject) ──► On the way ──► Place confirms what arrived
//                                                                         └─ less arrived? → flagged "short" → store resolves (found / lost)
//
// Stock really moves in the ledger: Central Store → "On the way" (LOC-90) when the store issues, "On the way" → the
// place when the place confirms. Anything that never arrives stays visible "on the way" until the store resolves it.
// Places without a login (Housekeeping) are handed stock directly by the store ("issue directly").
// Once stock is at a place, the place records what it USED: against a patient (wards, ICU, OT) or the department.
//
// Lab items (reagents, kits) keep their own lot ledger and request flow (labstock.js); requests for them made here
// are passed on to it, and the store sees both in one inbox.
import { store } from './data-service.js';
import { can } from './auth.js';
import { audit, createMovement } from './services.js';
import { notify } from './notifications.js';
import { batchBalance, batchStatus, byExpiry, isIssuable, medName, userName } from './calculations.js';
import { STORE_ID, TRANSIT_ID, LAB_PLACE_ID, place, placeName, myPlaces, usesForPatient, itemTypeOf } from './stock-items.js';
import * as LS from './labstock.js';

const now = () => new Date().toISOString();

export const STATUS = {
  REQUESTED: { label: 'Waiting for store', tone: 'warning', icon: 'inbox' },
  ISSUED: { label: 'On the way', tone: 'info', icon: 'truck' },
  RECEIVED: { label: 'Received', tone: 'success', icon: 'check-circle-2' },
  SHORT: { label: 'Received short', tone: 'danger', icon: 'alert-triangle' },
  REJECTED: { label: 'Rejected', tone: 'neutral', icon: 'x-circle' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral', icon: 'ban' }
};
export const USE_PURPOSE = { PATIENT: 'Used for a patient', DEPT: 'Department use', WASTE: 'Damaged / wasted' };

export const canAsk = (user) => can('stock.request', user);
export const canIssue = (user) => can('stock.issue', user) || can('store.transfer', user);
/** Can this user act for the place (ask, receive, record use)? */
export const worksAt = (placeId, user) => !!user && myPlaces(user).some((l) => l.id === placeId);

export const requests = (pred = () => true) => store.all('stockRequests').filter(pred).sort((a, b) => b.at.localeCompare(a.at));
export const request = (id) => store.get('stockRequests', id);
export const openForStore = () => requests((r) => r.status === 'REQUESTED' || (r.status === 'SHORT' && !r.short?.resolved));
export const onTheWay = (placeId) => requests((r) => r.status === 'ISSUED' && (!placeId || r.placeId === placeId));

// ---------------- what the store has ----------------
/** Usable units of an item in the Central Store. */
export const storeQty = (medicineId) => store.all('batches').filter((b) => b.medicineId === medicineId && isIssuable(b)).reduce((t, b) => t + Math.max(0, batchBalance(b.id, STORE_ID())), 0);
/** Earliest-expiry-first plan to give `qty` units from a location. */
export function planFrom(medicineId, qty, loc = STORE_ID()) {
  let left = Math.max(0, Math.floor(Number(qty) || 0)); const out = [];
  for (const b of store.all('batches').filter((x) => x.medicineId === medicineId && isIssuable(x) && batchBalance(x.id, loc) > 0).sort(byExpiry)) {
    if (left <= 0) break; const q = Math.min(left, batchBalance(b.id, loc)); out.push({ batchId: b.id, batchNo: b.batchNo, expiryDate: b.expiryDate, qty: q }); left -= q;
  }
  return { lines: out, short: left };
}

// ---------------- asking ----------------
/**
 * A place asks for items. lines: [{ medicineId, qty }] and/or [{ kitId, packs }] (lab items — only for the Laboratory).
 * Returns { request, labIndent } (either may be null).
 */
export function raiseRequest({ placeId, lines, urgent = false, note = '' }, user) {
  if (!canAsk(user)) throw new Error('You are not allowed to ask the store for stock.');
  const pl = place(placeId); if (!pl || !pl.active) throw new Error('Choose the place the items are for.');
  if (!worksAt(placeId, user)) throw new Error(`You can ask only for your own place. ${pl.name} is not yours.`);
  const items = (lines || []).filter((l) => l.medicineId && Math.floor(Number(l.qty)) > 0).map((l) => ({ medicineId: l.medicineId, qty: Math.floor(Number(l.qty)) }));
  const kits = (lines || []).filter((l) => l.kitId && Math.floor(Number(l.packs)) > 0);
  if (!items.length && !kits.length) throw new Error('Add at least one item and how many you need.');
  if ((lines || []).some((l) => (l.qty !== undefined && l.qty !== '' && !Number.isInteger(Number(l.qty))))) throw new Error('Quantities must be whole numbers.');
  const dup = items.find((l, i) => items.findIndex((x) => x.medicineId === l.medicineId) !== i); if (dup) throw new Error(`${medName(dup.medicineId)} is in the list twice.`);
  if (kits.length && placeId !== LAB_PLACE_ID) throw new Error('Lab items (reagents, kits) can be asked for only by the Laboratory.');
  const big = items.find((l) => l.qty > 5000); if (big) throw new Error(`${big.qty} of ${medName(big.medicineId)} looks like a mistake — check the number.`);
  let labIndent = null; let req = null;
  if (kits.length) labIndent = LS.requestStock({ lines: kits.map((l) => ({ kitId: l.kitId, packs: l.packs })), urgent, note }, user); // the lab's own flow (lots)
  if (items.length) req = store.transaction(() => {
    const id = store.nextId('stockRequests', `REQ-${new Date().getFullYear()}-`);
    const r = store.insert('stockRequests', { id, at: now(), by: user.id, placeId, urgent: !!urgent, note: String(note || '').trim(), status: 'REQUESTED',
      lines: items.map((l) => ({ medicineId: l.medicineId, qty: l.qty, givenQty: null, batches: [], gotQty: null })), labIndentId: labIndent?.id || null, issue: null, receive: null, reject: null, short: null });
    audit(user, 'STOCK_REQUESTED', 'STOCK_REQUEST', id, `${pl.name}: ${items.map((l) => `${l.qty} × ${medName(l.medicineId)}`).join(', ')}`);
    notify({ type: 'STOCK_REQUEST', category: 'Stock request', severity: urgent ? 'critical' : 'warning', title: `${urgent ? 'URGENT — ' : ''}${pl.name} asks for ${items.length} item${items.length > 1 ? 's' : ''} (${id})`,
      message: items.slice(0, 4).map((l) => `${l.qty} × ${medName(l.medicineId)}`).join(', ') + (items.length > 4 ? '…' : '') + (note ? ` — ${note}` : ''), refType: 'STOCK_REQUEST', refId: id, targetRoles: ['STORE_INCHARGE'] });
    return r;
  });
  return { request: req, labIndent };
}
export function cancelRequest(id, user) {
  const r = request(id); if (!r) throw new Error('Request not found.');
  if (r.status !== 'REQUESTED') throw new Error('Only a request the store has not acted on can be cancelled.');
  if (r.by !== user.id && !worksAt(r.placeId, user)) throw new Error('Only the place that asked can cancel it.');
  return store.transaction(() => { Object.assign(r, { status: 'CANCELLED', cancelled: { by: user.id, at: now() } }); audit(user, 'STOCK_REQUEST_CANCELLED', 'STOCK_REQUEST', id, placeName(r.placeId)); return r; });
}

// ---------------- the store decides ----------------
/** Move a FEFO plan from one location to another (one OUT + one IN per batch). */
function shift(plan, from, to, ref, user, why) {
  const at = now();
  for (const x of plan) {
    createMovement({ batchId: x.batchId, type: 'STOCK_TRANSFER_OUT', qty: x.qty, reference: ref, user, reason: why, at, locationId: from });
    createMovement({ batchId: x.batchId, type: 'STOCK_TRANSFER_IN', qty: x.qty, reference: ref, user, reason: why, at, locationId: to });
  }
}
/**
 * Issue a request. give = { [medicineId]: qty } — may be less than asked (0 = not given). Batches are taken earliest
 * expiry first. Stock leaves the store now and is "on the way" until the place confirms.
 */
export function issueRequest(id, { give = {}, note = '' } = {}, user) {
  if (!canIssue(user)) throw new Error('Only the store can issue stock.');
  const r = request(id); if (!r) throw new Error('Request not found.');
  if (r.status !== 'REQUESTED') throw new Error('This request is already handled.');
  const plans = r.lines.map((l) => {
    const q = Math.floor(Number(give[l.medicineId] ?? l.qty));
    if (!(q >= 0)) throw new Error(`Enter how many ${medName(l.medicineId)} to give (0 if none).`);
    const p = planFrom(l.medicineId, q);
    if (p.short > 0) throw new Error(`${medName(l.medicineId)}: only ${q - p.short} usable in the store.`);
    return { l, q, p };
  });
  if (!plans.some((x) => x.q > 0)) throw new Error('Nothing to give. To refuse the whole request, reject it with a reason.');
  return store.transaction(() => {
    const direct = place(r.placeId)?.receiveMode === 'DIRECT';
    for (const { l, q, p } of plans) {
      l.givenQty = q; l.batches = p.lines;
      shift(p.lines, STORE_ID(), TRANSIT_ID, r.id, user, `Issued to ${placeName(r.placeId)} (${r.id})`);
    }
    Object.assign(r, { status: 'ISSUED', issue: { by: user.id, at: now(), note: String(note || '').trim(), partial: plans.some((x) => x.q < x.l.qty) } });
    audit(user, 'STOCK_REQUEST_ISSUED', 'STOCK_REQUEST', r.id, plans.map((x) => `${medName(x.l.medicineId)} ${x.q}/${x.l.qty}`).join(', '));
    notify({ type: 'STOCK_ISSUED', category: 'Stock request', severity: 'info', title: `${r.id} is on the way to ${placeName(r.placeId)}`,
      message: `${plans.filter((x) => x.q > 0).map((x) => `${x.q} × ${medName(x.l.medicineId)}`).join(', ')}${plans.some((x) => x.q < x.l.qty) ? ' — less than asked for some items' : ''}. Confirm when it arrives.`,
      refType: 'STOCK_REQUEST', refId: r.id, targetRoles: place(r.placeId)?.staffRoles || [], assignedTo: r.by });
    if (direct) receiveInside(r, Object.fromEntries(r.lines.map((l) => [l.medicineId, l.givenQty])), user, 'Handed over by the store');
    return r;
  });
}
export function rejectRequest(id, reason, user) {
  if (!canIssue(user)) throw new Error('Only the store can reject a request.');
  const r = request(id); if (!r) throw new Error('Request not found.');
  if (r.status !== 'REQUESTED') throw new Error('This request is already handled.');
  if (!String(reason || '').trim()) throw new Error('Give the reason, so the place knows what to do.');
  return store.transaction(() => {
    Object.assign(r, { status: 'REJECTED', reject: { by: user.id, at: now(), reason: reason.trim() } });
    audit(user, 'STOCK_REQUEST_REJECTED', 'STOCK_REQUEST', r.id, reason);
    notify({ type: 'STOCK_REJECTED', category: 'Stock request', severity: 'warning', title: `${r.id} rejected by the store`, message: reason.trim(), refType: 'STOCK_REQUEST', refId: r.id, targetRoles: [], assignedTo: r.by });
    return r;
  });
}

// ---------------- the place confirms ----------------
function receiveInside(r, got, user, note = '') {
  let short = false;
  for (const l of r.lines) {
    const given = l.givenQty || 0; if (!given) { l.gotQty = 0; continue; }
    const q = Math.floor(Number(got[l.medicineId] ?? given));
    if (!(q >= 0) || q > given) throw new Error(`${medName(l.medicineId)}: enter what arrived (0 to ${given}).`);
    let left = q; const moved = [];
    for (const b of l.batches) { if (left <= 0) break; const n = Math.min(left, b.qty); moved.push({ ...b, qty: n }); left -= n; }
    shift(moved, TRANSIT_ID, r.placeId, r.id, user, `Received at ${placeName(r.placeId)} (${r.id})`);
    l.gotQty = q; if (q < given) short = true;
  }
  Object.assign(r, { status: short ? 'SHORT' : 'RECEIVED', receive: { by: user.id, at: now(), note: String(note || '').trim() } });
  if (short) {
    r.short = { at: now(), lines: r.lines.filter((l) => (l.gotQty || 0) < (l.givenQty || 0)).map((l) => ({ medicineId: l.medicineId, missing: l.givenQty - l.gotQty })), resolved: null };
    notify({ type: 'STOCK_SHORT', category: 'Stock request', severity: 'critical', title: `${r.id}: less arrived at ${placeName(r.placeId)}`,
      message: r.short.lines.map((x) => `${x.missing} × ${medName(x.medicineId)} missing`).join(', ') + '. Find it or write it off.', refType: 'STOCK_REQUEST', refId: r.id, targetRoles: ['STORE_INCHARGE', 'SUPER_ADMIN'] });
  }
  audit(user, short ? 'STOCK_RECEIVED_SHORT' : 'STOCK_RECEIVED', 'STOCK_REQUEST', r.id, r.lines.map((l) => `${medName(l.medicineId)} ${l.gotQty}/${l.givenQty}`).join(', '));
  return r;
}
/** got = { [medicineId]: qty that arrived } — default: everything that was sent. */
export function receiveRequest(id, got = {}, user, note = '') {
  const r = request(id); if (!r) throw new Error('Request not found.');
  if (r.status !== 'ISSUED') throw new Error('Only stock that is on the way can be received.');
  if (!canAsk(user) || !worksAt(r.placeId, user)) throw new Error(`Only ${placeName(r.placeId)} staff can confirm what arrived.`);
  return store.transaction(() => receiveInside(r, got, user, note));
}
/** The store settles a short arrival: FOUND = it comes back to the store; LOST = written off. */
export function resolveShort(id, action, note, user) {
  if (!canIssue(user)) throw new Error('Only the store can settle a short arrival.');
  const r = request(id); if (!r || r.status !== 'SHORT' || r.short?.resolved) throw new Error('Nothing to settle on this request.');
  if (!['FOUND', 'LOST'].includes(action)) throw new Error('Choose found or lost.');
  if (action === 'LOST' && !String(note || '').trim()) throw new Error('Say what happened (it is written off).');
  return store.transaction(() => {
    for (const x of r.short.lines) {
      let left = x.missing;
      for (const b of r.lines.find((l) => l.medicineId === x.medicineId).batches) {
        if (left <= 0) break; const n = Math.min(left, batchBalance(b.batchId, TRANSIT_ID)); if (n <= 0) continue;
        if (action === 'FOUND') shift([{ batchId: b.batchId, qty: n }], TRANSIT_ID, STORE_ID(), r.id, user, `Back to store — not delivered (${r.id})`);
        else createMovement({ batchId: b.batchId, type: 'STOCK_ADJUSTMENT_OUT', qty: n, reference: r.id, user, reason: `Lost on the way to ${placeName(r.placeId)}: ${note}`, locationId: TRANSIT_ID });
        left -= n;
      }
    }
    r.short.resolved = { action, by: user.id, at: now(), note: String(note || '').trim() };
    audit(user, action === 'FOUND' ? 'STOCK_SHORT_RETURNED' : 'STOCK_SHORT_WRITTEN_OFF', 'STOCK_REQUEST', r.id, r.short.lines.map((x) => `${x.missing} × ${medName(x.medicineId)}`).join(', '));
    return r;
  });
}

/** The store hands items to a place without a request (Housekeeping has no login; or an emergency). */
export function issueDirect({ placeId, lines, handedTo = '', note = '' }, user) {
  if (!canIssue(user)) throw new Error('Only the store can issue stock.');
  const pl = place(placeId); if (!pl) throw new Error('Choose the place.');
  const items = (lines || []).filter((l) => l.medicineId && Math.floor(Number(l.qty)) > 0).map((l) => ({ medicineId: l.medicineId, qty: Math.floor(Number(l.qty)) }));
  if (!items.length) throw new Error('Add at least one item and the quantity.');
  if (!String(handedTo || '').trim()) throw new Error('Write the name of the person who took the items.');
  const plans = items.map((l) => { const p = planFrom(l.medicineId, l.qty); if (p.short > 0) throw new Error(`${medName(l.medicineId)}: only ${l.qty - p.short} usable in the store.`); return { l, p }; });
  return store.transaction(() => {
    const id = store.nextId('stockRequests', `REQ-${new Date().getFullYear()}-`);
    const r = store.insert('stockRequests', { id, at: now(), by: user.id, placeId, urgent: false, note: String(note || '').trim(), status: 'RECEIVED', direct: true,
      lines: plans.map(({ l, p }) => ({ medicineId: l.medicineId, qty: l.qty, givenQty: l.qty, batches: p.lines, gotQty: l.qty })),
      issue: { by: user.id, at: now(), note: '' }, receive: { by: user.id, at: now(), handedTo: handedTo.trim(), note: `Handed to ${handedTo.trim()}` }, reject: null, short: null });
    for (const { p } of plans) shift(p.lines, STORE_ID(), placeId, id, user, `Handed to ${handedTo.trim()} — ${pl.name}`);
    audit(user, 'STOCK_ISSUED_DIRECT', 'STOCK_REQUEST', id, `${pl.name} · ${handedTo}: ${items.map((l) => `${l.qty} × ${medName(l.medicineId)}`).join(', ')}`);
    return r;
  });
}

// ---------------- stock at a place, and what it used ----------------
/** Rows of what a place holds now: [{ medicineId, qty, batches:[{batchId, qty, expiryDate}] }]. */
export function placeStock(placeId) {
  const by = {};
  for (const b of store.all('batches')) {
    const q = batchBalance(b.id, placeId); if (q <= 0) continue;
    const row = by[b.medicineId] ||= { medicineId: b.medicineId, qty: 0, expired: 0, batches: [] };
    const st = batchStatus(b);
    if (st === 'EXPIRED' || st === 'QUARANTINED') row.expired += q; else row.qty += q;
    row.batches.push({ batchId: b.id, batchNo: b.batchNo, expiryDate: b.expiryDate, qty: q, status: st });
  }
  return Object.values(by).map((r) => ({ ...r, batches: r.batches.sort(byExpiry), type: itemTypeOf(store.get('medicines', r.medicineId)) })).sort((a, b) => medName(a.medicineId).localeCompare(medName(b.medicineId)));
}
export const uses = (pred = () => true) => store.all('stockUses').filter(pred).sort((a, b) => b.at.localeCompare(a.at));

/**
 * Record what a place used from its own stock. Wards / ICU / OT use against a patient (admission); departments
 * against the department. purpose: PATIENT | DEPT | WASTE. The stock goes down (PLACE_USE), earliest expiry first.
 * Patient use is kept for the IP bill (charging it there comes later — `billed` stays false).
 */
export function recordUse({ placeId, medicineId, qty, purpose, admissionId = null, note = '' }, user) {
  if (!canAsk(user) || !worksAt(placeId, user)) throw new Error(`Only ${placeName(placeId)} staff can record its use.`);
  qty = Math.floor(Number(qty)); if (!(qty > 0)) throw new Error('Enter how many were used.');
  if (!USE_PURPOSE[purpose]) throw new Error('Choose what it was used for.');
  let adm = null;
  if (purpose === 'PATIENT') {
    if (!usesForPatient(placeId)) throw new Error(`${placeName(placeId)} records use for the department, not for a patient.`);
    adm = admissionId && store.get('ipAdmissions', admissionId);
    if (!adm) throw new Error('Choose the patient it was used for.');
  }
  if (purpose === 'WASTE' && !String(note).trim()) throw new Error('Say what happened (broken, contaminated, expired…).');
  const p = planFrom(medicineId, qty, placeId);
  if (p.short > 0) throw new Error(`Only ${qty - p.short} ${medName(medicineId)} at ${placeName(placeId)}.`);
  return store.transaction(() => {
    const id = store.nextId('stockUses', 'USE-', 5);
    for (const b of p.lines) createMovement({ batchId: b.batchId, type: 'PLACE_USE', qty: b.qty, reference: id, user, reason: `${USE_PURPOSE[purpose]} — ${placeName(placeId)}${adm ? ` · ${adm.id}` : ''}${note ? ` · ${note}` : ''}`, locationId: placeId });
    const u = store.insert('stockUses', { id, at: now(), by: user.id, placeId, medicineId, qty, purpose, admissionId: adm?.id || null, patientId: adm?.patientId || null, batches: p.lines, note: String(note || '').trim(), billed: false });
    audit(user, 'STOCK_USED', 'STOCK_USE', id, `${placeName(placeId)}: ${qty} × ${medName(medicineId)} — ${USE_PURPOSE[purpose]}${adm ? ` (${adm.id})` : ''}`);
    return u;
  });
}
/** Unused, unopened items go back to the store (earliest expiry first). */
export function returnToStore({ placeId, medicineId, qty, reason }, user) {
  if (!canAsk(user) || !worksAt(placeId, user)) throw new Error(`Only ${placeName(placeId)} staff can send items back.`);
  qty = Math.floor(Number(qty)); if (!(qty > 0)) throw new Error('Enter how many go back.');
  if (!String(reason || '').trim()) throw new Error('Give the reason.');
  const p = planFrom(medicineId, qty, placeId); if (p.short > 0) throw new Error(`Only ${qty - p.short} at ${placeName(placeId)}.`);
  return store.transaction(() => {
    const ref = 'RTS-' + Date.now().toString(36).toUpperCase();
    shift(p.lines, placeId, STORE_ID(), ref, user, `Returned from ${placeName(placeId)}: ${reason}`);
    audit(user, 'STOCK_RETURNED_TO_STORE', 'LOCATION', placeId, `${qty} × ${medName(medicineId)} — ${reason}`);
    notify({ type: 'STOCK_RETURNED', category: 'Stock request', severity: 'info', title: `${placeName(placeId)} returned ${qty} × ${medName(medicineId)}`, message: reason, refType: 'LOCATION', refId: placeId, targetRoles: ['STORE_INCHARGE'] });
    return ref;
  });
}

// ---------------- one inbox for the store (requests + lab requests + short arrivals) ----------------
export function storeInbox() {
  const reqs = openForStore().map((r) => ({ kind: r.status === 'SHORT' ? 'SHORT' : 'REQ', id: r.id, at: r.at, placeId: r.placeId, urgent: r.urgent, by: r.by, lines: r.lines.length, rec: r }));
  const lab = store.all('labIndents').filter((r) => r.status === 'REQUESTED').map((r) => ({ kind: 'LAB', id: r.id, at: r.at, placeId: LAB_PLACE_ID, urgent: r.urgent, by: r.by, lines: r.lines.length, rec: r }));
  return [...reqs, ...lab].sort((a, b) => (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0) || a.at.localeCompare(b.at));
}
export const describe = (r) => r.lines.map((l) => `${l.givenQty != null ? `${l.givenQty}/` : ''}${l.qty} × ${medName(l.medicineId)}`).join(', ');
export const who = (id) => userName(id);
