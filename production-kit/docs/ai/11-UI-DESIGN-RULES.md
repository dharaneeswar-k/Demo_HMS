# 11 — UI design rules

The client approved the prototype's screens. The production UI **copies the prototype's look and workflow exactly**, rebuilt in React with the same design tokens. Do not redesign, "modernise" or decorate.

## How to build any screen

1. Open the prototype (`reference/prototype/index.html`, served with any static server) and sign in with the matching role.
2. Find the screen: the route list is in `reference/prototype/assets/js/router.js`, the screen code in `reference/prototype/assets/js/modules/`.
3. Rebuild it with the same: page title and subtitle, sections and their order, fields and their order, labels and wording, buttons and which one is primary, table columns, filters, status badges, empty states, dialogs, prints.
4. Use only components from `frontend/src/shared/ui` and tokens from `frontend/src/styles/tokens.css`.
5. Put a screenshot of the prototype and of your screen side by side in the pull request.
6. If the module spec (`docs/modules/`) changes a screen, the spec wins; note the difference in the PR.

## Design tokens (copied from `reference/prototype/assets/css/theme.css`)

| Token | Light | Use |
|---|---|---|
| `--h-navy` | `#0F2C44` | Titles, sidebar, modal top line |
| `--h-brand` | `#0A7C86` | The single accent: primary button, active tab, links (Owner may change it in Settings → Theme) |
| `--h-ink` / `--h-ink-2` / `--h-ink-3` | `#1B2733` / `#4A5866` / `#7B8896` | Text / secondary / hints |
| `--h-line` / `--h-line-2` | `#D8DEE5` / `#E7EBEF` | Borders / row dividers |
| `--h-head` | `#EEF2F6` | Table headers, card header bars, neutral chips |
| `--h-bg` | `#F3F5F8` | Page background |
| `--h-surface` / `--h-soft` | `#FFFFFF` / `#FAFBFC` | Cards / soft panels |
| `--h-hover` / `--h-sel` | `#F6F9FC` / `#E3F1F7` | Row hover / selected |
| `--h-red`, `--h-amber`, `--h-green`, `--h-blue`, `--h-purple` (+ `-50` tints) | `#C4281C`, `#A45A00`, `#1E7B45`, `#1D5FB4`, `#5B3BB0` | **Status only** |

Dark mode uses the same token names with dark values (block at the end of the prototype's `theme.css`); copy it as `[data-theme="dark"]`. Font: Inter 13 px. Corners: 4 px controls and cards, 6 px modals. Top bar 52 px. Shadows: none, except modals.

## Principles (from the prototype's design system)

1. **Flat and quiet.** White surfaces, 1 px lines, grey header bars. No gradients, glows, hover lifts, coloured icon blobs or "AI-looking" decoration.
2. **Colour only for meaning.** Teal is the only accent. Red / amber / green / blue only for status. Never tint whole rows.
3. **Dense but readable.** 13 px text, 32 px controls, compact table rows, tabular numbers for money and quantities.
4. **Same parts everywhere.** One Button, one Table, one Card, one Badge, one Modal; no module-specific copies.
5. **Plain words.** Status badges say "Waiting for check", "Stock added", "Expiring soon", "Unpaid", not codes.
6. **Essential fields first.** Optional fields (doctor, UHID, invoice qty, discount, GST…) open with one click.
7. **One primary button per area.**

## Component map (prototype class → React component)

| Prototype | Component |
|---|---|
| `.page-head` / `.h-head` | `<PageHeader title subtitle actions>` |
| `.card` › `.card-head` › `.card-body` | `<Card title actions>` |
| `.table` / `.h-table` | `<DataTable>` (TanStack Table; S.No column for queues) |
| `.toolbar`, `.input-sm`, `.chip` | `<Toolbar>`, `<SearchInput>`, `<FilterChip>` |
| `.tabs` › `.tab` › `.tab-count` | `<Tabs>` with counts |
| `.kpi` / `.stat` | `<Stat>` |
| `.badge-success / -warning / -danger / -info / -neutral` | `<Badge tone>` |
| `.alert-*` / `toast()` | `<Alert>` / `toast()` |
| `.field`, `.input`, `.form-grid` | `<Field>`, `<Input>`, `<FormGrid>` |
| `modal()` | `<Modal>` (navy top line, grey footer bar) |
| `.btn-primary / -secondary / -ghost / -danger` | `<Button variant>` |
| Sidebar groups (Billing / Stock / Business / System, "More") | `<Sidebar>` driven by role permissions |
| Home tiles + "Needs your attention" | `<HomeTiles>`, `<AttentionList>` |
| Charts (`PALETTE` in `components.js`) | `<Chart>` with the same palette |

## Prints

Bills, receipts, OP sheet, wristband, lab report, labels, discharge summary: copy the prototype's print layouts (`reference/prototype/assets/css/responsive.css` print rules, `clinical.css`). Paper output is always white, even in dark mode. Printed money and dates use the same formatters as the screen.

## Accessibility and usability

- Every input has a label; every icon-only button has `aria-label`.
- Full keyboard use at counters: Tab order follows the form, Enter submits, Esc closes dialogs, the barcode scanner (types + Enter) works in billing search.
- Focus is visible. Text contrast meets WCAG AA in both themes.
- Screens work at 1366×768 (typical counter PC) without horizontal scrolling of the page.

## Not allowed

- New colours, gradients, shadows, rounded pills, emoji or illustration styles.
- UI libraries that bring their own look (Material UI, Ant Design, Chakra, Bootstrap themes). Headless helpers (Radix primitives) are fine if styled with our tokens; record it in `DECISIONS.md`.
- Changing wording the client approved without the spec saying so.

## Screen patterns used across the prototype (copy them)

| Pattern | Where | Shape |
|---|---|---|
| **Desk with tabs** | Billing Desk, Store → Pharmacy, Store → Lab, Lab Worklist, Report Desk | Page header → summary stats row → tabs with counts → one table per tab → one action button per row → row click opens the record |
| **Wizard (3 steps)** | Receive Stock, Admit Patient | Step bar at the top; Back / Next; last step "Check & post" shows totals, warnings, exceptions |
| **Billing screen** | Pharmacy Sale, Hospital Bill, Walk-in, New OP Visit | Left: customer + lines table with search/scan box on top; right: totals card + payment card (modes, split, tendered, change) + one primary "Complete" button |
| **Record page** | Patient profile, OP visit, Folio, SID page, GRN, Bill | Header with key facts and status badge; action bar; tabs (Details, History/Changes, Documents); side panel with links to related records |
| **Queue** | Doctor Queue, Vitals Queue, Lab token queue | S.No, Type, Token/Bed, patient, waiting time (red when over), priority badge; Call / Skip / Record buttons |
| **Approval inbox** | Approvals, Discount Approvals, Stock Corrections | Two lists: "Awaiting your decision" and "My requests waiting"; each row: what, who, amount, reason, age; Approve (primary) / Reject (needs reason) |
| **Register / list** | OP Register, Bill Register, Stock History, Audit | Filter chips + date range + search; table; CSV export; totals row |
| **Display (TV)** | OP token display, Lab token display | Full screen, large numbers, live clock, "F" for full screen, no menus |
| **Home** | every role | Tiles (role tasks) → 4 key numbers → "Needs your attention" |

## Feedback rules
- Saving shows a toast "Saved" / the document number ("Bill PB-2026-01234 saved") and, for money, opens the print.
- Validation errors appear next to the field **and** as a summary at the top for long forms; business-rule errors (422) appear as a red alert with the server's message.
- Dangerous actions (cancel, reject, write-off, reverse) open a confirm dialog with a **required reason** field.
- Loading: skeleton rows in tables, disabled buttons with a spinner during save (prevents double submit; the server's idempotency key is the real guard).
- Empty states say what to do next ("No requests waiting. New requests from the pharmacy appear here.").

## Formatting
Money `₹1,23,456.00` (Indian grouping, `Intl.NumberFormat('en-IN')`), right-aligned, tabular numbers. Dates `06 Dec 2026`, date-time `06 Dec 2026, 10:15`. Quantities without decimals unless the unit needs them. Phone `+91 98431 20011`. Patient line `Name · NH-UH-026101 · F/54 · +91 …`.

## Checking a screen against the prototype (before "done")
1. Run the prototype (`python tools/serve.py 8080` inside `reference/prototype`) and the new app side by side, same role, same data shape.
2. Same title, sections, fields (order and labels), columns, buttons, badge words, empty state, dialogs, print.
3. Screenshot both at 1366×768; attach to the PR.
4. Keyboard-only run of the main action; scanner input in search fields.
5. Dark mode quick look.
