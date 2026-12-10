# K17 — Document numbers and identifiers

All visible numbers come from one common service, `NumberSequenceService.next(key, period)`, backed by the `number_sequences` table and a **row lock** (`SELECT … FOR UPDATE`) inside the business transaction. This guarantees no duplicates when two counters save at the same moment. Internal primary keys are separate (BIGINT auto-increment); never show them to users.

| Document | Format | Example | Resets | Owner module |
|---|---|---|---|---|
| Patient ID (UHID) | `NH-UH-` + 6 digits | NH-UH-026101 | never | patient |
| OP token | `<dept code>-` + 3 digits | GM-012 | per doctor per day | op |
| OP bill | `OB-<yyyy>-` + 5 | OB-2026-00431 | yearly | op/billing |
| Hospital bill | `HB-<yyyy>-` + 5 | HB-2026-00088 | yearly | billing |
| Pharmacy bill | `PB-<yyyy>-` + 5 | PB-2026-01234 | yearly | pharmacy |
| Receipt | `RCT-<yyyy>-` + 6 [PROD] | RCT-2026-000512 | yearly | billing |
| IP admission | `IPA-<yyyy>-` + 4 | IPA-2026-0042 | yearly | ip |
| Interim bill | `INT-<yyyy>-` + 4 | INT-2026-0007 | yearly | ip |
| IP final bill | `IPB-<yyyy>-` + 4 | IPB-2026-0040 | yearly | ip |
| Ward indent | `IND-<yyyy>-` + 4 | IND-2026-0093 | yearly | ip |
| GRN | `GRN-<yyyy>-` + 4 | GRN-2026-0057 | yearly | store |
| Stock request / transfer | `REQ-` / `TRF-<yyyy>-` + 4 | TRF-2026-0101 | yearly | store |
| Stock correction | `ADJ-<yyyy>-` + 4 | ADJ-2026-0012 | yearly | store |
| Pharmacy return | `RET-<yyyy>-` + 4 | RET-2026-0009 | yearly | pharmacy |
| Lab SID | 8 digits | 04010063 | never | lab |
| Lab tube | `<SID>-n` | 04010063-2 | — | lab |
| Lab order | `ORD-` + 5 | ORD-00164 | never | common orders |
| Lab report | `LR-<yyyy>-` + 5 | LR-2026-00091 | yearly | lab |
| Lab indent | `LI-<yyyy>-` + 4 | LI-2026-0015 | yearly | lab |
| Kit movement / count | `KMV-` + 5 / `KC-` + 4 | KMV-00120 | never | lab |
| Message | `MSG-` + 5 | MSG-00065 | never | platform |
| MRD record | `MRD/<yyyy>/` + 5 | MRD/2026/00042 | yearly | mrd |
| Discharge summary | `DS-` + 4 | DS-0012 | never | mrd |
| MRD retrieval | `RTV-` + 4 | RTV-0003 | never | mrd |
| Package enrolment | `PP-` + 4 | PP-0021 | never | packages |
| Shift | `SFT-` + 5 | SFT-00088 | never | common shifts |
| Notification | `NTF-` + 5 | — | never | platform |
| Audit | `AUD-` + 5 (display only) | — | never | platform |

Rules:
- The year is the **business date's year in IST**.
- [CONFIRM] Q-8: gaps. A rolled-back transaction must not leave a gap for GST invoices (pharmacy bills, hospital bills). Using a locked sequence row inside the same transaction gives no gaps. Keep it that way.
- Barcodes are **Code 128**. Hospital batch sticker: `NH` + batch id. Patient card: the UHID. Tube: the tube code. Bill: SID (lab) or bill no.
- Prefixes come from settings where the prototype has them (`PB`, `HB`, `LR`). Changing a prefix affects only new numbers.
