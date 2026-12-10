# 17 — AI session protocol

The exact steps every AI agent follows in every working session, from the first message to the last. A session that skips a step is not finished.

## 1. Start of session (before writing any code)

1. Read [00-READ-FIRST.md](00-READ-FIRST.md) and follow its reading order.
2. Read `docs/memory/PROJECT_MEMORY.md` (where things stand, open conflicts, lessons learned) and `docs/memory/DECISIONS.md`.
3. Find the task in the tracker. Check that every task in its "Needs first" is Completed ([03-ROADMAP.md](03-ROADMAP.md)). If not, stop and tell the human.
4. Check that the module spec in `docs/modules/` is **Approved**. If it is Draft or missing, the only allowed work is writing the spec ([16-MODULE-SPEC-TEMPLATE.md](16-MODULE-SPEC-TEMPLATE.md)).
5. Read the module's knowledge file (`docs/knowledge/K…`) and its source spec in `docs/knowledge/source/` if there is one.
6. Open the prototype screen(s) for the task (route and file from K02).
7. Check [K20](../knowledge/K20-OPEN-QUESTIONS-AND-GAPS.md) for open questions and conflicts that touch this task. **If an open question decides the behaviour, ask the human; do not guess.**
8. Pull the latest `main`, create the branch `feature/<task-id>-<short-name>` ([14-GIT-AND-RELEASE.md](14-GIT-AND-RELEASE.md)).
9. Write a short plan for the human: what will change (files, tables, endpoints, screens), which rules apply, which tests prove it. Wait for "go" when the task changes a common box, a client rule, or the database of another module.

## 2. While working

| Do | Why |
|---|---|
| Work in small steps; run the tests after each step | Small failures are easy to fix |
| Write the test for a rule before or with the rule | Every rule has a named test ([13](13-TESTING-AND-QUALITY.md)) |
| Use the words of [02-GLOSSARY.md](02-GLOSSARY.md) | Code reads like the hospital talks |
| Keep inside the module and the layers ([04](04-ARCHITECTURE.md)) | Walls keep the system changeable |
| Read every limit from settings ([12](12-CONFIG-ENV-ASSETS.md), K15) | Client can change it without code |
| Copy the prototype screen exactly ([11](11-UI-DESIGN-RULES.md)) | The client already approved it |
| Log at the right level, no personal data ([09](09-LOGGING-AND-DEBUGGING.md)) | Debuggable and private |
| Add a migration for every schema change ([10](10-DATABASE.md)) | Database history stays clean |
| Note anything surprising in the session notes (see §4) | The next session needs it |

**Stop and ask the human when:**
- The spec, the K file and the prototype disagree and no decision covers it.
- The task needs a change to a common box contract, a new dependency, a new setting the client has not agreed, or weaker security.
- A test fails for a reason not related to the task.
- The task is bigger than expected (more than one module, or more than about a day of work).

**Never:**
- Change a client rule because it is easier to code.
- Edit an old migration, the CI file, or a test just to make it pass.
- Commit secrets, real patient data, `.env` or build output.
- Push to `main`, merge, or deploy without the human's yes.
- Invent an answer to an open question.

## 3. Before saying "done"

Run and check, in this order:

1. `cd backend && ./mvnw verify` — green.
2. `cd frontend && npm run check` — green.
3. The phase's end-to-end flow (or the part of it this task touches) — passes when run by hand as the real role.
4. Screen compared with the prototype at 1366×768 — screenshots ready for the PR.
5. Definition of done in [13-TESTING-AND-QUALITY.md](13-TESTING-AND-QUALITY.md) — every box ticked, or the gap said plainly.
6. The impact checklist in [15-CHANGE-PLAYBOOK.md](15-CHANGE-PLAYBOOK.md) for anything bigger than a bug fix.
7. No leftover debug output, commented-out code or unexplained TODOs.

Report honestly: what was done, what was tested, what was **not** tested, what is still open. Never say "done" when a check failed or was skipped.

## 4. End of session (memory)

Update the memory files in the same branch, before the last commit:

| File | What to write |
|---|---|
| `docs/memory/PROJECT_MEMORY.md` | Current state of the task (done / in progress / blocked), what the next session should do first, lessons learned |
| `docs/memory/DECISIONS.md` | Any decision the human made in this session (date, who, what, why) |
| `docs/memory/CHANGELOG.md` | One line under "Unreleased" per user-visible change |
| `docs/knowledge/K20-OPEN-QUESTIONS-AND-GAPS.md` | Questions answered (move the answer to DECISIONS and mark it closed) or new questions found |
| `docs/modules/<module>.md` | Behaviour that changed from the spec (with the decision id) |
| `docs/design/ER_DIAGRAM.md` | Tables or columns added |

Then commit with the format in [14-GIT-AND-RELEASE.md](14-GIT-AND-RELEASE.md) and ask the human whether to push.

## 5. Session report template (the last message to the human)

```
Task: T-xx <name>  ·  Branch: feature/T-xx-...  ·  Status: done | in progress | blocked

What changed
- ...

How it was checked
- mvnw verify: green · npm run check: green · e2e: <flow> passed by hand
- Not tested: ...

Open / needs your decision
- ...

Memory updated: PROJECT_MEMORY, CHANGELOG (+ DECISIONS / K20 if any)
Next step: ...
```

## 6. Handing over to another agent or developer

Everything the next person needs must be in the repo, not in a chat: the branch, the memory files, the tracker status, and any open question in K20. A new session must be able to continue by reading `00-READ-FIRST.md` and `PROJECT_MEMORY.md` alone.
