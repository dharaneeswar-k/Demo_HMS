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

## Endpoints today

| Method | Path | Sign-in needed | Answer |
|---|---|---|---|
| GET | `/api/v1/health` | No | 200 `{data:{status:"UP", database:{...}}}`; 503 when MySQL is down |
| GET | `/actuator/health` | No | Spring's own health check |
| any | anything else | Yes | 401 `{error:{code:"UNAUTHENTICATED"}}` until login is built (task P1-01) |

## Adding a module (pattern)

1. Put code in `com.nallam.hms.modules.<module>` under `api/`, `service/`, `domain/` and `repository/`. See [ARCHITECTURE.md §3](../docs/production/ARCHITECTURE.md).
2. Add the tables in a new `src/main/resources/db/migration/V<next>__<what>.sql`. Never edit a migration that has already run.
3. Entities extend `BaseEntity`. Services throw `BusinessRuleException` (409) or `NotFoundException` (404). Controllers return `ApiResponse.of(...)` and use `@Valid` and `@PreAuthorize`.
4. Add tests with `@IntegrationTest` (real MySQL + MockMvc). `ArchitectureTest` checks the layer rules.
