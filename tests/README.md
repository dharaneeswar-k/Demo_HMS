# Lab module tests

`lab.tests.js` holds **116 automated acceptance tests** for the Laboratory module (LT-001 … LT-116). They run inside the demo in the browser, so nothing needs installing or building.

## How to run

1. Serve the project folder with any static server (for example the VS Code *Live Server*, or `npx serve .`) and open the demo.
2. Sign in with any user (e.g. `owner` / `demo123`).
3. Open the browser console (F12) and run:

   ```js
   await (await import('./tests/lab.tests.js')).runLabTests()
   ```

4. The console prints a table with one row per test (PASS / FAIL and the error) and returns `{ summary, failed, results }`.

**The run resets the demo data** before it starts (so every run begins from the same seed) and again when it finishes. To keep the data the tests created, for example to look at it on the screens, pass `{ keepData: true }`. Your sign-in is restored afterwards; reload the page to see fresh screens.

## What is covered

| Group | Tests | Area |
|---|---|---|
| Seed | 8 | Users, settings, test flags, master validation |
| Ranges | 13 | Age / sex / pregnancy reference ranges |
| Billing | 11 | Lab request rules, SID, tubes, consent, pregnancy |
| Sample | 11 | Token, collect, receive, reject, kit use, ward orders |
| Results | 12 | Entry, flags, corrections with reason, critical alerts, doctor notified |
| Verify | 13 | Signatory, second person, report number, hand-off |
| Critical | 9 | Critical call log with read-back |
| Amend | 9 | Amended reports, previous versions, re-sending |
| Confidential | 8 | HIV-type tests: roles, hand-over, audit, per-test switch |
| Notifiable | 4 | TB / IDSP notification register |
| Master / Report | 2 | Test Master range check, printed report content |
| OP / IP link | 16 | OP bills and IP charges with lab tests reach the lab; one price; ward orders on the IP bill |

The full list with what each group proves is in [docs/LAB_MODULE_SPECIFICATION.md §33.1](../docs/LAB_MODULE_SPECIFICATION.md#331-automated-test-suite-100-tests-runs-in-the-browser).

## Writing a new test

```js
T('LT-101', 'Group', 'What the rule is, in one sentence', () => {
  const { o } = ready(P('Fathima Begum'), 'FBS');        // bill → collect → receive → enter
  eq(o.status, 'RESULTED');                              // eq / ok / throws helpers
});
```

The helpers `bill`, `ready`, `done`, `enter`, `informed` and `view` are at the top of `lab.tests.js`. Keep one rule per test and name the test after the rule. Then the list doubles as the rule book for the production test suite.

# Central Store tests

`store.tests.js` holds **92 automated tests** for the Central Store (ST-001 … ST-127). Run them the same way:

```js
await (await import('./tests/store.tests.js')).runStoreTests()
```

| Group | Tests | What it proves |
|---|---|---|
| Seed | 5 | Store / pharmacy permissions, two stock locations, no negative stock, every movement has a reason, user, location and a correct running balance |
| GRN | 17 | Receipt checks (supplier, invoice, documents, duplicates, dates, batches); posting goes to the store only; batch merge; owner approval for short qty, expired batches and inactive suppliers; who may post, reject, send back and cancel |
| Transfer | 7 | Store → Pharmacy moves stock in one step; limits, expired / quarantined blocked, all-or-nothing, only the store transfers, refill suggestions |
| Correction | 5 | Reason and description required; store and pharmacy only raise — the Admin or the Owner approves or rejects, stock changes only after that; > 50 units or ₹5,000 is marked high value |
| Batch | 6 | Quarantine, expired write-off, supplier return: rules, reasons and who may do them |
| Links | 4 | Store stock cannot be sold at the counter; ward indents come from the pharmacy shelf; lab supplies leave the store and reach the lab |
| Alerts | 4 | The store sees its own work (receipts, low stock, expiry) and not pharmacy refunds, bill cancellations or cash closing |
| Store Stock | 5 | The Store Stock screen (store only); store sends lab supplies without a request, the lab confirms on arrival, shortages are flagged |
| Receive | 12 | No invoice now → “upload documents later” with a reason, reminder until uploaded, upload later never changes stock; GST e-invoice QR reading and mismatch warnings; CSV / Excel import (header under the firm name, Excel dates, totals row skipped); remembered item names per supplier; copy last bill; the 3-way choice on screen. One bill can mix all 4 item types: medicine (batch, mfg, expiry, MRP), consumable (expiry optional), lab item (lot, expiry, packs, rate per pack, arrived cold — goes into the lab-store ledger), general item (qty + rate, auto batch, no expiry); lab lot expiry clash / duplicate lot; new lab item from the bill; the sample mixed bill `docs/sample-bills/mixed-stock-bill.xlsx` imports all 4 types |
| Item types | 4 | Every item has a type; general items never reach the pharmacy bill or refill; adding a general item needs no generic name; no-expiry stock is issued last and never raises expiry alerts |
| Requests | 7 | A place asks only for its own place; the store gives all, less or rejects (with a reason); stock waits “on the way” until the place confirms; short arrivals are found or written off; Housekeeping is handed items directly with a name; the lab’s kits go to its own flow; alerts reach the store and the place only; the pharmacy can ask too |
| My Stock | 2 | Use is recorded for a patient on wards, for the department elsewhere, waste needs a note; unused items go back to the store |
| Store Log | 3 | Every hand-over is logged by itself from the ledgers: who gave, to which place, who received (or still on the way), store stock before → after; direct hand-overs name the person; returns, pharmacy transfers and lab issues are in the same log; numbers always add up; store / owner only |
| Desks | 3 | Store → Pharmacy and Store → Lab share one layout (Bulk transfer · Requests · History); pharmacy requests answered from the pharmacy desk; lab refill suggestions never exceed store stock; the two sit together in the menu |
| Access | 1 | Reports hidden from the store and the pharmacy (menu and page); owner keeps them; admin approves corrections |
| Screens | 1 | Store Stock shows the 4 sections; Receive Stock opens with a lab line; Requests inbox for the store; My Stock for reception |

# Pharmacy tests

**21 automated tests** for the Pharmacy (PT-001 … PT-070). Run in the browser console:

```js
await (await import('./tests/pharmacy.tests.js')).runPharmacyTests()
```

The run resets the demo data before and after (pass `{ keepData: true }` to keep it).

| Group | Tests | What it proves |
|---|---|---|
| Roles | 2 | Pharmacy sells, takes returns, asks for cancellations, closes its counter — approves nothing, no Reports, no supplier bills; Admin and Owner hold every pharmacy approval, the store none |
| Sale | 5 | Sale takes stock from the pharmacy shelf only; no selling more than the shelf or store-only stock; expired / quarantined blocked; all-or-nothing; walk-in pays in full, registered patient may leave a balance collected later |
| Discount | 2 | Above 10% is blocked until the Admin / Owner approves (request or their own login at the counter); store and pharmacy cannot approve |
| Return | 4 | Pharmacy raises, Admin approves (restock + refund); high value (> ₹1,000) still Admin / Owner; rejection needs a reason; no over-return, damaged units not restocked |
| Cancel | 2 | Pharmacy asks, Admin approves (stock back, refund); a bill with a return cannot be cancelled; rejection leaves the bill |
| Count | 1 | Shortage needs a remark, goes to Admin / Owner, only they review |
| Approvals | 1 | Admin's Approvals list shows pharmacy returns, cancellations and discounts; pharmacy's is empty |
| Screens | 3 | Pharmacy menu has no Received Stock / My Stock / Stock Requests / Reports; Admin opens Approvals, Returns, Discounts; supplier bills received at the Central Store only |
| Closing | 1 | A difference needs a remark; after closing billing is locked for the day; Admin verifies |
