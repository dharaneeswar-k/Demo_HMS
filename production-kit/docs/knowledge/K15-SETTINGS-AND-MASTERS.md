# K15 — Settings and master data

Settings are **business configuration the owner can change** (stored in the `settings` table, typed, cached, audited on change). They are **not** environment variables (those are in `docs/ai/12-CONFIG-ENV-ASSETS.md`). Every default below comes from the prototype; values marked [CONFIRM] must be checked with the client before go-live.

Rules:
- Each setting has a key, type, default, min/max, who may change it, and a description. Defined in one Java enum/record (`SettingKey`), seeded by Flyway.
- Changing a setting writes `HOSPITAL_SETUP_CHANGED` with old → new.
- Code never hard-codes these numbers; it reads `SettingsService`.

## 1. Hospital (Settings, owner)
| Key | Default | Notes |
|---|---|---|
| hospital.name / tagline / city / logo | Nallam Hospital / Hospital Management System / Hosur, Tamil Nadu / none | Letterheads, receipts |
| hospital.address, phone, GSTIN, drugLicence, establishmentRegNo | blank / sample | [CONFIRM] real values |
| users.maxAccounts | 10 | licence [CLIENT] |
| files.maxSizeMB | 5 (lab prescriptions 8) | |
| files.maxDeliveryPhotos | 10 | GRN |
| network.restrictStaff | true | allowed IPs list |
| network.ownerAnywhere | true | |
| network.allowed[] | label, address (IP or CIDR), active | `network.manage` |
| workstations.enforce | false | list in K01 §8 |

## 2. Store and stock
| Key | Default |
|---|---|
| stock.expiryThresholdDays | 90 |
| stock.criticalExpiryDays | 30 |
| stock.lowStockBasis | REORDER_LEVEL |
| approval.ownerApprovalForExpiredOrShortDated | true |
| approval.shortDatedDays | 30 |
| approval.discrepancyPctThreshold | 10 |
| approval.highValueThreshold | 2,50,000 |
| approval.adjustmentQtyThreshold | 50 |
| approval.adjustmentValueThreshold | 5,000 |
| approval.notifyOwnerOnPost | true |

## 3. Pharmacy
| Key | Default |
|---|---|
| pharmacy.businessDayStartHour | 0 |
| pharmacy.openingCashFloat | 2,000 |
| pharmacy.cashVarianceTolerance | 100 |
| pharmacy.paymentModes | CASH, UPI, CARD, OTHER (each on/off) |
| pharmacy.refundModes | CASH, UPI, CARD |
| pharmacy.allowCredit | true (registered only) |
| pharmacy.discount.staffPct | 10 [CLIENT] |
| pharmacy.largeDiscountNotifyPct | 10 |
| pharmacy.refund.ownerApprovalAbove | 1,000 |
| pharmacy.roundToRupee | true |
| pharmacy.billPrefix | PB |
| pharmacy.receipt.* | address, phone, GSTIN, drug licence, footer |

## 4. OP / IP / cashier (Doctors, Beds & Tariff → Rules & payers)
| Key | Default |
|---|---|
| op.registrationFee | **unset** [CONFIRM] |
| op.freeReturnHours | 48 [CLIENT] |
| op.emergencyFee | 600 |
| op.skipPlaces | 3 |
| op.maxSkips | 2 |
| op.displayRefreshSec | 10 |
| op.avgConsultMin | 8 (waiting-time estimate) |
| ip.halfDayMaxHours | 8 [CLIENT] |
| ip.lowDepositMargin | 3,000 |
| ip.bedCategories | K06 §3 |
| cashier.openingFloat | 2,000 |
| cashier.varianceTolerance | 100 |
| tpas, insurers, corporates | K06 §7 |
| receiptFooter | "Thank you for choosing Nallam Hospital. Wishing you good health." |

## 5. Hospital billing, shifts, credit
| Key | Default |
|---|---|
| hbill.billPrefix | HB |
| shifts | Morning 08–14, Evening 14–20, Night 20–08 (`shiftTimingsConfirmed` false) |
| shift.defaultOpeningFloat | 1,000 |
| shift.varianceTolerance | 50 |
| shift.handoverRequired | true |
| denominations | 500, 200, 100, 50, 20, 10, 5, 2, 1 |
| credit.emergencyAllowed | true |
| credit.creditNeedsOwner | true |
| cancellation.reasonRequired / ownerApproves | true / true |

## 6. Lab (Hospital Setup → Rules)
| Key | Default |
|---|---|
| lab.reportPrefix | LR |
| lab.requireSecondPersonVerification | true |
| lab.signatoryOnly | true |
| lab.criticalCallRequired | true |
| lab.criticalEscalateMins | 15 |
| lab.notifyWithinHours | 24 (notifiable) |
| lab.establishmentRegNo | sample [CONFIRM] |
| lab.kitVarianceTolerance | 2 |
| lab.reportCollectDays | 15 |
| lab.payBeforeHandover | true |
| lab.containers | EDTA, PLAIN, FLUORIDE, URINE (label, colour) |

## 7. Messaging
| Key | Default |
|---|---|
| messaging.provider | WA_LINK (demo) → WA_CLOUD (prod) |
| messaging.countryCode | 91 |
| messaging.autoQueueOnReport | true |
| messaging.publicReportBaseUrl | blank |
| messaging.senderPhone | hospital number |
| messaging.cloud.* | phoneNumberId, businessAccountId, templateName, language — **non-secret fields only**; the access token is an env var |
| messaging.templates | REPORT_READY, REPORT_READY_DOCTOR, SAMPLE_REJECTED |

## 8. MRD
`mrd.codingDueDays` 5 · retrieval reasons (6) · discharge templates (4) and section labels (K12).

## 9. Master data (owned by modules, edited on screens)

| Master | Module | Screen | Key fields |
|---|---|---|---|
| Users, roles | Platform | User Accounts | K01, K03 |
| Departments | Masters | Doctors, Beds & Tariff | name, code (token prefix) |
| Doctors | Masters | same | K01 §3 |
| Referral doctors | Masters | Lab / Hospital Setup | name, qualification, clinic, phone, city |
| Wards, beds, bed categories | Masters | same | K06 |
| **Service tariff** | Masters | same | code, name, group, rate, non-payable, lab link, active |
| Lab tests | Lab | Lab Test Master | K11 §12 |
| Packages | Packages | Packages | K08 |
| Items (medicine, consumable, lab, general) | Store | Item List | K09 §2 |
| Lab items (kits) | Lab | Lab Stock → Item list | K11 §10 |
| Suppliers | Store | Suppliers | name, GSTIN, drug licence, phone, address, status, remembered names |
| Stock places | Store | settings | K01 §5 |
| TPAs, insurers, corporates | Masters | Rules & payers | name, phone |
| ICD-10 codes | MRD | lookup | code, description |
| Medicine categories | Store | lookup | K09 §2 |

Masters are **never deleted**, only deactivated (`active = false`). Price changes never alter saved bills (bills copy the rate).
