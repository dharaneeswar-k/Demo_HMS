# K20 — Open questions, prototype gaps and conflicts

Build each open item **configurable with the default shown**, so the answer becomes a settings change, not a code change. When the client answers, move the item to `docs/memory/DECISIONS.md` and update the K file.

## 1. Client questions (from all prototype documents)

| # | Question | Default until answered | Where |
|---|---|---|---|
| Q-1 | 11 roles (prototype) or the BRD's 7? | 11 | K01 |
| Q-2 | One cash process: shifts or day counter closing? | Shifts as the common box, closings as views | K13 |
| Q-3 | Hosting: on-premise server or cloud (DigitalOcean Bangalore)? | On-premise preferred | D-004 |
| Q-4 | PDF engine for reports/bills | OpenPDF (server-side) | 08 |
| Q-5 | React version | React 18 LTS | 05 |
| Q-6 | Release version format | `YYYY.MM.patch` | 14 |
| Q-7 | Are Insights (Sales/Stock) "reports" for owner only? | Visible to store/pharmacy | K16 |
| Q-8 | Gaps in bill numbers allowed? | No gaps | K17 |
| Q-9 | WhatsApp provider (Meta Cloud API direct or a BSP) | Meta Cloud API | K11 |
| Q-10 | Registration fee amount | unset (no fee) | K04 |
| Q-11 | Patient registered at pharmacy: fee collected later or never? | collected at first OP/IP | K04 |
| Q-12 | Emergency visit within 48 h: charged or free? | charged | K05 |
| Q-13 | After 48 h: revisit vs new fee, or one fee? | revisit vs new | K05 |
| Q-14 | Full name or initials on the OP token display | full name | K05 |
| Q-15 | Doctor availability by day only, or OP hours and leave too? | day + hours, leave later | K05 |
| Q-16 | Keep the nurse vitals step? | keep, optional | K05 |
| Q-17 | Real bed rates, nursing separate?, deposits, room-rent GST above ₹5,000/day | demo rates | K06 |
| Q-18 | Discount limit for OP/IP; refund approver | 10%, Super Admin | K07 |
| Q-19 | TPA / insurer / corporate lists, non-payable list | demo lists | K06 |
| Q-20 | LAMA / DAMA, death, MLC, credit discharge process; discharge summary format | record type + flag | K06, K12 |
| Q-21 | Interim bill frequency | on demand | K07 |
| Q-22 | Walk-in price list for outside prescriptions | OP tariff | K07 |
| Q-23 | Shift timings | 08–14, 14–20, 20–08 | K13 |
| Q-24 | Who writes the discharge summary: doctor or MRD? | doctor prepares, owner finalises | K12 |
| Q-25 | Schedule H / H1 register in pharmacy (legal) — phase 1 or 2? | phase 2 | K10 |
| Q-26 | Hospital GSTIN, drug licence no., clinical establishment reg. no. | blank | K15 |
| Q-27 | Workstations for Billing, Doctor, Nurse, Admin | none | K01 |
| Q-28 | Medical record retention period | 10 years, never hard-delete | K12 |
| Q-29 | Real test list, reference ranges, kits, TAT | demo seed | K11 |
| Q-30 | Lab report collection days | 15 | K11 |

## 2. Prototype shortcuts — do not copy

| # | Shortcut | Production |
|---|---|---|
| S-1 | Data in browser localStorage / IndexedDB | MySQL + file storage on the server |
| S-2 | Passwords checked in the browser, demo accounts | Server sessions, BCrypt, lockout (07) |
| S-3 | Permissions checked only in the UI | `@PreAuthorize` on every endpoint |
| S-4 | Notifications to fixed user ids | By role |
| S-5 | Duplicate user ids in seed (USR-0006/7/8) | Unique ids |
| S-6 | Dates shifted forward on load to look current | Real dates |
| S-7 | WhatsApp click-to-send links | Cloud API worker with outbox |
| S-8 | Document checks (OCR/AI) simulated | Manual verification; OCR later |
| S-9 | Network allow-list stored only | Enforced by the server/proxy |
| S-10 | Report PDFs from the browser print | Server PDF, stored with a hash |
| S-11 | Totals recomputed in the browser | Server computes; the browser only shows |
| S-12 | Ward Lab Order also reads MRD admissions | Only real IP admissions |
| S-13 | `discountLimits.managerPct` unused | Remove |

## 3. Conflicts between the two prototype branches (must be resolved in Phase 4/5)

| # | Conflict | Recommended fix |
|---|---|---|
| C-1 | **Two service price lists**: `hospital-services.json` (Hospital Bill, lab; e.g. ECG ₹250, injection ₹50, small dressing ₹100) and `service-tariff.json` (OP/IP; ECG ₹300, injection ₹100, small dressing ₹200) | **One service master** (`services` table) with category, rates per context if the client wants different OP vs IP prices (`rate_op`, `rate_ip`). Ask the client which prices are right |
| C-2 | **Two billing flows**: Hospital Bill (`/hbill`) and OP bill / Walk-in (`/billing/…`) | One `bills` table (D-009) with a `kind` (CONSULTATION, SERVICES, WALKIN, HOSPITAL, PACKAGE, IP_INTERIM, IP_FINAL); one Billing Desk; Reception and Billing collect by kind |
| C-3 | Two receipt ledgers (hbill payments inside the bill vs `hospital-receipts`) | One `payments` table for all hospital money; pharmacy keeps its own table or the same table with `counter = PHARMACY` (decide in Phase 4) |
| C-4 | Three cash processes (K13) | Q-2 |
| C-5 | Lab tests in two catalogues (lab services `SRV-00xx` vs tariff `SRV-0xx` with `labServiceId` link) | Lab tests are rows of the one service master with a `lab_test` detail table |
| C-6 | Discharge summary in IP (doctor) and MRD (MRD + review) | Q-24, one summary table |
| C-7 | MRD "admissions" (manual) vs IP admissions | MRD record created from the IP admission |
| C-8 | Doctors as text in MRD/pharmacy vs doctor master in OP | Always the doctor master id (free text only for outside doctors) |

## 4. Not built anywhere yet (phase 2+)
Purchase orders and supplier payments · Tally/GST export · e-invoice for B2B · Schedule H register · analyser interface · QC module · home collection · patient portal/ABHA · Tamil UI · audio token calls · central store blind count · appointment booking · OT scheduling · diet/kitchen · HR/payroll.
