# Nallam HMS: production architecture and technical decisions

**Status:** agreed on Day 1 (8 Dec 2026). **Owners:** Dharaneeswar and Sujith. **Applies to:** `backend/` and `frontend/` (the production build). The prototype (`index.html`, `assets/`, `data/`, `tools/`) stays as it is and is the reference for every business rule.

**Sources.** This document follows the documentation on `main` (commit `a273aba`):
- the main `README.md` ("Backend integration notes");
- `CONTRIBUTING.md`;
- `docs/DESIGN_SYSTEM.md`;
- the Lab specification: §3 (demo vs production), §10 (identifiers), §21 (audit), §24 (MySQL schema conventions), §25 (REST API), §26 (backend architecture), §30 (security), §31 (non-functional);
- the Store, Pharmacy and OP / IP specifications: data model, rules and **[PROD]** notes;
- the Lab compliance review: §3.4, §4.3, §5;
- the development roadmap PDF (30 Nov 2026).

When this document and a module specification disagree on a business rule, the **specification wins**. When they disagree on structure, this document wins.

---

## 1. Decisions

| # | Decision | Choice | Why / source |
|---|---|---|---|
| D-01 | Backend | **Java 21 + Spring Boot 3.5** (3.5.16) | README and every spec: "Spring Boot + MySQL". Java 21 is the current LTS. |
| D-02 | Database | **MySQL 8**: InnoDB, `utf8mb4`, `DATETIME(3)` in UTC, money `DECIMAL(12,2)` | Lab spec §24 |
| D-03 | Schema changes | **Flyway** SQL migrations in `backend/src/main/resources/db/migration`, `V<n>__<what>.sql`. Hibernate only *validates* (`ddl-auto: validate`). | Both laptops and the server get the same schema from the same files. |
| D-04 | Repository layout | One repository, new folders `backend/` and `frontend/` beside the prototype. The prototype files are never changed by production work. | The task asked for `develop` / feature branches from `main` in this repository; a new GitHub repository was not available from this session. |
| D-05 | Package structure | `com.nallam.hms.common` (shared foundation) + `com.nallam.hms.modules.<module>` with `api / service / domain / repository` inside each | §3 below; checked by `ArchitectureTest` |
| D-06 | API style | REST + JSON, base path **`/api/v1`** | Lab spec §25. The OP / IP guide §18 lists `/api/...` without the version; production uses `/api/v1/...` for all. |
| D-07 | Success body | `{ "data": …, "meta": { … } }`; `meta` only when there is something to say (paging, totals) | One shape for every screen |
| D-08 | Error body | `{ "error": { "code", "message", "details": [{field, message}], "path", "timestamp", "requestId" } }`; 400 validation · 401 not signed in · 403 permission · 404 · 409 business rule · 500 | Lab spec §25 (`code` + `message`), extended with field details and a request id for support calls |
| D-09 | Security | Spring Security, **stateless**, every API needs sign-in except `/api/v1/health`; permission checked **on the server for every call** with `@PreAuthorize("hasAuthority('<perm>')")` using the prototype's permission codes; BCrypt (cost 12) | Lab spec §30 ("the UI hiding a button is not security"); compliance review §3.4 (hashed passwords) |
| D-10 | Login mechanism | **Server-side session token** (decided Day 3): `POST /api/v1/auth/login` returns a random 256-bit token once; the browser sends it as `Authorization: Bearer <token>`; the server keeps only its SHA-256 in `user_sessions` and checks it on every request. Sessions end on sign-out, after the idle time, at the maximum length, on a password change (other sessions) or when the user is deactivated. The browser keeps the token in `sessionStorage` (gone when the tab closes). | Lab spec §25 allows session cookie or JWT. A JWT cannot be ended before it expires, but sign-out and idle sign-out at shared counters must end the session on the server (compliance review §3.4). At ~10 users the one lookup per request is negligible. CSRF is off because no cookie carries the login. |
| D-11 | Time | Server in **UTC**; screens show **Asia/Kolkata**; one `Clock` bean (tests can fix time); business date per settings | Lab spec §31, compliance review §5.2 (no PC clocks) |
| D-12 | Audit columns | Every table: `id, created_at, created_by, updated_at, updated_by, version` (`BaseEntity`); optimistic locking on `version` | Lab spec §24, §26.3 |
| D-13 | Numbers (IDs) | Patient ID `NH-UH-` + 6 digits, bills `<PREFIX>-YYYY-#####`, SID 8 digits… from a **locked counters table** (`SELECT … FOR UPDATE`), never from the browser | Lab spec §10, §26.3; Phase 1 task "Number generator" |
| D-14 | Audit log | Append-only table, no UPDATE / DELETE grant for the app user, hash chain; before → after values on edits | Lab spec §21 [PROD], compliance review §5.2 |
| D-15 | Frontend | **React 19 + Vite 8, JavaScript (no TypeScript)** | Team decision |
| D-16 | State | **Redux Toolkit** for UI / session state; **RTK Query** for all server data (one `baseApi`, modules `injectEndpoints`) | Server data never copied into slices |
| D-17 | Routing | **React Router 7** (`createBrowserRouter`); each route carries the permission it needs in `handle.perm` | Mirrors the prototype's `router.js` `perm` |
| D-18 | Forms | **React Hook Form** + plain **JavaScript validators** (`shared/validation/validators.js`), no Zod; server repeats every check | Team decision |
| D-19 | Styling | **SCSS**: global design tokens copied from the prototype's design system v2 (`styles/_tokens.scss`), component styles in **SCSS Modules** (`*.module.scss`); light / dark theme, Alt+T | `docs/DESIGN_SYSTEM.md` |
| D-20 | DOM access | `useRef` (or the `ref` React Hook Form gives) where a DOM node is needed: focus, scanner input, print. No `document.querySelector` in components. | Team decision |
| D-21 | Dev connection | Vite proxies `/api` to Spring Boot (`localhost:8080`), so the browser sees one origin; CORS allows `localhost:5173` for direct calls | No CORS problems on laptops |
| D-22 | Tests | Backend: JUnit 5 + MockMvc on a **real MySQL test database** (`nallam_hms_test`, rebuilt by Flyway each run) + ArchUnit layer rules. Frontend: Vitest + Testing Library (jsdom). End-to-end: Playwright. | Lab spec §3: "JUnit / integration tests for the same rules" as the browser test suites |
| D-23 | Branches | `main` = prototype / released; `develop` = integration; `feature/<initials>-<task>` per task. Merge to `develop` by pull request after the other person reviews; `develop` → `main` only when a phase passes its check. | Roadmap rule 6; CONTRIBUTING.md |
| D-24 | Tool versions | JDK 21, Maven through the wrapper (`./mvnw`, Maven 3.9.11), Node 22 LTS (≥ 22.12), MySQL 8.0 | Same build on both laptops |

### Decisions still open (owner → needed by)

| # | Question | Needed by | Notes |
|---|---|---|---|
| O-01 | Hosting: hospital server or cloud? | Week 6 (deploy 19 Jan) | Lab spec §26.6 recommends cloud (owner wants remote access): 4 vCPU, 8 GB, 100 GB SSD, daily encrypted backups, HTTPS |
| O-02 | Who bills services: Reception's **Hospital Bill** (`hbill`, from `feature_d`) or Billing's **walk-in desk** (from `feature_s`)? Both exist on `main`. | Before Phase 5 Billing | Client to confirm; see the README "Reception and Billing" section |
| O-03 | Can **Pharmacy edit** patients? On `main` editing is allowed with `patient.edit` **or** `patient.register`, so Pharmacy can edit. | Phase 2 (patient edit) | Production checks `patient.edit` alone unless the client says otherwise |
| O-04 | One cash process: pharmacy **Counter closing** vs **My Shift** both count cash | Phase 4 (shift) | Pharmacy spec §25 item 1 |
| O-05 | Login idle time, password rules, lockout after failed tries | Client sign-off | **Built with suggested values** (Day 3), all changeable by setting: 15 min idle (`HMS_AUTH_IDLE_TIMEOUT`), 12 h maximum session, 5 wrong passwords lock for 15 min, passwords 8-64 characters with a letter and a number and not the username |
| O-06 | Six-day weeks; Pongal (14–15 Jan) | This week | Plan assumes Mon–Sat |
| O-07 | Registration fee amount (ships unset) and other `[CONFIRM]` items | Phase 2 / 6 | OP / IP guide §20 |

---

## 2. System overview

```mermaid
flowchart LR
  B["Browser: React app"] -->|"/api/v1 JSON + Bearer token"| API["Spring Boot REST API"]
  API --> SVC["Services: one @Transactional method per action"]
  SVC --> DB[("MySQL 8")]
  SVC --> FS[("Files: prescriptions, PDFs")]
  SVC --> OB[("Message outbox")]
  WK["Messaging worker (later)"] --> OB
```

In development the browser talks to Vite (`localhost:5173`), which forwards `/api` to Spring Boot (`localhost:8080`).

---

## 3. Backend structure

```
backend/
  pom.xml, mvnw, mvnw.cmd            build (always use the wrapper)
  db/create-local-databases.sql      one-time MySQL setup on a laptop
  src/main/java/com/nallam/hms/
    HmsApplication.java              starts in UTC; no default in-memory user
    common/                          shared foundation, never depends on a module
      api/          ApiResponse (data envelope), ApiErrorResponse, ErrorCodes
      exception/    BusinessRuleException (409), NotFoundException (404), GlobalExceptionHandler, ErrorResponses
      security/     SecurityConfig (stateless, public list, JSON 401/403, CORS, BCrypt), HmsPrincipal
      persistence/  BaseEntity (audit columns + version), JpaAuditingConfig
      config/       HmsProperties (hms.*), TimeConfig (Clock)
      web/          RequestIdFilter (X-Request-Id on every request, log line and error)
    modules/
      system/       health check (built)
      access        roles, permission codes, users table, access matrix (built Day 3, P1-02)
      auth          sign-in, sessions, lockout, idle sign-out, password change, account seeding (built Day 3, P1-01)
      users, settings, workstation, numbering, calendar, audit, notifications, files                Phase 1
      patient                                                                                       Phase 2
      masters                                                                                       Phase 3
      payment, orders, stock, approvals, shift                                                      Phase 4
      store, billing, pharmacy, op, lab, services, ip, packages, mrd, reports                       Phases 5-10
  src/main/resources/
    application.yml                  every machine-specific value is an HMS_* environment variable
    db/migration/V1__baseline.sql    first migration (system_info)
```

Each future module has a `package-info.java` naming its phase and owner.

**Inside a module:**

| Package | Holds | Rules |
|---|---|---|
| `api` | `@RestController` + request / response `record`s | Validates input (`@Valid`), checks permission (`@PreAuthorize`), calls one service method. Never uses a repository. |
| `service` | Business rules | One public `@Transactional` method per user action, the same boundaries as the prototype's `store.transaction()` calls (Lab spec §26.2). Throws `BusinessRuleException` with a plain-words message. |
| `domain` | JPA entities | Extend `BaseEntity`. Statuses as Java `enum`s stored as strings. |
| `repository` | Spring Data interfaces | Only used by services |

**Module rule (roadmap page 2).** Business modules do not call each other. They share data only through the **common boxes**: Patient, Order, Bill / Payment, Stock record and Approval (Phase 4). From Phase 4, a box's tables may get new columns but nothing is renamed or removed. Foundation modules (access, auth, settings, numbering…) and the boxes are used by others **only through their `service` package** (public methods and records), never their entities or repositories. For example, auth calls `AccessService`, not `UserAccountRepository`. `ArchitectureTest` enforces this and the layer rules; it fails the build on a shortcut.

**Permissions on every endpoint.** Every controller method in a module carries `@PreAuthorize`: a permission code (`hasAuthority('users.manage')`), `isAuthenticated()` for things any signed-in user may do, or `permitAll()` for the short public list (`/auth/login`, `/health`). `EndpointPermissionTest` fails the build when one is missing or a new endpoint becomes public. Permission codes are the prototype's (V2 migration, checked against `data/roles.json` by `AccessControlTest`).

**Transactions and concurrency** (Lab spec §26.2–26.3):
- one transaction per action;
- optimistic locking (`version`) on records two counters can touch;
- counters with `SELECT … FOR UPDATE`;
- idempotency keys on scanner POSTs.

---

## 4. API conventions

- Base path `/api/v1`. Resources are plural nouns (`/patients`, `/op/visits`). Actions that are not CRUD use sub-paths (`POST /op/visits/{id}/cancel`).
- **Success:** `200` / `201` with `{ "data": … }`. Lists put paging in `meta`: `{ "data": [...], "meta": { "page": 0, "size": 20, "total": 134 } }`.
- **Errors:** always the error body:

  ```json
  { "error": { "code": "VALIDATION_FAILED", "message": "Please correct the marked fields.",
               "details": [ { "field": "phone", "message": "Enter a 10-digit Indian mobile number" } ],
               "path": "/api/v1/patients", "timestamp": "2026-12-08T10:00:00Z", "requestId": "…" } }
  ```

| HTTP | `code` | When |
|---|---|---|
| 400 | `VALIDATION_FAILED`, `MALFORMED_REQUEST` | Bad input |
| 401 | `UNAUTHENTICATED` | Not signed in |
| 403 | `FORBIDDEN` | Signed in, permission missing |
| 404 | `NOT_FOUND` | No such record / address |
| 405 / 415 | `METHOD_NOT_ALLOWED` / `UNSUPPORTED_MEDIA_TYPE` | Wrong method / not JSON |
| 409 | the rule's own code (e.g. `LR-3`), or `STALE_DATA` | Business rule refused; someone else saved first |
| 500 | `INTERNAL_ERROR` | Server fault. No internal detail is sent; the log has it under the request id. |
| 503 | (health only) | Database not reachable |

- **Times:** ISO-8601 UTC strings (`2026-12-08T16:54:35Z`). **Money:** numbers with 2 decimals. **Dates:** `yyyy-mm-dd`.
- **Messages** are plain words a counter user can act on (Lab phase 2 spec rule C-5).

**Built endpoints:**

| Method + path | Who | What |
|---|---|---|
| `POST /api/v1/auth/login` | public | `{username, password}` → `{token, user}`; 401 `LOGIN_FAILED` / `ACCOUNT_LOCKED` / `ACCOUNT_INACTIVE` |
| `POST /api/v1/auth/logout` | signed in | ends this session |
| `GET /api/v1/auth/me` | signed in | user, role, permission codes, `idleTimeoutSeconds`, `sessionExpiresAt` (also keeps the session alive) |
| `POST /api/v1/auth/change-password` | signed in | `{currentPassword, newPassword}`; 409 `PASSWORD_WRONG` / `PASSWORD_RULES`; ends the user's other sessions |
| `GET /api/v1/access/roles`, `/access/permissions` | `users.manage` | read-only access matrix |
| `GET /api/v1/health` | public | see below |

A request whose session has ended gets 401 `SESSION_EXPIRED` with the reason in plain words ("You were signed out after 15 minutes without activity…"); the screen shows it on the sign-in page.

`GET /api/v1/health` returns `200` with:
- server status, version and UTC time;
- hospital time zone and hospital time;
- database status, MySQL version, Flyway schema version and baseline.

It returns `503` with the same body when MySQL cannot be reached.

---

## 5. Database conventions

- One table per prototype collection, normalised as in Lab spec §24 and the OP / IP ER diagrams (§17).
- `snake_case` names. Every table has the `BaseEntity` columns.
- Foreign keys are named `fk_<table>_<column>`, indexes `ix_<table>_<columns>`, unique keys `uq_<table>_<columns>`.
- **Never edit a migration** that has run on a shared database: add `V<n+1>__…`.
- Version numbers are taken in the order work merges to `develop`. Before opening a pull request, rebase and renumber if the other person merged a migration first.
- Stock: movements are append-only; balances are the sum of movements (Store spec §18). Payments are append-only (Pharmacy spec §21).
- Nothing is hard-deleted; records are cancelled or deactivated with a reason.

---

## 6. Frontend structure

```
frontend/
  index.html                theme applied before first paint
  vite.config.js            /api proxy, Vitest config
  .env.example              VITE_API_BASE_URL, VITE_API_PROXY_TARGET
  src/
    main.jsx                mounts <App store={makeStore()} />
    app/                    App.jsx, routes.jsx (route table), store.js (makeStore), uiSlice.js (theme)
    api/                    baseApi.js (RTK Query: unwraps {data}, normalises errors), apiError.js
    config/env.js           VITE_* settings
    styles/                 _tokens.scss (design system v2, light + dark), _base.scss, main.scss
    shared/
      components/           AppLayout, PageHeader, Card, Button, Badge, Alert, FormField (+ .module.scss)
      validation/           validators.js (required, indianMobile, email, pincode, numberRange, notFutureDate, rules…)
      utils/format.js       hospital-time dates, ₹ amounts
    modules/<module>/       api/<module>Api.js (injectEndpoints), pages/, components/
      system/               System status page (built)
    pages/NotFoundPage.jsx
  test/                     setup.js, utils.jsx (renderApp, jsonResponse)
```

**Rules:**
- Server data lives in RTK Query's cache, never copied into a slice.
- A module adds endpoints with `baseApi.injectEndpoints` in its own file, and routes in `app/routes.jsx` with `handle.perm`.
- Screens show `error.message` from the normalised error, and `error.details` beside the fields (`fieldErrors()` → React Hook Form `setError`).
- Colours come only from the tokens (design system: "don't hard-code colours in a module").

---

## 7. What the prototype does that production must do properly

Each item below is marked **[PROD]** in the specifications:

| Prototype | Production | Phase |
|---|---|---|
| Plain-text passwords in `users.json`, no lockout | BCrypt (built), lockout and idle sign-out | 1 |
| Permission checks in the browser (`can()`) | `@PreAuthorize` on every call (foundation built) | 1 |
| IDs from `store.nextId()` in the browser | Locked counters table | 1 |
| Workstation id in `localStorage`; allowed IPs "enforced by the server" | Device token + IP allow-list checked by the server | 1 |
| Audit log in the browser, can be wiped | Append-only table, hash chain, before → after values | 1 |
| PC clock; dates shifted forward on every load | Server `Clock`, real business date | 1 |
| Files in browser IndexedDB | Server storage + SHA-256 metadata, 8 MB limit | 1 |
| Four settings lists (`settings`, `hospital-settings`, `clinical-settings`, `pharmacy-settings`) | One settings store | 1 |
| Duplicate user ids in seed data (`USR-0006/7/8` used twice: Store spec §25 item 6, Pharmacy spec §25 item 6) | Database ids, unique usernames | 1 |
| Separate money ledgers (pharmacy payments, hospital receipts) and separate approval inboxes | One Payment box, one Approval box | 4 |
| Two price lists (`services` and `tariff`) | One price list | 3 |
| WhatsApp click-to-send, simulated OCR | WhatsApp Cloud API worker; OCR if the client wants it | Release 2 |
