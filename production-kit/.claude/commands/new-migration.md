---
description: Add a Flyway migration the right way
argument-hint: <module> <what, e.g. "pharmacy create returns">
---
Create a Flyway migration for: **$ARGUMENTS**

Rules (`docs/ai/10-DATABASE.md`):
- File: `backend/src/main/resources/db/migration/V{yyyyMMddHHmm}__{module}_{what}.sql` (use the current time).
- Never edit an existing migration on `main`.
- snake_case, plural tables, `id BIGINT AUTO_INCREMENT`, named FKs with indexes, audit columns, `version` on editable tables, `DECIMAL(12,2)` money, `DECIMAL(12,3)` qty, enum strings with `CHECK`, `utf8mb4`.
- Index every FK and every column used in WHERE/ORDER BY.
- Match `docs/design/ER_DIAGRAM.md`; update it in the same change if columns differ.
- Run `cd backend && ./mvnw verify` to prove it applies on a clean MySQL.
