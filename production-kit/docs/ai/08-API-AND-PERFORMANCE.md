# 08 — API design and performance

Every API must be correct, secure, consistent and fast. A slow counter screen during OPD rush is a bug.

## API conventions

| Rule | Example |
|---|---|
| Base path with version | `/api/v1/...` |
| Plural nouns, kebab-case | `GET /api/v1/stock-transfers`, `GET /api/v1/patients/{id}` |
| Actions that are not plain CRUD are sub-resources with a verb | `POST /api/v1/grns/{id}/post`, `POST /api/v1/bills/{id}/cancel-requests`, `POST /api/v1/approvals/{id}/decision` |
| Methods | `GET` read · `POST` create / action · `PUT` replace · `PATCH` partial update · `DELETE` only where the spec allows (most records are cancelled, not deleted) |
| Status codes | 200 OK · 201 Created (+ `Location`) · 204 No Content · 400 validation · 401 not signed in · 403 no permission · 404 not found · 409 conflict / stale version · 422 business rule broken · 500 unexpected |
| JSON fields | camelCase; money as a string-safe decimal (`"1234.50"`), dates ISO-8601 (`2026-12-06`, `2026-12-06T10:15:00+05:30`) |
| IDs | numeric ids in paths; human numbers (`uhid`, `billNo`) are fields and searchable |
| Lists | always paginated: `?page=0&size=25&sort=billedAt,desc`, max size 100; response `{ "items": [...], "page": 0, "size": 25, "total": 312 }` |
| Search | `?q=` for free text, explicit filters for the rest (`?status=OPEN&from=2026-12-01&to=2026-12-06`) |
| Optimistic locking | Editable records carry `version`; send it back on update; a stale version returns 409 |
| Idempotency | Payment, sale-complete, GRN-post and refund endpoints accept an `Idempotency-Key` header; a repeated key returns the first result instead of charging twice |
| Request DTOs | Bean Validation on every field (`@NotNull`, `@Positive`, `@Size`, patterns) |
| Response DTOs | Only what the screen needs; never return entities; never return password hashes, internal flags or other patients' data |
| Documentation | Every endpoint has an OpenAPI summary, its permission, and examples; the frontend client is generated from it |

### Error format (every error, every module)

```json
{
  "status": 422,
  "code": "DISCOUNT_ABOVE_LIMIT",
  "message": "Discount above 10% needs the Owner's approval.",
  "fieldErrors": [{ "field": "discountPct", "message": "Maximum is 10" }],
  "traceId": "8f2c1a9e7b3d4c10",
  "timestamp": "2026-12-06T10:15:00+05:30"
}
```

`code` values are UPPER_SNAKE constants kept in one `ErrorCode` enum per module; the frontend shows `message` and logs `traceId`.

## Performance targets (measured on the production server size: 2 vCPU, 4–8 GB)

| Kind of call | p95 target |
|---|---|
| Lookups and searches (patient, medicine, batch, doctor) | < 150 ms |
| Lists (one page) | < 250 ms |
| Saves and transactions (sale, payment, GRN post) | < 400 ms |
| Reports and dashboards | < 2 s (otherwise run as a background job and notify) |
| PDF print (bill, report) | < 1 s |
| First screen load (after cache) | < 2 s on a normal hospital PC |

A change that makes a covered endpoint miss its target does not merge.

## How to stay fast (rules, not tips)

1. **No N+1 queries.** Load related data with fetch joins, `@EntityGraph`, or one query with `IN (...)`. Tests run with Hibernate statistics on and fail if a list endpoint issues more than a fixed number of queries.
2. **Every foreign key and every column used in `WHERE`, `ORDER BY` or a join has an index**, created in the same Flyway migration as the column. Check `EXPLAIN` for any new query on a big table (bills, bill_items, payments, stock_movements, audit_logs, ip_charges).
3. **Read only what you show.** Lists use projections (DTO queries) instead of loading whole entity graphs. `SELECT *` is not allowed in native SQL.
4. **Paginate everything.** No endpoint returns an unbounded list.
5. **Keep transactions short.** No network calls (WhatsApp, file storage) inside a database transaction: write to `message_outbox` and let the background job send it.
6. **Cache masters, never transactions.** Doctors, departments, tariff, items list, settings: Caffeine cache, evicted on change. Never cache stock, bills or payments.
7. **Stock availability comes from `stock_balances`** (kept in step with movements), not from summing the movement history on every request.
8. **Search:** prefix search on indexed columns (`uhid`, `phone`, item `code`, `barcode`); full-text index for name search. No `LIKE '%text%'` on large tables.
9. **Heavy reports** read with plain SQL and aggregate in the database, not in Java loops. Very large ones run in the background and produce a file.
10. **Frontend:** TanStack Query caching, debounced search inputs (250 ms), virtualised long tables, code-split routes per module, no request waterfalls (fetch in parallel).
11. **Connection pool** (HikariCP) sized for the server (start at 10) and monitored.
12. **Measure:** Actuator + Micrometer timers on every endpoint; slow-request log above 500 ms with the trace id ([09-LOGGING-AND-DEBUGGING.md](09-LOGGING-AND-DEBUGGING.md)).

## Checklist for every new endpoint

- [ ] Permission annotation and a 403 test
- [ ] Validated request DTO and a 400 test
- [ ] Business-rule failures return 422 with a clear `code` and `message`
- [ ] Paginated if it returns a list
- [ ] Indexes exist for its queries; no N+1 (query-count test)
- [ ] Idempotency key if it moves money or stock
- [ ] Audit entry if it changes data
- [ ] OpenAPI summary and example; frontend client regenerated
- [ ] Meets the p95 target with realistic data (seed data has the demo's volumes)

## Where the endpoints are defined
Each K file lists the target endpoints of its module (K04 §9, K05 §12, K06 §10, K08 §3, K13 §6; lab in `knowledge/source/LAB_MODULE_SPECIFICATION.md` §25 and §16.11). The approved `docs/modules/<module>.md` holds the final list. OpenAPI generated from the code is the contract the frontend uses.

## Extra conventions
| Topic | Rule |
|---|---|
| Lookups for dropdowns | `GET /api/v1/<master>/options?q=` returns `{id, label}` only, max 20, cached |
| Barcode scan | `GET /api/v1/scan/{code}` resolves a patient card, batch sticker, manufacturer barcode, SID or tube code and returns `{type, id}` |
| Files | Upload `POST /api/v1/files` (multipart) → `{fileId}`; download `GET /api/v1/files/{id}` with permission check on the owning record; `Content-Disposition: attachment` |
| PDFs | `GET /api/v1/<thing>/{id}/pdf` streams `application/pdf`; prints are audited and counted |
| CSV export | `GET …?format=csv` on list endpoints that allow it; same filters; audited |
| Live updates | `GET /api/v1/events/stream` (Server-Sent Events) for the notification bell, token displays and worklists; clients fall back to polling every 15 s |
| Displays (TV) | Token display endpoints return only tokens (lab) or token + name (OP, setting) and use a read-only display account |
| Time | The server is the clock: responses include `serverTime` and `businessDate` where screens need them |
| Versioning | Breaking changes go to `/api/v2/...` (has not happened yet; avoid it) |
| Caching headers | Masters: `Cache-Control: private, max-age=60`; everything else `no-store` |

## Load test before each release
A k6 script (`tools/load/`) simulates the OPD rush: 15 users, 3 counters billing, 1 pharmacy selling, lab worklist refreshing every 15 s, for 10 minutes on staging with 1 year of seed data. Pass = every p95 target above met, 0 errors.

## Seed data for performance
`tools/seed/` generates anonymised data at production volume: 100,000 patients, 400,000 bills, 2,000,000 stock movements, 5 years of audit rows. Never use real patient data for testing.
