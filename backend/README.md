# Nallam HMS backend

Built with Java 21, Spring Boot 3.5, MySQL 8, Flyway and Spring Security. For first-time setup, follow the root [README](../README.md#production-app-setup-both-developers). This page is the day-to-day reference.

## Commands

Run these from `backend/`. On Windows use `.\mvnw.cmd` instead of `./mvnw`.

| What | Command |
|---|---|
| Start the API on http://localhost:8080 | `./mvnw spring-boot:run` |
| Run all tests (needs MySQL running) | `./mvnw verify` |
| Build the jar | `./mvnw -DskipTests package` → `target/hms-backend-0.1.0-SNAPSHOT.jar` |
| Run the jar | `java -jar target/hms-backend-0.1.0-SNAPSHOT.jar` |

## Settings (environment variables)

Each setting has a default that works on a laptop set up with `db/create-local-databases.sql`.

| Variable | Default | Used for |
|---|---|---|
| `HMS_PORT` | `8080` | HTTP port |
| `HMS_DB_URL` | `jdbc:mysql://localhost:3306/nallam_hms?...` | Main database |
| `HMS_TEST_DB_URL` | `jdbc:mysql://localhost:3306/nallam_hms_test?...` | Test database (**wiped on every test run**) |
| `HMS_DB_USERNAME` / `HMS_DB_PASSWORD` | `hms` / `hms_local` | MySQL login (laptop only; the server gets its own) |
| `HMS_DB_POOL_SIZE` | `10` | Connection pool |
| `HMS_CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Browser origins allowed to call the API directly |
| `HMS_AUTH_IDLE_TIMEOUT` | `PT15M` | Sign out after this long without a request (ISO-8601 duration) |
| `HMS_AUTH_MAX_SESSION` | `PT12H` | Longest a session can last |
| `HMS_AUTH_MAX_FAILED` / `HMS_AUTH_LOCK_DURATION` | `5` / `PT15M` | Wrong passwords before the account locks, and for how long |
| `HMS_DEMO_PASSWORD` | `demo1234` | Password of the demo accounts (`local` profile only) |
| `HMS_BOOTSTRAP_ADMIN_PASSWORD` | empty | Real server, first start only: creates Super Admin `superadmin` (change with `HMS_BOOTSTRAP_ADMIN_USERNAME`), who must change it at first sign-in |

**Profiles.** `./mvnw spring-boot:run` runs with the `local` profile (`application-local.yml`): on an empty database it creates the prototype's 13 accounts with the demo password. The jar (`java -jar …`) does not use `local`, so a server never gets demo accounts.

## Endpoints today

| Method | Path | Sign-in needed | Answer |
|---|---|---|---|
| GET | `/api/v1/health` | No | 200 `{data:{status:"UP", database:{...}}}`; 503 when MySQL is down |
| GET | `/actuator/health` | No | Spring's own health check |
| POST | `/api/v1/auth/login` | No | `{username, password}` → `{data:{token, user}}`; 401 `LOGIN_FAILED`, `ACCOUNT_LOCKED`, `ACCOUNT_INACTIVE` |
| POST | `/api/v1/auth/logout` | Yes | Ends this session |
| GET | `/api/v1/auth/me` | Yes | Profile, role, permission codes, idle time |
| POST | `/api/v1/auth/change-password` | Yes | `{currentPassword, newPassword}`; 409 `PASSWORD_WRONG` / `PASSWORD_RULES` |
| GET | `/api/v1/access/roles`, `/api/v1/access/permissions` | `users.manage` | Access matrix |
| any | anything else | Yes | 401 without a valid `Authorization: Bearer <token>`; 403 without the permission |

Try it:

```bash
curl -s -X POST localhost:8080/api/v1/auth/login -H 'Content-Type: application/json' -d '{"username":"owner","password":"demo1234"}'
```

## Adding a module (pattern)

1. Put code in `com.nallam.hms.modules.<module>` under `api/`, `service/`, `domain/` and `repository/`. See [ARCHITECTURE.md §3](../docs/production/ARCHITECTURE.md).
2. Add the tables in a new `src/main/resources/db/migration/V<next>__<what>.sql`. Never edit a migration that has already run.
3. Entities extend `BaseEntity`. Services throw `BusinessRuleException` (409) or `NotFoundException` (404). Controllers return `ApiResponse.of(...)` and use `@Valid`. **Every controller method needs `@PreAuthorize`** (`EndpointPermissionTest` fails the build otherwise). Get the signed-in user with `@AuthenticationPrincipal SignedInUser me`.
4. Use another module only through its `service` package (e.g. `AccessService`); `ArchitectureTest` fails the build on a shortcut.
5. Add tests with `@IntegrationTest` (real MySQL + MockMvc). `TestAccounts` gives a signed-in user of any role: `mvc.perform(get(...).header("Authorization", bearer(accounts.tokenFor("RECEPTION"))))`.
