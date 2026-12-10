# 06 — Coding standards

The goal: code a new person (or agent) can read once and change safely.

## General

- Small, focused classes and functions. A method that needs a comment to explain *what* it does should be split or renamed instead.
- Names say what things are in the hospital's words ([02-GLOSSARY.md](02-GLOSSARY.md)): `admission`, `indent`, `grn`, not `data`, `obj`, `item2`.
- No dead code, no commented-out code, no unused imports, no copy-pasted blocks (extract a shared method inside the module, or a component in `shared/ui`).
- No magic numbers: limits and rates come from `SettingsService` or a named constant.
- Fail loudly: validate input at the edge (`web`) and rules in `domain`; never swallow an exception.
- Leave the code cleaner than you found it, but **only inside the files your task touches**.

## Comments

| Write a comment when | Never write a comment that |
|---|---|
| The **why** is not obvious: a client rule, a law (GST, NABH), a workaround for a library bug, a performance choice | Repeats the code (`// save the bill`) |
| A rule comes from a decision: `// D-014: free return does not restart the 48 hours` | Is commented-out code |
| A public `api` interface method needs its contract explained (Javadoc: inputs, what happens, exceptions) | Is a `TODO` without a tracker id (`TODO(T-42): …` is allowed) |
| | Narrates history ("changed by…", "new version") — git does that |
| | Is a section banner (`// ===== GETTERS =====`) |

## Java / Spring

- Java 21 features where they help: `record` for DTOs, commands and events; `switch` expressions; `sealed` types for fixed variants; `var` only when the type is obvious.
- Constructor injection only (no `@Autowired` on fields). Classes `final` where possible.
- Controllers are thin: map request → call one application service → map response. No business logic, no repositories in controllers.
- `@Transactional` sits on **application service** methods, never on controllers or repositories. Read-only queries use `@Transactional(readOnly = true)`.
- Money: `BigDecimal` with scale 2, `RoundingMode.HALF_UP`. Never `double` or `float` for money or quantities.
- Time: store `Instant` / `LocalDateTime` in IST as decided (`DECISIONS.md` D-006); use the injected `Clock`, never `LocalDateTime.now()` directly (tests need to control time). Business date from `BusinessDateService`.
- Enums for fixed sets (statuses, types), stored as strings (`@Enumerated(EnumType.STRING)`).
- Null: return `Optional` from finders; never return `null` collections.
- Exceptions: throw the project's typed exceptions (`NotFoundException`, `BusinessRuleException`, `PermissionDeniedException`, `ConflictException`); the global handler turns them into the error format in [08-API-AND-PERFORMANCE.md](08-API-AND-PERFORMANCE.md).
- Lombok: not used (records and IDE generation are enough). Decision D-008.
- Formatting: Google Java Format through Spotless; the build fails if not formatted.

## TypeScript / React

- `strict: true`; no `any` (use `unknown` and narrow). No `// @ts-ignore`.
- Function components and hooks only. One component per file; file name = component name.
- Server data only through TanStack Query hooks in `features/<module>/api.ts`. No `fetch` inside components.
- Forms with React Hook Form + Zod schemas; the same rules as the backend's validation (the backend is still the authority).
- Use only `shared/ui` components and design tokens; no inline colours, no new CSS frameworks ([11-UI-DESIGN-RULES.md](11-UI-DESIGN-RULES.md)).
- Money shown with `formatRupees()`, dates with `formatDate()` / `formatDateTime()` from `shared/lib`; never format by hand.
- Permission checks in the UI only hide or disable controls; the backend enforces them.
- No `console.log` left in code. Use the `logger` in `shared/lib/logger.ts` (silent in production except errors).

## Naming

| Thing | Style | Example |
|---|---|---|
| Java packages | lower case | `com.nallam.hms.pharmacy.application` |
| Java classes | PascalCase, noun | `PharmacySaleService`, `GrnController` |
| Java methods | camelCase, verb | `completeSale`, `postGrn` |
| DTOs | `…Request`, `…Response`, `…View` | `CompleteSaleRequest` |
| Events | past tense | `BillPaid` |
| Tables / columns | snake_case, plural tables | `bill_items.net_amount` |
| REST paths | kebab-case, plural nouns | `/api/v1/stock-transfers` |
| React components | PascalCase | `PatientSearch.tsx` |
| Hooks | `use…` | `useOpenIndents` |
| Permissions | `module.action` | `pharmacy.return.approve` |

## Definition of "good" for a pull request

- Does one thing, described in one sentence.
- Has tests for the new behaviour and for every business rule touched.
- Passes `./mvnw verify` and `npm run check`.
- No new warnings, no unused code, no leftover debug output.
- Docs and memory updated where the behaviour changed.

## Patterns to copy (short examples)

**Controller (thin)**
```java
@RestController
@RequestMapping("/api/v1/pharmacy/sales")
final class PharmacySaleController {
  private final PharmacySaleService sales;

  PharmacySaleController(PharmacySaleService sales) { this.sales = sales; }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  SaleView complete(@Valid @RequestBody CompleteSaleRequest request,
                    @RequestHeader("Idempotency-Key") String idempotencyKey) {
    return sales.complete(request.toCommand(), idempotencyKey);
  }
}
```

**Domain rule (pure, no Spring, no clock)**
```java
public final class BedDayCalculator {
  // CLIENT rule (K19 §3): leftover up to and including halfDayMaxHours is half a day.
  public static BigDecimal days(Duration stay, int halfDayMaxHours) { ... }
}
```

**Status change (one place)**
```java
public void transitionTo(AdmissionStatus next) {
  if (!status.allowedNext().contains(next)) {
    throw new InvalidStateException("ADMISSION", status, next);
  }
  this.status = next;
}
```

**Logging in a service**
```java
private static final Logger log = LoggerFactory.getLogger(PharmacySaleService.class);
log.info("Sale completed billNo={} lines={} total={}", bill.number(), lines.size(), bill.total());
```
(ids and amounts only, never names or phone numbers — [09](09-LOGGING-AND-DEBUGGING.md)).

**React data hook**
```ts
export function usePharmacyBill(id: string) {
  return useQuery({ queryKey: ['pharmacy', 'bill', id], queryFn: () => api.getPharmacyBill(id) });
}
```

## Error codes

Every `BusinessRuleException` carries a stable `code` (UPPER_SNAKE) and a plain-English message for the counter user. Codes are listed in one enum per module (`PharmacyError`, `LabError`…) and in `docs/modules/<module>.md`. Examples: `DISCOUNT_ABOVE_LIMIT`, `BATCH_EXPIRED`, `INSUFFICIENT_STOCK`, `COUNTER_CLOSED`, `NO_OPEN_SHIFT`, `PAYMENT_GATE_NOT_CLEARED`, `RESULTS_BEFORE_RECEIPT`, `SELF_APPROVAL_NOT_ALLOWED`, `INVALID_STATE`. Messages use the same wording as the prototype (e.g. "Start your shift before billing (opening cash in the drawer).").

## Things agents get wrong (do not)

- Putting a rule in the controller or the React component instead of `domain`.
- Calling another department module's service or repository (use a common box or an event).
- Updating a stock balance or a bill total with a plain `UPDATE`.
- Using `LocalDate.now()` instead of `BusinessDateService` / `Clock`.
- Catching `Exception` and logging it without rethrowing.
- Returning entities from controllers.
- Adding a column without a Flyway migration, or editing an old migration.
- Hard-coding 10%, 48, 8, ₹3,000 or any other number from K15.
- Writing "helpful" comments that repeat the code.
