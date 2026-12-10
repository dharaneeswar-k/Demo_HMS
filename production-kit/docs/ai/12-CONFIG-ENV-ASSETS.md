# 12 — Configuration, environment variables and assets

## Three kinds of configuration

| Kind | Where it lives | Who changes it | Examples |
|---|---|---|---|
| **Secrets and server settings** | Environment variables (from a `.env` file on the server, never in git) | Developers at deploy time | DB password, WhatsApp token, backup key |
| **Application defaults per environment** | `application.yml` + `application-{dev,staging,prod}.yml` in the repo, reading env vars with `${VAR:default}` | Developers, through a PR | Pool size, session timeout default, file size limit |
| **Business settings** | `settings` table, edited on the Settings screen | Owner / Admin | Discount limit 10%, free-return 48 h, half-day 8 h, registration fee, hospital name, GST no, receipt footer |

Rule: **if the hospital may want to change it, it is a business setting, not code and not an env var.**

## Environments

| Profile | Where | Data |
|---|---|---|
| `dev` | Each laptop, Docker MySQL | Dev seed (fictional, from the prototype's JSON shapes) |
| `test` | CI and Testcontainers | Created by each test |
| `staging` | Small server, for the client's QA | Anonymised or fictional data only |
| `prod` | Hospital server / Indian VPS | Real data |

Production data is never copied to dev or staging.

## Environment variables

Every variable is listed in `.env.example` (committed, with dummy values and a comment). The real `.env` is in `.gitignore`. The app fails at start-up if a required variable is missing (`@ConfigurationProperties` + `@Validated`).

| Variable | Required | Example (`.env.example`) | Used for |
|---|---|---|---|
| `SPRING_PROFILES_ACTIVE` | yes | `dev` | Profile |
| `DB_URL` | yes | `jdbc:mysql://mysql:3306/nallam_hms` | Database |
| `DB_USERNAME` | yes | `hms_app` | Database user (not root) |
| `DB_PASSWORD` | yes | `change-me` | Database password |
| `MYSQL_ROOT_PASSWORD` | yes (compose) | `change-me-root` | MySQL container only |
| `APP_BASE_URL` | yes | `https://hms.example.in` | Links in messages, cookies |
| `APP_TIMEZONE` | yes | `Asia/Kolkata` | Clock and business date |
| `FILE_STORAGE_PATH` | yes | `/data/hms-files` | Uploaded files |
| `FILE_MAX_SIZE_MB` | no | `10` | Upload limit |
| `SESSION_IDLE_MINUTES` | no | `30` | Default idle timeout |
| `TRUSTED_PROXY_CIDR` | yes in prod | `172.18.0.0/16` | Whose `X-Forwarded-For` to trust |
| `WHATSAPP_PROVIDER` | no | `none` | `none` logs messages instead of sending |
| `WHATSAPP_API_URL` / `WHATSAPP_API_TOKEN` | if provider set | — | Lab report copies |
| `BACKUP_ENCRYPTION_KEY` | yes in prod | — | Backup files |
| `BACKUP_TARGET` | yes in prod | `s3://…` or a path | Off-server copy |
| `LOG_LEVEL_APP` | no | `INFO` | Root level for `com.nallam.hms` |
| `DB_MIGRATE_USERNAME` / `DB_MIGRATE_PASSWORD` | yes in prod | `hms_migrate` | Flyway (DDL rights), separate from the app user |
| `SUPERADMIN_USERNAME` / `SUPERADMIN_INITIAL_PASSWORD` | first start only | `owner` / — | Creates the first Super Admin if no user exists; forced change at first login |
| `WHATSAPP_PHONE_NUMBER_ID` / `WHATSAPP_WEBHOOK_VERIFY_TOKEN` / `WHATSAPP_APP_SECRET` | if Cloud API | — | Cloud API sender, webhook check, signature (`X-Hub-Signature-256`) |
| `SMS_PROVIDER` / `SMS_API_KEY` / `SMS_SENDER_ID` / `SMS_DLT_ENTITY_ID` | if SMS | `none` | DLT-registered SMS (India) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USERNAME` / `SMTP_PASSWORD` / `MAIL_FROM` | if email | — | Report emails |
| `BACKUP_RETENTION_DAYS` | no | `30` | Off-server copies kept |
| `ALERT_WEBHOOK_URL` | no | — | Where the monitor sends ERROR / down alerts |

Rules:
- Read env vars only through typed `@ConfigurationProperties` classes (one per area: `DbProperties`, `FileStorageProperties`, `WhatsAppProperties`…), never `System.getenv` scattered in code.
- The frontend gets **no secrets**. Its build-time values (`VITE_API_BASE`) are public by nature.
- A new variable means: add it to the properties class, `.env.example`, this table, and the deploy notes, in the same PR.

## Secrets handling

- Never in git, never in logs, never in error messages, never in the frontend.
- On the server: `.env` readable only by the deploy user (`chmod 600`).
- Rotate the DB and WhatsApp credentials if a developer leaves or a laptop is lost.
- GitHub Actions secrets for anything CI needs (none for normal builds).

## Assets

| Asset | Where | Rule |
|---|---|---|
| UI icons | `frontend/src/shared/ui/icons/` (one icon set, the same as the prototype) | No mixing icon sets |
| Fonts | Inter, self-hosted in `frontend/public/fonts/` | Works without internet at the hospital |
| Hospital logo, banner | Uploaded in Settings, stored with file storage | Not hard-coded; prints read it from settings |
| Print templates | `backend/src/main/resources/reports/` (Jasper/OpenPDF templates) | Versioned with the code |
| Static images | `frontend/public/` only when part of the app's design | Optimised (SVG or compressed PNG/WebP) |
| Uploaded files (GRN invoices, prescriptions, lab PDFs, signatures) | `FILE_STORAGE_PATH`, organised `yyyy/MM/<category>/<random-id>.<ext>`; metadata in `files` | Never in the database as blobs, never in git, never under the web root; served only through an authorised endpoint |
| Generated reports and exports | Created on request, streamed, not stored (unless the spec says to archive) | Audited |

File storage is accessed only through the `FileStorage` interface (local disk now; can move to S3/MinIO later by adding an implementation, without touching modules).

## Configuration files in the repo

```
backend/src/main/resources/
├── application.yml              common defaults, every value that differs per env is ${ENV_VAR:default}
├── application-dev.yml          console logs, Swagger on, dev seed, relaxed cookies (no Secure)
├── application-test.yml         Testcontainers, fixed clock helpers
├── application-staging.yml      JSON logs, Swagger off, Secure cookies
├── application-prod.yml         JSON logs, Swagger off, Secure cookies, Actuator locked down
├── db/migration/                Flyway (V…__module_what.sql)
├── db/dev-seed/                 dev-only fictional data
└── reports/                     print templates
frontend/
├── .env.development             VITE_API_BASE=/api (public values only)
└── .env.production              VITE_API_BASE=/api
.env.example                     every server variable, dummy values, comments (committed)
.env                             real values (never committed; chmod 600 on the server)
docker-compose.yml               mysql (dev), app + nginx + mysql (profile full)
deploy/                          nginx.conf, deploy.sh, backup.sh, restore.sh, systemd/cron files
```

## Business settings — how to add one
1. Add the key to `SettingKey` with type, default, min/max, permission to edit, description.
2. Flyway migration inserts the default row.
3. Read it with `settings.get(SettingKey.X)` (cached; evicted on change).
4. Show it on the Settings screen in its section; changing it writes `HOSPITAL_SETUP_CHANGED` (old → new).
5. List it in `docs/knowledge/K15-SETTINGS-AND-MASTERS.md` and the module spec.

## Assets checklist before go-live
- Hospital logo (SVG/PNG), letterhead details, GSTIN, drug licence no., clinical establishment reg. no. — entered in Settings, not files in the repo.
- Signature images of lab signatories — uploaded by the Owner in User Accounts, stored through `FileStorage`.
- Label printer (50 × 25 mm thermal) and A4/A5/80 mm printer settings tested with each print.
- Fonts and icons served locally (the hospital internet may drop).
