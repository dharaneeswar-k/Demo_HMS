# Nallam HMS: project tracker (Phases 1–4)

**Updated:** 9 Dec 2026 (Day 3). **Go-live target:** Fri 22 Jan 2027. Weeks run Mon–Sat; 25 Dec and 1 Jan are holidays.

The same rows are in [`project-tracker.csv`](project-tracker.csv). Import that file into the shared Google Sheet (File → Import → Upload). Update the sheet every day; copy it back here when a phase is checked.

**Statuses** (roadmap): Planning → Review → In dev → Dev completed → Ready for QA → In QA → Completed → Deployed. Use **Blocked** with a note when waiting on someone.

**How to use it**
- Move a row to *In dev* when you create its branch (`feature/<initials>-<task>`).
- Move it to *Ready for QA* when its pull request to `develop` is open.
- The other developer tests it and moves it to *Completed*.
- *Needs first* lists the rows that must be done before this one starts.

## Tasks

| ID | Phase | Task | Owner | Needs first | Planned date | Status | Done when | Prototype reference | Notes |
|---|---|---|---|---|---|---|---|---|---|
| P0-01 | 0 Setup | Architecture and technical decisions | Both | — | 2026-12-08 | Ready for QA | ARCHITECTURE.md agreed by both | README Backend integration notes; Lab spec §24-§31 | Day 1 |
| P0-02 | 0 Setup | Shared project tracker (Phase 1-4) | Both | — | 2026-12-08 | Ready for QA | Tracker imported into the shared sheet | Development roadmap PDF | Day 1 |
| P0-03 | 0 Setup | Git branches develop + feature/DS-project-setup | Both | — | 2026-12-08 | Ready for QA | develop pushed from main; feature branch pushed | CONTRIBUTING.md | main untouched |
| P0-04 | 0 Setup | Backend setup (Java 21 / Spring Boot 3 / MySQL 8 / Flyway / Security / error handling / health API) | Both | P0-01 | 2026-12-08 | Ready for QA | ./mvnw verify passes on both laptops; /api/v1/health returns 200 | — | 30 backend tests |
| P0-05 | 0 Setup | Frontend setup (React / Vite / SCSS / Redux Toolkit / RTK Query / Router / React Hook Form) | Both | P0-01 | 2026-12-08 | Ready for QA | npm test + lint + build pass; System status page shows server and database | assets/css/theme.css (tokens) | 19 frontend tests |
| P1-01 | 1 Foundation | Login / logout; password hashing; lockout; idle sign-out (backend) | Dharaneeswar | P0-04 | 2026-12-09 | Ready for QA | Wrong password x5 locks; idle session ends; passwords stored as BCrypt | assets/js/auth.js; data/users.json | Built Day 3 (9 Dec): BCrypt; 5 wrong = 15 min lock; 15 min idle + 12 h max session; server-side session tokens; change password. Tests: backend LoginTest + SessionTest; e2e. |
| P1-02 | 1 Foundation | Roles and permissions; server checks on every API | Sujith | P0-04 | 2026-12-09 | Ready for QA | Every endpoint has @PreAuthorize; 403 test per role | data/roles.json; assets/js/auth.js can() | Built Day 3 (9 Dec): V2 seeds 11 roles / 114 codes from roles.json (test proves exact match); EndpointPermissionTest fails the build if an endpoint has no @PreAuthorize; 403 test for all 10 other roles; read-only Roles page. |
| P1-03 | 1 Foundation | Shared screen parts (table; dialog; toast; search box; status pill) | Both | P0-05 | 2026-12-10 | Planning | Parts used by login and users screens; tests pass | assets/js/components.js; docs/DESIGN_SYSTEM.md | — |
| P1-04 | 1 Foundation | Login screen and session handling (frontend) | Dharaneeswar | P1-01;P1-03 | 2026-12-10 | In dev | Sign in / out works; 401 sends to login | index.html login; assets/js/auth.js | Pulled forward on Day 3 to test login end to end: sign-in page; sign-out; idle sign-out; change password; page guard. Left for 10 Dec: polish with the shared parts from P1-03. |
| P1-05 | 1 Foundation | Number generator (locked counters table) | Dharaneeswar | P0-04 | 2026-12-11 | Planning | Two parallel requests never get the same number | store.nextId() in data-service.js; Lab spec §10 | Patient ID NH-UH-###### |
| P1-06 | 1 Foundation | Business date and calendar | Dharaneeswar | P0-04 | 2026-12-11 | Planning | Server decides business date; no PC clock | pharmacy-calc.js business-date helpers | — |
| P1-07 | 1 Foundation | Settings (one store for all settings) | Sujith | P1-02 | 2026-12-11 | Planning | Four prototype lists merged into one table | data/settings.json; hospital-settings.json; clinical-settings.json; pharmacy-settings.json | — |
| P1-08 | 1 Foundation | Users screen (create / edit / deactivate / reset password) | Sujith | P1-01;P1-02;P1-03 | 2026-12-11 | Planning | Admin manages users; usernames unique | assets/js/modules (users); data/users.json | Users table and AccessService.createUser exist (Day 3). Still to build: screen + admin unlock / reset password |
| P1-09 | 1 Foundation | Sidebar and menu by permission | Dharaneeswar | P1-02;P1-03 | 2026-12-12 | Planning | Each role sees only its menu | assets/js/app.js NAV; router.js perm | — |
| P1-10 | 1 Foundation | Audit log (append-only; hash chain; before / after) | Dharaneeswar | P0-04 | 2026-12-12 | Planning | App user cannot UPDATE / DELETE audit rows | data/audit-logs.json; Lab spec §21 | — |
| P1-11 | 1 Foundation | Workstation lock (device token + IP allow-list) | Sujith | P1-01 | 2026-12-12 | Planning | Unregistered PC refused by server | Lab spec §30 | — |
| P1-12 | 1 Foundation | Notifications by role | Dharaneeswar | P1-02 | 2026-12-18 | Planning | Notification goes to a role; not a fixed user id | assets/js/notifications.js | Store / Pharmacy spec §25 |
| P1-13 | 1 Foundation | File upload (server storage + SHA-256; 8 MB limit) | Dharaneeswar | P0-04 | 2026-12-18 | Planning | Upload / download works; file hash stored | assets/js/attachment-store.js | — |
| P1-14 | 1 Foundation | Audit search screen | Dharaneeswar | P1-10 | 2026-12-18 | Planning | Admin filters audit by user / date / record | audit screen in prototype | — |
| P1-15 | 1 Foundation | Phase 1 check and merge develop to main | Both | P1-01..P1-11 | 2026-12-12 | Planning | All Phase 1 tests pass; both reviewed | — | P1-12..P1-14 finish on 18 Dec |
| P2-01 | 2 Patient | Patient registration + Patient ID (backend) | Sujith | P1-05 | 2026-12-14 | Planning | POST /api/v1/patients returns NH-UH-###### | assets/js/patients.js; data/patients.json | Common box: Patient |
| P2-02 | 2 Patient | Registration screen | Sujith | P2-01;P1-03 | 2026-12-15 | Planning | Form validates like the prototype; server repeats checks | OP_IP_FIELD_GUIDE.md registration | — |
| P2-03 | 2 Patient | Duplicate check; search; edit (patient.edit) | Sujith | P2-01 | 2026-12-16 | Planning | Same name + mobile warns; edit needs patient.edit | assets/js/patients.js | Open item O-03 |
| P2-04 | 2 Patient | Patient card / summary | Dharaneeswar | P2-01 | 2026-12-16 | Planning | Card shows visits; bills; balance | patient views in prototype | — |
| P3-01 | 3 Masters | Medicines / items (backend) | Dharaneeswar | P1-02 | 2026-12-14 | Planning | CRUD with 4 item types | data/medicines.json; stock-items.js | — |
| P3-02 | 3 Masters | Medicines screen | Dharaneeswar | P3-01;P1-03 | 2026-12-15 | Planning | Add / edit / stop items | assets/js/modules/medicines.js | — |
| P3-03 | 3 Masters | Suppliers | Dharaneeswar | P1-02 | 2026-12-15 | Planning | Supplier master with GSTIN | data/suppliers.json | — |
| P3-04 | 3 Masters | Store places (stock locations) | Dharaneeswar | P1-02 | 2026-12-16 | Planning | Places master | data/stock-locations.json | — |
| P3-05 | 3 Masters | Price list (merge services + tariff) | Both | P1-07 | 2026-12-17 | Planning | One price list used by OP / IP / Billing / Lab | data/hospital-services.json; service-tariff.json | Finish 19 Dec |
| P3-06 | 3 Masters | Departments and doctors | Sujith | P1-02 | 2026-12-18 | Planning | Masters with fees | data/departments.json; doctors.json; clinical-masters.js | — |
| P3-07 | 3 Masters | Wards and beds | Sujith | P1-02 | 2026-12-19 | Planning | Ward / bed masters with rates | data/wards.json; beds.json | — |
| P3-08 | 3 Masters | Phase 2 + 3 check and merge | Both | P2-01..P3-07 | 2026-12-19 | Planning | All tests pass; both reviewed | — | — |
| P4-01 | 4 Common boxes | Box design day (Patient; Order; Bill / Payment; Stock record; Approval) | Both | P3-08 | 2026-12-21 | Planning | Tables agreed; columns frozen (add only) | Roadmap page 2 | — |
| P4-02 | 4 Common boxes | Stock record (backend; append-only movements) | Dharaneeswar | P4-01 | 2026-12-22 | Planning | Balance = sum of movements | services.js createMovement; data/stock-movements.json | — |
| P4-03 | 4 Common boxes | Stock record checks (no negative stock; FEFO) | Dharaneeswar | P4-02 | 2026-12-23 | Planning | Rules tested with parallel requests | Store spec §18 | — |
| P4-04 | 4 Common boxes | Payment / receipt box | Sujith | P4-01 | 2026-12-22 | Planning | One ledger for all counters | data/payment-transactions.json; hospital-receipts.json | — |
| P4-05 | 4 Common boxes | Receipt print; registration fee | Sujith | P4-04 | 2026-12-23 | Planning | Printed receipt; fee charged once | OP_IP_FIELD_GUIDE.md fee | Fee amount open (O-07) |
| P4-06 | 4 Common boxes | Approval box (backend) | Dharaneeswar | P4-01 | 2026-12-24 | Planning | One approval inbox for all modules | approvals.js; hospital-approvals.js | — |
| P4-07 | 4 Common boxes | Order box | Sujith | P4-01 | 2026-12-24 | Planning | Orders from OP / IP / Billing use one table | data/service-orders.json | — |
| P4-08 | 4 Common boxes | Approvals page | Dharaneeswar | P4-06 | 2026-12-26 | Planning | Approver sees and acts on requests | assets/js/modules/approvals.js | — |
| P4-09 | 4 Common boxes | Shift (open / close / handover) | Sujith | P4-04 | 2026-12-26 | Planning | One cash process | shifts.js; data/shifts.json | Open item O-04 |
| P4-10 | 4 Common boxes | Phase 4 check and merge | Both | P4-02..P4-09 | 2026-12-26 | Planning | All tests pass; both reviewed | — | Phase 5 starts 28 Dec |

## Load per person

| Phase | Dharaneeswar | Sujith | Both |
|---|---|---|---|
| 0 Setup | 0 | 0 | 5 |
| 1 Foundation | 9 | 4 | 2 |
| 2 Patient | 1 | 3 | 0 |
| 3 Masters | 4 | 2 | 2 |
| 4 Common boxes | 4 | 4 | 2 |

## Decisions log

| Date | Decision | By |
|---|---|---|
| 8 Dec 2026 | Architecture decisions D-01 to D-24 ([ARCHITECTURE.md](ARCHITECTURE.md) §1) | Both |
| 8 Dec 2026 | Branches: `main` untouched, `develop` from `main`, setup on `feature/DS-project-setup` | Both |
| 8 Dec 2026 | Release 2 (after go-live): Packages, MRD, full reports, full TPA, OCR, WhatsApp | Both, client to confirm |
| 9 Dec 2026 | Login uses server-side session tokens (random, stored as SHA-256) instead of JWT, so sign-out and idle sign-out end the session on the server (D-10 updated) | Both |
| 9 Dec 2026 | Suggested login rules until the client confirms (O-05): 15 min idle, 12 h maximum session, 5 wrong passwords lock for 15 min, passwords 8-64 characters with a letter and a number | Both, client to confirm |
| 9 Dec 2026 | Roles stay fixed as in the prototype; a role's permissions change only through a reviewed migration | Both |
| 9 Dec 2026 | Laptops get the prototype's 13 accounts (password `demo1234`) through the `local` profile; a real server creates one Super Admin from `HMS_BOOTSTRAP_ADMIN_PASSWORD` | Both |

Open questions are listed in [ARCHITECTURE.md](ARCHITECTURE.md) §1 (O-01 to O-07).
