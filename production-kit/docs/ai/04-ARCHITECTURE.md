# 04 — Architecture

## The shape: a modular monolith

One Spring Boot application, one MySQL database, one React app. Inside the backend, every module is a separate package with hard walls. This is decided ([DECISIONS.md](../memory/DECISIONS.md) D-001); do not propose microservices, extra databases, Kafka, Redis or Kubernetes unless the human asks.

Why: two developers, one hospital, about 15 computers, and money + stock + payments that must change together in **one database transaction**.

## The layers of modules

A module may depend only on layers **below** it. Never sideways, never up.

```
Layer 5  reports                                   (reads everything, owns nothing)
Layer 4  packages · mrd
Layer 3  store · pharmacy · billing · op · lab · services · ip      ← department modules
Layer 2  common        orders · bills · payments · shifts · stock ledger · approvals
Layer 1  patient · masters
Layer 0  platform      auth · users · roles · audit · settings · numbers · business date · notifications · files · messaging
```

**The rule that keeps the system untangled:** department modules (layer 3) never call each other. They talk only through the common boxes (layer 2) and through events.

| Instead of… | Do this |
|---|---|
| OP calls Pharmacy to send a prescription | OP creates an **Order** (`DRUG` lines). Pharmacy reads orders. |
| Lab calls Billing to charge a test | Lab's order line is billed through **Bills**; Billing does not know what a test is. |
| IP calls Pharmacy to issue ward medicine | IP raises an indent; issuing writes a **stock movement** and an **IP charge** through the common services. |
| Pharmacy waits for an approval | Pharmacy creates an **approval request** and listens for the `ApprovalDecided` event. |

Spring Modulith checks these walls in a test (`ModularityTests`). If that test fails, the code is wrong, not the test.

## Backend package layout

```
backend/src/main/java/com/nallam/hms/
├── HmsApplication.java
├── platform/            auth, users, roles, audit, settings, numbers, businessdate, notifications, files, messaging
├── patient/
├── masters/             departments, doctors, items, suppliers, locations, tariff, wards, payers
├── common/              orders, billing (bills, payments), shifts, stock (ledger, balances), approvals
├── store/
├── pharmacy/
├── op/
├── lab/
├── services/
├── ip/
├── packages/
├── mrd/
└── reports/
```

Inside every module the same folders:

```
<module>/
├── api/            ← the ONLY package other modules may use: public service interfaces, DTOs, events
├── web/            REST controllers + request/response records (no logic here)
├── application/    use-case services: transactions, permission checks, orchestration
├── domain/         JPA entities, enums, domain rules (pure, testable)
├── infrastructure/ repositories, queries, external clients (WhatsApp, file storage)
└── package-info.java   @ApplicationModule(allowedDependencies = {...})
```

Flow of a request: `web` (validate input) → `application` (check permission, open transaction, call `domain` + common `api`) → `infrastructure` (save) → response DTO. Entities never leave the module; only DTOs and events cross a wall.

## The common boxes (layer 2 contracts)

These are the only shared business services. Their public interfaces live in `common/<box>/api`.

| Box | Interface (examples) | Used by |
|---|---|---|
| Orders | `OrderService.create(...)`, `findOpenOrders(kind, patient)`, `markItemStatus(...)` | OP, IP, Lab, Services, Pharmacy |
| Bills | `BillService.createBill(...)`, `addLines(...)`, `cancel(...)` | every module that charges money |
| Payments | `PaymentService.collect(...)`, `refund(...)` | Billing, Pharmacy, Reception, IP |
| Shifts | `ShiftService.currentShift(user)`, `close(...)` | every cash counter |
| Stock ledger | `StockLedger.move(item, batch, location, type, qty, ref)`, `available(...)`, `suggestFefo(...)` | Store, Pharmacy, Lab, IP |
| Approvals | `ApprovalService.request(type, ref, amount, reason)`; publishes `ApprovalDecided` | Pharmacy, Billing, Store, IP |

Platform services every module may use: `AuditService`, `NumberService`, `BusinessDateService`, `NotificationService`, `FileStorage`, `MessageOutbox`, `SettingsService`, `CurrentUser`.

## Events between modules

Use Spring Modulith application events with the **event publication registry** (stored in the database, so an event is not lost if the app stops):

- Publish inside the transaction that changed the data: `events.publishEvent(new ApprovalDecided(...))`.
- Listen with `@ApplicationModuleListener` (runs after commit, in its own transaction, retried if it fails).
- Event classes live in the publisher's `api` package, are immutable records, and carry ids and values, never entities.
- Name events in the past tense: `OrderCreated`, `BillPaid`, `StockPosted`, `ApprovalDecided`, `PatientAdmitted`, `PatientDischarged`.

## Frontend layout

```
frontend/src/
├── app/            router, layout shell (sidebar, top bar, notifications), auth guard, theme
├── shared/
│   ├── ui/         the design-system components (Button, Card, Table, Badge, Modal, Field, Tabs, Chip…)
│   ├── api/        generated API client (from OpenAPI) + fetch wrapper
│   ├── hooks/      useCurrentUser, usePermission, useBusinessDate…
│   └── lib/        formatting (₹, dates), validation helpers
├── features/       one folder per module: patient/, store/, pharmacy/, op/, lab/, ip/…
│   └── <module>/   pages/, components/, api.ts (TanStack Query hooks), types.ts
└── styles/         tokens.css (copied from the prototype theme), base.css
```

Feature folders follow the same wall: a feature imports from `shared/` only, never from another feature. ESLint enforces it (`import/no-restricted-paths`).

## Designed to change easily

So a big change months later is easy and safe:

1. **Change one module at a time.** The walls mean a change in Lab cannot break Pharmacy.
2. **Common box contracts only grow.** Add fields and methods; never rename or remove. To replace something, add the new one, migrate callers, then remove the old one in a later release.
3. **Business rules live in one place each** (for example `BedChargeCalculator`, `DiscountPolicy`, `FreeReturnPolicy`, `GstCalculator`), as pure classes with unit tests. To change a rule you change one class and its tests.
4. **Numbers that may change are settings, not code** (discount limit, free-return hours, half-day hours, tolerances). See [12-CONFIG-ENV-ASSETS.md](12-CONFIG-ENV-ASSETS.md).
5. **Every decision is written down** in `DECISIONS.md`, so a later change knows why things are the way they are.
6. **Follow [15-CHANGE-PLAYBOOK.md](15-CHANGE-PLAYBOOK.md)** for any change bigger than a bug fix.

## Allowed dependencies per module

Put this list in each module's `package-info.java`. Anything not listed is forbidden.

| Module | May use |
|---|---|
| `platform` | — |
| `patient` | platform |
| `masters` | platform |
| `common` (orders, bills, payments, shifts, stock, approvals) | platform, patient, masters |
| `store` | platform, masters, common |
| `pharmacy` | platform, patient, masters, common |
| `op` | platform, patient, masters, common |
| `lab` | platform, patient, masters, common |
| `services` | platform, patient, masters, common |
| `billing` (desk, walk-in, cash closing screens) | platform, patient, masters, common |
| `ip` | platform, patient, masters, common |
| `packages` | platform, patient, masters, common |
| `mrd` | platform, patient, masters, common |
| `reports` | everything, **read-only** (queries and views; no writes, no calls to `application` services) |

## Event catalogue (who publishes, who listens)

| Event (record in the publisher's `api`) | Published by | Listened by |
|---|---|---|
| `PatientRegistered(patientId, uhid)` | patient | — (audit) |
| `OrderCreated(orderId, kind, patientId)` | common.orders | lab (LAB lines), services, pharmacy (DRUG lines) |
| `BillPaid(billId)` / `BillCleared(billId)` | common.bills | lab (on-hold → ready), services, op (visit joins queue) |
| `BillCancelled(billId)` | common.bills | lab, services, packages (cancel orders, enrolments) |
| `CreditDecided(billId, approved)` | common.bills | lab, services |
| `ApprovalDecided(requestId, type, refId, approved, decidedBy, note)` | common.approvals | the module that raised it (filter on `type`) |
| `StockPosted(grnId)` / `StockLow(itemId, place)` | common.stock | notifications |
| `PatientAdmitted(admissionId)` / `PatientDischarged(admissionId)` | ip | mrd (create/close record), lab (ward list) |
| `LabReportVerified(visitId)` | lab | ip (post to record), platform.messaging (WhatsApp outbox) |
| `IpChargeNeeded(admissionId, source, refId, amount)` | lab, pharmacy (indent issue) | ip (adds the charge) |
| `ShiftClosed(shiftId)` | common.shifts | notifications |

Listeners must be **idempotent** (handling the same event twice changes nothing): check by the event's reference id before acting.

## A request, end to end (the shape every feature copies)

```
POST /api/v1/pharmacy/sales
 └─ web/PharmacySaleController.complete(CompleteSaleRequest)       // validates the shape (@Valid)
     └─ application/PharmacySaleService.complete(cmd)               // @Transactional, @PreAuthorize("hasAuthority('pharmacy.bill')")
         ├─ ShiftService.requireOpenShift(currentUser)               // common
         ├─ domain/SalePricing.price(lines, discount)               // pure rules (K19 §1)
         ├─ StockLedger.move(..., PHARMACY_SALE, ...) per line       // common, row-locked balances
         ├─ BillService.create(...) + PaymentService.collect(...)   // common
         ├─ NumberService.next("PB", year)                          // platform, locked sequence
         ├─ AuditService.record(BILL_COMPLETED, ...)                // platform, same transaction
         └─ events.publishEvent(new BillPaid(billId))               // after-commit listeners
 └─ 201 Created + SaleView                                          // DTO, never the entity
```

If any step throws, the whole transaction rolls back: no bill, no payment, no stock change, no audit line.

## Where things run

```
Browser (React, served by Nginx)
   │ HTTPS, same origin, session cookie
   ▼
Nginx (TLS, static files, /api → app, gzip, limits)
   ▼
Spring Boot app (one JVM)
   ├─ HTTP API /api/v1/**
   ├─ scheduled jobs (expiry alerts, overdue checks, outbox worker, backups trigger)
   └─ Actuator /actuator/health (internal only)
   ▼
MySQL 8.4 (same server, not exposed to the network)
File storage (local disk volume, encrypted backups off the server)
```

Scheduled jobs use `@Scheduled` with **ShedLock** (a DB lock), so a second app instance in future never runs a job twice. Every job logs start, end, count and duration.
