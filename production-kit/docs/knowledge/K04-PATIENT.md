# K04 — Patient Management (BRD Module 01)

Owner: **S** (Sujith). Every other module depends on this one: **no bill, visit, admission, lab test or record exists without a registered patient**, except pharmacy walk-in sales.

Full source: `source/OP_IP_FIELD_GUIDE.md` §4, `source/LAB_MODULE_SPECIFICATION.md` §4.1 and §8.

## 1. Patient record

| Field | Rule |
|---|---|
| `id` | Internal key (`PAT-0001` in the demo, a number in production) |
| `uhid` (Patient ID) | `NH-UH-` + 6 digits, e.g. `NH-UH-026101`. Given at once on save. Unique for life. Never reused, never changed [CLIENT] |
| Full name | Required, at least 2 characters |
| Gender | Required: M / F / O |
| Date of birth **or** age | One of them required. Age 0–120. DOB not in the future. When only age is given, store an estimated DOB (1 Jan of that year) and a flag `dobEstimated` |
| Mobile | Required. 10 digits, starts with 6–9 (`^[6-9]\d{9}$`). Stored as `+91XXXXXXXXXX`. It is also the **WhatsApp number** |
| Email | Optional; validated if given. Needed to email lab reports |
| Address, city, pincode | Optional. City defaults to **Hosur** |
| Guardian / attender name | Optional |
| Blood group | Optional (A+, A−, B+, B−, AB+, AB−, O+, O−) |
| Allergies | Optional free text. **Shown as a red alert** on the visit, folio, wristband, lab collection and pharmacy sale |
| WhatsApp consent | Yes/No, default Yes for lab patients [PROD] (needed for WhatsApp policy) |
| ABHA number | Optional [PROD] |
| Registration fee block | `{ fee, status (NOT_APPLICABLE / DUE / PAID), receiptId, paidAt, paidBy }` |
| registeredAt, registeredBy, active | Audit fields |

## 2. Registration

Who can register: Reception, Pharmacy, Super Admin (`patient.register`). The lab and billing send unregistered people to Reception.

Two forms, same rules:
- **Full registration** (`/patients/new`): all fields.
- **Quick registration** (from New OP Visit, Admit, Hospital Bill, lab walk-in): name, gender, age/DOB, mobile; the rest optional.

**Duplicate check before saving** [DESIGN]: warn "This patient may already be registered" when
- the same mobile number exists, or
- the same name (case-insensitive, trimmed) with age within ± 1 year.
The user can open the match or continue. Production does the check on the server too.

## 3. One-time registration fee [CLIENT]

- Charged **only at the first registration**, never again. Separate from the consultation fee, with **its own receipt** (source `REG`).
- Amount is a setting (`op.registrationFee`). It ships **unset** (amount not agreed) [CONFIRM]. While unset, no fee is collected and the record shows "not applicable".
- Patients registered before the fee was set are **never** charged.

| Who registers, where | What happens |
|---|---|
| Cash role (Reception) on the registration page | Fee collected in the same step; status PAID; REG receipt |
| From inside New OP Visit or Admit Patient | Status DUE; collected on that same screen as a separate line and receipt |
| Pharmacy (has no hospital cash counter) | Status DUE; collected at the first OP visit or admission, or from the patient profile [CONFIRM] |

Example: fee ₹100 (test value). New patient for General Medicine pays ₹100 (REG receipt) + ₹400 consultation (OP receipt) = ₹500, **two receipts**. Next visit: consultation only.

Records written in one transaction: `patients` insert, `hospital_receipts` (kind PAYMENT, source REG), audit `PATIENT_REGISTERED` and `REGISTRATION_FEE_PAID`.

## 4. Search

One search box everywhere: name, Patient ID (`NH-UH-…`), or mobile digits, or a **scan of the patient card**. Results: `name · Patient ID · gender/age · mobile`. Server-side, indexed, paginated, at most 20 results, p95 under 150 ms.

## 5. Patient card

Card with name, Patient ID, age/sex, mobile and a **Code 128 barcode of the Patient ID**. Scanning it on New OP Visit, Admit Patient, Hospital Bill, Walk-in Bill or Pharmacy Sale loads the patient at once (scanners type the code and press Enter).

## 6. Patient profile and timeline

The profile shows the details, the allergy alert, the registration fee status (with "Collect" when DUE) and a **timeline** of everything for this patient, newest first:
- OP visits (doctor, token, status), admissions (IP no, bed, dates);
- hospital bills, OP bills, walk-in bills, IP bills, receipts;
- pharmacy bills;
- lab reports (test, report number, SID) and services done;
- package enrolments;
- medical records and discharge summaries.

Each item links to its page, **only if the user has the permission** for that page. Confidential lab results (HIV) appear only to lab roles (K11 §8).

## 7. Editing

`patient.edit` (Reception, Super Admin). Every edit writes `PATIENT_UPDATED` with the changed field names (never the values of sensitive fields in the log). The Patient ID cannot be edited. Merging duplicates is a Super Admin action [PROD]: keeps one Patient ID, moves all records, writes an audit line, cannot be undone without a backup.

## 8. Privacy (DPDP Act 2023)

- Patient data is personal and health data. Only roles that need it see it.
- **Never** log names, mobiles, addresses, diagnoses or results (see `docs/ai/09-LOGGING-AND-DEBUGGING.md`). Log the internal id.
- The public token displays show **tokens only** (lab) or token + name (OP) [CONFIRM: full name or initials].
- Exports (CSV) of patient lists need `reports.view` and are audited.

## 9. API (target)

| Method | Path | Permission |
|---|---|---|
| GET | `/api/v1/patients?q=&page=&size=` | `patient.view` |
| GET | `/api/v1/patients/{id}` · `/{id}/timeline` | `patient.view` |
| POST | `/api/v1/patients` (+ optional fee payment) | `patient.register` |
| POST | `/api/v1/patients/duplicate-check` | `patient.register` |
| PUT | `/api/v1/patients/{id}` | `patient.edit` |
| POST | `/api/v1/patients/{id}/registration-fee` | `op.register` or `hbill.collect` |
| GET | `/api/v1/patients/by-uhid/{uhid}` (barcode scan) | `patient.view` |

## 10. Acceptance checks

- Registering creates a unique `NH-UH-` id; two concurrent registrations never get the same number (sequence with row lock).
- Same mobile → duplicate warning.
- Fee unset → no REG receipt; fee set → exactly one REG receipt in the patient's life.
- A second visit never shows a registration line.
- Mobile `5123456789` is refused; `9123456789` is accepted.
