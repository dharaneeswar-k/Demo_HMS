# K12 — Medical Records Department (BRD Module 11)

Owner: **D**. Prototype: `assets/js/mrd.js`, `modules/mrd.js`. No separate spec exists; this file **is** the spec baseline. Write `docs/modules/09-mrd.md` from it.

## 1. Purpose
Keep one medical record per episode (admission, day care, OP, emergency), code it with **ICD-10**, file the paper file with a rack location, prepare **discharge summaries** (NABH AAC.14 contents) through a review step, and log every time a file leaves the department.

## 2. Medical record

| Field | Rule |
|---|---|
| MRD number | `MRD/<year>/<5 digits>`, e.g. `MRD/2026/00042` |
| Patient | required |
| Episode type | IP (In-patient admission), DAYCARE, OP, EMERGENCY |
| IP number | for IP episodes (link to the admission in production) |
| Admitted at / discharged at | admitted required; discharge not before admission |
| Ward, doctor | text in demo; links in production |
| Final diagnosis, ICD-10 code, procedures | filled at coding |
| Documents | uploaded files (≤ 5 MB each): consent forms, OT notes, scans |
| Location | where the paper file is (e.g. "Rack B-3, shelf 2"); starts "With ward" |
| Status | OPEN → (DISCHARGED, derived) → FILED → (ISSUED, derived while out) |
| codedBy, codedAt, createdBy, source (MANUAL / IP_MODULE) | audit |

[PROD] An IP admission **creates** the record automatically; discharge sets `dischargedAt`. Manual creation remains for old files and day care.

Status labels shown: OPEN "Patient admitted" · DISCHARGED "Discharged — to code" · FILED "Coded & filed" · ISSUED "Issued out".

## 3. Coding and filing (`codeAndFile`)
- Needs: discharge recorded, final diagnosis, ICD-10 code, location.
- ICD-10 format check: `^[A-Z]\d{2}(\.\d{1,2})?$` (e.g. `J18.9`), stored upper case.
- Searchable list of common codes (A09, A01.0, A90, A91, B50.9, E11.9, E11.65, E86.0, I10, I21.9, I63.9, I50.9, J06.9, J18.9, J45.9, J44.1, K35.80, K40.9, K80.20, K29.7, N39.0, N20.0, O80, O82, O14.9, S52.50, S72.00, S06.0, T14.9, R50.9, R10.4, R55, Z00.0, Z38.0); any valid code can be typed. [PROD] full ICD-10 table loaded as a master.
- **Coding overdue** alert when discharged more than **5 days** (`mrd.codingDueDays`) and not coded → MRD role.
- Audit `MRD_CODED_FILED`.

## 4. Discharge summaries
Templates (sections in order):

| Template | Sections |
|---|---|
| General Medicine | reason, history, investigations, diagnosis, treatment, course, condition, medications, advice, followup, urgent |
| Surgery | reason, history, investigations, diagnosis, **procedures**, treatment, course, condition, medications, advice, followup, urgent |
| Day Care | reason, diagnosis, procedures, treatment, condition, medications, advice, followup, urgent |
| Death Summary | reason, history, investigations, diagnosis, treatment, course, **cause** |

Section names: Reason for admission / presenting complaints · Significant history & examination findings · Investigation results (lab reports in the stay are listed) · Final diagnosis · Procedures / surgery performed · Treatment given · Course in hospital · Condition at discharge · Medicines on discharge (dose, frequency, duration) · Advice, diet & activity · Follow-up · When and how to get urgent care · Cause of death (immediate, antecedent, underlying).

Flow: **DRAFT** (start from template; diagnosis and procedures prefilled from the record) → save any time → **Send for review** (every section filled) → **PENDING_REVIEW** (Super Admin / reviewing doctor notified) → **FINAL** (approved; locked) or **RETURNED** (with what to change; MRD notified) → edit → resubmit. One summary per record. Every print counted and audited. History of actions kept.

[CONFIRM] In the IP module the **doctor** writes the summary (`ip.summary`); in the MRD prototype MRD prepares and the owner reviews. Production: doctor prepares, MRD checks completeness, doctor/owner finalises — confirm with the client.

## 5. Retrieval register
Issue a filed record: reason from the list (Patient follow-up visit · Insurance / TPA claim · Legal / medico-legal request · Doctor review · Patient copy request · Audit), requested by. A file already out cannot be issued again. Return closes the entry. States: ISSUED → RETURNED. Number `RTV-…`.

## 6. Permissions
`mrd.view` (MRD, owner), `mrd.manage` (MRD, owner: create, code, documents, summaries, retrieval), `mrd.review` (owner: finalise summaries).

## 7. Audit actions
`MRD_RECORD_CREATED, MRD_RECORD_UPDATED, MRD_CODED_FILED, MRD_DOCUMENT_ADDED, DISCHARGE_SUMMARY_STARTED/SAVED/SUBMITTED/FINALISED/RETURNED/PRINTED, MRD_FILE_ISSUED, MRD_FILE_RETURNED`.

## 8. Retention
Indian practice: keep IP records at least **3 years** (MCI regulations), medico-legal records until the case closes; many hospitals keep 10 years [CONFIRM]. Never hard-delete medical records.
