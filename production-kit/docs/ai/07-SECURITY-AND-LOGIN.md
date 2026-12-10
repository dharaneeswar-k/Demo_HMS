# 07 — Security and login

This system holds patient health data and money. Security rules are not optional and are never weakened to make a feature easier. If a task seems to need weaker security, stop and ask.

## Login

| Rule | How |
|---|---|
| Sessions on the server | Spring Security form login + Spring Session JDBC. Session id in an `HttpOnly`, `Secure`, `SameSite=Strict` cookie. **No JWT in local storage.** |
| Passwords | BCrypt (strength 12) or Argon2. Never stored, logged or returned in any form. Minimum 8 characters; block the 1,000 most common passwords. |
| First login / reset | Admin sets a temporary password; the user must change it at first sign-in. |
| Brute force | After 5 failed attempts the account locks for 15 minutes; every failure is audited (user name, IP, workstation). |
| Idle timeout | Session expires after 30 minutes idle (setting). Counter screens can be configured for longer by the Owner. |
| One session per user | A new sign-in ends the older session (setting; default on). |
| Sign-out | Invalidates the server session and clears the cookie. |
| CSRF | Spring Security CSRF tokens on, with the cookie-to-header pattern for the React app. |
| Network lock | Staff sign in only from allowed IP ranges (`allowed_networks`); the Owner may sign in from anywhere (setting). Read the client IP only from the trusted proxy header set by our Nginx. |
| Workstation lock | Each counter computer is registered (`workstations`, device key stored on that browser at registration); a role can sign in only at its workstations when enforcement is on. |
| Licence | At most 10 active user accounts (setting `licence.maxUsers`); creating an 11th is refused. |

## Permissions

- Every endpoint declares its permission: `@PreAuthorize("hasAuthority('pharmacy.bill')")`. **An endpoint without a permission check does not pass review**, except login, logout, health and the public login page assets.
- Permissions come from the user's role (`role_permissions`). Codes follow `module.action` and match the prototype's list unless a decision changes them.
- Row-level rules are checked in the application service: a doctor sees their own queue; a cashier closes only their own counter; staff never approve their own request.
- Approval actions check two things: the permission **and** that the approver is not the requester.
- A test per controller proves a user without the permission gets 403.

## Data protection (India DPDP Act, patient confidentiality)

- Patient data is personal and health data. Collect only what the screens need.
- Never put patient data in URLs or query strings (use ids). Never in logs ([09-LOGGING-AND-DEBUGGING.md](09-LOGGING-AND-DEBUGGING.md)).
- Confidential lab tests (`lab_tests.confidential`) are visible only to the ordering doctor, lab signatories and the Owner.
- Exports (CSV/Excel/PDF) of patient lists are audited with who and when.
- Data stays in India (hosting decision D-004).
- Backups are encrypted at rest and stored off the server.

## Web security (OWASP top 10)

| Risk | Rule |
|---|---|
| Injection | JPA / parameterised queries only. No string-built SQL. No native query with user text concatenated. |
| Broken access control | Permission on every endpoint + ownership checks in services + tests. |
| XSS | React escapes by default; **never** use `dangerouslySetInnerHTML`. Rich text (if ever) goes through a sanitizer. |
| Security headers | Nginx sets `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Strict-Transport-Security`. |
| HTTPS | Always in staging and production (Let's Encrypt). HTTP redirects to HTTPS. |
| File upload | Allow-list of types (PDF, JPG, PNG, XLSX, CSV), size limit (setting), content-type checked by sniffing, stored outside the web root with a random name, never executed. |
| Mass assignment | Request DTOs list exactly the fields a user may set; never bind requests straight to entities. |
| Rate limits | Login and public endpoints are rate limited (Bucket4j or Nginx `limit_req`). |
| Secrets | Only in environment variables / the server's secret file, never in git ([12-CONFIG-ENV-ASSETS.md](12-CONFIG-ENV-ASSETS.md)). |
| Dependencies | Dependabot on; CI runs OWASP dependency check / `npm audit` and fails on high-severity issues. |
| Error messages | Users see a plain message and a reference id; stack traces only in logs. |
| Actuator | Only `health` is public; everything else needs the Owner role or is bound to localhost. |

## Audit (who did what)

- Every create, update, delete, approval, sign-in, sign-out, failed sign-in, export and print of a bill or report writes an `audit_logs` row through `AuditService`: user, time, action, entity, id, before/after (changed fields only), IP, workstation.
- Audit rows are never updated or deleted by the application. Only the Owner can view them.
- Audit is not the same as logging: audit is business history kept for years; logs are technical and rotate.

## Login flow in detail

```
Browser                         Nginx                    Spring Boot
  │ GET /login (static)           │                          │
  │ POST /api/v1/auth/login {username, password, workstationToken?}
  │──────────────────────────────►│ X-Real-IP set ──────────►│
  │                               │   1. rate limit (5/min per IP + username)
  │                               │   2. user exists, ACTIVE, not LOCKED
  │                               │   3. BCrypt match → else failedCount++, audit LOGIN_FAILED, lock at 5
  │                               │   4. network check: client IP in allowed list (unless owner anywhere)
  │                               │   5. workstation check (if enforced): signed token matches a workstation for the role
  │                               │   6. new session id (session fixation protection), old sessions ended (one per user)
  │                               │   7. audit USER_SIGNED_IN (ip, workstation), failedCount = 0
  │◄── 200 {user, role, permissions[], mustChangePassword, businessDate} + Set-Cookie SESSION
  │ GET /api/v1/auth/me (on every app load)
  │ POST /api/v1/auth/logout → session invalidated, audit USER_SIGNED_OUT
```

The login error message is always the same ("Wrong user name or password") so it does not reveal which part was wrong; locked and network-blocked accounts get their own clear message.

## Account fields

`users`: id, username (unique, lower case), full name, role, status (ACTIVE / LOCKED / DISABLED), password hash, password changed at, must change password, failed count, locked until, last login at, last login IP, **lab signatory** (bool) + qualification + council registration no + signature image file id, linked doctor id (doctors), phone (optional), created by/at, version.

- Users are disabled, never deleted (their audit history must keep a name).
- The Owner cannot disable or demote the last active Super Admin.
- Changing a role, password reset, unlock and signatory changes are audited.

## Password rules
- At least 8 characters, not in the common-password list, not equal to the user name.
- Change: current password required. Reset by the Owner: temporary password shown once, must change at next sign-in.
- Optional (setting): change every 180 days.

## Session settings (application properties, values from settings/env)
`server.servlet.session.timeout=30m`, cookie `HttpOnly`, `Secure` (not in dev), `SameSite=Strict`, name `HMS_SESSION`; `spring.session.jdbc.cleanup-cron` every 5 minutes. The frontend shows a "You will be signed out in 1 minute" warning and signs out cleanly at idle timeout.

## Shared counter computers (real risk in a hospital)
- Idle sign-out is the main protection; never "remember me" on counters.
- Every money or approval action re-checks the session user on the server; the browser never sends "who" did it.
- Approver actions at a counter (pharmacy counter authorisation) ask for the approver's own password in a dialog and are audited as that approver; the cashier's session stays.

## Security tests (must exist, run in CI)
- Every endpoint without the permission → 403 (generated test over all mappings that fails if any mapping lacks `@PreAuthorize`).
- Not signed in → 401 for every `/api/**` except login.
- CSRF missing on a POST → 403.
- Login lockout after 5 failures; unlock after 15 minutes.
- Self-approval refused for every approval type.
- Confidential lab result hidden from a reception user.
- File upload: wrong type and oversize refused; a `.html` renamed to `.pdf` refused by content sniffing.
- SQL injection probe on every search parameter returns normal results.
