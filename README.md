# Nallam Hospital HMS — OP, IP, Pharmacy, Stock & Inventory

A frontend-only, fully interactive prototype for **Nallam Hospital, Hosur, Tamil Nadu**. Built with HTML5, CSS3 and vanilla ES modules — no framework, no backend. All records are **fictional demonstration data**.

> **Two parts live in this repository.**
> - The **prototype** (this page from "Run it" down): `index.html`, `assets/`, `data/`, `tools/`. It is the reference for every business rule, and production work does not change it.
> - The **production app**: `backend/` (Spring Boot + MySQL) and `frontend/` (React). Setup is below.
>
> Architecture and decisions: [docs/production/ARCHITECTURE.md](docs/production/ARCHITECTURE.md). Plan and status: [docs/production/PROJECT_TRACKER.md](docs/production/PROJECT_TRACKER.md).

## Production app setup (both developers)

Both laptops use the same steps. Commands are shown for **Windows PowerShell**; on macOS / Linux use `./mvnw` instead of `.\mvnw.cmd`.

### 1. Install once

| Tool | Version | Check |
|---|---|---|
| JDK | **21** (Temurin or Microsoft Build of OpenJDK) | `java -version` → `21.x` |
| MySQL Server | **8.0** (MySQL Installer on Windows; remember the root password) | `mysql --version` |
| Node.js | **22 LTS** (22.12 or newer) | `node -v` → `v22.x` |
| Git | any recent | `git --version` |

Maven is not needed: the project brings its own copy (`mvnw`).

### 2. Get the code

```powershell
git clone https://github.com/dharaneeswar-k/Demo_HMS.git
cd Demo_HMS
git checkout develop
```

### 3. Create the databases (once per laptop)

```powershell
Get-Content backend/db/create-local-databases.sql | mysql -u root -p
```

On macOS / Linux, or in Command Prompt: `mysql -u root -p < backend/db/create-local-databases.sql`

This creates `nallam_hms` (for running the app) and `nallam_hms_test` (wiped by every test run). It also creates the MySQL user `hms` with password `hms_local`; that login is for laptops only. Running it again is safe.

### 4. Start the backend (terminal 1)

```powershell
cd backend
.\mvnw.cmd spring-boot:run
```

The first run downloads Maven and the libraries, which takes a few minutes. When it prints `Started HmsApplication`, Flyway has built the tables. Check http://localhost:8080/api/v1/health: it should show `"status":"UP"`.

### 5. Start the frontend (terminal 2)

```powershell
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173 and sign in. On a laptop the backend creates the prototype's accounts the first time it starts (same usernames as the prototype: `owner`, `admin`, `reception`, `pharmacy`, `store`, `lab`, `doctor`, `nurse`, `billing`…), all with the password **`demo1234`**. The **System status** page should show **Server: Working** and **Database: Connected**, along with the MySQL version and the schema version (3 after Day 3). Sign in as `owner` to see **Roles**.

> The demo accounts exist only because `./mvnw spring-boot:run` uses the `local` profile. A real server never gets them: it creates one Super Admin from `HMS_BOOTSTRAP_ADMIN_PASSWORD`, who must change that password at first sign-in.

### 6. Run the checks before every push

```powershell
cd backend;  .\mvnw.cmd verify
cd ..\frontend;  npm run lint;  npm test;  npm run build
```

### When something goes wrong

| What you see | Fix |
|---|---|
| Backend: `Access denied for user 'hms'` | Step 3 was not run, or MySQL is a different instance. Run step 3 again. |
| Backend: `Communications link failure` | MySQL is not running. Start the **MySQL80** service (Windows Services) and try again. |
| Backend: `Port 8080 was already in use` | Close the other program, or set `$env:HMS_PORT=8081` and `VITE_API_PROXY_TARGET=http://localhost:8081` in `frontend/.env.local` |
| Frontend: "Server not reachable" | The backend is not running (step 4). |
| Frontend: "Database: Not connected" | The backend is running but MySQL is stopped. |
| Sign-in: "Wrong username or password" for `owner` / `demo1234` | The accounts are created only on an **empty** database by `./mvnw spring-boot:run` (local profile). If you ran the jar first, run `spring-boot:run` once on a fresh database. |
| Sign-in: "locked until …" | 5 wrong passwords lock an account for 15 minutes. On a laptop: `UPDATE nallam_hms.user_credentials SET failed_attempts = 0, locked_until = NULL;` |
| Flyway `Validate failed: checksum mismatch` | Someone changed a migration that had already run. Put the file back as it was, and add a new `V<n>` file instead. |

Backend and frontend details: [backend/README.md](backend/README.md) · [frontend/README.md](frontend/README.md).

---

# Prototype


## Run it

Browsers block `fetch()` of local JSON files when `index.html` is opened straight from disk, so serve the folder over HTTP. The bundled server sends no-cache headers so edits always show up:

```powershell
python tools/serve.py 8080
```

Then open <http://localhost:8080>. Any static server works (`python -m http.server`, `npx serve`, VS Code Live Server…), but those may cache old JS.

Chart.js, Lucide icons and the Inter font load from CDNs; the app still works offline but without charts/icons.

### Accounts (password `demo123` for all)

| Username | Role | What they do |
|---|---|---|
| `owner` | Super Admin | Management dashboard, approvals (discount, credit, cancellations, kit / stock shortages, discharge summaries), setup, users, audit |
| `reception` | Reception (morning) | Registers patients + one-time registration fee, OP visits & tokens + consultation fee, IP admission + initial deposit, **Hospital Bill** (lab, ECG, injection, nebulization, other services, packages), own cash counter, shift & handover |
| `saranya` | Reception (evening) | Same as reception — receives the morning cash handover |
| `pharmacy`, `ravi` | Pharmacy | Pharmacy sale, raises returns / cancellations / discount requests, daily stock count, counter closing, shift, asks the store. Approves nothing; no Reports |
| `store` | Store | Supplier receipts (CSV / Excel import, all 4 item types), **Store → Pharmacy** and **Store → Lab** (bulk transfer, requests, history), requests from any place, Store Log, raises stock corrections (Admin / Owner approve). No Reports. |
| `lab` | Lab | Lab Worklist: collect → receive → results → verify → send (colour-coded patient type: OP / IP ward / Casualty / Outside doctor / Self / Package); **Lab Stock**: request from store, receive, open packs, QC use, blind counts; Test Master (read only) |
| `service` | Service Counter | ECG / injection / nebulization / other services — only after billing or approved credit |
| `mrd` | MRD | Medical records, ICD-10 coding & filing, discharge summaries, file retrieval register |
| `admin` | Admin | **Lab Test Master**: add / edit / stop lab tests, prices, normal ranges and kits (the Super Admin can too); read-only lab reports, bills, audit log; **approves** stock corrections and pharmacy refunds, cancellations, discounts, closings and stock counts (Approvals page) |
| `doctor`  | Doctor (Dr. A. Ravichandran)| Own OP queue, case sheet & prescription, IP rounds, discharge & discharge summary |
| `nurse`   | Nurse                      | Vitals Queue (OP vitals), nursing notes, ward indents, bed transfers & housekeeping, nursing clearance, ward lab orders |
| `billing` | Billing                    | Billing Dashboard & Desk: OP test / service payments, walk-in service bills, additional deposits, IP interim and final bills, refunds, Insurance / TPA, Bill Register, own cash counter |

The login screen does not list these accounts. To restore the original data, the owner uses **Settings → Data & Backup → Restore initial data**.

**Always-current sample data.** The JSON is anchored to the day it was generated. On every load all dates move forward by whole days so the last sample day is always *today*.

## BRD alignment (Business Requirement Document v1.0)

| BRD module | Status |
|---|---|
| 01 Patient Management | Done — registration with one-time registration fee, unique Patient ID (`NH-UH-…`), duplicate check, patient card with barcode. The profile timeline shows pharmacy & hospital bills, lab reports, services, packages, OP visits and admissions. |
| 02 OP Management | Done — OP visit & token per doctor, one-time registration fee, 48-hour free return per department / revisit / emergency rules, nurse Vitals Queue (optional), doctor queue, case sheet & prescription, investigations billing (reach the lab), cancellation & refund, token display, OP register. |
| 03 IP Management | Done — bed board, admission wizard, transfers, deposits, auto bed & nursing charges, services, ward indents (pharmacy issue / return), rounds & nursing notes, Insurance / TPA pre-auth & claims, discharge clearances, summary, final bill & settlement. |
| 04 Pharmacy | Done — see `docs/PHARMACY_MODULE_SPECIFICATION.md`. Sale from the pharmacy shelf, 10% discount lock, returns, cancellations, daily stock count, counter closing; approvals by Admin / Owner. |
| 05 Store | Done — see `docs/STORE_MODULE_SPECIFICATION.md`. Receipts with documents and CSV / Excel import, Store → Pharmacy / Lab desks, place requests, Store Log, corrections approved by Admin / Owner. |
| 06 Laboratory | Done — hospital multi-source lab: OP doctor order, IP ward order (bedside collection, charged to IP account, optional copy to the patient's WhatsApp), emergency (STAT), outside prescription (upload / scan, referral doctor), self request (tests needing a prescription blocked, consent for HIV), packages. One **SID** per visit, tubes grouped by container with barcode labels, token queue + waiting-room display, scan to collect / receive, reject & recollect, flagged results, verification, one combined report per SID, report desk with **WhatsApp / SMS / email** (click-to-send now, WhatsApp Business API ready for the server), counter hand-over log and uncollected reports, reagent-kit reconciliation. |
| 07 Service Management | Done — service counter works only on paid / package / approved-credit orders; doctor requests recorded before billing; **requested → billed → paid → completed** reconciliation. |
| 08 Central Billing | Done for 7 of 9 categories (Lab, ECG, Injection, Nebulization, Other services, Packages, Pharmacy). Cash / UPI / card / split, authorised **credit** (owner approval) and **emergency**, balance collection, cancellation with owner approval & refund, receipts. OP and IP categories come with modules 02 / 03. |
| 09 Discount Approval | Done — same request → Super Admin approve / reject flow on pharmacy and hospital bills. |
| 10 Package Management | Done — package catalogue (Hernia surgery, Master health check-up, Diabetes check-up), included services billed at ₹0 within their limits, extras billed separately, usage tracking, final settlement statement. Medicine allowance posts from the IP ward indent once IP is live. |
| 11 MRD | Done — record register, ICD-10 coding & filing with rack location, coding-overdue alerts, documents, discharge summary templates (NABH AAC.14 contents) prepare → review → final → print, retrieval register. |
| 12 Shift Management | Done — start shift with opening float (denominations), every payment counted automatically, close with note-by-note count, handover to the next person who accepts / rejects, shift report, owner register, payments-outside-shift check. Shift timings are configurable (still “to be confirmed” in the BRD). |
| 13 Dashboard & Reports | Done for everything built — management dashboard (patients, doctor-wise, pharmacy & store, lab & MRD, finance by mode and by category, reconciliation alerts) and new reports. OP / IP counts, bed occupancy and consultation revenue appear when 02 / 03 post data. |
| 14 User Management | Done — 10-account licence, 7 BRD roles, access matrix, audit log incl. sign-ins, allowed networks and **workstation restriction** (register a computer as a workstation; staff can sign in only at their role's workstation when switched on). |

## Client requirements added after requirement review

- **10% discount lock** — staff and managers can give at most 10% (Settings → Pharmacy & Billing). Anything higher needs the owner to approve at the counter with their own login, and the owner is notified.
- **Daily Stock Count** (`#/stock-count`) — at the end of the day staff count the fast-moving medicines. *Start of day − billed + received* is what should be on the shelf; any shortfall (stock given without a bill) alerts the owner, who reviews it from Approvals. Counts never change stock; corrections go through Stock Corrections.
- **Registered patient / Walk-in split** — shown in Counter Closing, the Closing Report, Sales Insights and the owner's closing notification. Credit is given only to registered patients, so every unpaid balance is tied to a Patient ID.
- **Barcodes** — the billing search accepts a barcode scanner (it types and presses Enter). A manufacturer barcode adds the medicine using FEFO; a hospital sticker (`NH…`) adds that exact batch, and expired batches are refused. **Barcode Labels** (`#/labels`) prints Code 128 stickers per batch or per stock receipt.
- **Manufacturing date** — captured on every stock-receipt line, validated against today and the expiry, stored on the batch and printed on labels.
- **Purchase cost vs sales value** — the cost (PTR) of what was sold against what it sold for, with margin: on Sales Insights, the owner's Home and the *Purchase vs Sales (Daily)* report.
- **Hospital network access** (Settings, owner) — a list of allowed hospital IP addresses for staff and manager sign-in. The list is stored here; the hosting server enforces it.

## Simple, role-based experience

- **Home** (`#/home`) is the landing page for everyone: big task tiles, four key numbers and a short "Needs your attention" list for that role.
- **Approvals** (`#/approvals`, manager & owner) collects every pending decision in one inbox: stock receipts, special approvals, stock corrections, refunds, bill cancellations and day closings.
- **Sidebar** uses plain words grouped into Billing / Stock / Business / System. Pages a role rarely uses are under **More** (configured per role in `NAV` in `assets/js/app.js`).
- Lists show quick filter chips instead of rows of KPI cards; detailed charts live in **Sales Insights** and **Stock Insights**.
- Forms show the essential fields first; optional fields (doctor, UHID, invoice qty, discount, GST…) open with one click.
- Status badges use plain language ("Waiting for check", "Stock added", "Expiring soon", "Unpaid").

## Architecture

```
index.html
assets/css/        styles.css (tokens, layout) · components.css · responsive.css (+ print) · theme.css (design system v2, light / dark) · ui-components.css (summary cards, workbench, tabs)
assets/js/
  app.js           bootstrap, login, shell (sidebar/header/search/notifications), routing
  router.js        hash routes + permission guards
  data-service.js  central store: loads /data/*.json, persists to localStorage, reset
  attachment-store.js  uploaded file binaries in IndexedDB (only metadata in the store)
  calculations.js  ALL derived values: balances, statuses, totals, KPIs, alerts
  validation.js    GRN + form validation rules
  services.js      business transactions (post GRN, adjustments, issue, returns, audit)
  notifications.js stored notifications + toasts
  components.js    data table, modal, confirm, combobox, dropzone, charts, CSV, tabs
  modules/         dashboard, grn, inventory, medicines, batches, movements,
                   adjustments, dispense (demo issue), suppliers, alerts, reports,
                   settings (+ audit, profile), help
data/              JSON source of truth for the initial demo state
tools/generate-data.mjs   regenerates /data deterministically (node tools/generate-data.mjs)
```

### Key rules implemented

- **Medicine ≠ batch.** Expiry, MRP and PTR live on batch records only.
- **The stock-movement ledger is the source of truth.** Batch balances are the sum of movements; nothing overwrites a balance. Every movement stores previous/new balance.
- **Stock changes only on posting.** Draft, submitted, rejected or cancelled GRNs never affect inventory. Posted GRNs are locked; corrections use supplier returns or adjustments.
- **Configurable approval policy** (Settings): routine receipts are posted by the manager; expired/short-dated deliveries, invoice-quantity variance above a %, or high-value receipts escalate to the owner. The owner is notified of every posted receipt.
- **Adjustments** require a reason, create `STOCK_ADJUSTMENT_IN/OUT` movements on approval, cannot be self-approved by staff, and sensitive ones need the owner.
- **Expiry** uses the real current date and a configurable threshold (default 90 days). Expired/quarantined batches are excluded from available stock and blocked from issue. FEFO is the default issue recommendation.
- **Document checks are simulated.** No real OCR/AI runs; statuses are deterministic demo results and staff must verify physical stock.

### Quantities and units

Stock is held in each medicine's dispensing unit (strip, bottle, vial, piece…). GRN quantities and rates are entered in that unit. The master also records the purchase unit and conversion for future use.

## Module 3 — Pharmacy Operations & Billing

Navigation: **Billing · Pharmacy → Pharmacy Sale · Pharmacy Bills · Sales Returns · Counter Closing · Closing Report** (report: owner). The section is named *Billing* so OP and IP billing can sit beside it when those modules are built; pharmacy charges for admitted patients will then post to the IP bill through ward indents.

| File | Purpose |
|------|---------|
| `assets/js/pricing.js` | Bill maths shared by the app **and** the seed generator |
| `assets/js/pharmacy-calc.js` | Business date, bill status, day summaries, pending closings |
| `assets/js/pharmacy-services.js` | Complete bill, collect balance, cancel, return/refund, daily closing — each in one store transaction |
| `modules/billing.js` · `bills.js` · `pharmacy-returns.js` · `closing.js` · `pharmacy-dashboard.js` | Screens |
| `data/pharmacy-bills.json`, `pharmacy-bill-items.json`, `payment-transactions.json`, `pharmacy-returns.json`, `pharmacy-return-items.json`, `bill-cancellations.json`, `daily-closings.json`, `daily-closing-payments.json`, `pharmacy-settings.json`, `patients.json` | Seed data (fictional) |

**Pricing.** Selling price = batch MRP, which is GST-inclusive (Indian retail convention). GST is back-calculated from each line (`taxable = net × 100 / (100 + GST%)`), never added on top. Item discounts apply per line; a bill discount is shared across lines pro rata; the grand total is rounded to the rupee with the round-off shown.

**Rules implemented**
- FEFO batch suggestion; expired/quarantined batches are never offered. Quantities above a batch spill into the next FEFO batch; above total availability they are capped. Batch override is manager-only.
- *Complete Bill* re-validates stock, then creates bill, items, payment transactions and `PHARMACY_SALE` movements in one transaction — a failure leaves no partial stock deduction.
- Payments: Cash (tendered/change), UPI, Card, Other, split across modes, and credit/pending for registered patients only (configurable). Every payment and refund is its own transaction record.
- Discount limits per role (staff 5 %, manager 15 %, owner unlimited) with a simulated supervisor override; the owner is notified of large discounts.
- Returns reference the original bill item, cannot exceed the eligible quantity, and never edit the bill. A verifier chooses Restock (only unopened units of a still-sellable batch → `PATIENT_RETURN` movement), Quarantine or Write-off (no stock added). Refunds above a threshold need the owner.
- Cancellation: staff request, manager/owner approve. Stock is reversed with `SALE_CANCELLATION` movements and payments are refunded; the bill stays in history. Bills on an already-closed counter day cannot be cancelled (use a return).
- Daily closing per cashier and **business date** (configurable day-start hour, not just browser midnight). Expected cash = opening float + cash payments − cash refunds. After submission the closing is locked, billing for that counter/day is blocked, the owner is notified (plus a variance alert above tolerance), and corrections need a manager and are audited. The report re-checks every closing against live transactions.
- Owner notifications: stock posted, closing submitted, cash variance, large discount, refund approval, cancellation request, low/out of stock, critical expiry — each with reference, time and performed-by.

**Accounting scope.** This is an internal pharmacy sales tally and daily payment reconciliation. It does **not** integrate with Tally Prime, GST filing software or bank reconciliation; the payment-transaction and closing records are structured for a future export.

## Documentation

Start at [docs/README.md](docs/README.md) — one index of every document, by module.

| Module | Document |
|---|---|
| 01–03 Patients, OP, IP, hospital billing | [OP & IP field guide](docs/OP_IP_FIELD_GUIDE.md) |
| 04 Pharmacy | [Pharmacy module specification](docs/PHARMACY_MODULE_SPECIFICATION.md) |
| 05 Central Store | [Store module specification](docs/STORE_MODULE_SPECIFICATION.md) |
| 06 Laboratory | [Lab specification](docs/LAB_MODULE_SPECIFICATION.md) · [Phase 2](docs/LAB_PHASE2_SPECIFICATION.md) · [Compliance review](docs/LAB_COMPLIANCE_AUDIT.md) |
| All screens | [Design system](docs/DESIGN_SYSTEM.md) |
| Tests | [tests/README.md](tests/README.md) — 116 lab, 92 store and 21 pharmacy tests that run in the browser |

## Modules 2 & 3 — Outpatient (OP) and Inpatient (IP)

Step-by-step learning guide with swimlanes, status diagrams, ER diagrams and worked billing examples: [`docs/OP_IP_FIELD_GUIDE.md`](docs/OP_IP_FIELD_GUIDE.md).

**OP workflow.** Find / register patient → *New OP Visit* (doctor, visit type worked out automatically, fee collected) → OP sheet generated once the fee is paid, token per doctor per day (`GM-012`); only doctors available today can be chosen and only paid visits join the queue → patient's name and token appear on the display; the OP sheet is handed to the attendant at the doctor's room → vitals by the nurse (optional): *Vitals Queue* (`#/op/vitals`) lists fee-paid patients from all doctors, emergency first, then arrival; *Record vitals* saves BP, pulse, temperature, SpO₂, RR, height, weight and GRBS (BMI worked out) and the visit becomes VITALS_DONE; the doctor can still call a patient without vitals → *Doctor Queue* (emergency first, then token order; skip moves a token back, repeated skips mark a no-show) → case sheet: complaints, history, examination, diagnosis, prescription from the pharmacy list, investigations, advice, follow-up → *Complete* (investigations become an unpaid OP services bill at the counter) or *Advise admission* (front office is notified). Printouts: OP sheet with token, prescription, OP receipt (a paid test receipt is shown at the lab). `#/op/display` is a full-screen board showing each doctor's current and next tokens with patient names.

**IP workflow.** Two routes: *OP → IP* (doctor advises admission during the consultation) and *Direct IP* (patient comes straight for admission). *Admit Patient* (patient & consultant → bed → payer & advance deposit) → admission form, wristband (red border = allergy), deposit receipt → during the stay: rounds (each round posts a consultant-visit charge), vitals / nursing notes, services from the tariff, ward indents (nurse raises → pharmacy issues FEFO → value posts to the bill), ward returns (stock back + bill credit), bed transfers, extra deposits, interim bill → doctor initiates discharge → pharmacy and nursing clearance → doctor finalises the discharge summary → billing makes the final bill (discount rule, payer split) → TPA final approval (insurance) → settle (collect balance or refund excess deposit) → discharge (bed goes to Cleaning; the nurse marks it ready).

**Rules implemented**
- *Registration fee* (one time): charged only at a patient's first registration, never again, and kept separate from the consultation fee (its own receipt, source `REG`). The amount is configurable (Super Admin → Doctors, Beds & Tariff → Rules & payers) and ships **unset**; while unset no fee is collected. Registered by a cash role → collected on the registration page; registered by pharmacy or from inside a visit/admission → marked due and collected with the first OP visit or admission (or from the patient profile). Patients registered before the fee was set are never charged.
- *Consultation fee, 48-hour free return*: a return to the **same department** within 48 hours of the patient's last **paid** consultation in that department has no consultation fee (a free return does not restart the 48 hours). After 48 hours the fee applies: the doctor's revisit fee if the patient has seen that doctor before, otherwise the new-visit fee. Emergency fee for emergency visits. The 48 h is configurable.
- *Bed charges in 24-hour blocks, derived not posted*: counted from the admission time. Every completed 24 hours = 1 day. Leftover time (or a stay shorter than 24 hours): **up to and including 8 hours = half day, more than 8 hours = full day** (e.g. 24 h + 5 h = 1.5 days, 24 h + 9 h = 2 days, 6 h stay = 0.5 day). Bed transfers: each block is shared between bed categories by the hours spent in each, so no block is charged twice (e.g. 30 h ICU then 20 h ward = ICU 1.25 + ward 1.25 days). Nursing follows the same days. Frozen in the final bill.
- *Payer split* (`clinical-rules.js`): claimable = net − non-payable items; co-pay % on claimable; insurer / company pays up to the approved amount; the patient pays the rest. Medical consumables and admission / MRD / attender-diet charges are non-payable.
- *Discounts*: the same 10% staff limit as pharmacy. Above it the OP / IP bill is held and a request goes to the Super Admin (*Billing Approvals* and the main *Approvals* inbox).
- *OP refunds* of paid fees (cancelled visits, cancelled test / walk-in bills) need Super Admin approval; Billing pays out the approved refund from its own counter (Billing Desk → Refunds), in the mode it was paid.

**Reception and Billing (who collects what).** Reception: patient registration and the one-time registration fee, new OP visit and the consultation fee (also a consultation fee left pending by a discount decision), IP admission with the initial deposit, cancelling a waiting visit. Billing: OP test and service payments, walk-in service bills, additional IP deposits, IP interim bills and collections, IP final bills and settlement, refunds, Insurance / TPA. Each cashier closes **their own** hospital cash counter; the Super Admin verifies both. Billing does not register patients, create OP visits or admit.

**Billing screens** (`#/billing…`, Billing and Super Admin):
- *Billing Dashboard* (`#/billing`) — five worklists at a glance (OP bills to collect, additional deposits, interim bills, final bills, refunds), what needs attention first, today's hospital collections by type, my counter and my receipts. The Billing role's Home shows the same worklists as tiles and to-dos.
- *Billing Desk* (`#/billing/desk`) — tabs: **OP bills** (tests / services ordered by doctors and walk-in bills with money due; bills waiting for a discount decision), **Deposits** (admitted patients whose running bill is ahead of the deposit by more than the set margin → collect a deposit or make an interim bill), **Interim bills** (open interim bills to collect, and admitted patients owing money with no interim bill yet), **Final bills** (discharges waiting for the final bill, final bills to settle or awaiting TPA), **Refunds** (approved → pay now, waiting for the Super Admin, excess deposit to refund at settlement).
- *Walk-in Bill* (`#/billing/walkin`) — a **registered** patient who comes only for a service (ECG, injection, dressing, nebulisation, X-ray, a test on an **outside doctor's prescription** — doctor name required, prescription note optional). No visit, no token. Services and rates from the OP tariff; same 10% discount rule; pay now or later from the desk. New patients are sent to Reception first for a Patient ID. Bill page `#/billing/bills/:id` with collect, cancel / refund and reprint.
- *IP interim bill* — from the Billing Desk or the patient folio (*Interim bill*): a statement of all charges up to now (bed and nursing in 24-hour blocks), the payer's share, the patient's share and what is already paid; the difference is due. Part payments allowed. Payments are IP receipts on the admission, so the final bill counts them and nothing is charged twice. A newer interim bill replaces an open one; the final bill closes any open interim bill. Refused when payments already cover the patient's share (print the *Interim statement* instead).
- *Bill Register* (`#/billing/bills`) — every bill (consultation, tests & services, walk-in, IP interim, IP final) and every receipt (registration fees, OP payments, deposits, interim payments, settlements, refunds); search by bill / receipt number, patient name, Patient ID or mobile; date range and type filters; CSV export; reprint any bill (`#/billing/print/:id`) or receipt (`#/billing/receipt/:id`).
- *Money ledger*: OP / IP receipts live in `hospital-receipts.json`, separate from the pharmacy payment ledger, so pharmacy counter closings are unaffected. *Hospital Cash Closing* reconciles OP fees, deposits, settlements and refunds per cashier and day; after closing the cashier cannot take receipts for that date until the Super Admin re-opens it.
- *Stock*: ward indents and returns go through `createMovement` (`IP_ISSUE` / `IP_RETURN`) from pharmacy stock only; expired / quarantined batches are never issued.
- *Masters* (`#/clinical/masters`, Super Admin): doctors and fees, service tariff, bed categories and rates, wards & beds, OP / IP / cashier rules, TPAs, insurers and corporate tie-ups.

| File | Purpose |
|------|---------|
| `assets/js/clinical-rules.js` | Pure rules shared with the generator: 24-hour block bed billing, payer split, service pricing, 48-hour visit policy, vitals flags |
| `assets/js/clinical.js` | Masters lookups, receipt ledger, approval requests, hospital cash closing |
| `assets/js/op.js` · `ip.js` · `hospital-approvals.js` | OP and IP transactions (one store transaction each), Super Admin decisions |
| `modules/op-desk.js` · `op-visit.js` · `op-queue.js` · `op-vitals.js` | OP Desk, register, token display · new visit, consultation, prints, vitals pop-up · doctor queue · nurse Vitals Queue |
| `modules/ip-beds.js` · `ip-admit.js` · `ip-folio.js` · `ip-indents.js` · `ip-tpa.js` · `ip-discharge.js` | Bed board · admission · IP list & folio · ward indents · insurance desk · discharge & prints |
| `assets/js/hospital-billing.js` | Billing Desk worklists, dashboard totals, Bill Register rows and search |
| `modules/billing-desk.js` · `billing-walkin.js` · `billing-register.js` · `billing-actions.js` | Billing Dashboard & Desk · walk-in bill & bill page · Bill Register, bill / interim / receipt prints · collect, cancel / refund, pay refund, interim bill dialogs |
| `modules/hospital-cash.js` · `clinical-masters.js` · `home-clinical.js` · `clinical-ui.js` | Cash closing & billing approvals · masters · Home for Doctor / Nurse / Billing · shared UI |
| `assets/css/clinical.css` | OP / IP styles and print layouts (screen colours use the design-system tokens, so dark mode works) |
| `tools/generate-clinical.mjs` | Fictional OP / IP seed data (called from `generate-data.mjs`) |
| `data/doctors.json`, `departments.json`, `service-tariff.json`, `wards.json`, `beds.json`, `clinical-settings.json`, `op-visits.json`, `op-bills.json` (consultation, services and walk-in bills), `ip-admissions.json`, `ip-bed-stays.json`, `ip-charges.json`, `ip-indents.json`, `ip-bills.json`, `ip-interim-bills.json`, `hospital-receipts.json`, `hospital-requests.json`, `hospital-closings.json` | Seed data |

**Integration scope.** Insurance / TPA is recorded workflow only — no live connection to insurers or TPAs. Investigations are billed; results come with the Lab module.

**Look and feel.** OP and IP screens use the design system v2 from `feature_d` (see `docs/DESIGN_SYSTEM.md` on `main`): flat cards, summary cards at the top of each page, initials avatars, status pills, module banners and a light / dark switch in the top bar (**Alt+T**). Only the design was brought over; `feature_d`'s Lab, Store, tariff and billing behaviour was not.

## Backend integration notes

Each JSON file maps to a future REST resource / MySQL table (`medicines`, `medicine_batches`, `goods_receipts` + `goods_receipt_items`, `stock_movements`, `stock_adjustments`, `notifications`, `audit_logs`, `settings`…). `services.js` holds the transaction boundaries that should become Spring Boot service methods; `data-service.js` is the single place to swap localStorage for API calls.
