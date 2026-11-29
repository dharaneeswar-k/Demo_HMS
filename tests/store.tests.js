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
import * as GI from '../assets/js/grn-import.js';
import { parseEInvoiceQR, demoEInvoiceQR } from '../assets/js/einvoice-qr.js';
import { validateGrn } from '../assets/js/validation.js';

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
T('ST-001', 'Seed', 'Store user has the store permissions (receive, post, transfer, raise corrections, lab issue) — but no reports and no approving corrections', () => {
  const u = st(); eq(u.role, 'STORE_INCHARGE');
  ['grn.create', 'grn.post', 'store.transfer', 'adjustment.request', 'batch.manage', 'labstock.issue', 'medicine.manage', 'supplier.manage'].forEach((p) => ok(A.can(p, u), 'missing ' + p));
  ['reports.view', 'adjustment.approve', 'adjustment.approve.exceptional'].forEach((p) => ok(!A.can(p, u), 'should not have ' + p));
});
T('ST-002', 'Seed', 'Pharmacy staff can see stock but cannot post receipts, transfer, or manage batches', () => {
  const u = ph(); ok(A.can('inventory.view', u));
  ['grn.post', 'store.transfer', 'batch.manage', 'adjustment.approve', 'reports.view'].forEach((p) => ok(!A.can(p, u), 'should not have ' + p));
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
T('ST-012', 'GRN', 'Supplier invoice and a delivery photo are needed — unless “upload documents later” is ticked', () => {
  const r = SV.submitGrn(draft(st(), [{ med: 'Dolo 650' }], { attachments: { invoice: null, photos: [] } }), st());
  eq(r.ok, false); ok(r.validation.errors.some((e) => /Supplier invoice is missing/.test(e.msg))); ok(r.validation.errors.some((e) => /Delivery photo is missing/.test(e.msg)));
  ok(r.validation.errors.filter((e) => /missing/.test(e.msg)).every((e) => e.step === 3), 'document errors belong to step 3');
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
T('ST-041', 'Correction', 'A store correction waits for the Admin / Owner — stock does not change until they approve, then only the store changes', () => {
  const b = stock('Dolo 650', 10, 4);
  const a = SV.requestAdjustment({ batchId: b.id, physicalQty: 4, reason: 'Damaged stock', notes: 'Wet', locationId: STORE() }, st());
  eq(a.status, 'PENDING_APPROVAL'); eq(bal(b, STORE()), 6); ok(!SV.canDecideAdjustment(a, st()), 'store cannot approve');
  throws(() => SV.approveAdjustment(a.id, st()), /not allowed/);
  SV.approveAdjustment(a.id, adminU()); eq(bal(b, STORE()), 4); eq(bal(b, SHELF()), 4);
});
T('ST-042', 'Correction', 'Pharmacy staff raise, the Admin approves; neither the pharmacy nor the store can', () => {
  const b = stock('Dolo 650', 10, 6);
  const a = SV.requestAdjustment({ batchId: b.id, physicalQty: 5, reason: 'Damaged stock', notes: 'Torn strip', locationId: SHELF() }, ph());
  eq(a.status, 'PENDING_APPROVAL'); ok(!SV.canDecideAdjustment(a, ph())); ok(!SV.canDecideAdjustment(a, st()));
  ok(store.all('notifications').some((n) => n.refId === a.id && (n.targetRoles || []).includes('ADMIN') && !(n.targetRoles || []).includes('STORE_INCHARGE')), 'admin told, store not');
  SV.approveAdjustment(a.id, adminU()); eq(bal(b, SHELF()), 5);
});
T('ST-043', 'Correction', 'More than 50 units (or ₹5,000) is marked high value; Admin or Owner approves, never the store', () => {
  const b = stock('Dolo 650', 120);
  const a = SV.requestAdjustment({ batchId: b.id, physicalQty: 10, reason: 'Count mismatch', notes: 'Recount', locationId: STORE() }, st());
  eq(a.status, 'PENDING_OWNER_APPROVAL'); ok(!SV.canDecideAdjustment(a, st())); ok(SV.canDecideAdjustment(a, adminU())); ok(SV.canDecideAdjustment(a, owner()));
  SV.approveAdjustment(a.id, owner()); eq(bal(b, STORE()), 10);
});
T('ST-044', 'Correction', 'Rejecting a correction needs a reason and leaves the stock as it was; the store cannot reject', () => {
  const b = stock('Dolo 650', 10, 6);
  const a = SV.requestAdjustment({ batchId: b.id, physicalQty: 5, reason: 'Damaged stock', notes: 'x', locationId: SHELF() }, ph());
  throws(() => SV.rejectAdjustment(a.id, adminU(), ''), /reason/);
  throws(() => SV.rejectAdjustment(a.id, st(), 'No'), /not allowed/);
  eq(SV.rejectAdjustment(a.id, adminU(), 'Found it').status, 'REJECTED'); eq(bal(b, SHELF()), 6);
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
async function screen(hash, wait = 1200) { document.querySelector('.shell')?.remove(); /* redraw the menu for the user signed in now */ location.hash = '#/home'; await sleep(150); location.hash = hash; await sleep(wait); return document.querySelector('#view')?.innerText || ''; }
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

// ================= W — Receive Stock: documents later, GST QR, import, copy last bill =================
const docsLaterDraft = (lines, patch = {}) => draft(st(), lines, { attachments: { invoice: null, photos: [] }, docsLater: true, docsLaterReason: 'Invoice will come by email / WhatsApp', ...patch });
const fakeAtt = (id, cat) => store.insert('attachments', { id, grnId: 'PENDING', category: cat, name: id + '.png', type: 'image/png', size: 1000, storage: 'idb', validation: cat === 'INVOICE' ? 'INVOICE_DETECTED' : 'PHOTO_UPLOADED', uploadedBy: st().id, uploadedAt: new Date().toISOString() });

T('ST-090', 'Receive', 'No invoice now: tick “upload later” with a reason and the stock can still be received', () => {
  const noReason = SV.submitGrn(docsLaterDraft([{ med: 'Dolo 650' }], { docsLaterReason: '' }), st());
  eq(noReason.ok, false); ok(noReason.validation.errors.some((e) => /why the documents/.test(e.msg)));
  const r = SV.submitGrn(docsLaterDraft([{ med: 'Dolo 650', qty: 20 }]), st());
  ok(r.ok, r.validation.errors[0]?.msg); ok(r.validation.warnings.some((w) => /To upload later: supplier invoice and delivery photo/.test(w.msg)));
  const p = SV.verifyAndPost(r.grn.id, st()); ok(p.posted);
  const g = store.get('grns', r.grn.id); eq(g.status, 'POSTED'); ok(K.grnDocsPending(g)); eq(bal(g.items[0].batchId, STORE()), 20);
});
T('ST-091', 'Receive', 'A receipt with documents pending reminds the store (and the owner sees it)', () => {
  const r = SV.submitGrn(docsLaterDraft([{ med: 'Pan 40' }]), st()); SV.verifyAndPost(r.grn.id, st());
  const a = alertsFor(st()).find((x) => x.category === 'Invoice Pending' && x.refId === r.grn.id);
  ok(a, 'store reminder'); ok(/supplier invoice and delivery photo not uploaded/.test(a.message)); ok(/email/.test(a.message));
  ok(alertsFor(owner()).some((x) => x.category === 'Invoice Pending' && x.refId === r.grn.id), 'owner sees it');
  ok(!alertsFor(ph()).some((x) => x.category === 'Invoice Pending'), 'pharmacy does not');
  ok(!alertsFor(st()).some((x) => x.category === 'Missing Documentation' && x.refId === r.grn.id), 'no double alert');
});
T('ST-092', 'Receive', 'Uploading the invoice later clears the reminder and never changes stock', () => {
  const r = SV.submitGrn(docsLaterDraft([{ med: 'Telma 40', qty: 12 }]), st()); SV.verifyAndPost(r.grn.id, st());
  const g0 = store.get('grns', r.grn.id); const before = bal(g0.items[0].batchId, STORE());
  fakeAtt('ATT-T92I', 'INVOICE');
  let g = SV.attachGrnDocs(g0.id, { invoice: 'ATT-T92I' }, st());
  ok(K.grnDocsPending(g), 'photo still missing'); ok(/delivery photo not uploaded/.test(alertsFor(st()).find((x) => x.refId === g.id && x.category === 'Invoice Pending').message));
  fakeAtt('ATT-T92P', 'DELIVERY_PHOTO');
  g = SV.attachGrnDocs(g0.id, { photos: ['ATT-T92P'] }, st());
  ok(!K.grnDocsPending(g)); ok(g.docsCompletedAt); eq(store.get('attachments', 'ATT-T92I').grnId, g.id);
  ok(!alertsFor(st()).some((x) => x.category === 'Invoice Pending' && x.refId === g.id)); eq(bal(g.items[0].batchId, STORE()), before); eq(g.status, 'POSTED');
  ok(store.all('audit').some((x) => x.action === 'GRN_DOCUMENTS_ADDED' && x.entityId === g.id));
});
T('ST-093', 'Receive', 'Adding documents later: only store / owner, never on a cancelled receipt', () => {
  const r = SV.submitGrn(docsLaterDraft([{ med: 'Dolo 650' }]), st()); fakeAtt('ATT-T93I', 'INVOICE');
  throws(() => SV.attachGrnDocs(r.grn.id, { invoice: 'ATT-T93I' }, nurse()), /not allowed/);
  throws(() => SV.attachGrnDocs(r.grn.id, {}, st()), /Choose the invoice/);
  SV.cancelGrn(r.grn.id, st(), 'Wrong supplier');
  throws(() => SV.attachGrnDocs(r.grn.id, { invoice: 'ATT-T93I' }, st()), /cancelled/);
  ok(!K.grnDocsPending(store.get('grns', r.grn.id)), 'a cancelled receipt has nothing pending');
});
T('ST-094', 'Receive', 'GST e-invoice QR: reads invoice no, date, GSTIN, amount; refuses other QR codes', () => {
  const q = parseEInvoiceQR(demoEInvoiceQR({ sellerGstin: '33AAACS1234K1Z9', docNo: 'SMP/26-27/1500', docDate: '2026-11-20', total: 12543.5, itemCount: 6 }));
  eq([q.sellerGstin, q.docNo, q.docDate, q.total, q.itemCount], ['33AAACS1234K1Z9', 'SMP/26-27/1500', '2026-11-20', 12543.5, 6]); ok(q.irn.length === 64);
  eq(parseEInvoiceQR(JSON.stringify({ SellerGstin: '33abc', DocNo: 'X1', DocTyp: 'INV', DocDt: '01/11/2026', TotInvVal: 10 })).docDate, '2026-11-01');
  throws(() => parseEInvoiceQR('upi://pay?pa=shop@okaxis'), /not a GST e-invoice/);
  throws(() => parseEInvoiceQR(JSON.stringify({ SellerGstin: '33abc', DocNo: 'C1', DocTyp: 'CRN', DocDt: '01/11/2026' })), /credit note/);
});
T('ST-095', 'Receive', 'A scanned QR that does not match the supplier, invoice number or item count is flagged', () => {
  const sup = store.get('suppliers', 'SUP-0001');
  const good = draft(st(), [{ med: 'Dolo 650' }]); good.einvoice = { sellerGstin: String(sup.gstNumber).toUpperCase(), docNo: good.invoiceNo, itemCount: 1 };
  const vg = SV.submitGrn(good, st()).validation; ok(!vg.warnings.some((w) => /GST QR/.test(w.msg)), JSON.stringify(vg.warnings.map((w) => w.msg)));
  const bad = draft(st(), [{ med: 'Dolo 650' }]); bad.einvoice = { sellerGstin: '29ZZZZZ9999Z1Z9', docNo: 'OTHER/1', itemCount: 5 };
  const w = SV.submitGrn(bad, st()).validation.warnings.map((x) => x.msg).join(' | ');
  ok(/belongs to GSTIN 29ZZZZZ9999Z1Z9/.test(w)); ok(/does not match the scanned GST QR/.test(w)); ok(/says the invoice has 5 item/.test(w));
});
T('ST-096', 'Receive', 'CSV import: finds the header under the firm name, skips the total row, reads mm/yy expiry, reports unknown names', () => {
  const csv = ['SRI MURUGAN PHARMA,,,,', 'Bill No: SMP/1500,,,,', '', 'Item Name,Batch No.,Exp.,Qty,Free,Rate,MRP,GST %', 'Dolo 650,dl24a,07/28,30,2,18.5,30.9,12', 'ZZ UNKNOWN SYRUP,Z1,12/27,5,0,40,60,12', 'TOTAL,,,35,2,,,'].join('\n');
  const r = GI.parseInvoiceCSV(csv, 'SUP-0001');
  eq(r.headerRow, 4); eq(r.lines.length, 1); eq(r.unmatched.length, 1);
  const l = r.lines[0]; eq([l.medicineId, l.batchNo, l.expiryDate, l.receivedQty, l.freeQty, l.ptr, l.how], [M('Dolo 650').id, 'DL24A', '2028-07-31', 30, 2, 18.5, 'name']);
  eq(r.unmatched[0].name, 'ZZ UNKNOWN SYRUP');
  throws(() => GI.parseInvoiceCSV('a,b\n1,2'), /Could not find the item and quantity columns/);
});
async function makeXlsx(rows, deflate) {
  const enc = new TextEncoder(); const xe = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const strs = []; const si = (t) => { let i = strs.indexOf(t); if (i < 0) { strs.push(t); i = strs.length - 1; } return i; };
  const L = (n) => String.fromCharCode(65 + n);
  const sheet = `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows.map((r, ri) => `<row r="${ri + 1}">${r.map((c, ci) => c === '' ? '' : typeof c === 'number' ? `<c r="${L(ci)}${ri + 1}"><v>${c}</v></c>` : `<c r="${L(ci)}${ri + 1}" t="s"><v>${si(c)}</v></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`;
  const files = {
    'xl/workbook.xml': '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Bill" sheetId="1" r:id="rId3"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId3" Type="worksheet" Target="worksheets/sheet7.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>wrong sheet</t></is></c></row></sheetData></worksheet>',
    'xl/worksheets/sheet7.xml': sheet
  };
  files['xl/sharedStrings.xml'] = `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${strs.map((t) => `<si><t>${xe(t)}</t></si>`).join('')}</sst>`;
  const parts = []; const central = []; let off = 0; const names = Object.keys(files);
  for (const name of names) {
    const nb = enc.encode(name); const raw = enc.encode(files[name]);
    const data = deflate ? new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()) : raw;
    const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(8, deflate ? 8 : 0, true); lh.setUint32(18, data.length, true); lh.setUint32(22, raw.length, true); lh.setUint16(26, nb.length, true);
    parts.push(new Uint8Array(lh.buffer), nb, data);
    const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(10, deflate ? 8 : 0, true); ch.setUint32(20, data.length, true); ch.setUint32(24, raw.length, true); ch.setUint16(28, nb.length, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), nb); off += 30 + nb.length + data.length;
  }
  const cs = central.reduce((a, b) => a + b.length, 0);
  const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, names.length, true); end.setUint16(10, names.length, true); end.setUint32(12, cs, true); end.setUint32(16, off, true);
  return new File([...parts, ...central, new Uint8Array(end.buffer)], 'bill.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
T('ST-097', 'Receive', 'Excel (.xlsx) import: reads the first sheet (compressed or not), Excel date numbers and text cells', async () => {
  const rows = [['SRI MURUGAN PHARMA'], [], ['Product', 'Batch', 'Expiry', 'Qty', 'Free', 'PTR', 'MRP', 'GST %'], ['Pan 40', 'px9', 47483, 40, '', 61.2, 98, 12], ['Telma 40', 'TL1', '06/2029', 10, 1, 120, 190, '']];
  for (const deflate of [false, true]) {
    const r = await GI.parseInvoiceFile(await makeXlsx(rows, deflate), 'SUP-0001');
    eq(r.lines.length, 2, 'deflate=' + deflate); eq(r.unmatched.length, 0);
    const [a, b] = r.lines;
    eq([a.medicineId, a.batchNo, a.expiryDate, a.receivedQty, a.freeQty, a.ptr, a.mrp], [M('Pan 40').id, 'PX9', '2029-12-31', 40, 0, 61.2, 98]);
    eq([b.medicineId, b.expiryDate, b.freeQty, b.gstGiven], [M('Telma 40').id, '2029-06-30', 1, false]);
  }
  try { await GI.parseInvoiceFile(new File(['x'], 'old.xls')); throw new Fail('expected .xls refusal'); } catch (e) { if (e instanceof Fail) throw e; ok(/Old Excel/.test(e.message)); }
});
T('ST-098', 'Receive', 'A supplier’s item name linked once is remembered for that supplier only', () => {
  const csv = 'Product,Batch,Expiry,Qty\nDOLO-650 TAB 15S,D1,07/28,10';
  eq(GI.parseInvoiceCSV(csv, 'SUP-0001').unmatched.length, 1, 'unknown at first');
  throws(() => SV.rememberItemNames('SUP-0001', { [GI.aliasKey('DOLO-650 TAB 15S')]: M('Dolo 650').id }, nurse()), /not allowed/);
  eq(SV.rememberItemNames('SUP-0001', { [GI.aliasKey('DOLO-650 TAB 15S')]: M('Dolo 650').id }, st()), 1);
  const r = GI.parseInvoiceCSV(csv, 'SUP-0001'); eq(r.lines.length, 1); eq(r.lines[0].medicineId, M('Dolo 650').id); eq(r.lines[0].how, 'remembered');
  const other = store.all('suppliers').find((s) => s.id !== 'SUP-0001');
  eq(GI.parseInvoiceCSV(csv, other.id).unmatched.length, 1, 'another supplier does not use it');
  eq(GI.parseInvoiceCSV('Product,Qty\ndolo 650 tab. 15s,4', 'SUP-0001').lines[0].how, 'remembered', 'case and dots do not matter');
});
T('ST-099', 'Receive', 'Copy last bill: same medicines, rates, discount and GST — batch, expiry and quantity left for the store', () => {
  const g = receive([{ med: 'Dolo 650', ptr: 18, mrp: 31 }, { med: 'Dolo 650', ptr: 18, mrp: 31 }, { med: 'Pan 40', ptr: 60, mrp: 99 }], { supplierId: 'SUP-0002' });
  eq(GI.supplierBills('SUP-0002')[0].id, g.id, 'newest first');
  const lines = GI.linesFromBill(g.id);
  eq(lines.map((l) => [l.medicineId, l.ptr, l.mrp]), [[M('Dolo 650').id, 18, 31], [M('Pan 40').id, 60, 99]], 'one line per medicine');
  ok(lines.every((l) => !('batchNo' in l) && !('expiryDate' in l) && !('receivedQty' in l)));
});
T('ST-100', 'Receive', 'The Receive Stock screen offers Import / Copy last bill / Type manually and the GST QR scan', async () => {
  A.logout(); A.login('store', 'demo123', false);
  try {
    const t1 = await screen('#/grn/new');
    ok(/Scan GST QR/.test(t1), t1.slice(0, 200)); ok(/Items, Batches & Lots/.test(t1) && /Review & Post Stock/.test(t1), 'three steps');
    ok(/later/i.test(t1), 'documents can be uploaded later'); ok(!/&amp;/.test(t1), 'no escaped & on screen');
    ok(!/On the way/.test([...document.querySelectorAll('#view [data-k=locationId] option')].map((o) => o.textContent).join()), 'only store / pharmacy receive from suppliers');
    document.querySelector('[data-act=next]').click(); await sleep(300);
    const t2 = document.querySelector('#view').innerText;
    ok(/Add items from this delivery/.test(t2)); ok(/Import Supplier Excel/.test(t2)); ok(/Copy Previous Bill/.test(t2)); ok(/Enter Items Manually/.test(t2));
  } finally { A.logout(); A.login('owner', 'demo123', false); }
});

// ================= One item list · 4 types · one request flow (ST-101 …) =================
const W = { store: 'LOC-02', ph: 'LOC-01', ward: 'LOC-03', icu: 'LOC-04', lab: 'LOC-06', front: 'LOC-07', hk: 'LOC-08', transit: 'LOC-90' };
const rec = () => U('reception'); const adminU = () => U('admin');
const asRole = (role, id = 'USR-T-' + role) => ({ id, name: 'Test ' + role, role, active: true }); // nurse login shares an id with another user in the seed
const kitLine = (kitId, { lot = 'LT' + (++inv), exp = addDays(400), packs = 2, rate = 900, cold = true } = {}) => ({ kitId, batchNo: lot, expiryDate: exp, mfgDate: '', receivedQty: packs, freeQty: 0, invoiceQty: packs, ptr: rate, mrp: '', gstPct: 12, discountPct: 0, remarks: '', coldOk: cold });
const genLine = (brand, qty = 10, rate = 50) => ({ medicineId: M(brand).id, batchNo: '', expiryDate: '', mfgDate: '', receivedQty: qty, freeQty: 0, invoiceQty: qty, ptr: rate, mrp: '', gstPct: 18, discountPct: 0, remarks: '' });
const anyAdmission = () => store.all('ipAdmissions').find((a) => ['ADMITTED', 'DISCHARGE_INITIATED'].includes(a.status));
let SI; let RQ; // stock-items / stock-requests (loaded on first use so older test runs keep working)
const mods = async () => { SI ||= await import('../assets/js/stock-items.js'); RQ ||= await import('../assets/js/stock-requests.js'); };

T('ST-101', 'Item types', 'Every item has a type: medicines, consumables and general items in the item list, lab items in the lab list', async () => {
  await mods();
  ok(store.all('medicines').every((m) => ['MEDICINE', 'CONSUMABLE', 'GENERAL'].includes(SI.itemTypeOf(m))), 'every item has a known type');
  eq(SI.itemTypeOf(M('Dispovan Syringe 5 ml')), 'CONSUMABLE'); eq(SI.itemTypeOf(M('Dolo 650')), 'MEDICINE'); eq(SI.itemTypeOf(M('Phenyl (Black) 5 L can')), 'GENERAL');
  eq(SI.itemTypeOf({ category: 'Medical Consumables' }), 'CONSUMABLE', 'old record without itemType is worked out from its category');
  ok(SI.isSellable(M('Dolo 650')) && SI.isSellable(M('Dispovan Syringe 5 ml')) && !SI.isSellable(M('Phenyl (Black) 5 L can')), 'only medicines + consumables are sellable');
  const cat = SI.catalog(); ok(cat.some((o) => o.type === 'LAB') && cat.some((o) => o.type === 'GENERAL'), 'one catalog holds all 4 types');
  ok(store.all('batches').filter((b) => SI.itemTypeOf(store.get('medicines', b.medicineId)) === 'GENERAL').every((b) => !b.expiryDate), 'general items carry no expiry');
});
T('ST-102', 'Item types', 'General items never reach the pharmacy: not on the bill search, not refilled, no pharmacy-refill alert', async () => {
  await mods();
  const gen = M('Phenyl (Black) 5 L can');
  ok(!refillSuggestions().some((x) => x.m.id === gen.id), 'not suggested for pharmacy refill');
  ok(!K.derivedAlerts().some((a) => a.category === 'Pharmacy Refill' && a.refId === gen.id), 'no refill alert');
  ok(K.medicineStock(gen.id).store > 0, 'but it is in the store');
});
T('ST-103', 'Item types', 'A general item can be added without generic name or strength; a medicine still needs them', async () => {
  const { createMedicine } = await import('../assets/js/modules/medicines.js');
  const g = createMedicine({ itemType: 'GENERAL', brandName: 'Mop refill ' + inv, category: 'Housekeeping', unit: 'Piece', gstPct: 18, reorderLevel: 4 }, st());
  eq([g.itemType, g.form, g.barcode], ['GENERAL', 'General', '']);
  throws(() => createMedicine({ itemType: 'MEDICINE', brandName: 'No generic ' + inv, unit: 'Strip', reorderLevel: 4 }, st()), /generic/i);
});
T('ST-104', 'Receive', 'One bill with a medicine, a consumable, a lab item and a general item posts each into the right stock', async () => {
  await mods();
  const k = LS.item('KIT-0002'); const lb = LS.storeBalance(k.id); const pb = K.medicineStock(M('Phenyl (Black) 5 L can').id).store;
  const g = draft(st(), [{ med: 'Dolo 650', qty: 30 }, { med: 'Dispovan Syringe 5 ml', qty: 100, exp: '' }]);
  g.items[1].expiryDate = ''; g.items[1].mfgDate = '';
  g.items.push(kitLine(k.id, { packs: 2 }), genLine('Phenyl (Black) 5 L can', 4, 190));
  const r = SV.submitGrn(g, st()); ok(r.ok, 'mixed bill passes: ' + (r.validation.errors[0]?.msg || ''));
  ok(SV.verifyAndPost(r.grn.id, st()).posted, 'posted');
  const p = store.get('grns', r.grn.id);
  eq(LS.storeBalance(k.id) - lb, 2 * k.packSize, 'lab item: packs × units per pack into the store (lab ledger)');
  ok(p.items[2].lotId && !p.items[2].batchId, 'lab line has a lot, not a batch');
  eq(K.medicineStock(M('Phenyl (Black) 5 L can').id).store - pb, 4, 'general item into the store');
  const gb = store.get('batches', p.items[3].batchId); eq([gb.expiryDate, K.batchStatus(gb), gb.batchNo.startsWith('GRN-')], [null, 'ACTIVE', true], 'general: auto batch, no expiry');
  eq(store.get('batches', p.items[1].batchId).expiryDate, null, 'consumable without a printed expiry');
  eq(K.grnTotals(p).items, 4); eq(Object.keys(K.grnTotals(p).byType).sort(), ['CONSUMABLE', 'GENERAL', 'LAB', 'MEDICINE']);
});
T('ST-105', 'Receive', 'Each line asks only for what its type needs', async () => {
  const errs = (it) => validateLine(it);
  const med = { medicineId: M('Dolo 650').id, batchNo: 'X1', expiryDate: '', mfgDate: '', receivedQty: 5, ptr: 10, mrp: 15 };
  ok(errs(med).some((e) => /expiry/.test(e)) && errs(med).some((e) => /manufacturing/.test(e)), 'medicine: expiry and mfg required');
  const con = { medicineId: M('Dispovan Syringe 5 ml').id, batchNo: '', expiryDate: '', mfgDate: '', receivedQty: 5, ptr: 4, mrp: '' };
  ok(errs(con).some((e) => /batch number/.test(e)) && errs(con).some((e) => /MRP/.test(e)) && !errs(con).some((e) => /expiry|manufacturing/.test(e)), 'consumable: batch + MRP, expiry optional');
  const gen = { medicineId: M('Phenyl (Black) 5 L can').id, batchNo: '', expiryDate: '', mfgDate: '', receivedQty: 5, ptr: 100, mrp: '' };
  eq(errs(gen), [], 'general: only qty + rate');
  const labCold = { ...kitLine('KIT-0002', { cold: false }) };
  ok(errs(labCold).some((e) => /arrive cold/.test(e)), 'cold lab item must arrive cold');
  ok(errs({ ...kitLine('KIT-0001'), batchNo: '', expiryDate: '' }).some((e) => /lot number/.test(e)), 'lab: lot required');
  ok(errs({ ...kitLine('KIT-0001'), expiryDate: '' }).some((e) => /expiry/.test(e)), 'lab: expiry required');
});
T('ST-106', 'Receive', 'A lab lot already received with another expiry, or the same lot twice on one bill, is stopped', () => {
  const l = store.all('labLots').find((x) => x.kitId === 'KIT-0001');
  ok(validateLine({ ...kitLine('KIT-0001', { lot: l.lot, exp: addDays(999) }) }).some((e) => /received before/.test(e)), 'expiry clash');
  const g = draft(st(), []); g.items = [kitLine('KIT-0001', { lot: 'DUP1' }), kitLine('KIT-0001', { lot: 'DUP1' })];
  ok(validateGrnAll(g).some((e) => /duplicate lot/.test(e)), 'duplicate lot');
});
T('ST-107', 'Receive', 'A new lab item met on a bill can be added by the store; the pharmacy cannot', () => {
  const k = LS.addItemFromReceipt({ name: 'Malaria Pf/Pv card ' + inv, kind: 'RAPID', unit: 'card', packLabel: 'box', packSize: 25, storage: 'ROOM', reorderLevel: 10, parLevel: 40, storeMin: 50 }, st());
  ok(k.id && k.addedFrom === 'RECEIPT');
  throws(() => LS.addItemFromReceipt({ name: 'X ' + inv }, ph()), /not allowed/);
});
T('ST-108', 'Item types', 'Stock without expiry is issued last (FEFO) and never shows in expiry alerts', async () => {
  await mods();
  const g = receive([{ med: 'Dispovan Syringe 5 ml', qty: 10, batch: 'NOEXP' + inv }]);
  const dated = store.get('batches', g.items[0].batchId);
  const g2 = draft(st(), [{ med: 'Dispovan Syringe 5 ml', qty: 10 }]); g2.items[0].expiryDate = ''; g2.items[0].mfgDate = ''; g2.items[0].batchNo = 'NONE' + inv;
  const r = SV.submitGrn(g2, st()); ok(r.ok); SV.verifyAndPost(r.grn.id, st());
  const undated = store.get('batches', store.get('grns', r.grn.id).items[0].batchId);
  const order = K.fefoBatches(M('Dispovan Syringe 5 ml').id, W.store).map((b) => b.id);
  ok(order.indexOf(dated.id) < order.indexOf(undated.id), 'dated batch first, no-expiry batch last');
  ok(!K.derivedAlerts().some((a) => a.refId === undated.id), 'no expiry alert');
});
T('ST-109', 'Receive', 'Copy last bill also copies lab lines (rate per pack)', () => {
  const g = draft(st(), [{ med: 'Dolo 650' }], { supplierId: 'SUP-0009' }); g.items.push(kitLine('KIT-0002', { rate: 1750 }));
  const r = SV.submitGrn(g, st()); ok(r.ok); SV.verifyAndPost(r.grn.id, st());
  const lines = GI.linesFromBill(r.grn.id);
  ok(lines.some((l) => l.key === 'L:KIT-0002' && l.ptr === 1750) && lines.some((l) => l.key === 'M:' + M('Dolo 650').id));
});
T('ST-110', 'Requests', 'A place asks, the store gives less, it is on the way, the place confirms — stock moves store → on the way → place', async () => {
  await mods();
  const pen = M('Ball pen (blue)').id; const s0 = K.medicineStock(pen).store;
  const { request: r } = RQ.raiseRequest({ placeId: W.front, lines: [{ medicineId: pen, qty: 5 }] }, rec());
  eq(r.status, 'REQUESTED');
  RQ.issueRequest(r.id, { give: { [pen]: 3 } }, st());
  eq([r.status, r.issue.partial, K.medicineStock(pen).store, K.medicineStock(pen).transit], ['ISSUED', true, s0 - 3, 3], 'issued less; on the way');
  RQ.receiveRequest(r.id, {}, rec());
  eq([r.status, RQ.placeStock(W.front).find((x) => x.medicineId === pen).qty, K.medicineStock(pen).transit, K.medicineStock(pen).places], ['RECEIVED', 3, 0, 3]);
  eq(K.medicineStock(pen).available, s0 - 3 + K.medicineStock(pen).pharmacy, 'stock out at a place no longer counts as available to hand out');
});
T('ST-111', 'Requests', 'Less arrived → flagged short; the store either puts it back (found) or writes it off (lost)', async () => {
  await mods();
  const roll = M('Thermal bill roll 79 mm').id;
  const mk = () => { const { request: r } = RQ.raiseRequest({ placeId: W.front, lines: [{ medicineId: roll, qty: 4 }] }, rec()); RQ.issueRequest(r.id, {}, st()); RQ.receiveRequest(r.id, { [roll]: 1 }, rec()); return r; };
  const a = mk(); eq([a.status, a.short.lines[0].missing], ['SHORT', 3]);
  ok(alertsFor(st()).some((x) => x.category === 'Short Arrival' && x.refId === a.id), 'store is alerted');
  const s0 = K.medicineStock(roll).store; RQ.resolveShort(a.id, 'FOUND', '', st());
  eq([K.medicineStock(roll).store - s0, K.medicineStock(roll).transit], [3, 0], 'found: back to the store');
  const b = mk(); throws(() => RQ.resolveShort(b.id, 'LOST', '', st()), /what happened/);
  const t0 = K.medicineStock(roll).onHand; RQ.resolveShort(b.id, 'LOST', 'Fell in the lift', st());
  eq([t0 - K.medicineStock(roll).onHand, K.medicineStock(roll).transit], [3, 0], 'lost: written off');
  throws(() => RQ.resolveShort(b.id, 'FOUND', '', st()), /Nothing to settle/);
});
T('ST-112', 'Requests', 'Only your own place; lab items only from the lab; reject needs a reason; cancel only before the store acts', async () => {
  await mods();
  const tissue = M('Tissue roll').id;
  throws(() => RQ.raiseRequest({ placeId: W.ward, lines: [{ medicineId: tissue, qty: 2 }] }, rec()), /only for your own place/);
  throws(() => RQ.raiseRequest({ placeId: W.front, lines: [{ kitId: 'KIT-0001', packs: 1 }] }, rec()), /only by the Laboratory/);
  throws(() => RQ.raiseRequest({ placeId: W.front, lines: [] }, rec()), /at least one item/);
  const { request: r } = RQ.raiseRequest({ placeId: W.front, lines: [{ medicineId: tissue, qty: 2 }] }, rec());
  throws(() => RQ.rejectRequest(r.id, '', st()), /reason/);
  throws(() => RQ.issueRequest(r.id, {}, ph()), /Only the store/);
  RQ.rejectRequest(r.id, 'Buy locally', st()); eq(r.status, 'REJECTED');
  throws(() => RQ.cancelRequest(r.id, rec()), /not acted on/);
  const { request: r2 } = RQ.raiseRequest({ placeId: W.front, lines: [{ medicineId: tissue, qty: 1 }] }, rec());
  RQ.cancelRequest(r2.id, rec()); eq(r2.status, 'CANCELLED');
});
T('ST-113', 'Requests', 'Housekeeping has no login: the store hands items over directly, with the name of who took them', async () => {
  await mods();
  const ph5 = M('Phenyl (Black) 5 L can').id; const s0 = K.medicineStock(ph5).store;
  throws(() => RQ.issueDirect({ placeId: W.hk, lines: [{ medicineId: ph5, qty: 1 }] }, st()), /name of the person/);
  const r = RQ.issueDirect({ placeId: W.hk, lines: [{ medicineId: ph5, qty: 2 }], handedTo: 'Muniyamma' }, st());
  eq([r.status, r.direct, r.receive.handedTo, K.medicineStock(ph5).store, RQ.placeStock(W.hk).find((x) => x.medicineId === ph5).qty], ['RECEIVED', true, 'Muniyamma', s0 - 2, 2]);
  // a request for a "direct" place is received the moment it is issued
  const { request: q } = RQ.raiseRequest({ placeId: W.hk, lines: [{ medicineId: ph5, qty: 1 }] }, adminU());
  RQ.issueRequest(q.id, {}, st()); eq(q.status, 'RECEIVED');
});
T('ST-114', 'My Stock', 'Use is recorded against a patient on a ward, against the department elsewhere; stock goes down FEFO', async () => {
  await mods();
  const nurseU = asRole('NURSE'); const syr = M('Dispovan Syringe 5 ml').id;
  const { request: r } = RQ.raiseRequest({ placeId: W.ward, lines: [{ medicineId: syr, qty: 10 }] }, nurseU); RQ.issueRequest(r.id, {}, st()); RQ.receiveRequest(r.id, {}, nurseU);
  throws(() => RQ.recordUse({ placeId: W.ward, medicineId: syr, qty: 2, purpose: 'PATIENT' }, nurseU), /patient/);
  const adm = anyAdmission(); ok(adm, 'an admitted patient in the seed');
  const u = RQ.recordUse({ placeId: W.ward, medicineId: syr, qty: 2, purpose: 'PATIENT', admissionId: adm.id }, nurseU);
  eq([u.patientId, u.billed, RQ.placeStock(W.ward).find((x) => x.medicineId === syr).qty], [adm.patientId, false, 8]);
  throws(() => RQ.recordUse({ placeId: W.ward, medicineId: syr, qty: 1, purpose: 'WASTE' }, nurseU), /what happened/);
  throws(() => RQ.recordUse({ placeId: W.ward, medicineId: syr, qty: 99, purpose: 'DEPT' }, nurseU), /Only 8/);
  const pen = M('Ball pen (blue)').id; RQ.issueDirect({ placeId: W.front, lines: [{ medicineId: pen, qty: 2 }], handedTo: 'Divya' }, st());
  throws(() => RQ.recordUse({ placeId: W.front, medicineId: pen, qty: 1, purpose: 'PATIENT', admissionId: adm.id }, rec()), /for the department/);
  ok(RQ.recordUse({ placeId: W.front, medicineId: pen, qty: 1, purpose: 'DEPT' }, rec()).id);
  throws(() => RQ.recordUse({ placeId: W.ward, medicineId: syr, qty: 1, purpose: 'DEPT' }, st()), /staff can record/, 'the store does not record ward use');
  ok(store.all('movements').some((m) => m.type === 'PLACE_USE' && m.reference === u.id), 'ledger movement');
});
T('ST-115', 'My Stock', 'Unused items go back to the store', async () => {
  await mods();
  const nurseU = asRole('NURSE'); const can_ = M('Sterile Surgical Gloves 7.5').id;
  RQ.issueDirect({ placeId: W.icu, lines: [{ medicineId: can_, qty: 4 }], handedTo: 'Sr. Mary' }, st());
  const s0 = K.medicineStock(can_).store;
  throws(() => RQ.returnToStore({ placeId: W.icu, medicineId: can_, qty: 1, reason: '' }, nurseU), /reason/);
  RQ.returnToStore({ placeId: W.icu, medicineId: can_, qty: 3, reason: 'Not needed' }, nurseU);
  eq([K.medicineStock(can_).store - s0, RQ.placeStock(W.icu).find((x) => x.medicineId === can_).qty], [3, 1]);
});
T('ST-116', 'Requests', 'The lab asks for lab items and gloves in one go: kits go to the lab’s own flow, both show in the store inbox', async () => {
  await mods();
  const res = RQ.raiseRequest({ placeId: W.lab, lines: [{ kitId: 'KIT-0001', packs: 1 }, { medicineId: M('Sterile Surgical Gloves 7.5').id, qty: 5 }] }, lab());
  ok(res.labIndent && res.request, 'both created'); eq(res.request.labIndentId, res.labIndent.id);
  const inbox = RQ.storeInbox(); ok(inbox.some((x) => x.kind === 'LAB' && x.id === res.labIndent.id) && inbox.some((x) => x.kind === 'REQ' && x.id === res.request.id));
});
T('ST-117', 'Requests', 'Alerts: the store sees waiting requests; the place sees deliveries to confirm; others see neither', async () => {
  await mods();
  const tissue = M('Tissue roll').id;
  const { request: r } = RQ.raiseRequest({ placeId: W.front, lines: [{ medicineId: tissue, qty: 1 }], urgent: true }, rec());
  ok(alertsFor(st()).some((a) => a.category === 'Stock Request Waiting' && a.refId === r.id && a.severity === 'critical'), 'store: urgent request');
  ok(!alertsFor(ph()).some((a) => a.refId === r.id), 'pharmacy does not see it');
  RQ.issueRequest(r.id, {}, st());
  ok(alertsFor(U('saranya')).some((a) => a.category === 'Delivery to Confirm' && a.refId === r.id), 'any front-office user sees the delivery');
  ok(!alertsFor(lab()).some((a) => a.refId === r.id), 'the lab does not');
  RQ.receiveRequest(r.id, {}, rec()); ok(!alertsFor(rec()).some((a) => a.refId === r.id), 'gone once received');
});
T('ST-118', 'Requests', 'The pharmacy can ask the store too; what arrives is on the pharmacy shelf and can be sold', async () => {
  await mods();
  const dolo = M('Dolo 650').id; const p0 = K.medicineStock(dolo).pharmacy;
  const { request: r } = RQ.raiseRequest({ placeId: W.ph, lines: [{ medicineId: dolo, qty: 6 }] }, ph());
  RQ.issueRequest(r.id, {}, st()); RQ.receiveRequest(r.id, {}, ph());
  eq(K.medicineStock(dolo).pharmacy - p0, 6);
  ok(K.fefoBatches(dolo, W.ph).length > 0, 'sellable FEFO batches on the shelf');
});
T('ST-119', 'Screens', 'Store Stock shows 4 sections; Receive Stock adapts a lab line; Requests and My Stock open for their users', async () => {
  A.logout(); A.login('store', 'demo123', false);
  try {
    const t1 = await screen('#/store/stock', 1500);
    ok(/Medicines/.test(t1) && /Consumables/.test(t1) && /Lab items/.test(t1) && /General items/.test(t1), 'four sections');
    const t2 = await screen('#/grn/new?kit=KIT-0002', 1500);
    ok(/Scan GST QR/.test(t2), 'receive screen opens with a lab line ready');
    ok(store.all('labKits').length > 0);
    const t3 = await screen('#/requests', 1200); ok(/Inbox/.test(t3) && /Issue directly/.test(t3), 'store inbox');
  } finally { A.logout(); A.login('reception', 'demo123', false); }
  try { const t4 = await screen('#/my-stock', 1200); ok(/Front Office/.test(t4) && /Ask the store/.test(t4), 'reception: My Stock for the front office'); }
  finally { A.logout(); A.login('owner', 'demo123', false); }
});
/** Validation messages for one line on an otherwise valid receipt. */
function validateLine(it) { const g = draft(st(), []); g.items = [{ freeQty: 0, invoiceQty: '', gstPct: 12, discountPct: 0, remarks: '', ...it }]; return validateGrnAll(g); }
function validateGrnAll(g) { return validateGrn(g).errors.filter((e) => e.step === 2).map((e) => e.msg); }

T('ST-120', 'Receive', 'The sample mixed bill (docs/sample-bills/mixed-stock-bill.xlsx) imports all 4 types and matches every row', async () => {
  const buf = await (await fetch('docs/sample-bills/mixed-stock-bill.xlsx')).blob();
  const r = await GI.parseInvoiceFile(new File([buf], 'mixed-stock-bill.xlsx'), 'SUP-0011');
  eq([r.lines.length, r.unmatched.length], [13, 0], 'every row matched');
  eq(r.lines.filter((l) => l.key.startsWith('L:')).map((l) => l.kitId), ['KIT-0002', 'KIT-0001', 'KIT-0015'], 'lab items matched from the lab list');
  const lft = r.lines.find((l) => l.kitId === 'KIT-0002'); eq([lft.batchNo, lft.receivedQty, lft.ptr], ['LFT2611B', 2, 1800], 'lot, packs, rate per pack');
  eq(GI.matchRow('lft reagent kit (biochemistry)', '', null).key, 'L:KIT-0002', 'lab item also matches by name');
});

// ================= Store Log — every hand-over, captured by itself =================
let SL; const slog = async () => (SL ||= await import('../assets/js/store-log.js'));
T('ST-121', 'Store Log', 'A request issued shows who gave it, “on the way” until the place confirms, then who received it — with store stock before and after', async () => {
  await mods(); const L = await slog();
  const pen = M('Ball pen (blue)').id; const s0 = K.medicineStock(pen).store;
  const { request: r } = RQ.raiseRequest({ placeId: W.front, lines: [{ medicineId: pen, qty: 4 }] }, rec());
  RQ.issueRequest(r.id, {}, st());
  let x = L.storeLog({ item: 'M:' + pen }).find((l) => l.ref === r.id);
  ok(x, 'logged without anyone typing it');
  eq([x.kind, x.qty, x.before, x.after, x.toName, x.givenBy, x.status, x.receivedBy], ['OUT', 4, s0, s0 - 4, 'Front Office', st().name, 'On the way', '']);
  RQ.receiveRequest(r.id, {}, rec());
  x = L.storeLog({ item: 'M:' + pen }).find((l) => l.ref === r.id);
  eq([x.status, x.receivedBy, !!x.receivedAt], ['Received', rec().name, true], 'receiver filled in once the place confirms');
});
T('ST-122', 'Store Log', 'Direct hand-over names the person; items sent back show as back to store; lab issues and pharmacy transfers are in the same log', async () => {
  await mods(); const L = await slog();
  const ph5 = M('Phenyl (Black) 5 L can').id;
  const d = RQ.issueDirect({ placeId: W.hk, lines: [{ medicineId: ph5, qty: 1 }], handedTo: 'Muniyamma' }, st());
  const h = L.storeLog({ item: 'M:' + ph5 }).find((l) => l.ref === d.id);
  eq([h.toName, h.receivedBy, h.status], ['Housekeeping', 'Muniyamma', 'Handed over']);
  const gl = M('Tissue roll').id;
  RQ.issueDirect({ placeId: W.front, lines: [{ medicineId: gl, qty: 3 }], handedTo: 'Divya' }, st());
  const before = K.medicineStock(gl).store;
  const ref = RQ.returnToStore({ placeId: W.front, medicineId: gl, qty: 2, reason: 'Not needed' }, rec());
  const b = L.storeLog({ item: 'M:' + gl }).find((l) => l.ref === ref);
  eq([b.kind, b.toName, b.qty, b.before, b.after, b.givenBy], ['BACK', 'Front Office', 2, before, before + 2, rec().name]);
  const b2 = stock('Dolo 650', 30, 10);
  ok(L.storeLog({ item: 'M:' + b2.medicineId }).some((l) => l.toName === 'Pharmacy' && l.qty === 10 && l.kind === 'OUT'), 'store → pharmacy transfer');
  const k = labKit(); const lb = LS.storeBalance(k.id);
  const s = LS.sendToLab({ lines: [{ kitId: k.id, packs: 1 }] }, st());
  const lx = L.storeLog({ item: 'L:' + k.id }).find((l) => l.ref === s.id);
  eq([lx.toName, lx.qty, lx.before, lx.after, lx.status], ['Laboratory', k.packSize, lb, lb - k.packSize, 'On the way']);
});
T('ST-123', 'Store Log', 'Every line adds up: after = before − given (or + returned), and the last line matches the store stock now', async () => {
  const L = await slog(); const all = L.storeLog();
  ok(all.length > 10);
  eq(all.filter((x) => x.after !== x.before + (x.kind === 'BACK' ? x.qty : -x.qty)).length, 0, 'before/after consistent');
  const dolo = M('Dolo 650').id;
  ok(L.storeLog({ item: 'M:' + dolo }).every((x) => x.medicineId === dolo), 'item filter');
  ok(L.storeLog({ place: W.ph }).every((x) => x.toId === W.ph), 'place filter');
  A.logout(); A.login('store', 'demo123', false);
  try { const t1 = await screen('#/store-log', 1200); ok(/Store stock/.test(t1) && /Gave/.test(t1) && /Got/.test(t1), 'screen shows given / received and stock before → after'); }
  finally { A.logout(); A.login('owner', 'demo123', false); }
  A.logout(); A.login('pharmacy', 'demo123', false);
  try { const t2 = await screen('#/store-log', 800); ok(!/Recorded automatically/.test(t2), 'pharmacy cannot open the store log'); }
  finally { A.logout(); A.login('owner', 'demo123', false); }
});

// ================= Store → Pharmacy and Store → Lab — one desk layout =================
T('ST-124', 'Desks', 'Store → Pharmacy lists what the pharmacy asked for; the store sees Bulk transfer / Pharmacy requests / History, the pharmacy sees “Ask the store”', async () => {
  await mods(); const TR = await import('../assets/js/modules/transfers.js');
  const { request: r } = RQ.raiseRequest({ placeId: W.ph, lines: [{ medicineId: M('Pan 40').id, qty: 6 }], urgent: true }, ph());
  ok(TR.pharmacyRequests().some((x) => x.id === r.id), 'request listed for the store');
  A.logout(); A.login('store', 'demo123', false);
  try {
    const t1 = await screen('#/transfers?tab=requests', 1200);
    ok(/Bulk transfer/.test(t1) && /Pharmacy requests/.test(t1) && /Transfer history/.test(t1), 'three tabs');
    ok(t1.includes(r.id) && /Pharmacy asked/i.test(t1) && /Send to pharmacy/.test(t1), 'request card with give / reject');
  } finally { A.logout(); A.login('owner', 'demo123', false); }
  A.logout(); A.login('pharmacy', 'demo123', false);
  try { const t2 = await screen('#/transfers', 1000); ok(/Ask the store/.test(t2), 'pharmacy: Ask the store ' + t2.slice(0, 160)); ok(!/Bulk transfer/.test(t2), 'pharmacy: no bulk transfer'); ok(!/Send to pharmacy/.test(t2), 'pharmacy: no send button'); }
  finally { A.logout(); A.login('owner', 'demo123', false); }
  RQ.rejectRequest(r.id, 'Test over', st());
  ok(!TR.pharmacyRequests().some((x) => x.id === r.id), 'gone once answered');
});
T('ST-125', 'Desks', 'Store → Lab refill suggestions: lab items below the lab’s reorder level, never more packs than the store has', async () => {
  const SS = await import('../assets/js/modules/lab/storeside.js');
  const sug = SS.labRefillSuggestions();
  sug.forEach((x) => {
    ok(LS.labBalance(x.k.id) <= x.k.reorderLevel, x.k.name + ' is low in the lab');
    ok(x.packs >= 1 && x.packs <= x.inStorePacks, x.k.name + ': packs within store stock');
  });
  const k = sug[0]?.k; if (!k) return;
  const before = LS.storeBalance(k.id);
  const s = LS.sendToLab({ lines: [{ kitId: k.id, packs: sug[0].packs }] }, st());
  eq(before - LS.storeBalance(k.id), sug[0].packs * k.packSize, 'store goes down by the packs sent');
  ok(!SS.labRefillSuggestions().some((x) => x.k.id === k.id), 'not suggested again while on the way');
  ok(s.status === 'ISSUED', 'lab still confirms arrival');
});
T('ST-126', 'Desks', 'Store → Lab has the same tabs as Store → Pharmacy, and both sit together in the menu', async () => {
  A.logout(); A.login('store', 'demo123', false);
  try {
    const t = await screen('#/store/lab?tab=bulk', 1200);
    ok(/Bulk transfer/.test(t) && /Lab requests/.test(t) && /History/.test(t), 'tabs');
    ok(/Refill suggestions/.test(t) && /Transfer sheet/.test(t) && /Send to Lab/.test(t), 'bulk transfer sheet');
    const read = () => [...document.querySelectorAll('aside a, nav a')].map((a) => a.textContent.trim().replace(/\s*\d+$/, ''));
    for (let i = 0; i < 10 && !read().includes('Store → Lab'); i++) await sleep(200); // the menu redraws after the login switch
    const nav = read();
    const i = nav.indexOf('Store → Pharmacy'); ok(i >= 0 && nav[i + 1] === 'Store → Lab', 'menu: Store → Pharmacy then Store → Lab');
  } finally { A.logout(); A.login('owner', 'demo123', false); }
});

// ================= Who sees what =================
T('ST-127', 'Access', 'Reports are hidden from the store and the pharmacy (menu and page); the owner still has them', async () => {
  const navText = () => [...document.querySelectorAll('aside a, nav a')].map((a) => a.textContent.trim());
  for (const who of ['store', 'pharmacy']) {
    A.logout(); A.login(who, 'demo123', false);
    try {
      await screen('#/home', 900);
      ok(!navText().some((x) => /^Reports/.test(x)), who + ': no Reports in menu');
      const t = await screen('#/reports', 900);
      ok(!/Export/.test(t) || /not allowed|no access|permission/i.test(t), who + ': reports page blocked');
    } finally { A.logout(); A.login('owner', 'demo123', false); }
  }
  ok(A.can('reports.view', owner()), 'owner keeps reports');
  ok(A.can('adjustment.approve', adminU()) && A.can('adjustment.approve.exceptional', adminU()), 'admin approves corrections');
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
