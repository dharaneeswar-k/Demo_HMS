// Store Log — one clear line for every time stock leaves the Central Store or comes back to it.
//
// Nothing is typed in by hand and nothing extra is saved: the log is read from the stock ledgers that every
// store action already writes (movements for medicines / consumables / general items, kitMovements for lab items).
// So it cannot be skipped, edited or forgotten, and it covers every path:
//   Store → Pharmacy transfer · request issued to a ward / department · direct hand-over (Housekeeping)
//   lab supplies issued or sent to the Laboratory · return to the supplier · items sent back to the store
//
// Each line says: when · what · how many · from the store to which place · who gave it · who received it (and when) ·
// the store stock of that item just before and just after.
import { store } from './data-service.js';
import { medName, userName } from './calculations.js';
import { STORE_ID, TRANSIT_ID, LAB_PLACE_ID, placeName, itemTypeOf } from './stock-items.js';

/** Direction of a log line. */
export const KIND = {
  OUT: { label: 'Sent', tone: 'info' },
  BACK: { label: 'Back to store', tone: 'success' },
  SUPPLIER: { label: 'Returned to supplier', tone: 'warning' }
};

const byTime = (a, b) => (a.at === b.at ? String(a.id).localeCompare(String(b.id)) : a.at.localeCompare(b.at));
const plural = (w, n) => (n === 1 ? w : /(x|s|ch|sh)$/.test(w) ? w + 'es' : w + 's');
const unitOfMed = (m, n) => plural(String(m?.unit || 'unit').toLowerCase(), n);

/** Who / where / status of the other side of a move, from the record that caused it. */
function counterpart(ref, toLoc) {
  const r = String(ref || '');
  const req = store.get('stockRequests', r);
  if (req) {
    const to = req.placeId;
    if (req.direct) return { toId: to, receivedBy: req.receive?.handedTo || '', receivedAt: req.receive?.at, status: 'Handed over', href: '#/requests?open=' + r };
    if (req.receive) return { toId: to, receivedBy: userName(req.receive.by), receivedAt: req.receive.at, status: req.status === 'SHORT' ? 'Less arrived' : 'Received', href: '#/requests?open=' + r };
    return { toId: to, receivedBy: '', receivedAt: null, status: req.status === 'ISSUED' ? 'On the way' : req.status === 'CANCELLED' ? 'Cancelled' : '', href: '#/requests?open=' + r };
  }
  const trf = store.get('transfers', r);
  if (trf) return { toId: trf.toLocationId || toLoc, receivedBy: trf.receivedBy ? userName(trf.receivedBy) : '', receivedAt: trf.receivedBy ? trf.at : null, status: 'Received', href: '#/transfers?focus=' + r };
  const ind = store.get('labIndents', r);
  if (ind) return { toId: LAB_PLACE_ID, receivedBy: ind.receive ? userName(ind.receive.by) : '', receivedAt: ind.receive?.at || null, status: ind.status === 'ISSUED' ? 'On the way' : ind.status === 'SHORT' ? 'Less arrived' : ind.receive ? 'Received' : '', href: '#/store/lab' };
  return { toId: toLoc, receivedBy: '', receivedAt: null, status: '', href: r.startsWith('GRN-') ? '#/grn/' + r : '' };
}

/** Medicines, consumables and general items: replay the store ledger so every line knows the item's store stock before and after. */
function medicineLines() {
  const S = STORE_ID();
  const all = store.all('movements');
  // where the other half of a transfer went (or came from): ref|batch|direction → location
  const other = new Map();
  for (const m of all) if (m.locationId !== S && (m.type === 'STOCK_TRANSFER_IN' || m.type === 'STOCK_TRANSFER_OUT')) {
    const k = `${m.reference}|${m.batchId}|${m.type}`; if (!other.has(k)) other.set(k, m.locationId);
  }
  const bal = new Map(); const groups = new Map(); const out = [];
  for (const m of all.filter((x) => x.locationId === S).sort(byTime)) {
    const before = bal.get(m.medicineId) || 0;
    const after = before + (Number(m.qtyIn) || 0) - (Number(m.qtyOut) || 0);
    bal.set(m.medicineId, after);
    const kind = m.type === 'STOCK_TRANSFER_OUT' ? 'OUT' : m.type === 'SUPPLIER_RETURN' ? 'SUPPLIER' : m.type === 'STOCK_TRANSFER_IN' ? 'BACK' : null;
    if (!kind) continue;
    // one line per item per action (several batches of the same item in one hand-over are one line)
    const key = `${kind}|${m.reference}|${m.medicineId}|${m.at}`;
    let g = groups.get(key);
    if (!g) {
      const otherLoc = kind === 'OUT' ? other.get(`${m.reference}|${m.batchId}|STOCK_TRANSFER_IN`) : kind === 'BACK' ? other.get(`${m.reference}|${m.batchId}|STOCK_TRANSFER_OUT`) : null;
      const med = store.get('medicines', m.medicineId);
      g = { key, id: m.id, at: m.at, kind, item: 'M:' + m.medicineId, medicineId: m.medicineId, name: medName(m.medicineId), type: itemTypeOf(med), qty: 0, before, after,
        unit: (n) => unitOfMed(med, n), ref: m.reference, by: m.userId, note: m.reason || '', otherLoc, batches: [] };
      groups.set(key, g); out.push(g);
    }
    g.qty += (Number(m.qtyIn) || 0) + (Number(m.qtyOut) || 0); g.after = after;
    g.batches.push(store.get('batches', m.batchId)?.batchNo);
  }
  return out;
}

/** Lab items: the lab-store ledger, counted in units (tests / tubes), shown with packs. */
function labLines() {
  const bal = new Map(); const groups = new Map(); const out = [];
  for (const m of store.all('kitMovements').filter((x) => x.loc === 'STORE').sort(byTime)) {
    const before = bal.get(m.kitId) || 0; const after = before + Number(m.qty || 0);
    bal.set(m.kitId, after);
    if (m.type !== 'ISSUE_OUT') continue;
    const key = `OUT|${m.ref}|${m.kitId}|${m.at}`;
    let g = groups.get(key);
    if (!g) {
      const k = store.get('labKits', m.kitId);
      g = { key, id: m.id, at: m.at, kind: 'OUT', item: 'L:' + m.kitId, kitId: m.kitId, name: k?.name || m.kitId, type: 'LAB', qty: 0, before, after,
        unit: (n) => plural(k?.unit || 'unit', n), packSize: k?.packSize || 1, packLabel: k?.packLabel || 'pack', ref: m.ref, by: m.by, note: m.note || '', otherLoc: LAB_PLACE_ID, batches: [] };
      groups.set(key, g); out.push(g);
    }
    g.qty += Math.abs(Number(m.qty || 0)); g.after = after;
    g.batches.push(store.get('labLots', m.lotId)?.lot);
  }
  return out;
}

/**
 * Every store hand-over, newest first.
 * Line: { at, kind, item, name, type, qty, before, after, unitText, toId, toName, givenBy, receivedBy, receivedAt, status, ref, href, batches }
 * `toId` / `toName` is the place the stock went to (for BACK lines: the place it came back from).
 */
export function storeLog({ from, to, item, place, kind } = {}) {
  const lines = [...medicineLines(), ...labLines()].map((g) => {
    const c = g.kind === 'SUPPLIER' ? { toId: 'SUPPLIER', receivedBy: '', receivedAt: null, status: 'Returned', href: '' } : counterpart(g.ref, g.otherLoc);
    let toId = c.toId;
    if (g.kind === 'BACK') toId = g.otherLoc === TRANSIT_ID ? (store.get('stockRequests', g.ref)?.placeId || TRANSIT_ID) : g.otherLoc;
    if (toId === TRANSIT_ID) toId = store.get('stockRequests', g.ref)?.placeId || TRANSIT_ID;
    const supplierName = g.kind === 'SUPPLIER' ? (store.get('suppliers', store.get('batches', store.all('movements').find((m) => m.id === g.id)?.batchId)?.supplierId)?.name || 'Supplier') : '';
    const back = g.kind === 'BACK';
    return {
      key: g.key, at: g.at, kind: g.kind, item: g.item, medicineId: g.medicineId, kitId: g.kitId, name: g.name, type: g.type,
      qty: g.qty, before: g.before, after: g.after, unitText: (n) => `${n} ${g.unit(n)}`,
      packs: g.packSize > 1 ? `${+(g.qty / g.packSize).toFixed(2)} ${g.packLabel}${g.qty / g.packSize === 1 ? '' : 's'}` : '',
      toId, toName: g.kind === 'SUPPLIER' ? supplierName : placeName(toId),
      // for an item sent back, the place's person gave it and the store took it in
      givenBy: userName(g.by), receivedBy: back ? 'Central Store' : c.receivedBy, receivedAt: back ? g.at : c.receivedAt,
      status: back ? (String(g.ref).startsWith('RTS-') ? 'Sent back' : 'Found, back in store') : c.status,
      ref: g.ref, href: c.href || '', note: g.note, batches: g.batches.filter(Boolean)
    };
  });
  return lines
    .filter((x) => (!from || x.at.slice(0, 10) >= from) && (!to || x.at.slice(0, 10) <= to) && (!item || x.item === item) && (!place || x.toId === place) && (!kind || x.kind === kind))
    .sort((a, b) => b.at.localeCompare(a.at) || b.key.localeCompare(a.key));
}

/** The store stock of one item now (same count the log ends with). */
export const storeNow = (key) => {
  const [t, id] = String(key).split(':');
  if (t === 'L') return store.all('kitMovements').filter((m) => m.kitId === id && m.loc === 'STORE').reduce((s, m) => s + Number(m.qty || 0), 0);
  return store.all('movements').filter((m) => m.medicineId === id && m.locationId === STORE_ID()).reduce((s, m) => s + (Number(m.qtyIn) || 0) - (Number(m.qtyOut) || 0), 0);
};
