# K05 — Outpatient (BRD Module 02)

Owner: **S**. Full source with diagrams: `source/OP_IP_FIELD_GUIDE.md` §2, §5, §6, §7.

## 1. The hospital's own walkthrough [CLIENT]

1. Patient comes to **reception**; details are entered.
2. The **consultation fee is paid at reception**. A doctor master shows which doctors are **available now**; reception picks one and sees the fee.
3. After payment an **OP sheet** is printed.
4. The patient waits; **name and token** appear on the display.
5. An **attendant** outside the doctor's room takes the OP sheet; the patient goes in.
6. The **doctor** examines, writes a **prescription**, sometimes orders a **test** (e.g. ECG).
7. Prescription → **pharmacy**.
8. Test → back to **billing** → pay → receipt → give receipt at the **lab** → report.
9. "Stay here" → **OP → IP**. Already told to get admitted → **Direct IP**.

## 2. New OP Visit (`/op/new`, Reception)

Steps on one screen:
1. **Patient**: search / scan card / quick-register.
2. **Doctor**: only doctors available today (others greyed out). Shows department, room, fee.
3. **Visit type** is worked out by the system (§3). Reception can tick **Emergency**.
4. **Summary**: registration fee line (if DUE), consultation line (₹0 for a free return), optional discount with reason.
5. **Payment**: Cash / UPI (reference) / Card (reference) / split.
6. **Save** → visit, OP bill (kind CONSULTATION), receipts (REG and OP, separate), **token**, OP sheet print.

Rules:
- Only **fee-paid** (or free) visits join the queue and get an OP sheet [CLIENT].
- Discount above 10% → bill `DISCOUNT_PENDING`, request to the Super Admin; the visit stays **out of the queue** until decided and paid [CLIENT][DOC].
- A free return (₹0) gets the OP sheet at once; no discount possible.
- The registration fee is collected first as its own receipt; a discount applies to the consultation only.
- Token per **doctor per day**: `<dept prefix>-<3 digits>`, e.g. `GM-012`. Taken with a row lock so two counters never get the same token.

## 3. Consultation fee and the 48-hour rule [CLIENT]

```
if emergency                                  → EMERGENCY, emergency fee (₹600 demo)
else if a PAID consultation in the SAME DEPARTMENT within the last 48 h (48 h included)
                                              → FOLLOW_UP (free return), fee ₹0
else if the patient has seen THIS DOCTOR before → REVISIT, doctor's revisit fee
else                                          → NEW, doctor's new-visit fee
```

- The 48 hours count from the **last paid** consultation in that department. A free return does **not** restart the window.
- 48 is a setting (`op.freeReturnHours`).

| Return after paid visit Mon 10:00 | Hours | Fee |
|---|---|---|
| Tue 18:00, same dept | 32 | Free |
| Wed 10:00, same dept | 48 | Free (48 included) |
| Wed 11:00, same dept | 49 | Revisit ₹250 |
| Tue, Orthopaedics | 24 | New ₹500 (different department) |

[CONFIRM] Emergency within 48 h: charged (current) or free. After 48 h: keep revisit vs new (current) or one fee.

## 4. Vitals Queue (`/op/vitals`, Nurse) — optional [DESIGN]

- Lists today's visits, all doctors, status WAITING **and fee paid** (or free). Unpaid ones are only counted as "Fee pending".
- Order: emergency first, then arrival time.
- Fields: BP (`120/80`), pulse, temperature °F, SpO₂, respiratory rate, weight, height, GRBS; **BMI** calculated.
- Checks: at least one vital; BP as systolic/diastolic; SpO₂ 50–100; temperature 90–110 °F.
- Save → `op_visits.vitals` with nurse and time; WAITING → VITALS_DONE; audit `OP_VITALS`. Editable until the consultation ends.
- The doctor may call a patient without vitals.
[CONFIRM] keep or remove the vitals step.

## 5. Doctor Queue (`/op/queue`, Doctor)

- Shows the doctor's own fee-paid visits for today. **Emergency first, then token order.**
- **Call next** → IN_CONSULTATION.
- **Skip** moves a token 3 places back (`op.skipPlaces`); after the allowed skips (`op.maxSkips` = 2) the next skip marks **NO_SHOW** (can be put back).
- Shows vitals if recorded, allergies in red, past visits.

## 6. Case sheet (`/op/visits/:id`)

Sections: complaints, history, examination, **diagnosis**, **prescription**, **investigations**, advice, follow-up date.

- **Prescription** lines from the pharmacy item list: medicine, dose (`1 tab`), frequency (`1-0-1` = morning-afternoon-night), days, instructions (before/after food). Printed on the prescription.
- **Investigations** from the tariff (lab tests, X-ray, ECG, USG). Lab tests go to the lab with the OP bill (K11 §3 channel A).
- **Complete** → case sheet **locks**; investigations become an **unpaid OP bill** (kind SERVICES) collected at Billing; status COMPLETED.
- **Advise admission** (+ reason) → status REFERRED_IP; front office notified; Reception opens "Admit patient" prefilled (K06).

## 7. Other OP actions

| Action | Who | Rule |
|---|---|---|
| Cancel a waiting visit | Reception (`op.cancel`) | Reason required. If fee paid → refund request (Super Admin approves, Billing pays out in the same mode) |
| Extra service during a visit (dressing, ECG) | Doctor / Billing | Separate SERVICES bill on the same visit, paid at Billing |
| Test paid but not done | Billing | Cancel with reason → refund request → Super Admin → Billing pays |
| Reprint OP sheet / prescription / receipt | Any with `op.view` | Marked "Duplicate copy" |

## 8. Token display (`/op/display`)

Full screen (TV). For each doctor: **current token and next tokens with patient name**, refreshed every 10 s (`op.displayRefreshSec`). [CONFIRM] full name or initials. [PROD] server push instead of polling.

## 9. OP Desk and OP Register

- **OP Desk** (`/op`): today's visits per doctor, waiting counts, fee pending, quick links (new visit, display, vitals).
- **OP Register** (`/op/visits`): every visit with filters (date, doctor, department, status, type), CSV export.

## 10. Statuses

| Entity | Values |
|---|---|
| OP visit | WAITING → (VITALS_DONE) → IN_CONSULTATION → COMPLETED / REFERRED_IP; NO_SHOW; CANCELLED. Unpaid = "Fee pending — not in queue" |
| Visit type | NEW, REVISIT, FOLLOW_UP (free return), EMERGENCY |
| OP bill | see K07 §4 |

## 11. Records (one transaction for "create visit")

`SELECT last paid visit in department` → `SELECT MAX(token_no) … FOR UPDATE` → INSERT `op_visits`, `op_bills`, `op_bill_lines` → INSERT `hospital_receipts` (REG if due, OP) → audit → COMMIT → `201 Created` with token.

## 12. API (target)

| Method | Path | Permission |
|---|---|---|
| POST | `/api/v1/op/visits` | `op.register` |
| GET | `/api/v1/op/visits?date=&doctorId=&status=` | `op.view` |
| GET | `/api/v1/op/queue?doctorId=&date=` | `op.view` |
| POST | `/api/v1/op/visits/{id}/vitals` | `op.vitals` |
| POST | `/api/v1/op/visits/{id}/call` · `/skip` · `/complete` · `/advise-admission` | `op.consult` |
| PUT | `/api/v1/op/visits/{id}/case-sheet` | `op.consult` |
| POST | `/api/v1/op/visits/{id}/cancel` | `op.cancel` |
| GET | `/api/v1/op/display` | `op.view` |
| GET | `/api/v1/op/fee-preview?patientId=&doctorId=&emergency=` | `op.register` |
