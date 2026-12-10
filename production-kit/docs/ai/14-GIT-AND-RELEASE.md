# 14 — Git workflow and releases

## Repository

GitHub, one repository (`nallam-hms`) with `backend/`, `frontend/`, `docs/`, `reference/prototype/`. GitHub Actions for CI. No Jenkins, no GitLab.

## Branches

| Branch | Rule |
|---|---|
| `main` | Always working and deployable. Protected: no direct pushes, PR + green CI + one review required. |
| `feature/<task-id>-<short-name>` | One per tracker task, from the latest `main`. e.g. `feature/T07-login` |
| `fix/<task-id>-<short-name>` | Bug fixes |
| `hotfix/<short-name>` | Urgent production fix, from the release tag, merged back to `main` |

Small branches, merged within a few days. Pull `main` into your branch daily to avoid big conflicts.

## Commits

- Present tense, one subject line under 72 characters: `pharmacy: complete sale in one transaction`.
- Prefix with the module: `platform:`, `patient:`, `common:`, `store:`, `pharmacy:`, `op:`, `lab:`, `ip:`, `docs:`, `ci:`.
- Body explains why, when not obvious. Reference the task id.
- AI agents add their co-author line as their tool instructs.
- Never commit secrets, `.env`, build output, uploaded files or `node_modules`.

## Pull requests

PR description contains:
1. What and why (one paragraph), tracker task id.
2. Screenshots: prototype vs new screen, for UI changes.
3. Migrations added, API changes, new settings or env vars.
4. How it was tested; anything not tested.

Review checklist: rules in `docs/ai/` followed, definition of done ([13-TESTING-AND-QUALITY.md](13-TESTING-AND-QUALITY.md)) met, memory updated.

The other developer reviews. An AI may review too, but a human approves the merge.

## Releases and deployment

1. Merge to `main` → CI builds Docker image `nallam-hms:<version>` (semantic version, e.g. `1.4.0`; date-based tag also fine, decide in Phase 1).
2. Deploy to **staging** → client checks (tracker: Ready for QA → In QA → Completed).
3. Tag the release in git (`v1.4.0`) and add release notes from `CHANGELOG.md`.
4. Production: on the server, `./deploy.sh 1.4.0` → backup → pull image → Flyway migrations → restart → health check. Deploy outside OPD hours.
5. Rollback: `./deploy.sh 1.3.0` (migrations are written to stay compatible for one release so rollback is safe).
6. Tracker: Deployed.

## Commit message format (checked by the commit-msg hook)
`<type>(<module>): <summary>` — types: feat, fix, refactor, test, docs, chore, ci, perf, sec. Example: `feat(pharmacy): complete sale in one transaction (T-61)`. The plain `module: summary` form above is accepted too; be consistent within a PR.

## Repository files that enforce the workflow (created in Phase 1)
| File | Purpose |
|---|---|
| `.github/pull_request_template.md` | The PR description headings above + the definition-of-done checklist |
| `.github/CODEOWNERS` | Store/Pharmacy/Lab/MRD → Dharaneeswar; Billing/OP/Services/IP/Packages → Sujith; `common/`, `platform/`, `docs/ai/` → both |
| `.github/workflows/ci.yml` | The pipeline in [13](13-TESTING-AND-QUALITY.md) |
| `.github/dependabot.yml` | Weekly Maven, npm, Docker, Actions updates |
| Branch protection on `main` | PR required, 1 approval, CI green, linear history, no force push |

## Environments and promotion
`feature/*` → PR → `main` (auto deploy to **staging** after CI) → client QA on staging → tag `vX.Y.Z` → manual deploy to **production** with `deploy.sh`. Production is never deployed from a branch other than a tag.

## Deploy script steps (`deploy/deploy.sh <version>`)
1. Check the image tag exists and the server has disk space.
2. Run `backup.sh` (DB dump + files manifest) and verify the dump is readable.
3. Put the app in maintenance mode (Nginx returns a friendly page for writes).
4. Pull the image; run Flyway migrate with the migrate user.
5. Start the new app; wait for `/actuator/health` = UP (max 120 s).
6. Smoke test: login page loads, `/api/v1/auth/me` 401, version endpoint shows the new version.
7. Leave maintenance mode; log the deploy (version, who, time) in `docs/memory/PROJECT_MEMORY.md` environment notes.
8. On failure at any step: stop, restore the previous image, leave the DB backup ready, alert.

## Release notes
Built from `CHANGELOG.md` "Unreleased" into a version section; written for hospital staff (what changed on their screens), not for developers.
