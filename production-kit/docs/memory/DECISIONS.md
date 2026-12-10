# Decisions

Every decision that shapes the system, with why. Agents read this before proposing anything; a decision here is not re-opened without the human. To change one, add a new entry that supersedes it (do not edit the old one).

Format: `D-NNN — title` · date · status (Accepted / Superseded by D-xxx / Open) · decided by.

---

### D-001 — Modular monolith
2026-12-01 · Accepted · Dharaneeswar, Sujith
One Spring Boot app, one MySQL database, module packages with walls checked by Spring Modulith. **Why:** two developers, one hospital, ~15 computers; money, stock and payments must change in one transaction. Microservices would add servers, network failures and distributed transactions for no benefit at this size.

### D-002 — Tech stack
2026-12-01 · Accepted
Java 21, Spring Boot 3, MySQL 8.4, Flyway, Spring Security with server sessions, React + TypeScript + Vite, TanStack Query, Docker Compose, GitHub Actions. Details in `docs/ai/05-TECH-STACK-AND-TOOLS.md`. **Why:** stable, common, enough for the load, easy to hire for.

### D-003 — GitHub and GitHub Actions; no Jenkins
2026-12-01 · Accepted
**Why:** the team already uses GitHub; Actions is free at this size and needs no server.

### D-004 — Hosting
2026-12-01 · Open
Options: server inside the hospital (works without internet; recommended) or an Indian VPS (DigitalOcean Bangalore 2 vCPU / 4–8 GB, about ₹3,450 + GST a month including backups and staging). Data must stay in India either way. **Waiting for the client.**

### D-005 — MySQL on the same server as the app
2026-12-01 · Accepted
Port 3306 never exposed; nightly encrypted backup copied off the server; monthly restore test. **Why:** small load; faster and simpler. Revisit only for multiple branches or many more users.

### D-006 — Time zone
2026-12-01 · Accepted
All times stored and shown in IST (`Asia/Kolkata`), `DATETIME(3)`; the app uses an injected `Clock`. The hospital's working day is the **business date**, which can differ from the calendar date. **Why:** one hospital in one time zone; matches every print and report.

### D-007 — Server sessions, not JWT
2026-12-01 · Accepted
Spring Session JDBC, `HttpOnly` `Secure` `SameSite=Strict` cookie, CSRF on. **Why:** browser app on a hospital network; sessions can be ended instantly (sign-out, one session per user, lock); no tokens in browser storage.

### D-008 — No Lombok
2026-12-01 · Accepted
Records for DTOs and events; IDE-generated code for entities. **Why:** fewer hidden behaviours for agents and reviewers.

### D-009 — One bills table and one approvals table
2026-12-01 · Accepted
The prototype's four bill collections become `bills` (+ `bill_type`) and its several request collections become `approval_requests` (+ `type`). **Why:** one payment, refund, closing and report path for every kind of bill; one approvals inbox.

### D-010 — Lab kits are items
2026-12-01 · Accepted
Lab kits live in `items` (`item_type = LAB_KIT`) and move through the same stock ledger. **Why:** one store, one ledger, one count process.

### D-011 — UI copies the prototype
2026-12-01 · Accepted
Production screens follow the approved prototype screens and design tokens exactly (`docs/ai/11-UI-DESIGN-RULES.md`). **Why:** the client approved them; decorative, "AI-looking" design was rejected.

### D-012 — Prescriptions and test orders are orders
2026-12-01 · Accepted
OP and IP write `orders` + `order_items`; Pharmacy, Lab and Services read them. **Why:** keeps department modules from calling each other.

### D-013 — Client business rules
2026-11 (requirement review) · Accepted · Client
10% discount limit with Owner approval above; one-time registration fee (configurable, ships unset); MRP includes GST, back-calculated; FEFO; credit only for registered patients with Owner approval; Admin or Owner approve corrections, refunds and cancellations; daily stock count alerts the Owner; staff sign in only from allowed networks and registered workstations; 10-account licence. Full list in `docs/ai/01-PROJECT-CONTEXT.md`.

### D-014 — OP free return
2026-11 · Accepted · Client
Same department within 48 hours of the last **paid** consultation = free; a free return does not restart the 48 hours; then revisit fee (doctor seen before) or new-visit fee; emergency fee for emergencies.

### D-015 — IP bed charges in 24-hour blocks
2026-11 · Accepted · Client
From admission time; leftover up to 8 h = half day, over 8 h = full day; transfers split each block by hours per bed category.

### D-016 — Development split
2026-12-01 · Accepted
Phases 1–4 together. Dharaneeswar: Store → Pharmacy → Lab → MRD. Sujith: Billing → OP → Services → IP → Packages. Reports together.

---

## Open questions (answer, then turn into a decision)

| # | Question | Needed by |
|---|---|---|
| Q-1 | Final role list: the BRD's 7 roles or the prototype's 11? | End of Phase 1 |
| Q-2 | Counter Closing (pharmacy) and My Shift (all counters): keep both or merge? | Phase 4 |
| Q-3 | Hosting: hospital server or Indian VPS (D-004)? | Before the first staging deploy |
| Q-4 | PDF engine: JasperReports or OpenPDF? | Phase 1 |
| Q-5 | React 18 or 19? | Phase 1 (project setup) |
| Q-6 | Release version format: semantic (1.4.0) or date (2026.12.1)? | First release |
| Q-7 | Do the prototype's Sales / Stock Insights screens count as reports (Phase 10) or module screens? | Phase 6 |
| Q-8 | Must bill numbers have no gaps (affects numbering inside transactions)? | Phase 4 |
| Q-9 | WhatsApp provider for lab report copies? | Phase 7 |

The full list of open questions found in the demo (Q-1 … Q-30), the demo shortcuts (S-…) and the conflicts between the two branches (C-1 … C-8) is in [K20-OPEN-QUESTIONS-AND-GAPS.md](../knowledge/K20-OPEN-QUESTIONS-AND-GAPS.md). When one is answered, write the decision here and mark it closed in K20.
