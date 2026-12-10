# 05 — Tech stack and tools

Use exactly these. Adding a new library or tool needs the human's yes and a line in `DECISIONS.md`.

## Stack

| Part | Choice | Version |
|---|---|---|
| Language (backend) | Java | 21 (LTS) |
| Framework | Spring Boot | 3.x (latest patch) |
| Build | Maven, through the wrapper `./mvnw` | wrapper in repo |
| Module walls | Spring Modulith | matching Spring Boot |
| Security | Spring Security, server sessions (Spring Session JDBC) | — |
| Data | Spring Data JPA (Hibernate); plain SQL / `JdbcClient` for heavy reads | — |
| Database | MySQL | 8.4 LTS |
| Migrations | Flyway | — |
| Validation | Jakarta Bean Validation | — |
| DTO mapping | MapStruct | — |
| API docs | springdoc-openapi (Swagger UI at `/swagger-ui` in dev only) | — |
| Cache (lists that rarely change) | Spring Cache + Caffeine (in memory) | — |
| Logging | SLF4J + Logback, JSON in production (logstash-logback-encoder) | — |
| Metrics / health | Spring Boot Actuator + Micrometer | — |
| PDFs (bills, reports, labels) | JasperReports or OpenPDF (decide in Phase 1) | — |
| Excel | Apache POI | — |
| Barcodes | ZXing (Code 128) | — |
| Frontend language | TypeScript (strict) | 5.x |
| Frontend framework | React | 18/19 (decide once in Phase 1) |
| Frontend build | Vite | — |
| Server data | TanStack Query | — |
| Tables | TanStack Table | — |
| Forms | React Hook Form + Zod | — |
| Routing | React Router | — |
| API client | Generated from OpenAPI with `openapi-typescript` | — |
| Tests (backend) | JUnit 5, AssertJ, Mockito, Testcontainers (real MySQL), Spring Modulith tests | — |
| Tests (frontend) | Vitest + Testing Library; Playwright for end-to-end | — |
| Lint / format | Spotless (Google Java Format), ESLint, Prettier | — |
| Runtime | Docker + Docker Compose (Nginx, app, MySQL) | — |
| CI | GitHub Actions | — |

**Not used (decided):** microservices, Kubernetes, Kafka, Redis, Jenkins, a separate login server, a second database. See `DECISIONS.md`.

## Tools on every developer laptop

| Tool | Why |
|---|---|
| IntelliJ IDEA (Community is fine) | Backend |
| VS Code | Frontend |
| JDK 21 (Temurin) | Run Java |
| Node.js 22 LTS + npm | Frontend tools |
| Docker Desktop | MySQL and the full stack locally |
| Git | Version control |
| DBeaver or MySQL Workbench | Look into the database |
| Bruno (or Postman) | Call APIs by hand; collections saved in `tools/bruno/` |

## Commands (the only ones agents should use)

Run from the repository root unless noted.

| Goal | Command |
|---|---|
| Start MySQL (and later the full stack) locally | `docker compose up -d mysql` |
| Run the backend (dev profile) | `cd backend && ./mvnw spring-boot:run -Dspring-boot.run.profiles=dev` |
| Backend: all tests, module walls, formatting check | `cd backend && ./mvnw verify` |
| Backend: fix formatting | `cd backend && ./mvnw spotless:apply` |
| Backend: one test class | `cd backend && ./mvnw test -Dtest=ClassName` |
| Frontend: install | `cd frontend && npm ci` |
| Frontend: dev server | `cd frontend && npm run dev` |
| Frontend: lint + type check + unit tests | `cd frontend && npm run check` |
| Frontend: regenerate API client after an API change | `cd frontend && npm run api:generate` |
| End-to-end tests | `cd frontend && npm run e2e` |
| Full stack like production | `docker compose --profile full up --build` |

These scripts are created in Phase 1 (project setup). If one is missing, create it as described here, do not invent a different name.

## Rules for agents about tools

- Use the Maven and npm wrappers / lockfiles in the repo. Never install global tools to make a build pass.
- Use the versions above. Do not upgrade a major version as a side effect of another task.
- Add a dependency only when a standard library or an existing dependency cannot do the job, and record it in `DECISIONS.md`.
- Never commit `node_modules`, `target`, `.env`, IDE folders or uploaded files.

## Editor setup (same on both laptops)

| IntelliJ plugins | Why |
|---|---|
| google-java-format (enabled) | Same formatting as Spotless |
| SonarLint | Catches bugs and security issues while typing |
| Spring Boot Assistant (Ultimate has it built in) | Config hints |

| VS Code extensions (listed in `.vscode/extensions.json`) | Why |
|---|---|
| ESLint, Prettier | Lint and format on save |
| Vitest | Run tests from the editor |
| Playwright Test | Run and record end-to-end tests |
| EditorConfig | Same line endings and indentation |
| Mermaid preview | Read the ER diagram and flows |

`.editorconfig` at the root: UTF-8, LF line endings, 2 spaces for TS/JSON/YAML/MD, 4 spaces for Java (Spotless decides anyway).

## Git hooks (installed by `npm ci` through Husky, in `frontend/` and root)

| Hook | Runs |
|---|---|
| pre-commit | `lint-staged`: Prettier + ESLint on staged frontend files; `./mvnw spotless:apply -q` on staged Java files; secret scan (`gitleaks protect --staged`) |
| commit-msg | Checks the format `<type>(<module>): <summary>` ([14](14-GIT-AND-RELEASE.md)) |

Never bypass hooks with `--no-verify`.

## AI development tools (for agents working in this repo)

| Tool | Use it for | Rule |
|---|---|---|
| Claude Code / Copilot / Cursor | Writing code inside the rules | Must read `AGENTS.md` and `docs/ai/00-READ-FIRST.md` first |
| `.claude/commands/` (project slash commands, created in Phase 1) | `/start-session`, `/end-session`, `/new-module-spec`, `/new-migration`, `/check-all` | Each one is a short prompt that follows `17-AI-SESSION-PROTOCOL.md` |
| Browser preview / Playwright | Checking a screen against the prototype | Screenshot both and compare before saying "done" |
| Swagger UI (dev) | Trying an endpoint | Never enabled in production |
| Testcontainers | Real MySQL in tests | No H2, no mocks of the database |

Agents must not: install global packages, change the CI file to make a run pass, add a dependency without a decision, call external services with real data, or run anything against production.

## Pinned versions (update together, on purpose, in their own pull request)

Pin in `pom.xml` properties and `package.json` (exact versions, lockfile committed): Java 21, Spring Boot 3.x, MySQL 8.4, Node 22 LTS, React (Q-5), TypeScript 5.x, Vite, TanStack Query/Table, React Hook Form, Zod, Playwright. Renovate or Dependabot opens update PRs weekly; a human merges them after CI is green.
