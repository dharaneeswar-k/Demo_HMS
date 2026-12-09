# Working together on Nallam HMS

Two people (each with their own Claude Code chat) build modules in parallel. These rules keep the work from colliding.

## Production app (from 8 Dec 2026)

Owners per task are listed in [docs/production/PROJECT_TRACKER.md](docs/production/PROJECT_TRACKER.md). Code rules are in [docs/production/ARCHITECTURE.md](docs/production/ARCHITECTURE.md).

**Branches**

| Branch | Holds | Who writes to it |
|---|---|---|
| `main` | The prototype and released phases | Merged from `develop` only when a phase passes its check |
| `develop` | Integration of finished tasks | Pull requests only, reviewed by the other developer |
| `feature/<initials>-<task>` (e.g. `feature/DS-login`, `feature/SJ-roles`) | One tracker task | The task owner |

**Every day**

1. Before you start, pull the latest work and branch from it: `git checkout develop && git pull origin develop && git checkout -b feature/<initials>-<task>`.
2. Before you push, run the checks (README step 6), then `git pull origin develop` and fix any conflicts.
3. Push your branch, open a pull request to `develop`, and move the tracker row to *Ready for QA*.
4. The other developer runs it, reviews it and merges it.

**Rules that keep two people from colliding**

- New database tables only through a new Flyway file `V<n>__<what>.sql`. Never edit one that has been merged. If you both pick the same `<n>`, whoever merges second renumbers.
- Modules share data only through the common boxes (Patient, Order, Bill / Payment, Stock record, Approval). After Phase 4, box tables get new columns only; nothing is renamed or removed.
- Every API checks permission on the server (`@PreAuthorize`; the build fails without it). Every form check is repeated on the server.
- Use the other person's module only through its `service` package (e.g. `AccessService`), never its repositories or entities (the build fails otherwise).
- No secrets in Git. Laptop values come from environment variables or `frontend/.env.local`.
- Do not change the prototype files (`index.html`, `assets/`, `data/`, `tools/`) in production work.

## Prototype (before 8 Dec 2026)

The sections below describe how the prototype was built. They stay for reference.

## Who owns what

| Area | Owner | Branch |
|---|---|---|
| Patient Management (01), Pharmacy (04), Store (05), Discounts (09), Users (14) | Dharaneeswar | `main` / `feature/pharmacy-*` |
| OP Management (02) — visit registration, token, doctor queue, consultation billing | Friend | `feature/op-module` |
| IP Management (03) — admission, bed/ward, deposits, discharge billing, ward medicine indent | Friend | `feature/ip-module` |

## Branch workflow

1. Never commit straight to `main`. Create a branch: `git checkout -b feature/op-module`.
2. Pull often: `git pull origin main` (then `git merge main` into your branch) at least once a day.
3. Push your branch and open a Pull Request. The other person reviews and merges.
4. Run `node tools/generate-data.mjs` after merging if anyone changed the generator, and commit the regenerated `/data`.

## Where a new module plugs in

A new module should live mostly in **new files**. Only touch the shared files below, and keep each change small (one block per module) so merges are easy.

| Need | New files (yours) | Shared file (small edit only) |
|---|---|---|
| Screens | `assets/js/modules/op-*.js`, `ip-*.js` | `assets/js/router.js` — add routes |
| Sidebar items | — | `assets/js/app.js` `NAV` — add items under the `Billing`/`OP`/`IP` sections |
| Business logic | `assets/js/op.js`, `assets/js/ip.js` | — |
| New data collections | `data/op-visits.json`, `data/ip-admissions.json`… | `assets/js/data-service.js` `COLLECTIONS` — add lines |
| Sample data | a separate section/function in the generator | `tools/generate-data.mjs` — add your block at the end; bump `dataVersion` |
| Permissions | e.g. `op.register`, `ip.admit` | `tools/generate-data.mjs` role permission lists |
| Styles | `assets/css/op.css` / `ip.css` | `index.html` — add the `<link>` |

**Rules that must not break**

- Patients are shared: always link records with `patientId` from `patients.json`; never create a second patient list.
- The pharmacy counter sells only to a registered patient (Patient ID) or a walk-in. IP medicine charges come from a **ward indent** posted to the IP bill — not from the pharmacy counter screen.
- Stock changes only through stock movements (`services.js` → `createMovement`).
- Money is rounded with `pricing.js` helpers; dates use the business-date helpers in `pharmacy-calc.js`.

## Running locally

```powershell
python tools/serve.py 8080
```

Open <http://localhost:8080>. Logins are in `README.md` (password `demo123`).

## Lab orders from OP and IP (contract for modules 02 / 03)

The lab runs one pipeline for every entry point (`assets/js/labflow.js`). OP and IP never touch lab screens — they **create lab orders**:

| Entry | How to create | Payment / gate |
|---|---|---|
| OP consultation | `requestServices({ patientId, serviceIds, doctor, note }, user)` in `hospital.js` → orders with status `REQUESTED`. Reception bills them; the bill creates the lab visit (SID) with source `OP`. | Pay at the main counter first |
| IP ward | `createIpOrder({ recordId, serviceIds, doctor, priority, notes }, user)` in `labflow.js` — today `recordId` is the MRD admission record; switch it to your IP admission id. | No counter payment: each order carries `ipCharge: { amount, ipNo, posted: false }` — the IP final bill must post these and set `posted: true` |
| Emergency | Bill with pay mode `EMERGENCY` (priority becomes `STAT`) | Emergency credit, owner alerted |

Key fields: `labVisits` (SID, `source`, `priority`, `billingRoute` = `COUNTER | IP_ACCOUNT | EMERGENCY | PACKAGE`, `tubes[]`, `deliveries[]`), `orders` (`labVisitId`, `lab.results`, `lab.reportNo`). Completed IP reports are posted to the IP record automatically (`deliveries` channel `WARD`).
