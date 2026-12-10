# 09 — Logging and debugging

Logs exist so that when something goes wrong at the hospital, we can find out what happened in minutes, without guessing and without exposing patient data.

## Setup

- SLF4J API in code; Logback underneath. One logger per class: `private static final Logger log = LoggerFactory.getLogger(PharmacySaleService.class);`
- **Dev profile:** readable coloured console lines.
- **Staging / production:** one JSON object per line (logstash-logback-encoder) to stdout; Docker keeps it, and a daily rotated file copy is kept for 30 days.
- Every log line carries, through MDC: `traceId`, `userId`, `role`, `workstationId`, `module`, `businessDate`.

## Trace id (follow one request end to end)

1. A servlet filter reads `X-Request-Id` from Nginx or creates a new id, puts it in MDC as `traceId`, and returns it in the `X-Trace-Id` response header.
2. Every error response contains the same `traceId` ([08-API-AND-PERFORMANCE.md](08-API-AND-PERFORMANCE.md)).
3. Background jobs and event listeners create their own `traceId` and log the id of the event or record they handle.
4. When a user reports a problem, the screen shows the trace id; searching the logs for it shows the whole story.

## Levels — what goes where

| Level | Use for | Example |
|---|---|---|
| `ERROR` | Something failed and needs a person: unexpected exceptions, a payment saved but its receipt failed, outbox message given up after retries | `log.error("Receipt print failed billId={} traceId={}", billId, traceId, ex)` |
| `WARN` | Unusual but handled: rule violations worth watching, retries, slow requests (> 500 ms), stock went negative attempt blocked, login lock | `log.warn("Slow request path={} ms={}", path, ms)` |
| `INFO` | Business milestones, one line each: sale completed, GRN posted, admission, discharge, closing submitted, app started, migration ran | `log.info("Sale completed billId={} lines={} total={}", id, n, total)` |
| `DEBUG` | Details for developers: rule calculations, query parameters (no personal data), decision branches. Off in production by default, can be switched on per package at runtime through Actuator | `log.debug("FEFO picked batchId={} qty={}", b, q)` |
| `TRACE` | Not used in our code |  |

## Never log

- Patient names, phone numbers, addresses, diagnoses, lab results, prescriptions, UHID together with health data. Use internal ids (`patientId=123`) instead.
- Passwords, password hashes, session ids, CSRF tokens, API keys, WhatsApp tokens.
- Card numbers, UPI ids, bank details.
- Whole request or response bodies.
- Uploaded file contents.

A Logback masking pattern catches obvious leaks (10-digit phones, card-like numbers) as a safety net; it is not permission to log them.

## Writing good log lines

- One event per line, in the form `What happened key=value key=value`. Parameterised (`{}`), never string concatenation.
- Log at the boundary where the event is decided (application service), not in every layer.
- Log an exception **once**, where it is handled (the global exception handler logs unexpected ones with the trace id). Do not log and rethrow.
- No logging inside tight loops; summarise counts instead.
- Messages in plain English, stable wording (people search for them).

## Frontend

- `shared/lib/logger.ts`: `debug`/`info` only in development; `warn`/`error` always.
- Unexpected UI errors are caught by an error boundary, shown as a plain message with the trace id, and sent to `POST /api/v1/client-errors` (rate limited, no personal data).

## Health and metrics

- `/actuator/health` (public, for Docker and uptime checks): app, database, disk space, outbox backlog.
- `/actuator/metrics` and `/actuator/prometheus` (Owner or localhost only): request timers per endpoint, database pool, JVM memory, outbox size, failed logins.
- A simple monitor (Uptime Kuma or the hosting provider's check) pings health every minute and alerts the developers.

## Debugging playbook

1. Get the **trace id** from the screen or the user.
2. Search the logs for it: `docker compose logs app | grep <traceId>` (or the log file).
3. Check the `audit_logs` rows for the same time and user to see the business actions.
4. Reproduce locally with the same data shape (anonymised), write a failing test, fix, keep the test.
5. Note the cause and fix in `docs/memory/PROJECT_MEMORY.md` under "Lessons learned" if it could happen again.

## Logback configuration (sketch, `backend/src/main/resources/logback-spring.xml`)

```xml
<springProfile name="dev">
  <appender name="CONSOLE" class="ch.qos.logback.core.ConsoleAppender">
    <encoder><pattern>%d{HH:mm:ss.SSS} %highlight(%-5level) [%X{traceId:-}] %logger{30} - %msg%n</pattern></encoder>
  </appender>
  <root level="INFO"><appender-ref ref="CONSOLE"/></root>
  <logger name="com.nallam.hms" level="DEBUG"/>
</springProfile>
<springProfile name="staging,prod">
  <appender name="JSON" class="ch.qos.logback.core.ConsoleAppender">
    <encoder class="net.logstash.logback.encoder.LogstashEncoder">
      <includeMdcKeyName>traceId</includeMdcKeyName>
      <includeMdcKeyName>userId</includeMdcKeyName>
      <includeMdcKeyName>role</includeMdcKeyName>
      <includeMdcKeyName>workstationId</includeMdcKeyName>
      <includeMdcKeyName>businessDate</includeMdcKeyName>
    </encoder>
  </appender>
  <root level="INFO"><appender-ref ref="JSON"/></root>
  <logger name="com.nallam.hms" level="${LOG_LEVEL_APP:-INFO}"/>
  <logger name="org.hibernate.SQL" level="WARN"/>
</springProfile>
```

## The MDC filter (one per request)
`TraceIdFilter` (order: first): reads `X-Request-Id` or makes a 16-hex id → `MDC.put("traceId", …)` → after authentication `MDC.put("userId", …)`, `role`, `workstationId` → sets `X-Trace-Id` response header → `MDC.clear()` in `finally`. Async listeners and jobs copy or create a trace id (`TaskDecorator`).

## What each module must log at INFO (one line each)

| Module | Events |
|---|---|
| platform | app started (version, profile), migration applied, user signed in/out, login locked, settings changed, job started/finished (name, count, ms) |
| patient | patient registered (patientId), registration fee paid (receiptNo) |
| common | bill created/paid/cancelled (billNo, total), payment/refund (receiptNo, mode, amount), shift started/closed (shiftId, expected, counted, diff), approval requested/decided (type, refId) |
| store | GRN posted (grnNo, lines, value), transfer (no, lines), correction approved (no, diff) |
| pharmacy | sale completed (billNo, lines, total), return approved (no, refund), closing submitted (date, diff) |
| op / ip | visit created (token), consultation completed, admission (ipNo, bed), transfer, final bill (billNo, total), discharge |
| lab | visit created (SID, channel), tube rejected (tube, reason code), report verified (reportNo), message sent/failed (msgId, channel) |
| mrd | record coded (mrdNo, icd10 code only), summary finalised |

WARN: rule refusals that suggest misuse (repeated self-approval attempts, payments outside shift, negative stock attempt), slow requests > 500 ms, outbox retries, cash variance above tolerance.

## Log retention and access
- Container logs rotated daily, kept 30 days on the server; ERROR lines also forwarded to the developers' alert (email/Telegram) by the monitor.
- Only developers and the Owner's IT contact can read server logs. Logs are not backups and are not an audit trail.

## Reading a problem fast (cheat sheet)
| Symptom | Look at |
|---|---|
| "Saved but not showing" | trace id → INFO line exists? → check the event listener logs for that refId |
| "Stock wrong" | `stock_movements` for the batch and place, ordered by id; balance = Σ; compare with `stock_balances` (nightly check job logs differences) |
| "Cash short" | shift summary vs payments in the shift window; `payments outside shift` report |
| "WhatsApp not sent" | `message_outbox` row status, attempts, last error |
| "Slow screen" | slow-request WARN lines, Actuator timers, `EXPLAIN` of the query |
