# Nallam HMS — production kit

This folder holds everything an AI agent (or a new developer) needs to build the real Nallam HMS from the demo: the project knowledge, the rules, the build order, the database design and a memory the agents keep up to date.

**Quick start for vibe coding: read [START-HERE.md](START-HERE.md).** It has the one-command setup script, the daily loop and the slash commands.

## How to use it

1. Create the new, empty repository on GitHub (for example `nallam-hms`).
2. Copy **everything inside this folder** to the root of the new repository (including the hidden `.github` folder).
3. Copy the whole demo (this `Demo_HMS` repository, without `.git`) into the new repository as `reference/prototype/`. Agents use it as the UI and workflow reference. Nobody edits it.
4. Commit and push. From now on, every AI session starts by reading `AGENTS.md`.

Result:

```
nallam-hms/
├── AGENTS.md                      rules for every AI agent (start here)
├── START-HERE.md                  vibe-coding guide: setup, daily loop, slash commands
├── CLAUDE.md                      Claude Code loads this; it imports AGENTS.md
├── .claude/commands/              slash commands: /start-session, /build-task, /check-all, /end-session …
├── .github/copilot-instructions.md
├── docs/
│   ├── ai/                        the rulebook, read in order (00 → 17)
│   ├── knowledge/                 everything known about the hospital and the demo (K01–K20 + source/ specs)
│   ├── memory/                    kept up to date by the agents every session
│   ├── modules/                   one spec per module, written before coding it
│   └── design/                    ER diagram, roadmap PDF, design system
├── reference/prototype/           the demo (read-only)
├── backend/                       Spring Boot (created in Phase 1)
├── frontend/                      React + TypeScript (created in Phase 1)
└── docker-compose.yml             (created in Phase 1)
```

## What is in here

| Folder | Files |
|---|---|
| `docs/ai/` | 00 read-first · 01 project context · 02 glossary · 03 roadmap · 04 architecture · 05 tech stack and tools · 06 coding standards · 07 security and login · 08 API and performance · 09 logging and debugging · 10 database · 11 UI design rules · 12 config, env and assets · 13 testing and quality · 14 git and release · 15 change playbook · 16 module spec template · 17 AI session protocol |
| `docs/knowledge/` | README (index) · K01 hospital and people · K02 screens and routes · K03 permissions · K04 patient · K05 OP · K06 IP · K07 billing · K08 services and packages · K09 store · K10 pharmacy · K11 lab · K12 MRD · K13 shifts and cash · K14 approvals, alerts, audit · K15 settings and masters · K16 reports and dashboards · K17 numbers and IDs · K18 status catalogue · K19 calculations · K20 open questions and gaps |
| `docs/knowledge/source/` | Verbatim copies of the demo's specs: store, pharmacy, lab (3), OP/IP field guide, prototype README, tests, contributing |
| `docs/memory/` | PROJECT_MEMORY · DECISIONS · CHANGELOG |
| `docs/modules/` | README (how to write a module spec) |
| `docs/design/` | ER_DIAGRAM.md, DEVELOPMENT_ROADMAP.pdf, DESIGN_SYSTEM.md |
| root | `START-HERE.md`, `setup-new-repo.ps1` (creates the new repo), `.env.example`, `.gitignore`, `.gitattributes` (line endings, binaries) |
| `.claude/commands/` | start-session · build-task · new-module-spec · new-migration · compare-ui · check-all · fix-bug · change-request · end-session |
