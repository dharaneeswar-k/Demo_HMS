# 10 — Database

One MySQL 8.4 database, designed in [../design/ER_DIAGRAM.md](../design/ER_DIAGRAM.md) (89 tables, by module). That design is the starting point; each module's spec confirms its tables before they are built.

## Migrations (Flyway)

- Every schema change is a new file: `backend/src/main/resources/db/migration/V{yyyyMMddHHmm}__{module}_{what}.sql`, e.g. `V202612061030__pharmacy_create_returns.sql`. Timestamps avoid clashes between two developers.
- **Never edit a migration that is on `main`.** Fix forward with a new migration.
- Seed data for development lives in `db/dev-seed/` and runs only in the `dev` profile. Production gets masters through screens or a one-time import script.
- Destructive changes (drop column/table) happen in two releases: first stop using it, then drop it.
- Every migration is tested by CI against a real MySQL (Testcontainers).

## Table rules

| Rule | Detail |
|---|---|
| Names | snake_case, plural tables (`bill_items`), singular columns (`patient_id`) |
| Primary key | `id BIGINT AUTO_INCREMENT` |
| Foreign keys | Real FK constraints, named `fk_<table>_<column>`, each with an index |
| Audit columns | `created_at`, `created_by`, `updated_at`, `updated_by` on every table (JPA auditing fills them) |
| Version | `version INT` on every table that users edit (optimistic locking) |
| Money | `DECIMAL(12,2)` |
| Quantities | `DECIMAL(12,3)` |
| Percent | `DECIMAL(5,2)` |
| Status / type | `VARCHAR(30)` holding the enum name, plus a `CHECK` constraint listing allowed values |
| Text | `VARCHAR(n)` with a sensible limit; `TEXT` only for notes |
| Flexible data | `JSON` only for snapshots and settings, never for data we query or join |
| Time | `DATETIME(3)` in IST (decision D-006); dates `DATE` |
| Charset | `utf8mb4`, collation `utf8mb4_0900_ai_ci` |
| Deletes | Business records are never hard-deleted; they are cancelled (status) so history stays. Masters are deactivated (`active = false`). |
| Unique | Human numbers are unique (`uhid`, `bill_no`, `grn_no`, `receipt_no`); a unique key also stops double posting where needed |

## Transactions (the most important rules)

1. **One business action = one transaction**, opened in the application service.
   - Pharmacy sale: bill + bill items + payments + stock movements + stock balances + audit.
   - GRN post: batches + stock movements + balances + GRN status + audit.
   - IP indent issue: stock movement + IP charge + indent status.
   - Refund: payment (refund) + return/cancel record + stock movement (if restocked) + approval link.
2. **Stock is changed only through `StockLedger.move(...)`**, which writes the movement and updates `stock_balances` in the same transaction with a row lock (`SELECT … FOR UPDATE` on the balance row) so two counters cannot sell the last strip twice.
3. **Numbers come from `NumberService`** (row lock on `number_sequences`) inside the same transaction, so a rolled-back sale does not leave a used bill number behind if the setting requires no gaps.
4. **Closed days are locked:** after a counter's day closing, writes for that counter and business date are refused by the service (and checked by a test).
5. Isolation level: MySQL default (REPEATABLE READ) plus explicit row locks where money or stock is involved.

## Data that came from the prototype

`docs/design/ER_DIAGRAM.md` ends with a table mapping every prototype JSON file to its production table. Use it when writing a module's tables or a data import.

## Backups and restore

- Nightly `mysqldump --single-transaction` plus binary logs (restore to any minute), compressed and encrypted, copied off the server.
- Monthly restore test into a scratch database; result noted in `PROJECT_MEMORY.md`.
- Before every production deploy, `deploy.sh` takes a backup first.

## Table groups (from the ER diagram, by owner module)

| Module | Main tables |
|---|---|
| platform | users, roles, role_permissions, permissions, user_sessions (Spring Session), audit_logs, settings, number_sequences, business_days, notifications, notification_reads, files, message_outbox, allowed_networks, workstations, event_publication (Modulith) |
| patient | patients, patient_registration_fees |
| masters | departments, doctors, doctor_schedules, referral_doctors, services (one master, K20 C-1), lab_tests + lab_test_parameters + lab_test_ranges + lab_test_kits, items, suppliers, supplier_item_aliases, locations, wards, beds, bed_categories, payers (TPA/insurer/corporate), packages, package_items |
| common | orders, order_items, bills, bill_items, payments, shifts, shift_denominations, day_closings, batches, stock_movements, stock_balances, approval_requests |
| store | grns, grn_items, grn_attachments, stock_requests, stock_request_items, stock_adjustments, place_uses |
| pharmacy | pharmacy_returns, pharmacy_return_items, stock_counts, stock_count_items |
| op | op_visits, op_vitals, consultations |
| lab | lab_visits, lab_tubes, lab_results, lab_result_history, lab_report_versions, lab_critical_calls, lab_notifiable_register, lab_deliveries, lab_open_packs |
| ip | admissions, ip_bed_stays, ip_charges, ip_indents, ip_indent_items, clinical_notes, ip_preauth, ip_interim_bills, discharge_clearances |
| packages | package_enrolments |
| mrd | medical_records, record_codes, record_documents, discharge_summaries, mrd_retrievals |

The exact columns are in `docs/design/ER_DIAGRAM.md`. If the ER and a module spec disagree, the spec wins and the ER is updated in the same pull request.

## Ledger tables (append-only)
`stock_movements`, `payments`, `audit_logs`, `lab_result_history`, `ip_charges` (reversal = new row), `notifications`. The application never runs `UPDATE` or `DELETE` on them except the narrow status fields listed in the module spec. A DB-level trigger or grant enforces this for `audit_logs` and `stock_movements`.

## Nightly integrity checks (scheduled job, logs and alerts on any difference)
1. `stock_balances.qty` = Σ `stock_movements` per batch and place.
2. No negative balance anywhere.
3. Each bill's total = Σ its lines; each bill's paid = Σ its payments.
4. Every closed shift's summary = recomputation from payments.
5. Lab kits used vs tests billed within tolerance (K19 §8).
6. Number sequences: no duplicates, no gaps in GST documents.

## Indexes you will always need
`patients(uhid)`, `patients(phone)`, FULLTEXT `patients(name)`; `bills(bill_no)`, `bills(patient_id, created_at)`, `bills(business_date, counter)`; `payments(shift_id)`, `payments(business_date, mode)`; `stock_movements(batch_id, location_id, id)`; `stock_balances(item_id, location_id)` unique `(batch_id, location_id)`; `batches(item_id, expiry_date)`; `orders(patient_id, status)`; `lab_visits(sid)`, `lab_tubes(code)`; `op_visits(doctor_id, visit_date, token_no)` unique; `admissions(status)`; `audit_logs(entity, entity_id)`, `audit_logs(user_id, at)`.

## Data import from the prototype
Masters only (doctors, departments, tariff, lab tests and ranges, items, suppliers, wards, beds, packages) through a one-time import script in `tools/import/` that reads the prototype JSON, maps it with the ER mapping table, and prints a report. **No demo patients, bills or stock** go to production; opening stock is entered as `OPENING_STOCK` from a counted sheet on go-live day.

## Database users
| User | Rights | Used by |
|---|---|---|
| `hms_app` | SELECT, INSERT, UPDATE on app tables; INSERT, SELECT only on ledger tables; no DDL | the application |
| `hms_migrate` | DDL | Flyway at start-up (separate credentials) |
| `hms_backup` | SELECT, LOCK TABLES, RELOAD, REPLICATION CLIENT | backup script |
| `hms_readonly` | SELECT | reports tools, developers on staging |
| `root` | everything | never used by the app; password only in the server's secret file |
