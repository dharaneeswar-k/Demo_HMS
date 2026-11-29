// Pharmacy module — automated acceptance tests that run inside the demo in the browser (no install, no build).
//
// How to run: open the demo, sign in (any user), open the browser console and type
//     await (await import('./tests/pharmacy.tests.js')).runPharmacyTests()
// The run RESETS the demo data first and again at the end (pass { keepData: true } to keep what the tests created).
// Each test calls the same functions the screens call, so a passing run proves the business rules.
// Test IDs (PT-001 …) are listed in tests/README.md.
import { store, resetDemoData } from '../assets/js/data-service.js';
import * as A from '../assets/js/auth.js';
import * as SV from '../assets/js/services.js';
import * as K from '../assets/js/calculations.js';
import * as PH from '../assets/js/pharmacy-services.js';
import * as PC from '../assets/js/pharmacy-calc.js';
import * as SC from '../assets/js/stock-count.js';
import { approvalItems } from '../assets/js/approvals.js';
import { ymd } from '../assets/js/utils.js';

// ---------------- tiny harness ----------------
const TESTS = [];
const T = (id, group, name, fn) => TESTS.push({ id, group, name, fn });
class Fail extends Error {}
const ok = (cond, msg = 'expected true') => { if (!cond) throw new Fail(msg); };
const eq = (a, b, msg = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Fail(`${msg} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
const throws = (fn, re, msg = '') => { try { fn(); } catch (e) { if (e instanceof Fail) throw e; if (re && !re.test(e.message)) throw new Fail(`${msg} wrong error: ${e.message}`); return e; } throw new Fail(`${msg} expected an error`); };

// ---------------- helpers ----------------
const U = (username) => store.all('users').find((u) => u.username === username);
const owner = () => U('owner'); const st = () => U('store'); const ph = () => U('pharmacy'); const adminU = () => U('admin');
const M = (brand) => store.all('medicines').find((m) => m.brandName === brand);
const STORE = () => K.STORE_LOC(); const SHELF = () => K.PHARMACY();
const bal = (b, loc) => K.batchBalance(typeof b === 'string' ? b : b.id, loc);
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
let inv = 0;
/** A fresh batch received at the store; `shelf` units sent on to the pharmacy. */
function stock(med = 'Dolo 650', qty = 40, shelf = 20, { mrp = 15, exp = addDays(700) } = {}) {
  const g = SV.newGrnDraft(st());
  Object.assign(g, { supplierId: 'SUP-0001', invoiceNo: `PT/${Date.now()}/${++inv}`, invoiceDate: ymd(), invoiceAmount: '', attachments: { invoice: 'ATT-TEST', photos: ['ATT-TEST-P'] } });
  g.items = [{ medicineId: M(med).id, batchNo: `PT${inv}`, expiryDate: exp, mfgDate: addDays(-60), receivedQty: qty, freeQty: 0, invoiceQty: qty, ptr: 10, mrp, gstPct: 12, discountPct: 0, remarks: '' }];
  const r = SV.submitGrn(g, st()); ok(r.ok, 'GRN valid: ' + (r.validation.errors[0]?.msg || ''));
  const p = SV.verifyAndPost(r.grn.id, st()); ok(p.posted, 'GRN posted');
  const b = store.get('batches', store.get('grns', r.grn.id).items[0].batchId);
  if (shelf) SV.transferStock({ items: [{ batchId: b.id, qty: shelf }] }, st());
  return b;
}
/** A bill draft for these lines; paid in full by cash unless `pay` is given. */
function draftFor(lines, extra = {}) {
  const d = { saleType: 'WALKIN', patientName: 'Test Walk-in', billDiscountPct: 0, payments: [], ...extra,
    lines: lines.map((l) => ({ medicineId: l.b.medicineId, batchId: l.b.id, qty: l.qty, discountPct: l.disc || 0 })) };
  if (!extra.payments) d.payments = [{ mode: 'CASH', amount: PH.priceDraft(d).totals.grandTotal }];
  return d;
}
const sell = (lines, user = ph(), extra = {}) => PH.completeBill(draftFor(lines, extra), user);
const firstItem = (bill) => PC.billItems(bill.id)[0];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function screen(hash, wait = 1100) { document.querySelector('.shell')?.remove(); /* redraw the menu for the user signed in now */ location.hash = '#/home'; await sleep(150); location.hash = hash; await sleep(wait); return document.querySelector('#view')?.innerText || ''; }
async function as(username, fn) { A.logout(); A.login(username, 'demo123', false); try { return await fn(); } finally { A.logout(); A.login('owner', 'demo123', false); } }

// ================= Roles =================
T('PT-001', 'Roles', 'Pharmacy staff sell, take returns, ask for cancellations and close their counter — but approve nothing, see no Reports and no supplier bills', () => {
  const u = ph();
  ['pharmacy.bill', 'pharmacy.history', 'pharmacy.return.request', 'pharmacy.cancel.request', 'pharmacy.closing', 'discount.request', 'stockcount.do', 'inventory.view'].forEach((p) => ok(A.can(p, u), 'missing ' + p));
  ['pharmacy.return.approve', 'pharmacy.refund.exceptional', 'pharmacy.cancel', 'discount.approve', 'pharmacy.discount.owner', 'pharmacy.closing.verify', 'pharmacy.closing.correct', 'stockcount.review', 'reports.view', 'grn.view', 'grn.create']
    .forEach((p) => ok(!A.can(p, u), 'should not have ' + p));
});
T('PT-002', 'Roles', 'The Admin and the Owner hold every pharmacy approval; the store holds none', () => {
  const need = ['pharmacy.return.approve', 'pharmacy.refund.exceptional', 'pharmacy.cancel', 'discount.approve', 'pharmacy.discount.owner', 'pharmacy.closing.verify', 'pharmacy.closing.correct', 'stockcount.review', 'approvals.view'];
  need.forEach((p) => { ok(A.can(p, adminU()), 'admin missing ' + p); ok(A.can(p, owner()), 'owner missing ' + p); });
  need.filter((p) => p !== 'approvals.view').forEach((p) => ok(!A.can(p, st()), 'store should not have ' + p));
  ok(A.can(['x.none', 'pharmacy.bill'], ph()) && !A.can(['x.none', 'y.none'], ph()), 'can() with a list = any of them');
});

// ================= Sale =================
T('PT-010', 'Sale', 'A sale takes stock from the pharmacy shelf only — the Central Store is not touched', () => {
  const b = stock('Dolo 650', 40, 20);
  const bill = sell([{ b, qty: 3 }]);
  eq([bill.status, bal(b, SHELF()), bal(b, STORE())], ['COMPLETED', 17, 20]);
  const mv = store.all('movements').filter((m) => m.reference === bill.id);
  ok(mv.length === 1 && mv[0].type === 'PHARMACY_SALE' && (mv[0].locationId || SHELF()) === SHELF(), 'one sale movement at the pharmacy');
});
T('PT-011', 'Sale', 'Cannot sell more than the shelf has, and cannot sell stock that is still in the store', () => {
  const b = stock('Dolo 650', 40, 5);
  throws(() => sell([{ b, qty: 6 }]), /only|available|stock/i, 'more than shelf');
  const s = stock('Pan 40', 30, 0);
  throws(() => sell([{ b: s, qty: 1 }]), /only|available|stock/i, 'store-only stock');
});
T('PT-012', 'Sale', 'Expired or quarantined batches cannot be sold', () => {
  const b = stock('Dolo 650', 20, 10);
  SV.setQuarantine(b.id, true, 'Recall', st());
  throws(() => sell([{ b, qty: 1 }]), /cannot be dispensed|quarantin/i);
  SV.setQuarantine(b.id, false, 'Cleared', st());
  ok(sell([{ b, qty: 1 }]).status === 'COMPLETED', 'sellable again after release');
  store.get('batches', b.id).expiryDate = addDays(-2); store.touch();
  throws(() => sell([{ b, qty: 1 }]), /cannot be dispensed|expired/i);
});
T('PT-013', 'Sale', 'All or nothing: if one line fails, no bill is made and no stock moves', () => {
  const a = stock('Dolo 650', 20, 10); const c = stock('Pan 40', 20, 2);
  const bills = store.all('bills').length;
  throws(() => sell([{ b: a, qty: 2 }, { b: c, qty: 5 }]));
  eq([store.all('bills').length, bal(a, SHELF()), bal(c, SHELF())], [bills, 10, 2]);
});
T('PT-014', 'Sale', 'A walk-in must pay in full; a registered patient may leave a balance, which is collected later', () => {
  const b = stock('Dolo 650', 20, 10);
  throws(() => sell([{ b, qty: 2 }], ph(), { payments: [] }), /unpaid|collect the full/i, 'walk-in unpaid');
  const p = store.all('patients')[0];
  const bill = sell([{ b, qty: 2 }], ph(), { saleType: 'PATIENT', patientId: p.id, patientName: p.name || 'Patient', phone: p.phone || '9000000000', uhid: p.uhid || p.id, payments: [] });
  ok(PC.billBalance(bill) > 0, 'balance left');
  PH.collectPayment(bill.id, [{ mode: 'UPI', amount: PC.billBalance(bill), reference: 'UPI123' }], ph());
  eq(PC.billBalance(store.get('bills', bill.id)), 0, 'settled');
});

// ================= Discount =================
T('PT-020', 'Discount', 'Discount above the limit (10%) is blocked; the pharmacy asks, the Admin approves, then the bill goes through', () => {
  const b = stock('Dolo 650', 20, 10);
  const d = draftFor([{ b, qty: 4, disc: 20 }]);
  throws(() => PH.completeBill(d, ph()), /approve|limit|discount/i, 'blocked without approval');
  const r = PH.requestDiscount(d, 'Senior citizen, poor', ph());
  ok(store.all('notifications').some((n) => n.refId === r.id && n.targetRoles.includes('ADMIN') && n.targetRoles.includes('SUPER_ADMIN')), 'Admin and Owner told');
  throws(() => PH.decideDiscount(r.id, true, '', ph()), /Admin or the Owner/, 'pharmacy cannot approve');
  throws(() => PH.decideDiscount(r.id, true, '', st()), /Admin or the Owner/, 'store cannot approve');
  PH.decideDiscount(r.id, true, 'OK', adminU());
  const bill = PH.completeBill({ ...d, discountRequestId: r.id }, ph());
  eq([bill.status, store.get('discountRequests', r.id).status], ['COMPLETED', 'USED']);
});
T('PT-021', 'Discount', 'At the counter, the Admin or the Owner can authorise a higher discount with their own login; the store cannot', () => {
  ok(PH.verifyAuthorizer('admin', 'demo123', 30).id === adminU().id, 'admin authorises');
  ok(PH.verifyAuthorizer('owner', 'demo123', 30).id === owner().id, 'owner authorises');
  throws(() => PH.verifyAuthorizer('store', 'demo123', 30), /Admin or the Owner/);
  throws(() => PH.verifyAuthorizer('admin', 'wrong', 30), /not valid/);
});

// ================= Returns =================
T('PT-030', 'Return', 'The pharmacy raises a return; it waits; the Admin approves — good stock goes back on the shelf and the refund is recorded', () => {
  const b = stock('Dolo 650', 20, 10);
  const bill = sell([{ b, qty: 4 }]); const it = firstItem(bill);
  const r = PH.createReturn({ billId: bill.id, items: [{ billItemId: it.id, qty: 2, condition: 'GOOD' }], reason: 'Excess quantity', refundMode: 'CASH' }, ph());
  eq([r.status, bal(b, SHELF())], ['PENDING_APPROVAL', 6], 'stock unchanged while waiting');
  ok(!PH.canDecideReturn(r, ph()) && !PH.canDecideReturn(r, st()), 'pharmacy and store cannot decide');
  ok(store.all('notifications').some((n) => n.refId === r.id && n.targetRoles.includes('ADMIN')), 'Admin told');
  const ri = store.all('pReturnItems').find((x) => x.returnId === r.id);
  PH.approveReturn(r.id, { [ri.id]: 'RESTOCK' }, adminU());
  eq([store.get('pReturns', r.id).status, bal(b, SHELF())], ['COMPLETED', 8]);
  ok(PC.billPayments(bill.id).some((p) => p.kind === 'REFUND' && p.returnId === r.id), 'refund recorded');
});
T('PT-031', 'Return', 'A high-value refund (above ₹1,000) is marked as such — still decided by the Admin or the Owner', () => {
  const b = stock('Dolo 650', 200, 150, { mrp: 20 });
  const bill = sell([{ b, qty: 100 }]); const it = firstItem(bill);
  const r = PH.createReturn({ billId: bill.id, items: [{ billItemId: it.id, qty: 80, condition: 'GOOD' }], reason: 'Doctor changed prescription', refundMode: 'CASH' }, ph());
  ok(r.requiresOwner, 'high value');
  ok(PH.canDecideReturn(r, adminU()) && PH.canDecideReturn(r, owner()), 'admin and owner decide');
});
T('PT-032', 'Return', 'Rejecting a return needs a reason; nothing goes back and nothing is refunded', () => {
  const b = stock('Dolo 650', 20, 10);
  const bill = sell([{ b, qty: 3 }]); const it = firstItem(bill);
  const r = PH.createReturn({ billId: bill.id, items: [{ billItemId: it.id, qty: 1, condition: 'GOOD' }], reason: 'Wrong medicine', refundMode: 'CASH' }, ph());
  throws(() => PH.rejectReturn(r.id, '', adminU()), /reason/);
  throws(() => PH.rejectReturn(r.id, 'No', ph()), /Not permitted/);
  PH.rejectReturn(r.id, 'Opened strip', adminU());
  eq([store.get('pReturns', r.id).status, bal(b, SHELF())], ['REJECTED', 7]);
  ok(!PC.billPayments(bill.id).some((p) => p.kind === 'REFUND'), 'no refund');
});
T('PT-033', 'Return', 'Cannot return more than was sold, or opened / damaged units back to the shelf', () => {
  const b = stock('Dolo 650', 20, 10);
  const bill = sell([{ b, qty: 2 }]); const it = firstItem(bill);
  throws(() => PH.createReturn({ billId: bill.id, items: [{ billItemId: it.id, qty: 3, condition: 'GOOD' }], reason: 'Excess quantity', refundMode: 'CASH' }, ph()), /eligible/);
  const r = PH.createReturn({ billId: bill.id, items: [{ billItemId: it.id, qty: 1, condition: 'DAMAGED' }], reason: 'Damaged item', refundMode: 'CASH' }, ph());
  const ri = store.all('pReturnItems').find((x) => x.returnId === r.id);
  ok(!PH.allowedDispositions(ri).includes('RESTOCK'), 'damaged cannot be restocked');
});

// ================= Cancellation =================
T('PT-040', 'Cancel', 'The pharmacy asks to cancel a bill; the Admin approves — stock goes back and the money is refunded', () => {
  const b = stock('Dolo 650', 20, 10);
  const bill = sell([{ b, qty: 4 }]);
  const c = PH.requestCancellation(bill.id, 'Billed twice', ph());
  eq([c.status, bal(b, SHELF())], ['PENDING', 6]);
  ok(store.all('notifications').some((n) => n.refId === bill.id && n.category === 'Bill Cancellation' && n.targetRoles.includes('ADMIN')), 'Admin told');
  throws(() => PH.approveCancellation(c.id, st()), /Admin or the Owner/, 'store cannot');
  PH.approveCancellation(c.id, adminU());
  eq([store.get('bills', bill.id).status, bal(b, SHELF())], ['CANCELLED', 10]);
  ok(PC.billPayments(bill.id).some((p) => p.kind === 'REFUND'), 'refunded');
});
T('PT-041', 'Cancel', 'A bill with a return cannot be cancelled; a rejected cancellation leaves the bill as it was', () => {
  const b = stock('Dolo 650', 20, 10);
  const bill = sell([{ b, qty: 3 }]); const it = firstItem(bill);
  PH.createReturn({ billId: bill.id, items: [{ billItemId: it.id, qty: 1, condition: 'GOOD' }], reason: 'Excess quantity', refundMode: 'CASH' }, ph());
  throws(() => PH.requestCancellation(bill.id, 'x', ph()), /returns recorded/);
  const bill2 = sell([{ b, qty: 1 }]);
  const c = PH.requestCancellation(bill2.id, 'Mistake', ph());
  throws(() => PH.rejectCancellation(c.id, 'No', ph()), /Not permitted/);
  PH.rejectCancellation(c.id, 'Patient took it', adminU());
  eq(store.get('bills', bill2.id).status, 'COMPLETED');
});

// ================= Stock count =================
T('PT-050', 'Count', 'Daily count: a shortage needs a remark and goes to the Admin / Owner; only they review it', () => {
  let c = SC.countForDate();
  if (!c) {
    const b = stock('Dolo 650', 20, 10); const exp = SC.countRow(b.medicineId).expected;
    throws(() => SC.submitStockCount({ items: [{ medicineId: b.medicineId, counted: exp - 1 }], remarks: '' }, ph()), /remark/);
    c = SC.submitStockCount({ items: [{ medicineId: b.medicineId, counted: exp - 1 }], remarks: 'One strip missing' }, ph());
    eq(c.status, 'SUBMITTED');
    ok(store.all('notifications').some((n) => n.refId === c.id && n.targetRoles.includes('ADMIN')), 'Admin told');
  }
  throws(() => SC.reviewStockCount(c.id, 'ok', ph()), /Admin or the Owner/);
  throws(() => SC.reviewStockCount(c.id, 'ok', st()), /Admin or the Owner/);
  eq(SC.reviewStockCount(c.id, 'Checked CCTV', adminU()).status, 'REVIEWED');
});

// ================= Approvals and screens =================
T('PT-060', 'Approvals', 'The Admin’s Approvals page lists pharmacy returns, cancellations and discounts waiting; the pharmacy’s list is empty', () => {
  const b = stock('Dolo 650', 30, 20);
  const bill = sell([{ b, qty: 3 }]); const it = firstItem(bill);
  const r = PH.createReturn({ billId: bill.id, items: [{ billItemId: it.id, qty: 1, condition: 'GOOD' }], reason: 'Excess quantity', refundMode: 'CASH' }, ph());
  const bill2 = sell([{ b, qty: 1 }]); PH.requestCancellation(bill2.id, 'Mistake', ph());
  const dr = PH.requestDiscount(draftFor([{ b, qty: 2, disc: 25 }]), 'Staff family', ph());
  const items = JSON.stringify(approvalItems(adminU()));
  ok(items.includes(r.id) && items.includes(bill2.id) && items.includes(dr.id), 'all three for the admin');
  eq(approvalItems(ph()).length, 0, 'pharmacy approves nothing');
});
T('PT-061', 'Screens', 'Pharmacy menu: sale, bills, returns, closing, stock — no Received Stock, My Stock, Stock Requests or Reports', async () => {
  await as('pharmacy', async () => {
    await screen('#/home', 900);
    const read = () => [...document.querySelectorAll('aside a, nav a')].map((a) => a.textContent.trim().replace(/\s*\d+$/, ''));
    for (let i = 0; i < 10 && !read().includes('Pharmacy Sale'); i++) await sleep(200); // the menu redraws after the login switch
    const nav = read();
    ['Pharmacy Sale', 'Pharmacy Bills', 'Sales Returns', 'Counter Closing', 'Stock List', 'Store → Pharmacy'].forEach((x) => ok(nav.includes(x), 'menu has ' + x));
    ['Received Stock', 'My Stock', 'Stock Requests', 'Reports', 'Receive Stock', 'Approvals'].forEach((x) => ok(!nav.includes(x), 'menu should not have ' + x));
    const t = await screen('#/transfers', 900); ok(/Ask the store/.test(t), 'pharmacy asks the store from Store → Pharmacy');
  });
});
T('PT-062', 'Screens', 'The Admin opens Approvals, Sales Returns and Discount Approvals', async () => {
  await as('admin', async () => {
    ok(!/Access restricted/i.test(await screen('#/approvals')), 'approvals');
    ok(!/Access restricted/i.test(await screen('#/pharmacy/returns')), 'returns');
    ok(!/Access restricted/i.test(await screen('#/discounts')), 'discounts');
  });
});
T('PT-063', 'Screens', 'Supplier bills are received at the Central Store only (no Pharmacy in the receiving place list)', async () => {
  await as('store', async () => {
    await screen('#/grn/new', 1300);
    const opts = [...document.querySelectorAll('#view select option')].map((o) => o.textContent.trim());
    ok(opts.some((x) => /Central Store/.test(x)), 'store offered');
    ok(!opts.some((x) => /^Pharmacy$/.test(x)), 'pharmacy not offered');
  });
});

// ================= Closing (last: it locks today's billing for the cashier) =================
T('PT-070', 'Closing', 'Counter closing: a difference needs a remark; after closing, billing is locked for that day; the Admin verifies', () => {
  const b = stock('Dolo 650', 20, 10);
  sell([{ b, qty: 1 }]);
  const date = PC.businessDate();
  const { expected } = PH.closingExpected(date, ph().id);
  const actual = { ...expected, CASH: expected.CASH - 50 };
  throws(() => PH.submitClosing({ date, cashierId: ph().id, openingFloat: store.ph().openingCashFloat, actual, remarks: '' }, ph()), /variance/i);
  const c = PH.submitClosing({ date, cashierId: ph().id, openingFloat: store.ph().openingCashFloat, actual, remarks: 'Gave ₹50 change twice' }, ph());
  throws(() => sell([{ b, qty: 1 }]), /closed/i, 'billing locked');
  throws(() => PH.verifyClosing(c.id, ph()), /Admin or the Owner/);
  throws(() => PH.verifyClosing(c.id, st()), /Admin or the Owner/);
  eq(PH.verifyClosing(c.id, adminU()).status, 'VERIFIED');
});

// ---------------- runner ----------------
export async function runPharmacyTests({ keepData = false, only } = {}) {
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
