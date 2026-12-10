# 15 — Change playbook

How to change or upgrade the system safely, from a small fix to a big new requirement months later.

## 1. Find out what kind of change it is

| Kind | Example | Path |
|---|---|---|
| Bug fix | Wrong total on a print | Section 2 |
| Setting change | Discount limit 10% → 12% | No code: Owner changes it in Settings. If the setting does not exist yet, add it (section 3). |
| Rule change inside one module | Free return 48 h → 72 h, half-day rule changes | Section 3 |
| New feature in one module | Lab gets a new report type | Section 3 |
| Change to a common box | New payment mode, new approval type, new order kind | Section 4 |
| Cross-module feature | Packages start covering pharmacy items | Section 5 |
| Upgrade of a library or framework | Spring Boot minor/major | Section 6 |

## 2. Bug fix

1. Get the trace id and reproduce ([09-LOGGING-AND-DEBUGGING.md](09-LOGGING-AND-DEBUGGING.md)).
2. Write a failing test that shows the bug.
3. Fix in the smallest place; the test turns green.
4. Note it in `CHANGELOG.md`; if it could happen again, add a line to "Lessons learned" in `PROJECT_MEMORY.md`.

## 3. Rule change or feature inside one module

1. Update the module spec in `docs/modules/<module>.md` first, and get the human's yes. If it changes a client rule, record the decision in `DECISIONS.md` with the date and who approved.
2. Find the one rule class that owns the rule (e.g. `FreeReturnPolicy`). Change it and its table-driven tests.
3. If the value may change again, make it a business setting.
4. Database change → new Flyway migration; update the ER diagram.
5. UI change → follow the design rules; screenshot in the PR.
6. Run the full checks; update memory and changelog.

## 4. Change to a common box (orders, bills, payments, shifts, stock ledger, approvals)

These are used by many modules, so:
1. **Only add**: new enum value, new optional field, new method. Never rename, remove or change the meaning of existing ones.
2. Search every caller (`api` interfaces show who depends on what); add tests proving existing callers still behave the same.
3. Record the change in `DECISIONS.md` and announce it in `PROJECT_MEMORY.md` ("Contract changes").
4. If something truly must be replaced: add the new version, move callers one module at a time, remove the old one in a later release.

## 5. Cross-module feature

1. Write a short design note in `DECISIONS.md`: which modules, which common box or event connects them, what each module owns.
2. Connect modules through a common box or an event, never a direct call.
3. Build in steps that each keep `main` working: (a) contract/event, (b) publisher, (c) listener, (d) UI.
4. One PR per step where possible.

## 6. Upgrades

- Patch versions: Dependabot PRs, merged when CI is green.
- Minor versions: one PR per framework, read the release notes, run everything including end-to-end.
- Major versions (Spring Boot 3 → 4, React major, MySQL major): planned task with its own branch, staging test by the client, rollback plan, decision recorded.

## 7. Worked examples

**Client: "Make the free return 72 hours."**
Setting `op.freeReturnHours` exists → Owner changes it in Settings → audit row. No code. Add a decision line (client asked, date). Update K05/K15 default only if the client wants the new value as the default for fresh installs.

**Client: "Add Paytm as a payment mode."**
Common box change (payments): add enum value `WALLET_PAYTM`? No — modes are a setting list (`pharmacy.paymentModes`); add a mode row `PAYTM` with label; closings and shift summaries group by mode generically, so check that reports read modes from settings, not a fixed list. Tests: a payment with the new mode appears in the shift summary and closing.

**Client: "Doctors should be able to order medicines for IP directly."**
Cross-module: IP (doctor UI) + pharmacy (issue). Do not call pharmacy from IP. IP creates an **order** with DRUG lines (common box) → the indent screen reads open DRUG orders for admissions → pharmacy issues as today. Decision note, then (a) order kind, (b) IP screen, (c) pharmacy worklist reads it, (d) tests.

**Client: "Add a new lab test (Vitamin D)."**
No code: Admin adds it in the Lab Test Master (parameters, ranges, kits, price, TAT). If a new container type is needed, it is a setting (`lab.containers`).

**Developer: "Upgrade Spring Boot 3.4 → 3.5."**
Own branch, read the release notes, `./mvnw verify`, e2e, staging for a day, decision line, release.

## Never during a change

- Never change a client rule because the code is "simpler" that way.
- Never edit an old migration, delete history rows or bypass the stock ledger.
- Never mix a refactor and a behaviour change in one PR.
- Never leave the memory files out of date.

## Impact checklist (copy into the PR for any change bigger than a bug fix)
- [ ] Which module(s)? Any common box contract touched?
- [ ] Client rule changed? Decision recorded with who approved?
- [ ] Settings added/changed? K15 updated?
- [ ] Database: migration added, backward compatible for one release, ER updated?
- [ ] API: OpenAPI updated, frontend client regenerated, old clients still work?
- [ ] Permissions: new code added to the catalogue (K03) and given to the right roles by a migration?
- [ ] Prints, exports, reports affected?
- [ ] Notifications and audit actions added?
- [ ] Knowledge files (K…) updated?
- [ ] Rollback plan: what happens if we redeploy the previous version?
