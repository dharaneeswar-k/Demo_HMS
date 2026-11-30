# Nallam HMS — OP & IP Field Guide

How a patient moves through **Outpatient (OP)** and **Inpatient (IP)** in the Nallam Hospital HMS prototype (`feature_s` branch): every step, who does it, which screen, which database records change, and which rules are confirmed or still open.

All patients, doctors, policies and amounts are **fictional demo data**.

**Source tags used in this guide**

| Tag | Meaning |
|---|---|
| **[CLIENT]** | Confirmed by the hospital: the OP walkthrough discussion and the confirmed fee and billing rules |
| **[DOC]** | Stated in the BRD v1.0 module list, `CONTRIBUTING.md`, the client review notes, or decided by the project team |
| **[DESIGN]** | How the prototype implements something the hospital has not specified. Changeable |
| **[CONFIRM]** | Still needs the hospital's answer before production |

---

## Contents

0. [Hospital words you need](#0-hospital-words-you-need)
1. [The whole journey](#1-the-whole-journey)
2. [What the hospital described](#2-what-the-hospital-described)
3. [Who does what](#3-who-does-what)
4. [Registration and the registration fee](#4-registration-and-the-registration-fee)
5. [OP visit and consultation](#5-op-visit-and-consultation)
6. [Consultation fee: the 48-hour rule](#6-consultation-fee-the-48-hour-rule)
7. [OP billing and exceptions](#7-op-billing-and-exceptions)
8. [OP → IP and Direct IP](#8-op--ip-and-direct-ip)
9. [Admission and beds](#9-admission-and-beds)
10. [Bed billing in 24-hour blocks](#10-bed-billing-in-24-hour-blocks)
11. [Daily treatment](#11-daily-treatment)
12. [Billing during the stay](#12-billing-during-the-stay)
13. [Insurance / TPA](#13-insurance--tpa)
14. [Discharge and final bill](#14-discharge-and-final-bill)
15. [Cash counter and approvals](#15-cash-counter-and-approvals)
16. [All status values](#16-all-status-values)
17. [Database and ER diagrams](#17-database-and-er-diagrams)
18. [Frontend → API → database](#18-frontend--api--database)
19. [Scenarios and edge cases](#19-scenarios-and-edge-cases)
20. [Confirmed, designed, still open](#20-confirmed-designed-still-open)
21. [Where it lives in the code](#21-where-it-lives-in-the-code)

---

## 0. Hospital words you need

| Term | Meaning |
|---|---|
| **OP (Outpatient)** | Sees a doctor and goes home the same day. No bed |
| **IP (Inpatient)** | Admitted, gets a bed, stays one or more nights |
| **Patient ID / UHID** | One permanent number per person (`NH-UH-026101`). Every visit, bill and admission hangs off it |
| **Registration fee** | One-time fee when a patient is registered for the first time |
| **OP visit** | One trip to one doctor on one day |
| **Token** | Queue number per doctor per day (`GM-012` = General Medicine, 12th) |
| **OP sheet** | Printout made after the consultation fee is paid; handed to the attendant at the doctor's room |
| **Free return** | Coming back to the same department within 48 hours of a paid consultation: no consultation fee |
| **Vitals** | BP, pulse, temperature, SpO₂, respiratory rate, weight, height |
| **Case sheet** | Doctor's note: complaints, history, examination, diagnosis, advice |
| **Rx (prescription)** | Medicines with dose (1 tab), frequency (1-0-1 = morning-afternoon-night), days |
| **Investigation** | A test the doctor orders: blood test, X-ray, ECG |
| **Direct IP** | Patient comes straight for admission (already told to get admitted) |
| **Bed category** | General ward, semi-private, private room, ICU. Each has a daily rate |
| **24-hour block** | Bed billing period counted from the admission time |
| **Advance deposit** | Money paid at admission, adjusted against the final bill; excess refunded |
| **Ward indent** | Nurse's request to the pharmacy for an admitted patient's medicines |
| **FEFO** | First Expiry, First Out: issue the batch that expires soonest |
| **Interim / final bill** | Bill so far during the stay / frozen bill at discharge |
| **Discharge summary** | Doctor's document: diagnosis, treatment, condition, medicines, follow-up |
| **TPA** | Third Party Administrator handling cashless insurance claims |
| **Pre-authorisation** | Insurer's approval of an amount |
| **Co-pay** | % of the claimable bill the patient pays even when insured |
| **Non-payable items** | Items insurers never cover (consumables, registration, attender food) |
| **LAMA / DAMA** | Left / Discharged Against Medical Advice |
| **MLC** | Medico-Legal Case (accident, assault, poisoning) |

---

## 1. The whole journey

```mermaid
flowchart TB
  REG["Reception: patient details, Patient ID, registration fee (first time only)"] --> DOC["Select an available doctor, fee shown"]
  DOC --> PAY["Pay consultation fee at reception (waived within 48 h in the same department)"] --> SHEET["OP sheet and token"]
  SHEET --> DISP["Name and token on display"] --> ATT["Hand OP sheet to attendant"]
  ATT --> CON["Doctor consultation"]
  CON -->|"prescription"| PHS["Pharmacy: collect medicines"]
  CON -->|"test e.g. ECG"| TB2["Pay test bill at reception, get receipt"] --> LAB["Lab: give receipt, get report"]
  CON -->|"done"| HOME(["Goes home"])
  CON -->|"stay here: OP to IP"| ADM["IP admission"]
  DIR(["Told to get admitted: Direct IP"]) --> ADM
  ADM --> BED["Bed allotted and deposit"] --> STAY["Daily treatment: rounds, nursing, indents"]
  STAY -->|"bed change"| TRF["Bed transfer"] --> STAY
  STAY --> DIN["Doctor initiates discharge"] --> CLR["Pharmacy and nursing clearance"]
  CLR --> FBL["Final bill: 24-hour block bed days"] --> SET["Settle: collect or refund"] --> OUT(["Discharged, bed to cleaning"])
```

| Stage | HMS module (BRD no.) | Main record | Typical time |
|---|---|---|---|
| Registration | 01 Patient Management | `patients` | once in a lifetime |
| OP visit, consultation, OP bill | 02 OP Management | `op_visits`, `op_bills` | 30 min – 3 h |
| Medicines at the counter | 04 Pharmacy | `pharmacy_bills` | 10 min |
| Admission to discharge | 03 IP Management | `ip_admissions` | 1–10 days |
| Ward medicines | 03 IP + 04 Pharmacy + 05 Store | `ip_indents`, `stock_movements` | daily |
| Discounts above limit | 09 Discount Approval | `hospital_requests` | minutes |
| Cash counter closing | 12 Shift | `hospital_closings` | end of day |

---

## 2. What the hospital described

**[CLIENT] OP walkthrough, in the hospital's order:**

1. Patient comes to **reception**; reception enters the details into the patient management system.
2. The OP bill is paid **at reception**: the doctor's consultation fee. A doctor master shows which doctors are **currently available**; reception selects the doctor and sees the fee.
3. Once the bill is paid, an **OP sheet** is generated.
4. The patient waits; their **name and token** appear on the display screen.
5. An **attendant** sits outside the doctor's room; the patient hands over the OP sheet and goes in.
6. The **doctor** examines and writes a **prescription**, sometimes a **test** (e.g. ECG).
7. Prescription → **pharmacy** → medicines.
8. Test → back to **reception / billing** → pay → receipt → give the receipt at the **lab** → report.
9. "Stay here" → OP converts to **IP** (bed given). Already told to get admitted → **Direct IP**.

**[CLIENT] Confirmed fee and billing rules:**

- **Registration fee**: mandatory at first registration only, never again for a registered patient, separate from the consultation fee, amount configurable.
- **Consultation fee**: waived if the patient returns to the same department within 48 hours; after 48 hours the fee applies.
- **IP bed billing**: 24-hour blocks; first completed 24 hours = 1 day; 8-hour threshold for extra time (client example: 5 extra hours = half day). The answers to the follow-up questions, given in this project:
  - extra time **up to and including 8 h = half day**, **more than 8 h = full day**;
  - a stay **shorter than 24 h follows the same 8-hour rule**;
  - on a **bed transfer**, a block is **split by the hours** spent in each bed category;
  - the 48 hours count from the **last paid consultation** in that department.

**Walkthrough vs prototype**

| What the hospital said | Prototype | Result |
|---|---|---|
| Reception enters details | Patient search / registration with Patient ID | Matched |
| Registration fee, first time only | One-time fee, own receipt, never charged again | Built |
| Fee paid at reception, available doctors with fee | Only doctors on duty today can be chosen; fee from doctor master | Built |
| OP sheet after payment | Printable only after payment; unpaid visits stay out of the queue | Built |
| Name and token on display | Token + patient name, full screen | Built |
| OP sheet to attendant | Paper step; the OP sheet says so | Built (wording) |
| Prescription → pharmacy | Case sheet + Rx; existing Pharmacy Sale | Matched |
| Test paid at counter, receipt to lab | Unpaid services bill → collected → receipt says "show at the lab" | Built |
| Lab report | Module 06 Lab, not built yet | Not built |
| 48-hour free return per department | Replaces the old 7-day follow-up | Built |
| 24-hour block bed billing | Replaces calendar-day billing | Built |
| OP → IP and Direct IP | Advise admission + admission wizard; "Direct IP" type | Built |
| Nurse vitals | Not mentioned by the hospital; optional. Dedicated *Vitals Queue* page for the nurse | Extra, optional |

---

## 3. Who does what

| Role | Login (demo) | OP work | IP work |
|---|---|---|---|
| Reception | `reception` | Register patient + registration fee, create visit + **consultation fee**, cancel a waiting visit | Admit + **initial deposit**, bed, transfer |
| Nurse | `nurse` | Vitals Queue: record vitals (optional) | Vitals & notes, indents, nursing clearance, bed cleaning |
| Doctor | `doctor` | Queue, case sheet, Rx, refer to IP | Rounds, initiate discharge, summary |
| Billing | `billing` | **Test and service payments**, **walk-in service bills**, refunds | **Additional deposits**, charges, **interim bills**, final bill, settlement, TPA |
| Pharmacy | `pharmacy` | Dispense prescribed medicines | Issue indents, ward returns, pharmacy clearance |
| Super Admin | `owner` | Everything, approvals above limits, closing verification, masters (doctors, tariff, beds, **fee and billing rules**) | |

**[CLIENT] Reception and Billing do different jobs.** Billing does not register patients, create OP visits or admit; Reception does not collect test / service payments, additional deposits or interim and final bills. Each of them closes **their own** hospital cash counter.

```mermaid
flowchart LR
  subgraph REC["Reception"]
    r1["Registration + registration fee"]
    r2["New OP visit + consultation fee"]
    r3["Admission + initial deposit"]
  end
  subgraph BIL["Billing"]
    b1["Test / service payments"]
    b2["Walk-in service bills"]
    b3["Additional deposits"]
    b4["Interim bills + collection"]
    b5["Final bill + settlement"]
    b6["Refunds, Insurance / TPA"]
  end
  r2 -->|"doctor orders a test"| b1
  r3 -->|"bill runs ahead of deposit"| b3
  REC --> C1["Reception cash closing"]
  BIL --> C2["Billing cash closing"]
  C1 --> V(["Super Admin verifies"])
  C2 --> V
```

All demo passwords are `demo123`. Dr. A. Ravichandran (`doctor`) is on duty every day, so an OP flow can be tested on any day.

---

## 4. Registration and the registration fee

**[CLIENT]** Mandatory at the **first** registration only. Never collected again. Separate from the consultation fee. The amount is **configurable** and **not yet agreed**, so it ships **unset**.

### How it works

| Situation | What happens |
|---|---|
| Fee not set (Super Admin left it empty) | Registration works without a fee; the page tells reception the amount is not set |
| Reception registers on **Patients → Register** | Fee panel shown; fee collected with registration in one step; own receipt |
| Registered from inside **New OP Visit** or **Admit Patient** | Fee marked **due**, then collected on that same screen as a separate line and receipt |
| Registered by **Pharmacy** (no hospital cash counter) | Fee marked **due**; collected at the first OP visit or admission, or from the patient profile |
| Patient already registered (fee paid) | Never charged again |
| Patient registered before the fee existed | Never charged (not applicable) |

```mermaid
flowchart TB
  S(["New patient registered"]) --> F{"Registration fee set?"}
  F -->|"no"| N["No fee. Record shows not applicable"]
  F -->|"yes"| C{"Registered by a cash role on the registration page?"}
  C -->|"yes"| P["Collect now: REG receipt, status PAID"]
  C -->|"no"| D["Status DUE"]
  D --> V{"First OP visit or admission"}
  V --> P2["Collected there as a separate line and receipt, status PAID"]
  D --> PR["Or collected from patient profile"]
```

**Example.** The Super Admin sets the fee to ₹100 (a test value; the real amount is not yet agreed). Kavya is new and comes for General Medicine. On New OP Visit the summary shows "Registration fee (one time) ₹100" and "Consultation (New) ₹400" — payable ₹500, with **two receipts**: `REG ₹100` and `OP ₹400`. Next week she comes back: no registration line, consultation only.

**Records**

| Table | Change |
|---|---|
| `patients` | INSERT; `registration` = { fee, status DUE/PAID, receipt_id, paid_at, paid_by } |
| `hospital_receipts` | INSERT kind PAYMENT, source `REG`, ref = patient |
| `audit_logs` | PATIENT_REGISTERED, REGISTRATION_FEE_PAID |

Printable: **Registration Fee Receipt** (patient profile → receipt link).

The **patient card** (barcode with the Patient ID) is part of Module 01. Scanning it finds the right patient instantly on New OP Visit and Admit Patient.

---

## 5. OP visit and consultation

### Swimlane

```mermaid
flowchart TB
  subgraph LP["Patient"]
    p1(["Arrives with family"])
    p2(["Sits, watches display for name and token"])
    p3(["Hands OP sheet to attendant, goes in"])
    p4(["Takes prescription to pharmacy"])
    p5(["Goes back to reception for test bill"])
    p6(["Gives receipt at lab, gets report"])
  end
  subgraph LR1["Reception or Billing"]
    r1{"Registered?"}
    r2["Enter details: new Patient ID"]
    r3["Select available doctor, fee shown"]
    r4{"What is due?"}
    r5["Collect registration fee (first time) and consultation fee: separate receipts"]
    r6["OP sheet and token generated"]
    r7["Collect test bill, print receipt"]
  end
  subgraph LD["Doctor"]
    d1["Call next token"]
    d2["Examine, prescribe, order tests"]
    d3{"Outcome?"}
  end
  subgraph LPH["Pharmacy"]
    f1["Dispense medicines"]
  end
  subgraph LN["Nurse, optional"]
    n1["Vitals"]
  end
  p1 --> r1
  r1 -->|"no"| r2 --> r3
  r1 -->|"yes"| r3
  r3 --> r4
  r4 -->|"fees due"| r5 --> r6
  r4 -->|"nothing due: free return"| r6
  r6 --> p2 --> p3 --> d1 --> d2 --> d3
  p2 -.->|"optional"| n1
  d3 -->|"medicines"| p4 --> f1
  d3 -->|"test e.g. ECG"| p5 --> r7 --> p6
  d3 -->|"stay here"| IPX(["Go to IP admission"])
```

### Step by step

| # | Who | Screen | What happens | Records |
|---|---|---|---|---|
| 1 | Reception | Patients / New OP Visit | Find or register the patient | INSERT `patients` (new only) |
| 2 | Reception | New OP Visit | Choose a doctor — only doctors available today; fee from doctor master; visit type decided by the 48-hour rule | SELECT `doctors`, earlier `op_visits` |
| 3 | Reception | New OP Visit | Collect what is due: registration fee (first time) and consultation fee, separate receipts. **OP sheet + token** generated | INSERT `op_visits`, `op_bills`, `hospital_receipts` (REG and OP) |
| 4 | System | Token display | Name + token shown | read only |
| 5 | Patient | (paper) | OP sheet to attendant | none |
| 6 | Nurse | Vitals Queue (`#/op/vitals`) | Picks the patient (fee-paid only, emergency first, then arrival) → *Record vitals* → Save. **Optional** | UPDATE `op_visits.vitals`, status → VITALS_DONE; INSERT `audit_logs` (OP_VITALS) |
| 7 | Doctor | Doctor Queue | Call next — only fee-paid visits are in the queue; emergency first | UPDATE status IN_CONSULTATION |
| 8 | Doctor | Case sheet | Diagnosis, prescription, tests, advice | UPDATE consultation |
| 9 | Doctor | Complete | Case sheet locks; tests become an unpaid bill | UPDATE COMPLETED; INSERT `op_bills` (SERVICES) |
| 10 | Pharmacy | Pharmacy Sale | Medicines | INSERT `pharmacy_bills`, `stock_movements` |
| 11 | Billing | Billing Desk → OP bills (or the visit page) | Collect the test bill; receipt says "show at the lab". Reception sees "Collected at the Billing counter" | INSERT `hospital_receipts` |
| 12 | Lab | Module 06 (not built) | Test and report | future |

### Queue rules [DESIGN]

- Only fee-paid visits join the queue. Emergency first, then token number.
- Skip moves a token 3 places back; the 3rd skip marks a no-show (can be put back).
- The display shows token **and patient name**, refreshed every 10 s.

### Nurse Vitals Queue [DESIGN, optional]

**Where:** log in as `nurse` → sidebar **Outpatient → Vitals Queue** (`#/op/vitals`). The Nurse home card *OP waiting for vitals*, the *Vitals Queue* tile and the sidebar badge open the same page. Super Admin can open it too.

```mermaid
flowchart TD
  A(["Reception collects fee"]) --> B["Visit WAITING, fee paid"]
  B --> C["Vitals Queue: To record list"]
  C --> D["Nurse clicks Record vitals"]
  D --> E{"Valid?"}
  E -->|"no"| D
  E -->|"yes"| F["Saved: status VITALS_DONE"]
  F --> G["Moves to Recorded list"]
  G --> H["Doctor sees vitals in queue and case sheet"]
  B -.->|"vitals are optional"| H
```

| Rule | Detail |
|---|---|
| Who is listed | Today's OP visits, all doctors, status WAITING **and consultation fee paid** (or free). Unpaid visits are counted as *Fee pending* but not listed |
| Order | Emergency first, then arrival time |
| Fields | BP (120/80), pulse, temperature °F, SpO₂, respiratory rate, weight, height, GRBS; BMI calculated |
| Checks | At least one vital; BP as systolic/diastolic; SpO₂ 50–100; temperature 90–110 °F |
| On save | `op_visits.vitals` with nurse and time; WAITING → VITALS_DONE; audit OP_VITALS; patient moves to *Recorded* |
| Edit | *Edit vitals* until the consultation ends |
| Optional | The doctor can call a fee-paid patient without vitals |
| Same logic everywhere | The pop-up is the same one used on the OP Desk, the visit page and the Doctor Queue; those buttons are hidden for unpaid visits |

---

## 6. Consultation fee: the 48-hour rule

**[CLIENT]** A return to the **same department** within **48 hours** is free. After 48 hours the consultation fee applies. The 48 hours count from the patient's **last paid consultation** in that department. A free return does not restart the window. This replaces the old 7-day follow-up per doctor.

```mermaid
flowchart TD
  S(["Patient + doctor chosen"]) --> E{"Emergency?"}
  E -->|"yes"| EM["EMERGENCY: emergency fee"]
  E -->|"no"| P{"Paid consultation in this department in the last 48 h?"}
  P -->|"yes"| FR["Free return: consultation fee 0"]
  P -->|"no"| SD{"Seen this doctor before?"}
  SD -->|"yes"| REV["REVISIT: doctor's revisit fee"]
  SD -->|"no"| NEW["NEW: doctor's new-visit fee"]
```

**Example.** Kumar pays ₹400 to General Medicine on Monday 10:00.

| Return time | Hours since paid visit | Fee |
|---|---|---|
| Tuesday 18:00 | 32 h | Free (no consultation fee) |
| Wednesday 09:00 | 47 h | Free |
| Wednesday 10:00 | 48 h | Free (48 h is included) |
| Wednesday 11:00 | 49 h | Revisit ₹250 |
| Tuesday, Orthopaedics | 24 h, different department | New ₹500 |

The 48 hours is a setting (Doctors, Beds & Tariff → Rules & payers).

**[CONFIRM]** Emergency visits are always charged in the prototype, even within 48 hours. After 48 hours the prototype keeps the existing revisit (seen this doctor before) vs new fee.

---

## 7. OP billing and exceptions

```mermaid
stateDiagram-v2
  [*] --> UNPAID : bill created
  [*] --> DISCOUNT_PENDING : discount above 10 pct
  DISCOUNT_PENDING --> UNPAID : Super Admin decides
  UNPAID --> PARTIALLY_PAID : part payment
  UNPAID --> PAID : full payment
  PARTIALLY_PAID --> PAID : balance paid
  UNPAID --> CANCELLED : visit cancelled, nothing paid
  PAID --> REFUND_PENDING : cancelled by staff
  PAID --> REFUND_APPROVED : cancelled by admin
  REFUND_PENDING --> REFUND_APPROVED : approved
  REFUND_PENDING --> PAID : rejected
  REFUND_APPROVED --> REFUNDED : cashier pays out
```

| Situation | What happens |
|---|---|
| Discount ≤ 10% | Allowed with a reason [DOC] |
| Discount > 10% | Bill held for Super Admin; visit stays out of the queue and no OP sheet until paid [DOC][CLIENT] |
| Free return (₹0) | OP sheet at once; no discount possible |
| Registration fee due | Collected first as its own receipt; the discount applies to the consultation only |
| Patient leaves before seeing the doctor | Cancel with reason; paid fee → refund request |
| Extra service (dressing, ECG) during a visit | Separate services bill on the same visit; paid at Billing |
| Test not done after payment | Billing cancels the test / walk-in bill with a reason → refund request → Super Admin approves → Billing pays it back in the same mode |

### Walk-in service bill [CLIENT scope, DESIGN screen]

For a **registered** patient who comes only for a service: ECG, injection, dressing, nebulisation, X-ray, or a test written on an **outside doctor's prescription**. No doctor visit, no token. Billing → **Walk-in Bill**.

| Step | Screen | What happens | Records |
|---|---|---|---|
| 1 | Walk-in Bill | Find the patient by name, Patient ID, mobile or patient card. Not registered → send to Reception first (Patient ID + registration fee) | SELECT `patients` |
| 2 | Walk-in Bill | Add services from the OP tariff (rates from the masters) | — |
| 3 | Walk-in Bill | Requested by: patient, or **outside doctor** (name required, prescription note optional) | — |
| 4 | Walk-in Bill | Discount: up to 10% with a reason; above it the bill waits for the Super Admin | `hospital_requests` (if > 10%) |
| 5 | Walk-in Bill | Collect now (Cash / UPI / Card) or later from the Billing Desk; print the receipt | INSERT `op_bills` (kind WALKIN, no visit), `hospital_receipts` |

> **Example.** Sathish comes with an outside prescription from Dr. S. Kumar for an ECG and an injection: ₹300 + ₹100 = ₹400, paid by UPI. Bill `OB-2026-…` (Walk-in services), no token. The ECG machine is down, so Billing cancels it with a reason → refund request → Super Admin approves → Billing pays ₹400 back by UPI from the Billing Desk.

---

## 8. OP → IP and Direct IP

| Route | Starts from | Admission type | Linked OP visit |
|---|---|---|---|
| OP → IP | Doctor clicks *Advise admission*; reception opens *Admit patient* from the visit | From OP (OP → IP) | yes, `op_visit_id` |
| Direct IP | Reception opens *Admit Patient* directly | Direct IP (or Emergency) | no |

```mermaid
flowchart LR
  c1["Doctor: advise admission + reason"] --> s1["Visit status REFERRED_IP, front office notified"] --> r1["Reception: Admit patient (prefilled)"] --> W(["Admission wizard"])
  D(["Direct IP"]) --> W
```

---

## 9. Admission and beds

```mermaid
flowchart LR
  subgraph AR["Reception or Billing"]
    a1["1 Patient, consultant, diagnosis, attender"] --> a2["2 Bed category and bed"] --> a3{"3 Payer?"}
    a3 -->|"Self"| a4["Advance deposit (+ registration fee if due)"]
    a3 -->|"Insurance"| a5["TPA, insurer, policy, co-pay, pre-auth"] --> a4
    a3 -->|"Corporate"| a6["Company, employee ID, credit limit"] --> a4
    a4 --> a7["Admit"]
  end
  a7 --> S["Admission record, bed stay opened, admission charge, receipts, notify nurse and doctor"]
  S --> P["Prints: admission form, wristband, deposit receipt"]
```

| Table | Change |
|---|---|
| `ip_admissions` | INSERT (patient, doctor, op_visit_id nullable, type, payer, status ADMITTED) |
| `ip_bed_stays` | INSERT (bed, category, from_at, to_at NULL) |
| `ip_charges` | INSERT admission & registration charge ₹500 (non-payable) |
| `hospital_receipts` | INSERT `REG` (if the registration fee is due) and `DEPOSIT` |
| `ip_preauth` | INSERT stage PREAUTH_PENDING (insurance) |

A bed's "occupied" status is **derived**: is there an open bed stay for an open admission?

```mermaid
stateDiagram-v2
  [*] --> AVAILABLE
  AVAILABLE --> OCCUPIED : admit or transfer in
  RESERVED --> OCCUPIED : admit
  AVAILABLE --> RESERVED : reserve
  RESERVED --> AVAILABLE : release
  AVAILABLE --> BLOCKED : block for repair
  BLOCKED --> AVAILABLE : unblock
  OCCUPIED --> CLEANING : discharge or transfer out
  CLEANING --> AVAILABLE : nurse marks ready
```

| Category | Bed / day | Nursing / day | Suggested advance |
|---|---|---|---|
| General ward | ₹800 | ₹300 | ₹5,000 |
| Semi-private | ₹1,500 | ₹400 | ₹10,000 |
| Private room | ₹2,800 | ₹500 | ₹15,000 |
| ICU | ₹6,000 | ₹1,200 | ₹25,000 |

These are demo rates. **[CONFIRM]** the real rates, and whether nursing is charged separately.

---

## 10. Bed billing in 24-hour blocks

**[CLIENT]** This replaces calendar-day billing.

1. Count from the **admission time**.
2. Every **completed 24 hours = 1 day**.
3. Leftover time after the completed blocks, or a stay shorter than 24 hours:
   - **up to and including 8 hours → half day**
   - **more than 8 hours → full day**
4. **Bed transfer:** each block is shared between bed categories **by the hours spent in each**, so a block is never charged twice.
5. Nursing is charged on the same days as the bed. The figures are frozen when the final bill is made.

```mermaid
flowchart TD
  A(["Admission time to bill time = total hours"]) --> B["Completed 24 h blocks: 1 day each"]
  B --> C{"Hours left over?"}
  C -->|"none"| T(["Total days"])
  C -->|"up to 8 h"| H["+ half day"] --> T
  C -->|"more than 8 h"| F["+ 1 day"] --> T
  T --> S["Each block shared between bed categories by hours"]
```

**Examples (general ward, bed + nursing ₹1,100/day)**

| Stay | Days charged | Bed + nursing |
|---|---|---|
| 6 h | 0.5 | ₹550 |
| 10 h | 1 | ₹1,100 |
| 24 h | 1 | ₹1,100 |
| 24 h + 5 h (client example) | 1.5 | ₹1,650 |
| 24 h + 8 h | 1.5 | ₹1,650 |
| 24 h + 9 h | 2 | ₹2,200 |
| 48 h | 2 | ₹2,200 |
| 58 h | 3 | ₹3,300 |

**Transfer example.** Lakshmi is admitted Monday 08:00 to the ICU, transferred Tuesday 14:00 (after 30 h) to semi-private, and the final bill is made Wednesday 18:00 (58 h).

| Block | Hours | ICU share | Semi-private share |
|---|---|---|---|
| 1: 0–24 h | 24 h in ICU | 1 | 0 |
| 2: 24–48 h | 6 h ICU + 18 h semi | 0.25 | 0.75 |
| Leftover: 48–58 h | 10 h (more than 8 h → 1 day) in semi | 0 | 1 |
| **Total** | 3 days | **1.25 days** | **1.75 days** |

ICU 1.25 × (6,000 + 1,200) = ₹9,000 and semi-private 1.75 × (1,500 + 400) = ₹3,325, so **room & nursing = ₹12,325**.

```mermaid
sequenceDiagram
  actor Nurse
  participant UI as Folio screen
  participant SVC as transferBed()
  participant DB as Database
  Nurse->>UI: Transfer ICU-02 to SP-103A, reason
  UI->>SVC: transferBed(admissionId, bedId, reason)
  SVC->>DB: UPDATE current ip_bed_stays SET to_at = now
  SVC->>DB: UPDATE beds ICU-02 state = CLEANING
  SVC->>DB: INSERT ip_bed_stays (SP-103A, from_at = now)
  SVC->>DB: INSERT audit_logs IP_BED_TRANSFER
```

The thresholds are settings (Rules & payers): **Extra time up to (hours) = half day**, default 8.

---

## 11. Daily treatment

```mermaid
flowchart LR
  d1["Doctor round note"] -->|"auto"| b1["DOCTOR visit charge"]
  d2["Doctor orders tests or procedures"] --> b2["INVESTIGATION or PROCEDURE charge"]
  n2["Nurse raises ward indent"] --> p1["Pharmacy issues FEFO"] -->|"IP_ISSUE stock movement"| b3["PHARMACY lines at MRP"]
  p2["Pharmacy receives ward return"] -->|"IP_RETURN stock movement"| b4["Credit line"]
  n3["Nurse posts nursing services"] --> b5["SERVICE charge"]
```

**[DOC]** IP medicines go through a ward indent posted to the IP bill, never the pharmacy counter. Stock changes only through stock movements.

```mermaid
stateDiagram-v2
  [*] --> RAISED : nurse sends, Routine or STAT
  RAISED --> ISSUED : pharmacy issues all
  RAISED --> PARTIAL : some items short
  RAISED --> CANCELLED : with reason
```

---

## 12. Billing during the stay

| Charge source | Bill group | Stored? |
|---|---|---|
| Bed rent | Room & bed | calculated (24-hour blocks) |
| Nursing care | Nursing care | calculated (24-hour blocks) |
| Doctor round | Doctor visits | `ip_charges` |
| Ward indent / return | Pharmacy | `ip_charges` (+ / −) |
| Tests | Investigations | `ip_charges` |
| OT, surgeon, procedures | Procedures & OT | `ip_charges` |
| Admission, MRD, oxygen, diet | Other services | `ip_charges` |

Charges are never deleted; a wrong charge is **reversed** with a reason. Low deposit: patient balance > ₹3,000 → red flag → Billing collects an **additional deposit** (Billing Desk → Deposits) or makes an interim bill.

### Interim bill [CLIENT scope, DESIGN rules]

A bill while the patient is still admitted, so a long stay is paid as it goes. Billing → Billing Desk → **Interim bills**, or the patient folio → **Interim bill**.

```mermaid
flowchart TD
  A(["Patient admitted, charges running"]) --> B["Charges up to now (bed and nursing in 24-hour blocks)"]
  B --> C["minus payer share (insurance / company)"]
  C --> D["= patient share"]
  D --> E["minus everything paid so far (deposits, payments, refunds)"]
  E --> F{"Anything due?"}
  F -->|"no"| G["Refused: print the Interim statement instead"]
  F -->|"yes"| H["Interim bill INT-… DUE"]
  H --> I["Collect now or in parts"]
  I --> J["PAID"]
  H -.->|"newer interim bill"| K["SUPERSEDED"]
  H -.->|"final bill made"| L["CLOSED"]
```

| Rule | Detail |
|---|---|
| What it shows | Charges by group up to now, payer share, patient share, paid before, **due on this bill**, paid on this bill, balance |
| Payments | IP receipts on the admission (`interim_bill_id` set), so the **final bill counts them** — nothing is charged twice |
| Part payment | Allowed; status PARTIALLY_PAID until the balance is paid |
| New interim bill | Replaces an open one (SUPERSEDED); the new one includes everything still owed |
| Final bill | Closes any open interim bill (CLOSED) |
| Nothing due | Refused; the folio's **Interim statement** prints the running bill |

> **Example.** Rajesh Gowda (fictional), self-pay. Charges so far ₹43,281; paid deposit ₹15,000 → interim bill **₹28,281 due**. He pays ₹14,141 today (part) and ₹14,140 tomorrow → PAID. Running balance is now ₹0; at discharge the final bill adds only the charges after that, minus all ₹43,281 already paid.

---

## 13. Insurance / TPA

**[DOC]** Payer split, no live insurer integration.

```mermaid
stateDiagram-v2
  [*] --> PREAUTH_PENDING : form sent at admission
  PREAUTH_PENDING --> APPROVED : insurer approves amount
  PREAUTH_PENDING --> REJECTED : treat as self-pay
  APPROVED --> ENHANCEMENT_PENDING : bill crossing approval
  ENHANCEMENT_PENDING --> APPROVED : higher amount
  APPROVED --> FINAL_APPROVED : final bill and summary sent
  FINAL_APPROVED --> CLAIM_SUBMITTED : after discharge
  CLAIM_SUBMITTED --> CLAIM_SETTLED : money received
```

```
claimable    = net bill − non-payable items
co-pay       = claimable × co-pay %
insurer pays = min(approved amount, claimable − co-pay)
patient pays = net bill − insurer pays
```

---

## 14. Discharge and final bill

```mermaid
flowchart TB
  x1["Doctor initiates discharge"] --> x2["Pharmacy clearance"]
  x1 --> x3["Nursing clearance"]
  x1 --> x5["Doctor finalises discharge summary"]
  x2 --> x6["Billing makes final bill: 24-hour blocks frozen"]
  x3 --> x6
  x6 --> x7{"Discount above 10 pct?"}
  x7 -->|"yes"| x8["Super Admin decides"] --> x9
  x7 -->|"no"| x9{"Insurance?"}
  x9 -->|"yes"| x10["Record TPA final approval"] --> x11
  x9 -->|"no"| x11{"Balance?"}
  x11 -->|"due"| x12["Collect"]
  x11 -->|"excess deposit"| x13["Refund"]
  x12 --> x14["Discharge patient, bed to CLEANING"]
  x13 --> x14
  x5 --> x14
```

```mermaid
stateDiagram-v2
  [*] --> ADMITTED
  ADMITTED --> DISCHARGE_INITIATED : doctor initiates
  DISCHARGE_INITIATED --> ADMITTED : discharge cancelled
  DISCHARGE_INITIATED --> BILL_FINALISED : final bill made
  BILL_FINALISED --> DISCHARGE_INITIATED : bill re-opened by admin
  BILL_FINALISED --> DISCHARGED : all five checks done
```

**Worked final bill (insured).** Lakshmi from section 10 — Star Health via Medi Assist, co-pay 10%, approved ₹25,000, deposit ₹5,000.

| Group | Detail | Amount |
|---|---|---|
| Room & nursing | ICU 1.25 d + semi-private 1.75 d (24-hour blocks) | ₹12,325 |
| Doctor visits | 3 rounds × ₹500 | ₹1,500 |
| Investigations | CBC, RFT, ECG | ₹1,250 |
| Pharmacy | medicines ₹3,000 + consumables ₹450 (non-payable) | ₹3,450 |
| Other services | admission ₹500 + MRD ₹200 (non-payable) | ₹700 |
| **Net bill** | | **₹19,225** |

```
non-payable   = 450 + 500 + 200            = ₹1,150
claimable     = 19,225 − 1,150              = ₹18,075
co-pay 10%    = 18,075 × 10%                = ₹1,807.50
insurer pays  = min(25,000, 18,075 − 1,807.50) = ₹16,267.50
patient pays  = 19,225 − 16,267.50          = ₹2,957.50
deposit ₹5,000 → refund ₹2,042.50
```

---

## 15. Cash counter and approvals

- **Hospital cash closing** per cashier per day: expected = opening float + receipts − refunds, per mode. Includes **registration fees**, OP fees, IP deposits, settlements and refunds, separate from the pharmacy counter.
- UPI / card / other can be **net negative** on a day when refunds exceed receipts (e.g. deposits refunded by UPI). Cash cannot be negative.
- After closing, no more receipts that day; the Super Admin verifies or re-opens.
- **Billing approvals**: discounts above 10% (OP, walk-in or IP) and refunds of paid OP, test and walk-in bills.
- **Who closes what [CLIENT]**: Reception closes the Reception counter (registration fees, consultation fees, initial deposits); Billing closes the Billing counter (tests, walk-ins, additional deposits, interim and final payments, refunds). The closing lists every receipt by name (e.g. *Walk-in services payment*, *Interim bill payment*).

### Billing Dashboard, Billing Desk and Bill Register

| Screen | Purpose |
|---|---|
| **Billing Dashboard** (`#/billing`) | Five worklists at a glance (OP bills to collect, additional deposits, interim bills, final bills, refunds), *Needs attention*, today's hospital collections by type, my counter, my receipts |
| **Billing Desk** (`#/billing/desk`) | Tabs **OP bills · Deposits · Interim bills · Final bills · Refunds**, each row with its action: Collect, Collect deposit, Make interim bill, Make final bill / Settle, Pay refund |
| **Walk-in Bill** (`#/billing/walkin`) | Section 7 |
| **Bill Register** (`#/billing/bills`) | All bills and receipts; search by bill / receipt no., patient name, Patient ID or mobile; date and type filters; CSV; reprint any bill or receipt |

```mermaid
flowchart LR
  D["Billing Dashboard"] --> K["Billing Desk"]
  K --> O["OP bills: Collect"]
  K --> P["Deposits: Collect deposit"]
  K --> I["Interim: Make / Collect"]
  K --> F["Final bills: Make / Settle"]
  K --> R["Refunds: Pay"]
  O --> G["Bill Register: search, reprint"]
  P --> G
  I --> G
  F --> G
  R --> G
  G --> C(["Billing cash closing"])
```

---

## 16. All status values

| Entity | Statuses |
|---|---|
| Patient registration fee | (none) → DUE → PAID |
| OP visit | WAITING → (VITALS_DONE, optional) → IN_CONSULTATION → COMPLETED / REFERRED_IP; NO_SHOW, CANCELLED. Unpaid fee = "Fee pending — not in queue" |
| OP visit type | NEW, REVISIT, FOLLOW_UP (free return within 48 h), EMERGENCY |
| OP bill (kind CONSULTATION, SERVICES, WALKIN) | UNPAID, PARTIALLY_PAID, PAID, DISCOUNT_PENDING, REFUND_PENDING, REFUND_APPROVED, REFUNDED, CANCELLED |
| IP interim bill | DUE → PARTIALLY_PAID → PAID; SUPERSEDED (newer interim bill), CLOSED (final bill made) |
| Bed | AVAILABLE, OCCUPIED (derived), CLEANING, RESERVED, BLOCKED |
| Admission | ADMITTED → DISCHARGE_INITIATED → BILL_FINALISED → DISCHARGED |
| Ward indent | RAISED → ISSUED / PARTIAL / CANCELLED |
| Pre-auth | PREAUTH_PENDING → APPROVED ⇄ ENHANCEMENT_PENDING → FINAL_APPROVED; REJECTED |
| IP final bill | DISCOUNT_PENDING / AWAITING_TPA → PENDING_SETTLEMENT → SETTLED; CANCELLED if re-opened |
| Billing request | PENDING → APPROVED / REJECTED |
| Cash closing | SUBMITTED → VERIFIED (or re-opened) |

---

## 17. Database and ER diagrams

The prototype stores each table as a JSON collection (some child rows nested). The diagrams show the normalised MySQL design.

```mermaid
erDiagram
  ROLES ||--o{ USERS : "grants"
  USERS ||--o| DOCTORS : "doctor login"
  DEPARTMENTS ||--o{ DOCTORS : "has"
  WARDS ||--o{ BEDS : "contains"
  PATIENTS ||--o| PATIENT_REGISTRATION_FEES : "one-time fee"
  PATIENTS { string id PK  string uhid UK  string name  string phone }
  PATIENT_REGISTRATION_FEES { string patient_id PK  decimal fee  string status  string receipt_id FK }
  DOCTORS { string id PK  string department_id FK  string user_id FK  decimal fee_new  decimal fee_revisit  decimal ip_visit_fee }
  SERVICES { string id PK  string code UK  string category  decimal rate  bool non_payable }
  BEDS { string id PK  string ward_id FK  string code UK  string category  string state }
```

```mermaid
erDiagram
  PATIENTS ||--o{ OP_VISITS : "makes"
  DOCTORS ||--o{ OP_VISITS : "sees"
  DEPARTMENTS ||--o{ OP_VISITS : "48 h rule per department"
  OP_VISITS ||--o{ OP_PRESCRIPTION_ITEMS : "prescribes"
  OP_VISITS ||--o{ OP_INVESTIGATION_ORDERS : "orders"
  OP_VISITS ||--|{ OP_BILLS : "billed by"
  OP_BILLS ||--|{ OP_BILL_LINES : "has"
  OP_BILLS ||--o{ HOSPITAL_RECEIPTS : "paid by"
  OP_VISITS { string id PK  string patient_id FK  string doctor_id FK  string department_id FK  datetime at  int token_no  string visit_type  string status }
  PATIENTS ||--o{ OP_BILLS : "walk-in bills (no visit)"
  OP_BILLS { string id PK  string visit_id FK "null for WALKIN"  string patient_id FK  string kind "CONSULTATION SERVICES WALKIN"  string referral_doctor  decimal total  string status }
```

```mermaid
erDiagram
  PATIENTS ||--o{ IP_ADMISSIONS : "admitted as"
  OP_VISITS |o--o| IP_ADMISSIONS : "referred"
  IP_ADMISSIONS ||--|{ IP_BED_STAYS : "occupies"
  BEDS ||--o{ IP_BED_STAYS : "used in"
  IP_ADMISSIONS ||--o{ IP_CHARGES : "charged"
  IP_ADMISSIONS ||--o{ IP_INDENTS : "requests"
  IP_INDENTS ||--|{ IP_INDENT_ITEMS : "lists"
  IP_INDENT_ITEMS ||--o{ IP_INDENT_ISSUES : "issued from"
  IP_INDENT_ISSUES ||--|| STOCK_MOVEMENTS : "creates"
  IP_ADMISSIONS ||--o| IP_PREAUTH : "insurance"
  IP_ADMISSIONS ||--o{ IP_INTERIM_BILLS : "interim bills"
  IP_INTERIM_BILLS ||--o{ HOSPITAL_RECEIPTS : "paid by"
  IP_ADMISSIONS ||--o{ IP_BILLS : "final bill"
  IP_BILLS ||--|{ IP_BILL_LINES : "snapshot"
  IP_ADMISSIONS ||--o{ HOSPITAL_RECEIPTS : "deposits, settlements"
  IP_ADMISSIONS { string id PK  string patient_id FK  string op_visit_id FK  datetime admitted_at  string admission_type  string status }
  IP_BED_STAYS { string id PK  string admission_id FK  string bed_id FK  datetime from_at  datetime to_at }
  IP_INTERIM_BILLS { string id PK  string admission_id FK  datetime up_to  decimal gross  decimal patient_share  decimal paid_before  decimal due  string status }
```

```mermaid
erDiagram
  USERS ||--o{ HOSPITAL_RECEIPTS : "collects"
  USERS ||--o{ HOSPITAL_CLOSINGS : "closes counter"
  HOSPITAL_RECEIPTS { string id PK  string kind  string source  string patient_id FK  string op_bill_id FK  string admission_id FK  string interim_bill_id FK  string mode  decimal amount }
  HOSPITAL_CLOSINGS { string id PK  date business_date  string cashier_id FK  json expected  json actual  string status }
  HOSPITAL_REQUESTS { string id PK  string type  string op_bill_id FK  string ip_bill_id FK  decimal amount  string status }
```

`hospital_receipts.source`: `REG` (registration fee), `OP`, `IP`. Bed charges have no table: they are calculated from `ip_bed_stays` with the 24-hour block rule and copied into `ip_bill_lines` at the final bill.

---

## 18. Frontend → API → database

```mermaid
flowchart LR
  subgraph NOW["Prototype today"]
    U1["Screens: modules/op-*.js, ip-*.js, patients.js"] --> S1["Business rules: op.js, ip.js, clinical.js"]
    S1 --> R1["Pure rules: clinical-rules.js"]
    S1 --> D1["data-service.js store.transaction()"] --> L1[("localStorage JSON")]
  end
  subgraph NEXT["Production target"]
    U2["Same screens"] -->|"fetch JSON"| A2["REST API"] --> S2["Spring services @Transactional"] --> M2[("MySQL")]
  end
```

```mermaid
sequenceDiagram
  actor Rec as Reception
  participant FE as Browser
  participant API as REST API
  participant SVC as OpVisitService
  participant DB as MySQL
  Rec->>FE: patient + available doctor + payment
  FE->>API: POST /api/op/visits
  API->>SVC: createVisit(cmd, user)
  SVC->>DB: BEGIN
  SVC->>DB: SELECT last paid visit in department (48 h rule)
  SVC->>DB: SELECT MAX(token_no) FOR UPDATE
  SVC->>DB: INSERT op_visits, op_bills, op_bill_lines
  SVC->>DB: INSERT hospital_receipts REG (if due) and OP
  SVC->>DB: COMMIT
  API-->>FE: 201 Created, token GM-016
```

| Method | Endpoint | JS function today |
|---|---|---|
| POST | `/api/patients` | `registerPatient` (+ registration fee) |
| POST | `/api/patients/{id}/registration-fee` | `payRegistrationFee` |
| POST | `/api/op/visits` | `op.createVisit` |
| GET | `/api/op/queue?doctorId=&date=` | `op.doctorQueue` |
| POST | `/api/op/visits/{id}/call` · `/complete` · `/cancel` | `callVisit`, `completeVisit`, `cancelVisit` |
| POST | `/api/ip/admissions` | `ip.admit` |
| GET | `/api/ip/admissions/{id}/bill` | `ip.billLines` (24-hour blocks) |
| POST | `/api/ip/admissions/{id}/transfer` · `/deposits` · `/charges` | `transferBed`, `addDeposit`, `postCharge` |
| POST | `/api/ip/indents/{id}/issue` | `issueIndent` |
| POST | `/api/billing/walkin-bills` | `op.createWalkinBill` |
| POST | `/api/op/bills/{id}/payments` · `/cancel` · `/refund` | `collectOpBill`, `cancelOpBill`, `payOpRefund` |
| POST | `/api/ip/admissions/{id}/interim-bills` · `/api/ip/interim-bills/{id}/payments` | `ip.createInterimBill`, `ip.collectInterim` |
| GET | `/api/billing/worklist?tab=` · `/api/billing/bills?q=&from=&to=&type=` · `/api/billing/receipts?…` | `hospital-billing.js` worklists, `billRows`, `receiptRows` |
| POST | `/api/ip/admissions/{id}/final-bill` · `/settle` · `/discharge` | `finaliseBill`, `settleBill`, `completeDischarge` |

---

## 19. Scenarios and edge cases

| Scenario | Handling | |
|---|---|---|
| First-time patient | Registration fee (if set) + consultation, separate receipts | [CLIENT] |
| Returning patient | Never a second registration fee | [CLIENT] |
| Return to same department within 48 h | No consultation fee | [CLIENT] |
| Return after 48 h / other department | Consultation fee applies | [CLIENT] |
| Registered by pharmacy | Registration fee due; collected at first OP visit or admission, or from the profile | [DESIGN] [CONFIRM] |
| Doctor not available today | Greyed out on New OP Visit | [CLIENT] |
| Discount awaiting approval | Not in queue; OP sheet after payment | [CLIENT] |
| Stay under 24 h | 8-hour rule: up to 8 h half day, more = 1 day | [CLIENT] |
| ICU → ward mid-block | Block split by hours in each bed | [CLIENT] |
| Wrong charge | Reverse with reason (kept in history) | [DESIGN] |
| Walk-in, not registered | Sent to Reception for a Patient ID first | [CLIENT] |
| Walk-in on an outside prescription | Outside doctor's name required on the bill | [DESIGN] |
| Paid test not done | Cancel bill → refund request → Super Admin → Billing pays | [DESIGN] |
| Long stay, bill growing | Interim bill; part payments allowed; counted in the final bill | [CLIENT scope] [DESIGN] |
| Interim bill when deposits cover the share | Refused; print the Interim statement | [DESIGN] |
| Insurance rejected | Treated as self-pay | [DESIGN] |
| LAMA / death / MLC | Discharge type / MLC flag; process | [CONFIRM] |
| Lab results, packages | Modules 06 and 10, not built | [DOC] |

---

## 20. Confirmed, designed, still open

**Confirmed by the hospital [CLIENT]**
- OP walkthrough order (section 2)
- Registration fee: first registration only, separate, configurable
- 48-hour free return to the same department; counted from the last paid consultation
- 24-hour block bed billing; leftover up to 8 h = half day, more = full day; same rule under 24 h; transfers split by hours
- OP → IP and Direct IP
- Reception / Billing split (section 3); each cashier closes their own counter; walk-ins must be registered at Reception first

**Documented [DOC]**
- BRD modules 02 and 03 scope; one shared patient list; IP medicines via ward indent; stock via movements; 10% discount limit; Doctor/Nurse/Billing roles; TPA split without live integration

**Designed in the prototype [DESIGN]**
- Visit queue rules, case sheet lock, tests as unpaid services bill, derived bed occupancy, charges reversed not deleted, FEFO issue and ward returns, five-check discharge, separate hospital receipt ledger

**Still open [CONFIRM]**
- **Registration fee amount** (ships unset)
- Registration done at the **pharmacy counter**: fee collected later at the first OP/IP visit (current design) or not charged
- Emergency visits within 48 h: charged (current) or free
- After 48 h: keep revisit vs new fee (current) or one fee
- Full name or initials on the public display
- Doctor availability by day only (current) or also by OP hours / leave
- Keep or remove the nurse vitals step
- Real bed rates, nursing charge, deposits; room-rent GST above ₹5,000/day
- Discount limit for OP/IP; refund approver; TPA / insurer / non-payable lists
- LAMA, death, MLC, credit discharge; discharge summary format (NABH)
- How often interim bills are raised (every N days or on demand — current: on demand)
- Walk-in services and price list for outside prescriptions (current: OP tariff)

---

## 21. Where it lives in the code

| Concern | File |
|---|---|
| Pure rules: 24-hour bed blocks, 48-hour visit policy, payer split, pricing | `assets/js/clinical-rules.js` |
| Masters, receipts, **registration fee**, requests, cash closing | `assets/js/clinical.js` |
| Patient registration (calls the registration fee) | `assets/js/patients.js`, `assets/js/modules/patients.js` |
| OP transactions | `assets/js/op.js` |
| IP transactions | `assets/js/ip.js` |
| OP screens | `modules/op-desk.js`, `op-visit.js` (incl. registration receipt), `op-queue.js` |
| IP screens | `modules/ip-beds.js`, `ip-admit.js`, `ip-folio.js`, `ip-indents.js`, `ip-tpa.js`, `ip-discharge.js` |
| Rules & masters (fee, 48 h, 8 h settings) | `modules/clinical-masters.js` |
| Cash closing, approvals | `modules/hospital-cash.js` |
| Billing worklists, register search | `assets/js/hospital-billing.js` |
| Billing screens | `modules/billing-desk.js` (dashboard, desk), `billing-walkin.js` (walk-in, bill page), `billing-register.js` (register, prints), `billing-actions.js` (collect, refund, interim dialogs) |
| Seed data | `tools/generate-clinical.mjs` → `data/*.json` |

**Learning path:** click through the prototype once per role → read `clinical-rules.js` (`opVisitPolicy`, `bedDayPlan`, `bedChargeLines`) → read `op.createVisit`, `ip.admit`, `ip.finaliseBill` → map them to the ER diagrams.
