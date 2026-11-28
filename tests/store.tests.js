// Central Store module — automated acceptance tests that run inside the demo in the browser (no install, no build).
//
// How to run: open the demo, sign in (any user), open the browser console and type
//     await (await import('./tests/store.tests.js')).runStoreTests()
// The run RESETS the demo data first (every run starts from the same seed) and resets it again at the end
// (pass { keepData: true } to keep what the tests created).
// Each test calls the same functions the screens call (assets/js/*.js), so a passing run proves the business rules.
// Test IDs (ST-001 …) are listed in tests/README.md.
import { store, resetDemoData } from '../assets/js/data-service.js';
import * as A from '../assets/js/auth.js';
import * as SV from '../assets/js/services.js';
import * as K from '../assets/js/calculations.js';
import * as PH from '../assets/js/pharmacy-services.js';
import * as IP from '../assets/js/ip.js';
import * as LS from '../assets/js/labstock.js';
import { alertsFor } from '../assets/js/alert-rules.js';
import { approvalItems } from '../assets/js/approvals.js';
import { refillSuggestions } from '../assets/js/modules/transfers.js';
import { ymd } from '../assets/js/utils.js';

// ---------------- tiny harness ----------------
const TESTS = [];
const T = (id, group, name, fn) => TESTS.push({ id, group, name, fn });
class Fail extends Error {}
const ok = (cond, msg = 'expected true') => { if (!cond) throw new Fail(msg); };
const eq = (a, b, msg = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Fail(`${msg} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
const throws = (fn, re, msg = '') => { try { fn(); } catch (e) { if (e instanceof Fail) throw e; if (re && !re.test(e.message)) throw new Fail(`${msg} wrong error: ${e.message}`); return e; } throw new Fail(`${msg} expected an error`); };

// ---------------- helpers on top of the real store functions ----------------
const U = (username) => store.all('users').find((u) => u.username === username);
const owner = () => U('owner'); const st = () => U('store'); const ph = () => U('pharmacy'); const lab = () => U('lab'); const nurse = () => U('nurse');
const M = (brand) => store.all('medicines').find((m) => m.brandName === brand);
const STORE = () => K.STORE_LOC(); const SHELF = () => K.PHARMACY();
const bal = (b, loc) => K.batchBalance(typeof b === 'string' ? b : b.id, loc);
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
let inv = 0;
/** A GRN draft that passes every check: active supplier, today's invoice, invoice + photo attached, one line per `lines`. */
function draft(user, lines, patch = {}) {
  const g = SV.newGrnDraft(user);
  Object.assign(g, { supplierId: 'SUP-0001', invoiceNo: `TST/${Date.now()}/${++inv}`, invoiceDate: ymd(), invoiceAmount: '', attachments: { invoice: 'ATT-TEST', photos: ['ATT-TEST-P'] }, ...patch });
  g.items = lines.map((l, i) => ({ medicineId: M(l.med).id, batchNo: l.batch || `TB${inv}${i}`, expiryDate: l.exp || addDays(700), mfgDate: l.mfg || addDays(-60),
    receivedQty: l.qty ?? 50, freeQty: l.free ?? 0, invoiceQty: l.invoiceQty ?? (l.qty ?? 50), ptr: l.ptr ?? 10, mrp: l.mrp ?? 15, gstPct: 12, discountPct: 0, remarks: '' }));
  return g;
}
/** Enter + post a clean GRN as the store; returns the posted GRN. */
function receive(lines, patch = {}) {
  const r = SV.submitGrn(draft(st(), lines, patch), st());
  ok(r.ok, 'GRN should pass validation: ' + (r.validation.errors[0]?.msg || ''));
  const p = SV.verifyAndPost(r.grn.id, st());
  ok(p.posted, 'GRN should post: ' + (p.exceptions || []).join('; '));
  return store.get('grns', r.grn.id);
}
const batchOf = (g, i = 0) => store.get('batches', g.items[i].batchId);
/** A fresh batch with `qty` units in the store (and optionally some moved to the pharmacy shelf). */
function stock(med = 'Dolo 650', qty = 40, shelf = 0, extra = {}) {
  const b = batchOf(receive([{ med, qty, ...extra }]));
  if (shelf) SV.transferStock({ items: [{ batchId: b.id, qty: shelf }] }, st());
  return b;
}
/** Backdate a batch so it is expired (stock stays where it is). */
const expire = (b) => { store.get('batches', b.id).expiryDate = addDays(-3); store.touch(); };

// ================= S — set-up and ledger =================
T('ST-001', 'Seed', 'Store user has the store permissions (receive, post, transfer, approve corrections, lab issue)', () => {
  const u = st(); eq(u.role, 'STORE_INCHARGE');
  ['grn.create', 'grn.post', 'store.transfer', 'adjustment.approve', 'batch.manage', 'labstock.issue', 'medicine.manage', 'supplier.manage'].forEach((p) => ok(A.can(p, u), 'missing ' + p));
});
T('ST-002', 'Seed', 'Pharmacy staff can see stock but cannot post receipts, transfer, or manage batches', () => {
  const u = ph(); ok(A.can('inventory.view', u));
  ['grn.post', 'store.transfer', 'batch.manage', 'adjustment.approve'].forEach((p) => ok(!A.can(p, u), 'should not have ' + p));
});
T('ST-003', 'Seed', 'Central Store and Pharmacy are two different stock locations', () => {
  ok(STORE() !== SHELF()); ok(store.get('locations', STORE())); ok(store.get('locations', SHELF()));
});
T('ST-004', 'Seed', 'No batch has negative stock at any location', () => {
  const bad = store.all('batches').filter((b) => bal(b, STORE()) < 0 || bal(b, SHELF()) < 0);
  eq(bad.map((b) => b.id), []);
});
T('ST-005', 'Seed', 'Every movement has a reason, a user and a location, and its running balance adds up', () => {
  const bad = store.all('movements').filter((m) => !m.reason || !m.userId || !m.locationId || m.newBalance !== m.prevBalance + (m.qtyIn || 0) - (m.qtyOut || 0));
  eq(bad.map((m) => m.id), []);
});

// ================= G — goods receipt (GRN) =================
T('ST-010', 'GRN', 'A new receipt goes to the Central Store by default, never straight to the pharmacy shelf', () => {
  eq(SV.newGrnDraft(st()).locationId, STORE());
});
T('ST-011', 'GRN', 'Missing supplier / invoice number / invoice date blocks submission', () => {
  const r = SV.submitGrn(draft(st(), [{ med: 'Dolo 650' }], { supplierId: '', invoiceNo: '', invoiceDate: '' }), st());
  eq(r.ok, false); eq(r.grn.status, 'VALIDATION_REQUIRED');
  ['Supplier is required', 'invoice number is required', 'Invoice date is required'].forEach((t) => ok(r.validation.errors.some((e) => e.msg.includes(t)), 'missing error: ' + t));
});
T('ST-012', 'GRN', 'Supplier invoice and at least one delivery photo are mandatory', () => {
  const r = SV.submitGrn(draft(st(), [{ med: 'Dolo 650' }], { attachments: { invoice: null, photos: [] } }), st());
  eq(r.ok, false); ok(r.validation.errors.some((e) => /invoice document/.test(e.msg))); ok(r.validation.errors.some((e) => /photograph/.test(e.msg)));
});
T('ST-013', 'GRN', 'The same supplier invoice cannot be entered twice', () => {
  const g = receive([{ med: 'Dolo 650' }]);
  const r = SV.submitGrn(draft(st(), [{ med: 'Dolo 650' }], { invoiceNo: g.invoiceNo }), st());
  eq(r.ok, false); ok(r.validation.errors.some((e) => /Duplicate GRN/.test(e.msg)));
});
T('ST-014', 'GRN', 'Invoice date in the future is refused', () => {
  const r = SV.submitGrn(draft(st(), [{ med: 'Dolo 650' }], { invoiceDate: addDays(2) }), st());
  ok(r.validation.errors.some((e) => /future/.test(e.msg)));
});
T('ST-015', 'GRN', 'Manufacturing date must be before expiry; quantity must be a whole number above 0', () => {
  const r = SV.submitGrn(draft(st(), [{ med: 'Dolo 650', mfg: addDays(-10), exp: addDays(-20) }, { med: 'Pan 40', qty: 2.5 }]), st());
  ok(r.validation.errors.some((e) => /manufacturing date must be before/.test(e.msg))); ok(r.validation.errors.some((e) => /whole number/.test(e.msg)));
});
T('ST-016', 'GRN', 'The same batch on two lines is refused (combine the quantities)', () => {
  const r = SV.submitGrn(draft(st(), [{ med: 'Dolo 650', batch: 'DUP1' }, { med: 'Dolo 650', batch: 'dup1' }]), st());
  ok(r.validation.errors.some((e) => /duplicate batch/.test(e.msg)));
});
T('ST-017', 'GRN', 'Posting adds received + free quantity to the STORE only; the pharmacy shelf is untouched', () => {
  const g = receive([{ med: 'Pan 40', qty: 30, free: 5 }]); const b = batchOf(g);
  eq(g.status, 'POSTED'); eq(bal(b, STORE()), 35); eq(bal(b, SHELF()), 0);
});
T('ST-018', 'GRN', 'Posting writes one PURCHASE_RECEIPT movement per line that points back to the GRN', () => {
  const g = receive([{ med: 'Pan 40' }, { med: 'Dolo 650' }]);
  const mv = store.all('movements').filter((m) => m.reference === g.id);
  eq(mv.length, 2); ok(mv.every((m) => m.type === 'PURCHASE_RECEIPT' && m.locationId === STORE()));
});
T('ST-019', 'GRN', 'Same batch, expiry and MRP received again is added to the existing batch (no duplicate batch)', () => {
  const g1 = receive([{ med: 'Pan 40', batch: 'MERGE1', exp: addDays(500), mrp: 20, qty: 10 }]);
  const g2 = receive([{ med: 'Pan 40', batch: 'MERGE1', exp: addDays(500), mrp: 20, qty: 15 }]);
  eq(g1.items[0].batchId, g2.items[0].batchId); eq(bal(g1.items[0].batchId, STORE()), 25);
});
T('ST-020', 'GRN', 'Quantity short by more than 10% against the invoice goes to the owner; no stock is added yet', () => {
  const r = SV.submitGrn(draft(st(), [{ med: 'Pan 40', qty: 50, invoiceQty: 100 }]), st());
  const before = store.all('movements').length;
  const p = SV.verifyAndPost(r.grn.id, st());
  eq(p.posted, false); eq(store.get('grns', r.grn.id).status, 'PENDING_APPROVAL'); eq(store.all('movements').length, before);
});
T('ST-021', 'GRN', 'Owner approval of an escalated receipt posts the stock', () => {
  const r = SV.submitGrn(draft(st(), [{ med: 'Pan 40', qty: 50, invoiceQty: 100 }]), st()); SV.verifyAndPost(r.grn.id, st());
  throws(() => SV.approveGrn(r.grn.id, st()), /owner/);
  const g = SV.approveGrn(r.grn.id, owner()); eq(g.status, 'POSTED'); eq(bal(g.items[0].batchId, STORE()), 50);
});
T('ST-022', 'GRN', 'An already-expired batch on the invoice needs owner approval', () => {
  const r = SV.submitGrn(draft(st(), [{ med: 'Pan 40', mfg: addDays(-400), exp: addDays(-5) }]), st());
  const p = SV.verifyAndPost(r.grn.id, st()); eq(p.posted, false); ok(p.exceptions.some((x) => /expired/.test(x)));
});
T('ST-023', 'GRN', 'Receipt from an inactive supplier needs owner approval', () => {
  const sup = store.all('suppliers').find((s) => s.status !== 'ACTIVE'); ok(sup, 'seed has an inactive supplier');
  const r = SV.submitGrn(draft(st(), [{ med: 'Pan 40' }], { supplierId: sup.id }), st());
  const p = SV.verifyAndPost(r.grn.id, st()); eq(p.posted, false);
});
T('ST-024', 'GRN', 'Pharmacy staff can enter a receipt but cannot post it to stock', () => {
  const r = SV.submitGrn(draft(ph(), [{ med: 'Pan 40' }]), ph()); eq(r.grn.status, 'SUBMITTED');
  throws(() => SV.verifyAndPost(r.grn.id, ph()), /permission/);
});
T('ST-025', 'GRN', 'A posted receipt can no longer be edited or cancelled', () => {
  const g = receive([{ med: 'Pan 40' }]);
  throws(() => SV.saveGrn({ ...g, remarks: 'x' }, st()), /can no longer be edited/);
  throws(() => SV.cancelGrn(g.id, st(), 'oops'), /cannot be cancelled/);
});
T('ST-026', 'GRN', 'Rejecting needs a reason; only a submitted receipt can be sent back for correction', () => {
  const r = SV.submitGrn(draft(ph(), [{ med: 'Pan 40' }]), ph());
  throws(() => SV.rejectGrn(r.grn.id, st(), ' '), /reason/);
  eq(SV.sendBackGrn(r.grn.id, st(), 'Batch unclear').status, 'VALIDATION_REQUIRED');
  throws(() => SV.sendBackGrn(r.grn.id, st(), 'again'), /Only submitted/);
});
T('ST-027', 'GRN', 'Only the store (or owner) can reject, cancel or send back a receipt', () => {
  const r = SV.submitGrn(draft(ph(), [{ med: 'Pan 40' }]), ph());
  throws(() => SV.rejectGrn(r.grn.id, lab(), 'no'), /not allowed|permission/i, 'lab reject');
  throws(() => SV.sendBackGrn(r.grn.id, lab(), 'no'), /not allowed|permission/i, 'lab send back');
  throws(() => SV.cancelGrn(r.grn.id, lab(), 'no'), /not allowed|permission/i, 'lab cancel');
});

// ================= T — Store → Pharmacy transfer =================
T('ST-030', 'Transfer', 'A transfer moves the quantity from store to shelf; the total stays the same', () => {
  const b = stock('Dolo 650', 40); const t = SV.transferStock({ items: [{ batchId: b.id, qty: 15 }] }, st());
  eq(bal(b, STORE()), 25); eq(bal(b, SHELF()), 15); eq(bal(b), 40); eq(t.totalQty, 15);
});
T('ST-031', 'Transfer', 'Cannot send more than the store holds', () => {
  const b = stock('Dolo 650', 10); throws(() => SV.transferStock({ items: [{ batchId: b.id, qty: 11 }] }, st()), /only 10 in the store/);
});
T('ST-032', 'Transfer', 'Only the store (or owner) can transfer; pharmacy staff cannot pull stock themselves', () => {
  const b = stock('Dolo 650', 10); throws(() => SV.transferStock({ items: [{ batchId: b.id, qty: 1 }] }, ph()), /Only the Store/);
});
T('ST-033', 'Transfer', 'Expired or quarantined batches cannot be sent to the pharmacy', () => {
  const b1 = stock('Dolo 650', 10); expire(b1); throws(() => SV.transferStock({ items: [{ batchId: b1.id, qty: 1 }] }, st()), /expired/);
  const b2 = stock('Pan 40', 10); SV.setQuarantine(b2.id, true, 'Pack damaged', st()); throws(() => SV.transferStock({ items: [{ batchId: b2.id, qty: 1 }] }, st()), /quarantined/);
});
T('ST-034', 'Transfer', 'Empty transfer and part units are refused', () => {
  const b = stock('Dolo 650', 10);
  throws(() => SV.transferStock({ items: [{ batchId: b.id, qty: 0 }] }, st()), /at least one/);
  throws(() => SV.transferStock({ items: [{ batchId: b.id, qty: 1.5 }] }, st()), /whole/);
});
T('ST-035', 'Transfer', 'All-or-nothing: if one line fails nothing moves', () => {
  const b = stock('Dolo 650', 10); const before = store.all('movements').length;
  throws(() => SV.transferStock({ items: [{ batchId: b.id, qty: 6 }, { batchId: b.id, qty: 6 }] }, st()));
  eq(store.all('movements').length, before); eq(bal(b, STORE()), 10);
});
T('ST-036', 'Transfer', 'Refill suggestions list medicines low on the shelf that the store has', () => {
  const s = refillSuggestions(); ok(s.length > 0);
  ok(s.every((x) => x.s.store > 0 && x.s.pharmacy <= x.m.reorderLevel && x.qty > 0 && x.qty <= x.s.store));
});

// ================= A — stock corrections =================
T('ST-040', 'Correction', 'A correction needs a reason and a description, and must actually change the quantity', () => {
  const b = stock('Dolo 650', 10);
  throws(() => SV.requestAdjustment({ batchId: b.id, physicalQty: 9, reason: '', notes: 'x', locationId: STORE() }, st()), /reason/);
  throws(() => SV.requestAdjustment({ batchId: b.id, physicalQty: 9, reason: 'Damaged stock', notes: ' ', locationId: STORE() }, st()), /Describe/);
  throws(() => SV.requestAdjustment({ batchId: b.id, physicalQty: 10, reason: 'Damaged stock', notes: 'x', locationId: STORE() }, st()), /no adjustment needed/);
});
T('ST-041', 'Correction', 'A small store correction by the store in-charge is applied at once, to the store only', () => {
  const b = stock('Dolo 650', 10, 4);
  const a = SV.requestAdjustment({ batchId: b.id, physicalQty: 4, reason: 'Damaged stock', notes: 'Wet', locationId: STORE() }, st());
  eq(a.status, 'APPROVED'); eq(bal(b, STORE()), 4); eq(bal(b, SHELF()), 4);
});
T('ST-042', 'Correction', 'Pharmacy staff raise, the store approves; nobody approves their own', () => {
  const b = stock('Dolo 650', 10, 6);
  const a = SV.requestAdjustment({ batchId: b.id, physicalQty: 5, reason: 'Damaged stock', notes: 'Torn strip', locationId: SHELF() }, ph());
  eq(a.status, 'PENDING_APPROVAL'); ok(!SV.canDecideAdjustment(a, ph()));
  SV.approveAdjustment(a.id, st()); eq(bal(b, SHELF()), 5);
});
T('ST-043', 'Correction', 'More than 50 units (or ₹5,000) needs the owner', () => {
  const b = stock('Dolo 650', 120);
  const a = SV.requestAdjustment({ batchId: b.id, physicalQty: 10, reason: 'Count mismatch', notes: 'Recount', locationId: STORE() }, st());
  eq(a.status, 'PENDING_OWNER_APPROVAL'); ok(!SV.canDecideAdjustment(a, st()));
  SV.approveAdjustment(a.id, owner()); eq(bal(b, STORE()), 10);
});
T('ST-044', 'Correction', 'Rejecting a correction needs a reason and leaves the stock as it was', () => {
  const b = stock('Dolo 650', 10, 6);
  const a = SV.requestAdjustment({ batchId: b.id, physicalQty: 5, reason: 'Damaged stock', notes: 'x', locationId: SHELF() }, ph());
  throws(() => SV.rejectAdjustment(a.id, st(), ''), /reason/);
  eq(SV.rejectAdjustment(a.id, st(), 'Found it').status, 'REJECTED'); eq(bal(b, SHELF()), 6);
});

// ================= B — batches: quarantine, expiry, supplier return =================
T('ST-050', 'Batch', 'A quarantined batch cannot be sold or issued; releasing it makes it usable again', () => {
  const b = stock('Pan 40', 10, 10);
  SV.setQuarantine(b.id, true, 'Supplier recall', st()); ok(!K.isIssuable(store.get('batches', b.id))); ok(!K.fefoBatches(b.medicineId).some((x) => x.id === b.id));
  SV.setQuarantine(b.id, false, 'Recall cleared', st()); ok(K.isIssuable(store.get('batches', b.id)));
});
T('ST-051', 'Batch', 'Write-off works only for expired batches and empties both store and shelf', () => {
  const b = stock('Pan 40', 10, 4);
  throws(() => SV.writeOffExpired(b.id, st(), 'x'), /Only expired/);
  expire(b); SV.writeOffExpired(b.id, st(), 'Sent for destruction');
  eq(bal(b, STORE()), 0); eq(bal(b, SHELF()), 0);
});
T('ST-052', 'Batch', 'Writing off a batch that has nothing left is refused', () => {
  const b = stock('Pan 40', 5); expire(b); SV.writeOffExpired(b.id, st(), 'x');
  throws(() => SV.writeOffExpired(b.id, st(), 'again'), /nothing|no stock/i);
});
T('ST-053', 'Batch', 'Supplier return takes stock out of the store; cannot return more than held', () => {
  const b = stock('Pan 40', 10);
  throws(() => SV.supplierReturn(b.id, 11, 'Damaged', st()), /Insufficient/);
  SV.supplierReturn(b.id, 10, 'Damaged in transit', st()); eq(bal(b, STORE()), 0); eq(store.get('batches', b.id).returned, true);
});
T('ST-054', 'Batch', 'Only the store (or owner) can quarantine, write off or return to supplier', () => {
  const b = stock('Pan 40', 10);
  throws(() => SV.setQuarantine(b.id, true, 'x', lab()), /not allowed|permission/i, 'lab quarantine');
  throws(() => SV.supplierReturn(b.id, 1, 'x', ph()), /not allowed|permission/i, 'pharmacy return');
  expire(b); throws(() => SV.writeOffExpired(b.id, ph(), 'x'), /not allowed|permission/i, 'pharmacy write-off');
});
T('ST-055', 'Batch', 'Quarantine and supplier return need a reason', () => {
  const b = stock('Pan 40', 10);
  throws(() => SV.setQuarantine(b.id, true, ' ', st()), /reason/i);
  throws(() => SV.supplierReturn(b.id, 1, '', st()), /reason/i);
});

// ================= L — links to pharmacy, wards and lab =================
T('ST-060', 'Links', 'Stock still in the store cannot be sold at the pharmacy counter', () => {
  const b = stock('Pan 40', 10);
  const v = PH.validateBillDraft({ saleType: 'WALKIN', lines: [{ medicineId: b.medicineId, batchId: b.id, qty: 1, discountPct: 0 }], billDiscountPct: 0, payments: [] }, ph());
  ok(v.errors.some((e) => /pharmacy shelf/.test(e)), 'expected a shelf error, got: ' + v.errors.join(' | '));
});
T('ST-061', 'Links', 'A ward indent is issued from the pharmacy shelf, never from the store', () => {
  const adm = store.all('ipAdmissions').find((a) => a.status === 'ADMITTED'); ok(adm, 'seed has an admitted patient');
  const med = M('Pan 40'); const storeBefore = K.medicineStock(med.id).store;
  const ind = IP.raiseIndent(adm.id, { items: [{ medicineId: med.id, qty: 2 }] }, nurse());
  IP.issueIndent(ind.id, ph());
  eq(K.medicineStock(med.id).store, storeBefore);
  ok(store.all('movements').filter((m) => m.reference === ind.id).every((m) => m.locationId === SHELF()));
});
T('ST-062', 'Links', 'Lab supplies issued by the store leave the lab-store ledger and arrive in the lab', () => {
  const k = LS.items().find((x) => LS.storeBalance(x.id) >= x.packSize); ok(k, 'a lab item with at least one pack in store');
  const r = LS.requestStock({ lines: [{ kitId: k.id, packs: 1 }], note: 'test' }, lab());
  const sb = LS.storeBalance(k.id), lb = LS.labBalance(k.id);
  LS.issueRequest(r.id, { packs: { [k.id]: 1 } }, st()); eq(LS.storeBalance(k.id), sb - k.packSize);
  LS.receiveRequest(r.id, {}, lab()); eq(LS.labBalance(k.id), lb + k.packSize);
});
T('ST-063', 'Links', 'Only the store can issue lab supplies', () => {
  const k = LS.items().find((x) => LS.storeBalance(x.id) >= x.packSize);
  const r = LS.requestStock({ lines: [{ kitId: k.id, packs: 1 }] }, lab());
  throws(() => LS.issueRequest(r.id, { packs: { [k.id]: 1 } }, ph()), /Only the store/);
});

// ================= N — alerts and approvals for the store =================
T('ST-070', 'Alerts', 'The store sees its own work: receipts to check, lab requests, low stock', () => {
  receive([{ med: 'Pan 40' }]); SV.submitGrn(draft(ph(), [{ med: 'Pan 40' }]), ph());
  const cats = new Set(alertsFor(st()).map((a) => a.category));
  ['GRN Pending Verification', 'Low Stock'].forEach((c) => ok(cats.has(c), 'missing ' + c));
});
T('ST-071', 'Alerts', 'Pharmacy refunds, bill cancellations and cash closing are NOT shown to the store', () => {
  const cats = new Set(alertsFor(st()).map((a) => a.category));
  ['Refund Approval', 'Bill Cancellation', 'Daily Closing', 'Cash Variance'].forEach((c) => ok(!cats.has(c), 'store should not see ' + c));
});
T('ST-072', 'Alerts', 'The store approvals list holds only receipts and corrections it is allowed to decide', () => {
  const items = approvalItems(st());
  ok(items.length > 0); ok(items.every((x) => /GRN|ADJ|receipt|correction/i.test(JSON.stringify(x))), JSON.stringify(items.map((x) => x.type || x.kind)));
});
T('ST-073', 'Alerts', 'A batch that expires shows as Expired Stock and is blocked from sale', () => {
  const b = stock('Pan 40', 5, 5); expire(b);
  ok(alertsFor(st()).some((a) => a.category === 'Expired Stock' && a.refId === b.id)); ok(!K.isIssuable(store.get('batches', b.id)));
});

// ================= V — Store Stock screen and sending on =================
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function screen(hash, wait = 1200) { location.hash = '#/home'; await sleep(150); location.hash = hash; await sleep(wait); return document.querySelector('#view')?.innerText || ''; }
const labKit = () => LS.items().find((x) => LS.usableLots(x.id, 'STORE').reduce((t, l) => t + l.qty, 0) >= x.packSize * 2);

T('ST-080', 'Store Stock', 'The store can send lab supplies without a request; store goes down now, lab goes up only when the lab receives', () => {
  const k = labKit(); ok(k, 'a lab item with 2 packs in store'); const sb = LS.storeBalance(k.id), lb = LS.labBalance(k.id);
  const r = LS.sendToLab({ lines: [{ kitId: k.id, packs: 1 }], note: 'Top-up' }, st());
  eq(r.status, 'ISSUED'); eq(r.storeInitiated, true); eq(LS.storeBalance(k.id), sb - k.packSize); eq(LS.labBalance(k.id), lb);
  LS.receiveRequest(r.id, {}, lab()); eq(LS.labBalance(k.id), lb + k.packSize); eq(store.get('labIndents', r.id).status, 'RECEIVED');
});
T('ST-081', 'Store Stock', 'Sending to the lab: store only, whole packs, never more than the store holds', () => {
  const k = labKit();
  throws(() => LS.sendToLab({ lines: [{ kitId: k.id, packs: 1 }] }, ph()), /Only the store/);
  throws(() => LS.sendToLab({ lines: [{ kitId: k.id, packs: 1.5 }] }, st()), /whole packs/);
  throws(() => LS.sendToLab({ lines: [{ kitId: k.id, packs: 999 }] }, st()), /has only/);
  throws(() => LS.sendToLab({ lines: [] }, st()), /how many/);
});
T('ST-082', 'Store Stock', 'A short arrival of store-sent lab stock is flagged like any other', () => {
  const k = labKit(); const r = LS.sendToLab({ lines: [{ kitId: k.id, packs: 1 }] }, st());
  const got = LS.receiveRequest(r.id, { 0: Math.max(0, r.issue.lines[0].qty - 1) }, lab(), 'One vial broken'); eq(got.status, 'SHORT');
});
T('ST-083', 'Store Stock', 'The Store Stock screen lists medicines and lab supplies in the store with a send button', async () => {
  A.logout(); A.login('store', 'demo123', false);
  try {
    const t = await screen('#/store/stock');
    ok(/Everything in the Central Store/.test(t), t.slice(0, 120)); ok(/To Pharmacy/.test(t)); ok(/To Lab/.test(t)); ok(/Medicine/.test(t) && /Lab/.test(t));
  } finally { A.logout(); A.login('owner', 'demo123', false); }
});
T('ST-084', 'Store Stock', 'Pharmacy staff cannot open the Store Stock screen', async () => {
  A.logout(); A.login('pharmacy', 'demo123', false);
  try { const t = await screen('#/store/stock', 800); ok(!/Everything in the Central Store/.test(t), 'pharmacy should not see the screen'); }
  finally { A.logout(); A.login('owner', 'demo123', false); }
});

// ---------------- runner ----------------
export async function runStoreTests({ keepData = false, only } = {}) {
  const session = { s: sessionStorage.getItem('nallam_hms_session'), l: localStorage.getItem('nallam_hms_session') };
  await resetDemoData(); A.logout(); A.login('owner', 'demo123', false);
  const results = [];
  for (const t of TESTS.filter((x) => !only || only.includes(x.id))) {
    try { await t.fn(); results.push({ id: t.id, group: t.group, name: t.name, pass: true }); }
    catch (e) { results.push({ id: t.id, group: t.group, name: t.name, pass: false, error: e instanceof Fail ? e.message : `${e.name}: ${e.message}` }); }
  }
  if (!keepData) await resetDemoData();
  A.logout(); if (session.s) sessionStorage.setItem('nallam_hms_session', session.s); if (session.l) localStorage.setItem('nallam_hms_session', session.l);
  const failed = results.filter((r) => !r.pass);
  const summary = { total: results.length, passed: results.length - failed.length, failed: failed.length };
  console.table(results.map(({ id, group, name, pass, error }) => ({ id, group, name, result: pass ? 'PASS' : 'FAIL', error: error || '' })));
  return { summary, failed, results };
}
export const testCount = () => TESTS.length;
