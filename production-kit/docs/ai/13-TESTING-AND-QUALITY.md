# 13 — Testing and quality gates

## What to test

| Level | Tool | Must cover |
|---|---|---|
| Unit | JUnit 5 + AssertJ | Every business rule class: discount policy, GST back-calculation, FEFO, 24-hour bed blocks, 48-hour free return, payer split, closing totals. Table-driven with the worked examples from the specs. |
| Module integration | Spring Boot test + Testcontainers MySQL | Every application service use case: the happy path, each rule failure, and that a failure rolls back everything (no half sale, no stock without a bill). |
| Web / security | MockMvc | Every endpoint: 200/201 for the right role, 403 for a role without the permission, 400 for bad input. |
| Module walls | Spring Modulith `ApplicationModules.verify()` | Always on; never skipped. |
| Concurrency | Integration test with parallel threads | Number generator gives no duplicates; two counters cannot sell the same last unit. |
| Query count | Hibernate statistics | List endpoints stay under their query budget (no N+1). |
| Frontend unit | Vitest + Testing Library | Forms (validation, disabled states), formatters, permission-based visibility. |
| End-to-end | Playwright | One journey per phase "Done when", signed in as the real role (e.g. register → OP visit → prescription → pharmacy sale → closing). |

The prototype has 229 browser tests (`reference/prototype/tests/`: lab 116, store 92, pharmacy 21). Use them as the checklist of behaviours each production module must keep: port the scenario, not the code.

## Prototype test groups to port (scenario checklist)

| Module | Prototype file | Groups (count) |
|---|---|---|
| Lab | `lab.tests.js` (116) | Seed 8, Ranges 13, Billing 11, Sample 11, Results 12, Verify 13, Critical 9, Amend 9, Confidential 8, Notifiable 4, Master/Report 2, OP/IP link 16 |
| Store | `store.tests.js` (92) | Seed, GRN 17, Transfer, Correction, Batch, Links, Alerts, Store Stock, Receive, Item types, Requests, My Stock, Store Log, Desks, Access, Screens |
| Pharmacy | `pharmacy.tests.js` (21) | Roles, Sale, Discount, Return, Cancel, Count, Approvals, Screens, Closing |

Each prototype test id (e.g. `LT-045`, `ST-012`, `PT-030`) becomes a named JUnit/Playwright test whose display name keeps the id, so coverage of the old behaviour can be checked with a search. OP, IP, billing, services, packages, MRD and shifts had no automated tests in the prototype: write their scenarios from K05–K13 (every worked example in K19 is a test).

## Test naming
`methodOrRule_condition_expectedResult` or a sentence with `@DisplayName("LR-3: sample cannot be collected before the bill clears")`. One rule per test.

## Test data

- Builders / fixtures per module (`PatientFixtures.registered()`), fictional data only.
- Each test creates what it needs; no test depends on another test's data or order.
- The clock is injected and fixed in tests.

## Coverage

- Business rule classes and application services: 90%+ line coverage (JaCoCo gate in CI).
- Overall backend: 80%+. Coverage is a floor, not the goal; every rule in the module spec needs a named test.

## CI pipeline (GitHub Actions, on every push and pull request)

1. Backend: `./mvnw verify` → compile, Spotless check, unit + integration tests (Testcontainers), Modulith check, JaCoCo gate, OWASP dependency check.
2. Frontend: `npm ci && npm run check` → ESLint, TypeScript, Vitest; `npm run build`.
3. End-to-end (on PRs to `main`): start the stack with Docker Compose, run Playwright.
4. On merge to `main`: build and tag the Docker image.

A red pipeline blocks the merge. Nobody (human or AI) skips, disables or weakens a check to get green; fix the cause.

## Definition of done (a tracker task can move to "Dev completed" only when all are true)

- [ ] Matches the module spec and the prototype screen
- [ ] Permission on every endpoint, with 403 tests
- [ ] Business rules unit-tested with the spec's examples
- [ ] Transactions roll back fully on failure (tested)
- [ ] Audit entries written for changes
- [ ] Useful logs at the right levels; no personal data in logs
- [ ] Meets the API performance targets; no N+1
- [ ] Migrations added; ER diagram updated
- [ ] No unwanted comments, dead code or debug output
- [ ] CI green
- [ ] `docs/memory/` updated

## Quality gates in CI (all must pass)
| Gate | Tool | Threshold |
|---|---|---|
| Formatting | Spotless, Prettier | no diff |
| Lint | ESLint (incl. import walls), SonarLint rules in CI via `sonar-maven-plugin` optional | 0 errors |
| Types | `tsc --noEmit` | 0 errors |
| Unit + integration | JUnit, Vitest | 100% pass |
| Module walls | Spring Modulith | pass |
| Coverage | JaCoCo | rules/services 90%, overall 80% |
| Security | OWASP dependency-check, `npm audit --audit-level=high`, gitleaks | no high/critical |
| Endpoint permissions | generated test | every mapping has `@PreAuthorize` |
| E2E | Playwright | phase journeys pass |
| Migrations | Flyway on empty MySQL + on last release's schema | both pass |

## Bug severity (for the tracker)
| Level | Meaning | Fix |
|---|---|---|
| S1 | Money, stock or patient data wrong; security hole; system down | Immediately, hotfix |
| S2 | A workflow blocked with no workaround | Same day |
| S3 | Workaround exists | Next release |
| S4 | Cosmetic | When convenient |
