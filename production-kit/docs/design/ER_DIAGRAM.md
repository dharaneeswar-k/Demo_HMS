# Nallam HMS — ER diagram (production database)

This is the **database design for the real system** (Spring Boot + MySQL 8, one database). It is built from the prototype's 60 JSON collections (`data/*.json`), cleaned up for production:

- **Duplicates are merged into the common boxes.** The prototype has 4 kinds of bills (`pharmacy-bills`, `op-bills`, `hospital-bills`, `ip-bills`) and 4 kinds of approval requests. Production has **one `bills` table** and **one `approval_requests` table**, with a `type` column.
- **Lab kits are items.** The prototype keeps lab kits separately; production stores them in `items` (item type `LAB_KIT`) so the Store's stock ledger covers everything.
- **Lists inside records become child tables** (`grns.items[]` → `grn_items`, and so on).
- **Settings objects become rows** in `settings` (key → value).

How to read it: `PK` = primary key, `FK` = link to another table, `UK` = unique. Every table also has `created_at`, `created_by`, `updated_at`, `updated_by` (left out of the diagrams to keep them readable). Money is `DECIMAL(12,2)`, quantities `DECIMAL(12,3)`.

Diagrams render on GitHub, in VS Code (Markdown Preview Mermaid Support), and at mermaid.live.

---

## 0. The whole system on one page

Only the main tables, to show how modules hang off the common boxes.

```mermaid
erDiagram
  PATIENTS ||--o{ OP_VISITS : "visits"
  PATIENTS ||--o{ ADMISSIONS : "admitted"
  PATIENTS ||--o{ BILLS : "billed"
  PATIENTS ||--o{ ORDERS : "ordered for"
  PATIENTS ||--o{ MEDICAL_RECORDS : "records"
  OP_VISITS ||--o{ ORDERS : "doctor orders"
  ADMISSIONS ||--o{ ORDERS : "ward orders"
  ADMISSIONS ||--o{ IP_CHARGES : "charges"
  ORDERS ||--o{ ORDER_ITEMS : "lines"
  ORDER_ITEMS }o--|| TARIFF : "service / test"
  ORDER_ITEMS }o--o| ITEMS : "medicine"
  ORDER_ITEMS ||--o| LAB_SAMPLES : "lab work"
  BILLS ||--o{ BILL_ITEMS : "lines"
  BILLS ||--o{ PAYMENTS : "paid by"
  BILL_ITEMS }o--o| ORDER_ITEMS : "bills an order"
  PAYMENTS }o--|| SHIFTS : "counted in"
  ITEMS ||--o{ BATCHES : "batches"
  BATCHES ||--o{ STOCK_MOVEMENTS : "every in / out"
  STOCK_LOCATIONS ||--o{ STOCK_MOVEMENTS : "where"
  GRNS ||--o{ STOCK_MOVEMENTS : "receipts"
  BILL_ITEMS ||--o| STOCK_MOVEMENTS : "pharmacy sale"
  APPROVAL_REQUESTS }o--|| USERS : "decided by"
  USERS }o--|| ROLES : "has"
```

---

## 1. Platform (Phase 1) — users, roles, audit, settings, numbers, files, notifications

```mermaid
erDiagram
  ROLES {
    varchar id PK "SUPER_ADMIN, ADMIN, RECEPTION, ..."
    varchar name
    varchar description
  }
  PERMISSIONS {
    varchar code PK "pharmacy.sell, lab.order.ip, ..."
    varchar module
    varchar description
  }
  ROLE_PERMISSIONS {
    varchar role_id PK, FK
    varchar permission_code PK, FK
  }
  USERS {
    bigint id PK
    varchar username UK
    varchar password_hash
    varchar name
    varchar role_id FK
    varchar designation
    varchar email
    varchar phone
    varchar qualification "doctors, lab signatories"
    varchar reg_no
    boolean signatory
    bigint signature_file_id FK
    boolean active
    datetime last_login_at
  }
  WORKSTATIONS {
    varchar id PK "WS-01"
    varchar name
    varchar location
    varchar device_key UK "registered computer"
    boolean active
  }
  WORKSTATION_ROLES {
    varchar workstation_id PK, FK
    varchar role_id PK, FK
  }
  ALLOWED_NETWORKS {
    bigint id PK
    varchar cidr "e.g. 192.168.1.0/24"
    varchar label
  }
  LOGIN_SESSIONS {
    varchar id PK
    bigint user_id FK
    varchar workstation_id FK
    varchar ip
    datetime started_at
    datetime ended_at
  }
  AUDIT_LOGS {
    bigint id PK
    datetime at
    bigint user_id FK
    varchar action "LOGIN, CREATE, UPDATE, APPROVE..."
    varchar entity
    varchar entity_id
    json details "before / after"
    varchar workstation_id FK
    varchar ip
  }
  SETTINGS {
    varchar key PK "hospital.name, pharmacy.discountLimit..."
    json value
    varchar module
  }
  NUMBER_SEQUENCES {
    varchar name PK "PATIENT, PH_BILL, RECEIPT, GRN..."
    varchar prefix "NH-UH-"
    bigint next_value
    varchar reset_rule "NEVER, YEARLY, DAILY"
  }
  BUSINESS_DAYS {
    date business_date PK
    datetime opened_at
    datetime closed_at
    bigint closed_by FK
  }
  FILES {
    bigint id PK
    varchar name
    varchar mime_type
    bigint size_bytes
    varchar storage_path
    varchar category "GRN_INVOICE, RX_SCAN, LAB_REPORT..."
    varchar ref_type
    varchar ref_id
    bigint uploaded_by FK
    datetime uploaded_at
  }
  NOTIFICATIONS {
    bigint id PK
    varchar type
    varchar severity
    varchar title
    varchar message
    varchar target_role_id FK "null = everyone"
    bigint target_user_id FK
    varchar ref_type
    varchar ref_id
    datetime created_at
  }
  NOTIFICATION_READS {
    bigint notification_id PK, FK
    bigint user_id PK, FK
    datetime read_at
  }
  MESSAGE_OUTBOX {
    bigint id PK
    varchar channel "WHATSAPP, SMS"
    varchar to_number
    bigint patient_id FK
    varchar template
    text body
    varchar ref_type
    varchar ref_id
    varchar status "QUEUED, SENT, FAILED"
    int attempts
    varchar provider_message_id
    datetime sent_at
  }

  ROLES ||--o{ ROLE_PERMISSIONS : "grants"
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : "in"
  ROLES ||--o{ USERS : "assigned to"
  WORKSTATIONS ||--o{ WORKSTATION_ROLES : "allows"
  ROLES ||--o{ WORKSTATION_ROLES : "at"
  USERS ||--o{ LOGIN_SESSIONS : "signs in"
  WORKSTATIONS ||--o{ LOGIN_SESSIONS : "from"
  USERS ||--o{ AUDIT_LOGS : "did"
  USERS ||--o{ FILES : "uploaded"
  NOTIFICATIONS ||--o{ NOTIFICATION_READS : "read by"
  USERS ||--o{ NOTIFICATION_READS : "reads"
  ROLES ||--o{ NOTIFICATIONS : "sent to role"
```

---

## 2. Patient + master lists (Phases 2 and 3)

```mermaid
erDiagram
  PATIENTS {
    bigint id PK
    varchar uhid UK "NH-UH-000123"
    varchar name
    varchar gender
    date dob
    int age_years "when DOB unknown"
    varchar phone
    varchar alt_phone
    varchar email
    varchar address
    varchar city
    varchar pincode
    varchar guardian_name
    varchar blood_group
    varchar allergies
    datetime registered_at
    bigint registered_by FK
    bigint registration_bill_id FK "one-time fee"
    boolean active
  }
  DEPARTMENTS {
    bigint id PK
    varchar code UK
    varchar name
    boolean active
  }
  DOCTORS {
    bigint id PK
    bigint user_id FK "login account"
    bigint department_id FK
    varchar name
    varchar qualification
    varchar registration_no
    varchar room
    decimal fee_new
    decimal fee_revisit
    decimal ip_visit_fee
    varchar phone
    boolean active
  }
  DOCTOR_SCHEDULES {
    bigint id PK
    bigint doctor_id FK
    tinyint weekday
    time start_time
    time end_time
  }
  REFERRAL_DOCTORS {
    bigint id PK
    varchar name
    varchar qualification
    varchar clinic
    varchar phone
    varchar city
    boolean active
  }
  ITEMS {
    bigint id PK
    varchar code UK
    varchar item_type "MEDICINE, SURGICAL, LAB_KIT, GENERAL"
    varchar brand_name
    varchar generic_name
    varchar composition
    varchar strength
    varchar form
    varchar manufacturer
    varchar category
    varchar purchase_unit
    varchar dispensing_unit
    int conversion "units per pack"
    varchar hsn_code
    decimal gst_pct
    decimal reorder_level
    decimal min_stock_level
    varchar storage "ROOM, COLD"
    varchar barcode
    int open_use_days "lab kits after opening"
    boolean active
  }
  SUPPLIERS {
    bigint id PK
    varchar code UK
    varchar name
    varchar contact_person
    varchar phone
    varchar email
    varchar address
    varchar gst_number
    varchar status
  }
  STOCK_LOCATIONS {
    bigint id PK
    varchar code UK "MAIN_STORE, PHARMACY, LAB"
    varchar name
    varchar type "STORE, PHARMACY, LAB, WARD"
    varchar receive_mode
    boolean is_default
    boolean active
  }
  TARIFF {
    bigint id PK
    varchar code UK
    varchar name
    varchar category "CONSULTATION, LAB, ECG, INJECTION, BED, NURSING..."
    varchar charge_group
    decimal rate
    varchar unit "PER_VISIT, PER_DAY, PER_TEST"
    boolean op_allowed
    boolean ip_allowed
    boolean non_payable "insurance"
    int version
    boolean active
  }
  TARIFF_HISTORY {
    bigint id PK
    bigint tariff_id FK
    int version
    decimal old_rate
    decimal new_rate
    varchar reason
    datetime changed_at
    bigint changed_by FK
  }
  LAB_TESTS {
    bigint tariff_id PK, FK "one row per lab test"
    varchar sample_type
    varchar container
    varchar lab_department
    int tat_hours
    boolean rx_required
    boolean consent_required
    boolean confidential
    boolean notifiable
    varchar method
  }
  LAB_PARAMETERS {
    bigint id PK
    bigint tariff_id FK
    varchar name
    varchar unit
    varchar ref_range_male
    varchar ref_range_female
    decimal critical_low
    decimal critical_high
    int sort_order
  }
  LAB_TEST_KITS {
    bigint tariff_id PK, FK
    bigint item_id PK, FK "kit used per test"
    decimal qty_per_test
  }
  WARDS {
    bigint id PK
    varchar code UK
    varchar name
    varchar category "GENERAL, SEMI_PRIVATE, PRIVATE, ICU"
    varchar floor
    bigint bed_tariff_id FK
    boolean active
  }
  BEDS {
    bigint id PK
    bigint ward_id FK
    varchar code UK
    varchar category
    varchar state "FREE, OCCUPIED, CLEANING, BLOCKED"
    varchar note
    boolean active
  }
  PAYERS {
    bigint id PK
    varchar type "TPA, INSURER, CORPORATE"
    varchar name
    varchar phone
    boolean active
  }

  USERS ||--o| DOCTORS : "is"
  DEPARTMENTS ||--o{ DOCTORS : "has"
  DOCTORS ||--o{ DOCTOR_SCHEDULES : "works"
  TARIFF ||--o{ TARIFF_HISTORY : "price changes"
  TARIFF ||--o| LAB_TESTS : "if lab test"
  TARIFF ||--o{ LAB_PARAMETERS : "results"
  TARIFF ||--o{ LAB_TEST_KITS : "uses"
  ITEMS ||--o{ LAB_TEST_KITS : "kit"
  WARDS ||--o{ BEDS : "has"
  TARIFF ||--o{ WARDS : "bed rate"
  USERS ||--o{ PATIENTS : "registered"
```

---

## 3. The common boxes (Phase 4) — orders, bills, payments, shifts, stock ledger, approvals

**Every module uses these. No module talks to another module directly.**

```mermaid
erDiagram
  ORDERS {
    bigint id PK
    varchar order_no UK
    bigint patient_id FK
    varchar source "OP, IP, EMERGENCY, WALK_IN, OUTSIDE_RX"
    bigint op_visit_id FK
    bigint admission_id FK
    bigint doctor_id FK
    bigint referral_doctor_id FK
    varchar priority "ROUTINE, STAT"
    bigint rx_file_id FK "outside prescription scan"
    datetime ordered_at
    bigint ordered_by FK
    varchar status
  }
  ORDER_ITEMS {
    bigint id PK
    bigint order_id FK
    varchar item_kind "DRUG, LAB, SERVICE"
    bigint tariff_id FK "lab test / service"
    bigint item_id FK "medicine"
    decimal qty
    varchar dosage "1-0-1 x 5 days"
    varchar status "REQUESTED, BILLED, PAID, IN_PROGRESS, COMPLETED, CANCELLED"
    bigint covered_by_package_id FK
    datetime completed_at
    bigint completed_by FK
  }
  BILLS {
    bigint id PK
    varchar bill_no UK
    varchar bill_type "REGISTRATION, OP, PHARMACY, SERVICE, IP_INTERIM, IP_FINAL"
    bigint patient_id FK "null for walk-in"
    varchar walk_in_name
    bigint op_visit_id FK
    bigint admission_id FK
    datetime billed_at
    date business_date FK
    bigint counter_user_id FK
    bigint shift_id FK
    decimal gross
    decimal item_discount
    decimal bill_discount_pct
    decimal bill_discount
    decimal taxable
    decimal gst
    decimal round_off
    decimal grand_total
    decimal paid
    decimal balance_due
    boolean is_credit "owner-approved credit"
    varchar status "OPEN, PAID, PARTIAL, CANCELLED"
    bigint approval_request_id FK
  }
  BILL_ITEMS {
    bigint id PK
    bigint bill_id FK
    int line_no
    bigint order_item_id FK
    bigint tariff_id FK
    bigint item_id FK
    bigint batch_id FK "pharmacy"
    varchar description
    decimal qty
    decimal rate
    decimal list_rate
    decimal discount_pct
    decimal discount
    decimal gst_pct
    decimal gst_amount
    decimal net_amount
    bigint covered_by_package_id FK
  }
  PAYMENTS {
    bigint id PK
    varchar receipt_no UK
    bigint bill_id FK
    bigint admission_id FK "deposits"
    bigint patient_id FK
    varchar kind "PAYMENT, DEPOSIT, REFUND, BALANCE, SETTLEMENT"
    varchar mode "CASH, UPI, CARD, OTHER"
    decimal amount
    decimal tendered
    decimal change_given
    varchar reference "UPI ref / card last 4"
    datetime paid_at
    date business_date FK
    bigint user_id FK
    bigint shift_id FK
  }
  SHIFTS {
    bigint id PK
    bigint user_id FK
    varchar counter "PHARMACY, RECEPTION, BILLING"
    varchar workstation_id FK
    datetime started_at
    decimal opening_float
    datetime closed_at
    decimal expected_cash
    decimal counted_cash
    decimal difference
    bigint handover_to FK
    decimal handover_amount
    datetime handover_accepted_at
    varchar status "OPEN, CLOSED, HANDED_OVER, VERIFIED"
    bigint verified_by FK
  }
  SHIFT_DENOMINATIONS {
    bigint shift_id PK, FK
    varchar stage PK "OPENING, CLOSING"
    int note_value PK "500, 200, 100..."
    int count
  }
  DAY_CLOSINGS {
    bigint id PK
    date business_date FK
    varchar counter
    bigint cashier_id FK
    datetime submitted_at
    decimal total_expected
    decimal total_actual
    decimal total_difference
    varchar remarks
    varchar status "SUBMITTED, VERIFIED"
    bigint verified_by FK
  }
  DAY_CLOSING_MODES {
    bigint closing_id PK, FK
    varchar mode PK
    decimal expected
    decimal actual
    decimal difference
  }
  STOCK_MOVEMENTS {
    bigint id PK
    datetime at
    bigint item_id FK
    bigint batch_id FK
    bigint location_id FK
    varchar type "GRN, TRANSFER_OUT, TRANSFER_IN, SALE, RETURN, IP_ISSUE, IP_RETURN, LAB_USE, ADJUSTMENT, EXPIRY"
    decimal qty_in
    decimal qty_out
    decimal balance_after
    varchar ref_type
    bigint ref_id
    bigint user_id FK
    varchar reason
  }
  STOCK_BALANCES {
    bigint batch_id PK, FK
    bigint location_id PK, FK
    decimal qty "kept in step with movements"
  }
  APPROVAL_REQUESTS {
    bigint id PK
    varchar type "DISCOUNT, REFUND, BILL_CANCEL, CREDIT, STOCK_CORRECTION, GRN_EXCEPTION, PHARMACY_RETURN"
    varchar ref_type
    bigint ref_id
    bigint patient_id FK
    decimal amount
    decimal pct
    varchar reason
    json snapshot "what was asked"
    varchar status "PENDING, APPROVED, REJECTED"
    bigint requested_by FK
    datetime requested_at
    bigint decided_by FK
    datetime decided_at
    varchar decision_note
  }

  ORDERS ||--|{ ORDER_ITEMS : "lines"
  BILLS ||--|{ BILL_ITEMS : "lines"
  ORDER_ITEMS ||--o{ BILL_ITEMS : "billed as"
  BILLS ||--o{ PAYMENTS : "paid by"
  SHIFTS ||--o{ PAYMENTS : "counted in"
  SHIFTS ||--o{ BILLS : "made in"
  SHIFTS ||--o{ SHIFT_DENOMINATIONS : "cash count"
  DAY_CLOSINGS ||--|{ DAY_CLOSING_MODES : "by mode"
  STOCK_MOVEMENTS }o--|| STOCK_BALANCES : "updates"
  APPROVAL_REQUESTS |o--o{ BILLS : "discount / credit"
  PATIENTS ||--o{ ORDERS : ""
  PATIENTS ||--o{ BILLS : ""
  PATIENTS ||--o{ PAYMENTS : ""
  ITEMS ||--o{ STOCK_MOVEMENTS : ""
  BATCHES ||--o{ STOCK_MOVEMENTS : ""
  STOCK_LOCATIONS ||--o{ STOCK_MOVEMENTS : ""
  USERS ||--o{ SHIFTS : "works"
```

**Rules these tables enforce**
- A pharmacy sale = 1 `bills` row + its `bill_items` + 1 or more `payments` + 1 `stock_movements` row per batch, **all in one transaction**.
- `stock_balances` is never typed by hand. It only changes together with a `stock_movements` row.
- Any "needs Admin or Owner yes" goes into `approval_requests`. The bill or return waits until `status = APPROVED`.

---

## 4. Central Store (Phase 5)

```mermaid
erDiagram
  BATCHES {
    bigint id PK
    bigint item_id FK
    varchar batch_no
    date mfg_date
    date expiry_date
    decimal mrp
    decimal ptr "purchase rate"
    bigint supplier_id FK
    bigint grn_id FK
    boolean quarantined
  }
  GRNS {
    bigint id PK
    varchar grn_no UK
    bigint supplier_id FK
    varchar invoice_no
    date invoice_date
    decimal invoice_amount
    varchar po_ref
    bigint location_id FK
    datetime received_at
    bigint received_by FK
    varchar status "DRAFT, VERIFIED, APPROVED, POSTED, REJECTED"
    bigint verified_by FK
    bigint approved_by FK
    bigint posted_by FK
    datetime posted_at
    bigint approval_request_id FK "exceptions"
    varchar remarks
  }
  GRN_ITEMS {
    bigint id PK
    bigint grn_id FK
    bigint item_id FK
    varchar batch_no
    date mfg_date
    date expiry_date
    decimal invoice_qty
    decimal received_qty
    decimal free_qty
    decimal ptr
    decimal mrp
    decimal discount_pct
    decimal gst_pct
    bigint batch_id FK "set when posted"
  }
  GRN_HISTORY {
    bigint id PK
    bigint grn_id FK
    varchar status
    bigint by_user FK
    datetime at
    varchar note
  }
  STOCK_REQUESTS {
    bigint id PK
    varchar request_no UK
    bigint from_location_id FK "who asks (Pharmacy / Lab)"
    bigint to_location_id FK "Store"
    boolean urgent
    varchar status "REQUESTED, ISSUED, RECEIVED, REJECTED"
    bigint requested_by FK
    datetime requested_at
    varchar note
  }
  STOCK_REQUEST_ITEMS {
    bigint id PK
    bigint request_id FK
    bigint item_id FK
    decimal qty_requested
    decimal qty_issued
  }
  STOCK_TRANSFERS {
    bigint id PK
    varchar transfer_no UK
    bigint request_id FK
    bigint from_location_id FK
    bigint to_location_id FK
    date business_date
    decimal total_value
    bigint sent_by FK
    bigint received_by FK
    datetime received_at
    varchar status "SENT, RECEIVED"
  }
  STOCK_TRANSFER_ITEMS {
    bigint id PK
    bigint transfer_id FK
    bigint item_id FK
    bigint batch_id FK
    decimal qty
  }
  STOCK_COUNTS {
    bigint id PK
    bigint location_id FK
    date business_date
    bigint counted_by FK
    datetime counted_at
    varchar status "SUBMITTED, REVIEWED"
    bigint reviewed_by FK
    varchar review_note
  }
  STOCK_COUNT_ITEMS {
    bigint id PK
    bigint count_id FK
    bigint item_id FK
    bigint batch_id FK
    decimal expected_qty
    decimal counted_qty
    decimal difference
    decimal value_difference
  }
  STOCK_ADJUSTMENTS {
    bigint id PK
    bigint item_id FK
    bigint batch_id FK
    bigint location_id FK
    decimal system_qty
    decimal physical_qty
    decimal difference
    varchar type "DAMAGE, EXPIRY, COUNT_CORRECTION"
    varchar reason
    bigint file_id FK
    bigint approval_request_id FK "Admin / Owner"
    bigint movement_id FK "after approval"
  }

  ITEMS ||--o{ BATCHES : "has"
  SUPPLIERS ||--o{ BATCHES : "supplied"
  SUPPLIERS ||--o{ GRNS : "invoices"
  GRNS ||--|{ GRN_ITEMS : "lines"
  GRNS ||--o{ GRN_HISTORY : "status trail"
  GRN_ITEMS ||--o| BATCHES : "creates"
  STOCK_LOCATIONS ||--o{ GRNS : "received at"
  STOCK_REQUESTS ||--|{ STOCK_REQUEST_ITEMS : "lines"
  STOCK_REQUESTS ||--o{ STOCK_TRANSFERS : "fulfilled by"
  STOCK_TRANSFERS ||--|{ STOCK_TRANSFER_ITEMS : "lines"
  BATCHES ||--o{ STOCK_TRANSFER_ITEMS : "moved"
  STOCK_COUNTS ||--|{ STOCK_COUNT_ITEMS : "lines"
  STOCK_ADJUSTMENTS }o--o| APPROVAL_REQUESTS : "needs yes"
  STOCK_ADJUSTMENTS ||--o| STOCK_MOVEMENTS : "posts"
  FILES ||--o{ GRNS : "invoice photo"
```

---

## 5. Pharmacy (Phase 6)

A pharmacy sale is a `bills` row with `bill_type = PHARMACY` (section 3). Pharmacy adds only returns and its own closing details.

```mermaid
erDiagram
  PHARMACY_RETURNS {
    bigint id PK
    varchar return_no UK
    bigint bill_id FK "original sale"
    datetime returned_at
    date business_date
    bigint requested_by FK
    varchar reason
    varchar refund_mode
    decimal refund_amount
    varchar status "REQUESTED, APPROVED, REJECTED, REFUNDED"
    bigint approval_request_id FK
    bigint refund_payment_id FK
  }
  PHARMACY_RETURN_ITEMS {
    bigint id PK
    bigint return_id FK
    bigint bill_item_id FK
    bigint item_id FK
    bigint batch_id FK
    decimal qty
    decimal refund_amount
    varchar condition "SEALED, DAMAGED"
    varchar disposition "RESTOCK, DISCARD"
    bigint movement_id FK
  }
  BILL_CANCELLATIONS {
    bigint id PK
    bigint bill_id FK
    varchar reason
    bigint requested_by FK
    datetime requested_at
    bigint approval_request_id FK
    varchar status
  }

  BILLS ||--o{ PHARMACY_RETURNS : "returned from"
  PHARMACY_RETURNS ||--|{ PHARMACY_RETURN_ITEMS : "lines"
  BILL_ITEMS ||--o{ PHARMACY_RETURN_ITEMS : "which line"
  PHARMACY_RETURN_ITEMS ||--o| STOCK_MOVEMENTS : "restock"
  PHARMACY_RETURNS }o--|| APPROVAL_REQUESTS : "Admin / Owner yes"
  PHARMACY_RETURNS ||--o| PAYMENTS : "refund"
  BILLS ||--o| BILL_CANCELLATIONS : "cancelled by"
  BILL_CANCELLATIONS }o--|| APPROVAL_REQUESTS : "needs yes"
  ORDER_ITEMS ||--o{ BILL_ITEMS : "prescription sold"
```

---

## 6. OP — outpatient (Phase 6)

```mermaid
erDiagram
  OP_VISITS {
    bigint id PK
    varchar visit_no UK
    bigint patient_id FK
    bigint doctor_id FK
    bigint department_id FK
    date business_date
    datetime registered_at
    int token_no
    varchar visit_type "NEW, REVISIT, FREE_RETURN, EMERGENCY"
    varchar priority
    boolean mlc
    bigint referral_doctor_id FK
    varchar chief_complaint
    varchar status "WAITING, VITALS, WITH_DOCTOR, DONE, CANCELLED"
    datetime called_at
    int skips
    bigint consultation_bill_id FK
    bigint admission_id FK "if admitted"
    bigint free_return_of FK "48-hour rule"
  }
  OP_VITALS {
    bigint id PK
    bigint op_visit_id FK
    varchar bp
    int pulse
    decimal temp
    int spo2
    int rr
    decimal weight_kg
    decimal height_cm
    decimal bmi
    int grbs
    bigint taken_by FK
    datetime taken_at
  }
  CONSULTATIONS {
    bigint id PK
    bigint op_visit_id FK
    bigint doctor_id FK
    datetime started_at
    datetime completed_at
    text complaints
    text history
    text examination
    text diagnosis
    text advice
    date follow_up_date
  }
  CONSULTATION_ADDENDA {
    bigint id PK
    bigint consultation_id FK
    text note
    bigint by_user FK
    datetime at
  }

  PATIENTS ||--o{ OP_VISITS : "visits"
  DOCTORS ||--o{ OP_VISITS : "sees"
  OP_VISITS ||--o{ OP_VITALS : "vitals"
  OP_VISITS ||--o| CONSULTATIONS : "case sheet"
  CONSULTATIONS ||--o{ CONSULTATION_ADDENDA : "later notes"
  OP_VISITS ||--o{ ORDERS : "prescription and tests"
  OP_VISITS ||--o{ BILLS : "consultation bill"
  OP_VISITS |o--o| OP_VISITS : "free return of"
```

The prescription and the test list are **`orders` + `order_items`** (section 3), not a separate OP table. That is what lets Pharmacy and Lab read them without knowing about OP.

---

## 7. Lab + Services (Phase 7)

```mermaid
erDiagram
  LAB_VISITS {
    bigint id PK
    varchar sid UK "sample ID / barcode"
    bigint patient_id FK
    bigint order_id FK
    varchar source "OP, IP, EMERGENCY, OUTSIDE_RX, WALK_IN"
    varchar priority
    bigint bill_id FK
    varchar billing_route "PAID, IP_ACCOUNT, PACKAGE, CREDIT"
    bigint admission_id FK
    bigint bed_id FK
    varchar collection_point "LAB, BEDSIDE"
    int token_no
    boolean consent_taken
    boolean send_to_patient "WhatsApp copy"
    datetime report_due_at
    varchar status
  }
  LAB_SAMPLES {
    bigint id PK
    bigint lab_visit_id FK
    varchar tube_code UK
    varchar container
    datetime collected_at
    bigint collected_by FK
    datetime received_at
    bigint received_by FK
    boolean rejected
    varchar reject_reason
  }
  LAB_SAMPLE_ORDERS {
    bigint sample_id PK, FK
    bigint order_item_id PK, FK "tests in this tube"
  }
  LAB_RESULTS {
    bigint id PK
    bigint order_item_id FK
    bigint parameter_id FK
    varchar value
    varchar unit
    varchar flag "LOW, HIGH, CRITICAL"
    bigint entered_by FK
    datetime entered_at
    bigint verified_by FK "signatory"
    datetime verified_at
  }
  LAB_REPORTS {
    bigint id PK
    varchar report_no UK
    bigint lab_visit_id FK
    bigint file_id FK "PDF"
    datetime approved_at
    bigint approved_by FK
    int print_count
  }
  LAB_DELIVERIES {
    bigint id PK
    bigint report_id FK
    varchar channel "PRINT, WHATSAPP, DOCTOR"
    varchar to_address
    bigint message_id FK
    datetime at
    bigint by_user FK
    varchar status
  }
  LAB_OPEN_PACKS {
    bigint id PK
    bigint item_id FK "kit"
    bigint batch_id FK "lot"
    datetime opened_at
    bigint opened_by FK
    date use_by
    datetime closed_at
    varchar closed_reason
  }
  SERVICE_WORK {
    bigint id PK
    bigint order_item_id FK "ECG, injection, nebulization..."
    bigint performed_by FK
    datetime performed_at
    varchar notes
    bigint file_id FK "ECG strip"
  }

  ORDERS ||--o| LAB_VISITS : "lab work for"
  LAB_VISITS ||--|{ LAB_SAMPLES : "tubes"
  LAB_SAMPLES ||--|{ LAB_SAMPLE_ORDERS : "holds"
  ORDER_ITEMS ||--o{ LAB_SAMPLE_ORDERS : "tested in"
  ORDER_ITEMS ||--o{ LAB_RESULTS : "results"
  LAB_PARAMETERS ||--o{ LAB_RESULTS : "for parameter"
  LAB_VISITS ||--o{ LAB_REPORTS : "report"
  LAB_REPORTS ||--o{ LAB_DELIVERIES : "sent"
  MESSAGE_OUTBOX ||--o| LAB_DELIVERIES : "WhatsApp"
  ITEMS ||--o{ LAB_OPEN_PACKS : "kit opened"
  ORDER_ITEMS ||--o| SERVICE_WORK : "service done"
```

Lab kits are received, sent and counted by the **Store** tables (section 4). Using a kit writes a `stock_movements` row with `type = LAB_USE`.

---

## 8. IP — inpatient (Phase 8)

```mermaid
erDiagram
  ADMISSIONS {
    bigint id PK
    varchar ip_no UK
    bigint patient_id FK
    bigint op_visit_id FK
    bigint doctor_id FK
    bigint department_id FK
    datetime admitted_at
    date business_date
    varchar admission_type "PLANNED, EMERGENCY, DAY_CARE"
    text provisional_diagnosis
    varchar reason
    boolean mlc
    varchar attender_name
    varchar attender_relation
    varchar attender_phone
    varchar payer_type "CASH, TPA, INSURANCE, CORPORATE"
    bigint payer_id FK
    varchar policy_no
    varchar member_id
    decimal co_pay_pct
    date expected_discharge
    varchar status "ADMITTED, DISCHARGE_INITIATED, DISCHARGED"
    bigint final_bill_id FK
  }
  BED_STAYS {
    bigint id PK
    bigint admission_id FK
    bigint bed_id FK
    varchar category
    datetime from_at
    datetime to_at
    varchar reason "ADMIT, TRANSFER"
    bigint by_user FK
  }
  IP_CHARGES {
    bigint id PK
    bigint admission_id FK
    datetime at
    date business_date
    varchar charge_group "BED, NURSING, DOCTOR, PHARMACY, LAB, SERVICE"
    bigint tariff_id FK
    bigint item_id FK
    bigint batch_id FK
    varchar description
    decimal qty
    decimal rate
    decimal amount
    boolean non_payable
    varchar source "AUTO_BED, INDENT, LAB, MANUAL"
    bigint order_item_id FK
    bigint posted_by FK
    boolean reversed
    bigint bill_id FK "interim / final"
  }
  IP_INDENTS {
    bigint id PK
    varchar indent_no UK
    bigint admission_id FK
    bigint bed_id FK
    varchar priority
    datetime raised_at
    bigint raised_by FK "nurse"
    varchar status "RAISED, ISSUED, PARTIAL, RETURNED"
    datetime issued_at
    bigint issued_by FK "pharmacy"
  }
  IP_INDENT_ITEMS {
    bigint id PK
    bigint indent_id FK
    bigint item_id FK
    decimal qty_requested
    decimal qty_issued
    decimal qty_returned
  }
  IP_INDENT_ISSUES {
    bigint id PK
    bigint indent_item_id FK
    bigint batch_id FK
    decimal qty
    bigint movement_id FK
    bigint ip_charge_id FK
  }
  CLINICAL_NOTES {
    bigint id PK
    bigint admission_id FK
    varchar kind "ROUND, NURSING, VITALS"
    text text
    json vitals
    bigint by_user FK
    datetime at
  }
  CLAIMS {
    bigint id PK
    bigint admission_id FK
    bigint payer_id FK
    varchar preauth_no
    decimal preauth_amount
    varchar preauth_status
    decimal claimed_amount
    decimal approved_amount
    varchar claim_status "SUBMITTED, QUERY, APPROVED, SETTLED, REJECTED"
    datetime settled_at
  }
  DISCHARGES {
    bigint admission_id PK, FK
    datetime initiated_at
    bigint initiated_by FK
    varchar discharge_type "NORMAL, LAMA, REFERRED, DEATH"
    datetime expected_at
    boolean pharmacy_cleared
    boolean nursing_cleared
    boolean billing_cleared
    datetime discharged_at
    bigint discharged_by FK
  }

  PATIENTS ||--o{ ADMISSIONS : "admitted"
  OP_VISITS |o--o| ADMISSIONS : "from OP"
  ADMISSIONS ||--|{ BED_STAYS : "beds"
  BEDS ||--o{ BED_STAYS : "used"
  ADMISSIONS ||--o{ IP_CHARGES : "running charges"
  ADMISSIONS ||--o{ IP_INDENTS : "ward medicines"
  IP_INDENTS ||--|{ IP_INDENT_ITEMS : "lines"
  IP_INDENT_ITEMS ||--o{ IP_INDENT_ISSUES : "issued batches"
  IP_INDENT_ISSUES ||--|| STOCK_MOVEMENTS : "stock out"
  IP_INDENT_ISSUES ||--|| IP_CHARGES : "charged"
  ADMISSIONS ||--o{ CLINICAL_NOTES : "rounds and notes"
  ADMISSIONS ||--o| CLAIMS : "insurance"
  PAYERS ||--o{ CLAIMS : "pays"
  ADMISSIONS ||--o| DISCHARGES : "discharge"
  ADMISSIONS ||--o{ ORDERS : "ward lab and services"
  ADMISSIONS ||--o{ BILLS : "interim and final"
  ADMISSIONS ||--o{ PAYMENTS : "deposits"
```

The interim and final bills are `bills` rows (`IP_INTERIM`, `IP_FINAL`). Each `ip_charges` row points to the bill that included it, so nothing is billed twice.

---

## 9. Packages + MRD (Phase 9)

```mermaid
erDiagram
  PACKAGES {
    bigint id PK
    varchar code UK
    varchar name
    decimal price
    int validity_days
    decimal medicine_allowance
    text exclusions
    boolean active
  }
  PACKAGE_ITEMS {
    bigint package_id PK, FK
    bigint tariff_id PK, FK
    decimal qty_included
  }
  PATIENT_PACKAGES {
    bigint id PK
    bigint package_id FK
    bigint patient_id FK
    bigint admission_id FK
    bigint bill_id FK "package bill"
    datetime start_at
    datetime valid_until
    varchar status "ACTIVE, SETTLED, EXPIRED"
    decimal extras_amount
    datetime settled_at
    bigint settled_by FK
  }
  PACKAGE_USAGE {
    bigint id PK
    bigint patient_package_id FK
    bigint tariff_id FK
    bigint bill_item_id FK "billed at 0"
    decimal qty
    datetime used_at
  }
  MEDICAL_RECORDS {
    bigint id PK
    varchar mrd_no UK
    bigint patient_id FK
    varchar episode_type "IP, OP, DAY_CARE"
    bigint admission_id FK
    bigint op_visit_id FK
    text diagnosis
    varchar status "OPEN, CODED, FILED"
    varchar rack_location
    bigint coded_by FK
    datetime coded_at
  }
  RECORD_CODES {
    bigint id PK
    bigint record_id FK
    varchar code_system "ICD10, PROCEDURE"
    varchar code
    varchar description
    boolean primary_code
  }
  RECORD_DOCUMENTS {
    bigint record_id PK, FK
    bigint file_id PK, FK
    varchar doc_type
  }
  DISCHARGE_TEMPLATES {
    bigint id PK
    varchar name
    json sections "NABH AAC.14 sections"
    boolean active
  }
  DISCHARGE_SUMMARIES {
    bigint id PK
    bigint record_id FK
    bigint admission_id FK
    bigint template_id FK
    json sections
    varchar status "DRAFT, REVIEWED, FINAL"
    bigint prepared_by FK
    datetime prepared_at
    bigint reviewed_by FK
    datetime reviewed_at
    datetime finalized_at
    int print_count
  }
  MRD_RETRIEVALS {
    bigint id PK
    bigint record_id FK
    bigint requested_by FK
    varchar reason
    datetime requested_at
    bigint issued_by FK
    datetime issued_at
    datetime returned_at
    varchar status "REQUESTED, ISSUED, RETURNED"
  }

  PACKAGES ||--|{ PACKAGE_ITEMS : "includes"
  TARIFF ||--o{ PACKAGE_ITEMS : "service"
  PACKAGES ||--o{ PATIENT_PACKAGES : "sold"
  PATIENTS ||--o{ PATIENT_PACKAGES : "buys"
  PATIENT_PACKAGES ||--o{ PACKAGE_USAGE : "used"
  BILL_ITEMS ||--o| PACKAGE_USAGE : "billed at 0"
  PATIENTS ||--o{ MEDICAL_RECORDS : "records"
  ADMISSIONS ||--o| MEDICAL_RECORDS : "episode"
  MEDICAL_RECORDS ||--o{ RECORD_CODES : "ICD-10"
  MEDICAL_RECORDS ||--o{ RECORD_DOCUMENTS : "documents"
  FILES ||--o{ RECORD_DOCUMENTS : "file"
  MEDICAL_RECORDS ||--o| DISCHARGE_SUMMARIES : "summary"
  DISCHARGE_TEMPLATES ||--o{ DISCHARGE_SUMMARIES : "template"
  MEDICAL_RECORDS ||--o{ MRD_RETRIEVALS : "borrowed"
```

---

## 10. Reports (Phase 10)

Reports add **no tables**. They only read the tables above. If a report becomes slow, add a read-only copy of the database or a summary table, never a second source of truth.

---

## All tables by module

| Module | Tables | Count |
|---|---|---|
| Platform | roles, permissions, role_permissions, users, workstations, workstation_roles, allowed_networks, login_sessions, audit_logs, settings, number_sequences, business_days, files, notifications, notification_reads, message_outbox | 16 |
| Patient | patients | 1 |
| Masters | departments, doctors, doctor_schedules, referral_doctors, items, suppliers, stock_locations, tariff, tariff_history, lab_tests, lab_parameters, lab_test_kits, wards, beds, payers | 15 |
| Common boxes | orders, order_items, bills, bill_items, payments, shifts, shift_denominations, day_closings, day_closing_modes, stock_movements, stock_balances, approval_requests | 12 |
| Store | batches, grns, grn_items, grn_history, stock_requests, stock_request_items, stock_transfers, stock_transfer_items, stock_counts, stock_count_items, stock_adjustments | 11 |
| Pharmacy | pharmacy_returns, pharmacy_return_items, bill_cancellations | 3 |
| OP | op_visits, op_vitals, consultations, consultation_addenda | 4 |
| Lab + Services | lab_visits, lab_samples, lab_sample_orders, lab_results, lab_reports, lab_deliveries, lab_open_packs, service_work | 8 |
| IP | admissions, bed_stays, ip_charges, ip_indents, ip_indent_items, ip_indent_issues, clinical_notes, claims, discharges | 9 |
| Packages + MRD | packages, package_items, patient_packages, package_usage, medical_records, record_codes, record_documents, discharge_templates, discharge_summaries, mrd_retrievals | 10 |
| **Total** | | **89** |

## Where each prototype file goes

| Prototype `data/*.json` | Production table |
|---|---|
| users, roles | users, roles, permissions, role_permissions |
| audit-logs | audit_logs |
| settings, pharmacy-settings, hospital-settings, clinical-settings | settings (+ workstations, payers, discharge_templates from inside them) |
| notifications | notifications, notification_reads |
| messages | message_outbox |
| attachments | files |
| patients | patients |
| departments, doctors, referral-doctors | departments, doctors, doctor_schedules, referral_doctors |
| medicines, medicine-categories, lab-kits | items |
| batches, lab-lots | batches |
| suppliers, stock-locations | suppliers, stock_locations |
| service-tariff, hospital-services | tariff, tariff_history, lab_tests, lab_parameters, lab_test_kits |
| wards, beds | wards, beds |
| service-orders | orders, order_items (+ lab_results, service_work) |
| pharmacy-bills, pharmacy-bill-items, op-bills, hospital-bills, ip-bills, ip-interim-bills | bills, bill_items |
| payment-transactions, hospital-receipts | payments |
| shifts | shifts, shift_denominations |
| daily-closings, daily-closing-payments, hospital-closings | day_closings, day_closing_modes |
| stock-movements, lab-kit-movements | stock_movements (+ stock_balances) |
| discount-requests, hospital-requests | approval_requests |
| grns | grns, grn_items, grn_history |
| stock-requests, lab-indents | stock_requests, stock_request_items |
| stock-transfers | stock_transfers, stock_transfer_items |
| stock-counts, lab-kit-counts | stock_counts, stock_count_items |
| adjustments | stock_adjustments |
| pharmacy-returns, pharmacy-return-items | pharmacy_returns, pharmacy_return_items |
| bill-cancellations | bill_cancellations |
| lab-open-packs | lab_open_packs |
| op-visits | op_visits, op_vitals, consultations, consultation_addenda |
| lab-visits | lab_visits, lab_samples, lab_sample_orders, lab_reports, lab_deliveries |
| ip-admissions | admissions, clinical_notes, claims, discharges |
| ip-bed-stays | bed_stays |
| ip-charges | ip_charges |
| ip-indents | ip_indents, ip_indent_items, ip_indent_issues |
| packages, patient-packages | packages, package_items, patient_packages, package_usage |
| medical-records, mrd-retrievals, discharge-summaries | medical_records, record_codes, record_documents, mrd_retrievals, discharge_summaries |

The prototype is about 70% complete, so treat this as the starting design: confirm each module's tables in its Planning step before building it, and add columns through Flyway as needed.
