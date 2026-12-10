# K06 — Inpatient (BRD Module 03)

Owner: **S**. Full source: `source/OP_IP_FIELD_GUIDE.md` §8–§14.

## 1. Two routes in

| Route | Starts from | Admission type | Linked OP visit |
|---|---|---|---|
| OP → IP | Doctor clicks **Advise admission** (visit → REFERRED_IP, front office notified); Reception opens Admit prefilled | FROM_OP | yes |
| Direct IP | Reception opens **Admit Patient** directly | DIRECT or EMERGENCY | no |

## 2. Admission wizard (`/ip/admit`, Reception)

1. **Patient, consultant, provisional diagnosis, attender** (name, relation, phone), MLC flag [CONFIRM process].
2. **Bed category and bed** (only AVAILABLE or RESERVED beds).
3. **Payer**:
   - Self → advance deposit;
   - Insurance → TPA, insurer, policy no, co-pay %, pre-auth;
   - Corporate → company, employee id, credit limit.
4. **Deposit** (suggested advance by bed category) + registration fee if DUE.
5. **Admit** → one transaction: `ip_admissions` (status ADMITTED), `ip_bed_stays` (open), `ip_charges` admission & registration charge ₹500 (**non-payable** by insurers), `hospital_receipts` (REG if due, DEPOSIT), `ip_preauth` (insurance, PREAUTH_PENDING), notify nurse and doctor, audit.
6. Prints: **admission form**, **wristband** (red border = allergy), **deposit receipt**.

IP number format: `IPA-<year>-<4 digits>` (demo). [PROD] from a sequence.

## 3. Beds and rates

| Category | Bed / day | Nursing / day | Suggested advance |
|---|---|---|---|
| General ward | ₹800 | ₹300 | ₹5,000 |
| Semi-private | ₹1,500 | ₹400 | ₹10,000 |
| Private room | ₹2,800 | ₹500 | ₹15,000 |
| ICU | ₹6,000 | ₹1,200 | ₹25,000 |

Demo rates — [CONFIRM] real rates, whether nursing is separate, room-rent GST above ₹5,000/day.

**Bed state**: AVAILABLE, OCCUPIED (**derived**: an open bed stay of an open admission), CLEANING, RESERVED, BLOCKED.
Moves: available ⇄ reserved; available ⇄ blocked (repair); admit/transfer in → occupied; discharge/transfer out → CLEANING; nurse marks ready → AVAILABLE.

**Bed Board** (`/ip`): wards as columns, beds as tiles coloured by state, patient name and days on occupied beds, filters by ward and category, counts per state.

## 4. Bed billing in 24-hour blocks [CLIENT]

1. Count from the **admission time** (not the calendar day).
2. Every **completed 24 h = 1 day**.
3. Leftover time, or a stay under 24 h: **≤ 8 h = half day, > 8 h = full day** (`ip.halfDayMaxHours` = 8).
4. **Bed transfer**: each block is shared between categories **by the hours in each**; a block is never charged twice.
5. Nursing follows the same days. Figures are **frozen** in the final bill.
6. Bed charges are **calculated, not stored** while the patient is admitted; copied into final bill lines.

| Stay | Days |
|---|---|
| 6 h | 0.5 |
| 10 h | 1 |
| 24 h | 1 |
| 24 h + 5 h | 1.5 |
| 24 h + 8 h | 1.5 |
| 24 h + 9 h | 2 |
| 58 h | 3 |

Transfer example: ICU 30 h then semi-private, bill at 58 h → ICU 1.25 days, semi 1.75 days. Formula in K19 §3.

## 5. During the stay (Patient Folio `/ip/admissions/:id`)

| Work | Who | Effect |
|---|---|---|
| Doctor round note | Doctor (`ip.round`) | Auto **DOCTOR visit charge** (doctor's IP visit fee) |
| Vitals, nursing notes | Nurse (`ip.nursing`) | Clinical record |
| Post a service (oxygen, monitor, procedure, OT, diet…) | Nurse / Billing (`ip.charge`) | `ip_charges` line at tariff rate |
| Order lab tests | Doctor / Nurse | Lab visit, bedside collection, charged to IP (K11) |
| Ward indent | Nurse raises → Pharmacy issues FEFO | `IP_ISSUE` movement from the **pharmacy shelf**; PHARMACY lines at MRP on the IP bill |
| Ward return | Pharmacy receives | `IP_RETURN` movement; credit line |
| Bed transfer | Reception / Nurse (`ip.transfer`) | Close current stay, old bed → CLEANING, open new stay, audit `IP_BED_TRANSFER` |
| Additional deposit | Billing (`ip.deposit`) | DEPOSIT receipt |
| Interim bill | Billing | K07 §6 |

Rules:
- **IP medicines go through ward indents posted to the IP bill, never the pharmacy counter** [DOC].
- **Charges are never deleted.** A wrong charge is **reversed** with a reason (kept in history) [DESIGN].
- **Low deposit**: when the patient's balance (charges − payer share − paid) is more than ₹3,000 (`ip.lowDepositMargin`) → red flag on the folio and in the Billing Desk **Deposits** tab.
- No new charges or lab orders after the final bill is made (re-open first).

Ward indent: lines (medicine, qty), priority Routine / STAT. Status RAISED → ISSUED / PARTIAL / CANCELLED (with reason). Pharmacy issues by FEFO batch; expired/quarantined never issued.

## 6. Bill groups

| Group | Source |
|---|---|
| Room & bed | calculated (24-hour blocks) |
| Nursing care | calculated |
| Doctor visits | rounds |
| Pharmacy | indents (+) and returns (−) |
| Investigations | lab and imaging |
| Procedures & OT | OT, surgeon, anaesthesia, procedures |
| Other services | admission, MRD, oxygen, diet, ambulance |

## 7. Insurance / TPA (`/ip/tpa`) [DOC: recorded workflow, no live insurer link]

Pre-auth states: PREAUTH_PENDING → APPROVED (amount) ⇄ ENHANCEMENT_PENDING → FINAL_APPROVED → CLAIM_SUBMITTED → CLAIM_SETTLED; REJECTED → treated as self-pay.

Payer split:
```
claimable    = net bill − non-payable items
co-pay       = claimable × co-pay %
insurer pays = min(approved amount, claimable − co-pay)
patient pays = net bill − insurer pays
```
Non-payable: medical consumables, admission/registration, MRD, attender diet. Corporate: company pays up to the credit limit.

TPAs (demo): Medi Assist, Vidal Health, Paramount, Health India. Insurers: Star Health, HDFC ERGO, New India, ICICI Lombard, Niva Bupa, Care. Corporates: Ashok Leyland Hosur, TVS Motor Hosur, Titan Hosur.

## 8. Discharge (`/ip/admissions/:id/discharge`)

```
Doctor initiates discharge (DISCHARGE_INITIATED)
  ├─ Pharmacy clearance (all indents issued or cancelled, returns taken)
  ├─ Nursing clearance (consumables, notes)
  └─ Doctor finalises the discharge summary (K12)
Billing makes the final bill (bed blocks frozen)  → BILL_FINALISED
  ├─ discount > 10% → Super Admin decides
  └─ insurance → record TPA final approval
Settle: collect the balance, or refund the excess deposit
Discharge → DISCHARGED, bed → CLEANING
```

Five checks before DISCHARGED: pharmacy clearance, nursing clearance, summary final, bill finalised, settled.
- Cancel discharge: DISCHARGE_INITIATED → ADMITTED.
- Re-open final bill (Admin/Super Admin): BILL_FINALISED → DISCHARGE_INITIATED; the old final bill → CANCELLED.
- The final bill closes any open interim bill (CLOSED).
- Lab charges not yet posted are added to the final bill (K11 LR-12).

Worked insured example (from the field guide): net ₹19,225, non-payable ₹1,150, claimable ₹18,075, co-pay 10% ₹1,807.50, insurer ₹16,267.50, patient ₹2,957.50, deposit ₹5,000 → **refund ₹2,042.50**.

[CONFIRM] LAMA / DAMA, death, MLC, credit discharge, discharge summary format (NABH).

## 9. Statuses

| Entity | Values |
|---|---|
| Admission | ADMITTED → DISCHARGE_INITIATED → BILL_FINALISED → DISCHARGED |
| Bed | AVAILABLE, OCCUPIED (derived), CLEANING, RESERVED, BLOCKED |
| Ward indent | RAISED → ISSUED / PARTIAL / CANCELLED |
| Pre-auth | see §7 |
| Interim bill | DUE → PARTIALLY_PAID → PAID; SUPERSEDED; CLOSED |
| Final bill | DISCOUNT_PENDING / AWAITING_TPA → PENDING_SETTLEMENT → SETTLED; CANCELLED if re-opened |

## 10. API (target)

| Method | Path | Permission |
|---|---|---|
| GET | `/api/v1/ip/beds` | `ip.view` |
| POST | `/api/v1/ip/beds/{id}/reserve` · `/release` · `/block` · `/unblock` · `/ready` | `bed.manage` |
| POST | `/api/v1/ip/admissions` | `ip.admit` |
| GET | `/api/v1/ip/admissions?status=` · `/{id}` · `/{id}/bill` (running, 24-h blocks) | `ip.view` |
| POST | `/api/v1/ip/admissions/{id}/transfer` | `ip.transfer` |
| POST | `/api/v1/ip/admissions/{id}/deposits` | `ip.deposit` |
| POST | `/api/v1/ip/admissions/{id}/charges` · `/charges/{cid}/reverse` | `ip.charge` |
| POST | `/api/v1/ip/admissions/{id}/rounds` | `ip.round` |
| POST | `/api/v1/ip/admissions/{id}/nursing-notes` · `/vitals` | `ip.nursing` |
| POST | `/api/v1/ip/indents` · `/{id}/issue` · `/{id}/cancel` · `/returns` | `ip.indent.raise` / `ip.indent.issue` |
| POST | `/api/v1/ip/admissions/{id}/discharge/initiate` · `/clear-pharmacy` · `/clear-nursing` | as named |
| POST | `/api/v1/ip/admissions/{id}/final-bill` · `/settle` · `/discharge` | `ip.bill.final` |
| PUT | `/api/v1/ip/admissions/{id}/preauth` | `ip.tpa` |
