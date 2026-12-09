-- V2: roles and permissions (Phase 1, task P1-02, owner Sujith).
-- Seeded from the prototype's data/roles.json (11 roles, 114 permission codes) so production uses the same codes.
-- Roles are fixed, as in the prototype (User Accounts shows a read-only access matrix). Users get exactly one role.

CREATE TABLE permissions (
  id           BIGINT       NOT NULL AUTO_INCREMENT,
  code         VARCHAR(60)  NOT NULL,
  module       VARCHAR(40)  NOT NULL,
  description  VARCHAR(255) NULL,
  created_at   DATETIME(3)  NOT NULL,
  created_by   BIGINT       NULL,
  updated_at   DATETIME(3)  NOT NULL,
  updated_by   BIGINT       NULL,
  version      INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_permissions_code (code)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE roles (
  id           BIGINT       NOT NULL AUTO_INCREMENT,
  code         VARCHAR(40)  NOT NULL,
  name         VARCHAR(80)  NOT NULL,
  description  VARCHAR(500) NULL,
  sort_order   INT          NOT NULL DEFAULT 0,
  created_at   DATETIME(3)  NOT NULL,
  created_by   BIGINT       NULL,
  updated_at   DATETIME(3)  NOT NULL,
  updated_by   BIGINT       NULL,
  version      INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_roles_code (code)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- Join table: no audit columns of its own (a role's permission set changes only through a migration today).
CREATE TABLE role_permissions (
  role_id        BIGINT NOT NULL,
  permission_id  BIGINT NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  KEY ix_role_permissions_permission (permission_id),
  CONSTRAINT fk_role_permissions_role FOREIGN KEY (role_id) REFERENCES roles (id),
  CONSTRAINT fk_role_permissions_permission FOREIGN KEY (permission_id) REFERENCES permissions (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- Staff accounts. Usernames are unique (the prototype seed reused ids USR-0006/7/8; here ids come from the database).
-- Passwords are not stored here: see user_credentials (V3, owned by the auth module).
CREATE TABLE users (
  id           BIGINT       NOT NULL AUTO_INCREMENT,
  username     VARCHAR(40)  NOT NULL,
  full_name    VARCHAR(120) NOT NULL,
  designation  VARCHAR(120) NULL,
  phone        VARCHAR(20)  NULL,
  email        VARCHAR(120) NULL,
  role_id      BIGINT       NOT NULL,
  active       BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at   DATETIME(3)  NOT NULL,
  created_by   BIGINT       NULL,
  updated_at   DATETIME(3)  NOT NULL,
  updated_by   BIGINT       NULL,
  version      INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username),
  KEY ix_users_role (role_id),
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

INSERT INTO permissions (code, module, description, created_at, updated_at) VALUES
  ('adjustment.approve', 'adjustment', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('adjustment.approve.exceptional', 'adjustment', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('adjustment.request', 'adjustment', 'Stock corrections', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('adjustment.view', 'adjustment', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('alerts.all', 'alerts', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('alerts.view', 'alerts', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('approvals.view', 'approvals', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('audit.view', 'audit', 'Audit log', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('batch.manage', 'batch', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('batch.view', 'batch', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('bed.manage', 'bed', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('billing.view', 'billing', 'Billing desk & bill register', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('billing.walkin', 'billing', 'Walk-in service bills', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('catalog.manage', 'catalog', 'Hospital setup (prices, workstations)', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('clinical.masters', 'clinical', 'Doctors, beds & tariff', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('credit.approve', 'credit', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('dashboard.view', 'dashboard', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('discount.approve', 'discount', 'Approvals (discount, refunds, closings, credit)', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('discount.request', 'discount', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('grn.approve.exceptional', 'grn', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('grn.create', 'grn', 'Receive stock (GRN)', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('grn.post', 'grn', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('grn.reject', 'grn', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('grn.verify', 'grn', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('grn.view', 'grn', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('hbill.cancel', 'hbill', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('hbill.cancel.request', 'hbill', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('hbill.collect', 'hbill', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('hbill.create', 'hbill', 'Hospital billing (main counter)', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('hbill.view', 'hbill', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('hospital.approve', 'hospital', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('hospital.closing', 'hospital', 'Hospital cash counter', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('hospital.closing.verify', 'hospital', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('inventory.view', 'inventory', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('ip.admit', 'ip', 'Admit patients', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('ip.bill.final', 'ip', 'IP final bill & settlement', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('ip.bill.interim', 'ip', 'IP interim bills', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('ip.charge', 'ip', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('ip.clear.nursing', 'ip', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('ip.clear.pharmacy', 'ip', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('ip.deposit', 'ip', 'Additional IP deposits', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('ip.discharge.initiate', 'ip', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('ip.indent.issue', 'ip', 'Ward indents (issue)', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('ip.indent.raise', 'ip', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('ip.indents', 'ip', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('ip.nursing', 'ip', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('ip.round', 'ip', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('ip.summary', 'ip', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('ip.tpa', 'ip', 'Insurance / TPA', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('ip.transfer', 'ip', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('ip.view', 'ip', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('lab.deliver', 'lab', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('lab.kits', 'lab', 'Lab stock (request, receive, use)', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('lab.order.ip', 'lab', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('lab.verify', 'lab', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('lab.view', 'lab', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('lab.work', 'lab', 'Lab worklist & reports', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('labels.print', 'labels', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('labstock.issue', 'labstock', 'Issue lab supplies (store)', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('labtest.manage', 'labtest', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('labtest.view', 'labtest', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('management.view', 'management', 'Management dashboard', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('medicine.manage', 'medicine', 'Medicines & suppliers', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('medicine.view', 'medicine', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('messaging.manage', 'messaging', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('movement.view', 'movement', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('mrd.manage', 'mrd', 'Medical records & discharge summaries', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('mrd.review', 'mrd', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('mrd.view', 'mrd', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('network.manage', 'network', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('op.bill', 'op', 'OP test & service payments', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('op.cancel', 'op', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('op.consult', 'op', 'OP consultation', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('op.register', 'op', 'OP visits & tokens', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('op.view', 'op', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('op.vitals', 'op', 'Vitals & nursing', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('orders.view', 'orders', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('package.manage', 'package', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('package.sell', 'package', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('package.view', 'package', 'Packages', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('patient.edit', 'patient', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('patient.register', 'patient', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('patient.view', 'patient', 'Patients', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('pharmacy.batch.override', 'pharmacy', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('pharmacy.bill', 'pharmacy', 'Pharmacy billing', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('pharmacy.cancel', 'pharmacy', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('pharmacy.cancel.request', 'pharmacy', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('pharmacy.closing', 'pharmacy', 'Close the day', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('pharmacy.closing.all', 'pharmacy', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('pharmacy.closing.correct', 'pharmacy', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('pharmacy.closing.report', 'pharmacy', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('pharmacy.closing.verify', 'pharmacy', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('pharmacy.dashboard', 'pharmacy', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('pharmacy.discount.owner', 'pharmacy', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('pharmacy.history', 'pharmacy', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('pharmacy.payment.collect', 'pharmacy', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('pharmacy.refund.exceptional', 'pharmacy', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('pharmacy.return.approve', 'pharmacy', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('pharmacy.return.request', 'pharmacy', 'Returns & refunds', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('referral.manage', 'referral', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('reports.view', 'reports', 'Reports', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('service.request', 'service', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('service.work', 'service', 'Service counter (ECG / injection / nebulization)', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('settings.manage', 'settings', 'Settings', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('shift.own', 'shift', 'My shift & cash handover', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('shift.report', 'shift', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('stock.issue', 'stock', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('stock.request', 'stock', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('stockcount.do', 'stockcount', 'Daily stock count', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('stockcount.review', 'stockcount', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('store.transfer', 'store', 'Store → Pharmacy transfer', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('supplier.manage', 'supplier', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('supplier.view', 'supplier', NULL, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('users.manage', 'users', 'User accounts', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3));

INSERT INTO roles (code, name, description, sort_order, created_at, updated_at) VALUES
  ('SUPER_ADMIN', 'Super Admin', 'Full access to all modules, discount approval above 10%, audit logs, reports and user accounts.', 1, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('ADMIN', 'Admin', 'Hospital administrator: keeps the Lab Test Master (tests, prices, normal ranges, kits), sees lab work, bills and the audit log. No billing, no cash.', 2, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('RECEPTION', 'Reception', 'Front office: patient registration and registration fee, OP visits, tokens and consultation fee, IP admission with the initial deposit, own cash counter.', 3, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('PHARMACY_STAFF', 'Pharmacy', 'Pharmacy stock and sales billing: bills, returns, daily stock count and day closing.', 4, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('STORE_INCHARGE', 'Store', 'Central store: supplier receipts, Store → Pharmacy transfers, lab supplies to the lab, stock corrections and masters.', 5, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('LAB', 'Lab', 'Lab worklist: sample collection, results, report verification and printing; lab stock — request from store, receive, open packs, QC use and counts. No cash handling.', 6, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('MRD', 'MRD', 'Medical records, ICD-10 coding, discharge summaries and record retrieval.', 7, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('SERVICE_COUNTER', 'Service Counter', 'ECG, injection, nebulization and other services — performed only after billing or approved credit.', 8, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('DOCTOR', 'Doctor', 'Consultant: own OP queue, consultation and prescription, IP rounds, discharge and discharge summary.', 9, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('NURSE', 'Nurse', 'Vitals, nursing notes, ward medicine indents, bed transfers and housekeeping, nursing clearance.', 10, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('BILLING', 'Billing', 'Billing desk: OP test and service payments, walk-in service bills, additional deposits, IP interim and final bills, refunds, insurance/TPA and cash closing.', 11, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3));

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.code = 'SUPER_ADMIN' AND p.code IN (
    'adjustment.approve', 'adjustment.approve.exceptional', 'adjustment.request', 'adjustment.view', 'alerts.all', 'alerts.view',
    'approvals.view', 'audit.view', 'batch.manage', 'batch.view', 'bed.manage', 'billing.view',
    'billing.walkin', 'catalog.manage', 'clinical.masters', 'credit.approve', 'dashboard.view', 'discount.approve',
    'discount.request', 'grn.approve.exceptional', 'grn.create', 'grn.post', 'grn.reject', 'grn.verify',
    'grn.view', 'hbill.cancel', 'hbill.cancel.request', 'hbill.collect', 'hbill.create', 'hbill.view',
    'hospital.approve', 'hospital.closing', 'hospital.closing.verify', 'inventory.view', 'ip.admit', 'ip.bill.final',
    'ip.bill.interim', 'ip.charge', 'ip.clear.nursing', 'ip.clear.pharmacy', 'ip.deposit', 'ip.discharge.initiate',
    'ip.indent.issue', 'ip.indent.raise', 'ip.indents', 'ip.nursing', 'ip.round', 'ip.summary',
    'ip.tpa', 'ip.transfer', 'ip.view', 'lab.deliver', 'lab.kits', 'lab.order.ip',
    'lab.verify', 'lab.view', 'lab.work', 'labels.print', 'labstock.issue', 'labtest.manage',
    'labtest.view', 'management.view', 'medicine.manage', 'medicine.view', 'messaging.manage', 'movement.view',
    'mrd.manage', 'mrd.review', 'mrd.view', 'network.manage', 'op.bill', 'op.cancel',
    'op.consult', 'op.register', 'op.view', 'op.vitals', 'orders.view', 'package.manage',
    'package.sell', 'package.view', 'patient.edit', 'patient.register', 'patient.view', 'pharmacy.batch.override',
    'pharmacy.bill', 'pharmacy.cancel', 'pharmacy.cancel.request', 'pharmacy.closing', 'pharmacy.closing.all', 'pharmacy.closing.correct',
    'pharmacy.closing.report', 'pharmacy.closing.verify', 'pharmacy.dashboard', 'pharmacy.discount.owner', 'pharmacy.history', 'pharmacy.payment.collect',
    'pharmacy.refund.exceptional', 'pharmacy.return.approve', 'pharmacy.return.request', 'referral.manage', 'reports.view', 'service.request',
    'service.work', 'settings.manage', 'shift.own', 'shift.report', 'stock.issue', 'stock.request',
    'stockcount.do', 'stockcount.review', 'store.transfer', 'supplier.manage', 'supplier.view', 'users.manage');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.code = 'ADMIN' AND p.code IN (
    'adjustment.approve', 'adjustment.approve.exceptional', 'adjustment.view', 'alerts.view', 'approvals.view', 'audit.view',
    'discount.approve', 'hbill.view', 'lab.kits', 'lab.view', 'labtest.manage', 'labtest.view',
    'orders.view', 'package.view', 'patient.view', 'pharmacy.batch.override', 'pharmacy.cancel', 'pharmacy.closing.all',
    'pharmacy.closing.correct', 'pharmacy.closing.report', 'pharmacy.closing.verify', 'pharmacy.discount.owner', 'pharmacy.history', 'pharmacy.refund.exceptional',
    'pharmacy.return.approve', 'stock.request', 'stockcount.review');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.code = 'RECEPTION' AND p.code IN (
    'alerts.view', 'bed.manage', 'discount.request', 'hbill.cancel.request', 'hbill.collect', 'hbill.create',
    'hbill.view', 'hospital.closing', 'ip.admit', 'ip.transfer', 'ip.view', 'lab.deliver',
    'lab.view', 'labtest.view', 'op.cancel', 'op.register', 'op.view', 'orders.view',
    'package.sell', 'package.view', 'patient.edit', 'patient.register', 'patient.view', 'referral.manage',
    'shift.own', 'stock.request');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.code = 'PHARMACY_STAFF' AND p.code IN (
    'adjustment.request', 'adjustment.view', 'alerts.view', 'batch.view', 'dashboard.view', 'discount.request',
    'inventory.view', 'ip.clear.pharmacy', 'ip.indent.issue', 'ip.indents', 'ip.view', 'labels.print',
    'medicine.view', 'movement.view', 'patient.register', 'patient.view', 'pharmacy.bill', 'pharmacy.cancel.request',
    'pharmacy.closing', 'pharmacy.dashboard', 'pharmacy.history', 'pharmacy.payment.collect', 'pharmacy.return.request', 'shift.own',
    'stock.request', 'stockcount.do', 'supplier.view');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.code = 'STORE_INCHARGE' AND p.code IN (
    'adjustment.request', 'adjustment.view', 'alerts.view', 'approvals.view', 'batch.manage', 'batch.view',
    'dashboard.view', 'grn.create', 'grn.post', 'grn.reject', 'grn.verify', 'grn.view',
    'inventory.view', 'labels.print', 'labstock.issue', 'medicine.manage', 'medicine.view', 'movement.view',
    'stock.issue', 'stock.request', 'store.transfer', 'supplier.manage', 'supplier.view');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.code = 'LAB' AND p.code IN (
    'alerts.view', 'lab.deliver', 'lab.kits', 'lab.order.ip', 'lab.verify', 'lab.view',
    'lab.work', 'labtest.view', 'orders.view', 'patient.view', 'service.request', 'stock.request');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.code = 'MRD' AND p.code IN (
    'alerts.view', 'lab.view', 'labtest.view', 'mrd.manage', 'mrd.view', 'orders.view',
    'patient.view', 'stock.request');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.code = 'SERVICE_COUNTER' AND p.code IN (
    'alerts.view', 'lab.order.ip', 'orders.view', 'patient.view', 'service.request', 'service.work',
    'stock.request');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.code = 'DOCTOR' AND p.code IN (
    'alerts.view', 'ip.discharge.initiate', 'ip.round', 'ip.summary', 'ip.view', 'lab.order.ip',
    'op.consult', 'op.view', 'patient.view');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.code = 'NURSE' AND p.code IN (
    'alerts.view', 'bed.manage', 'ip.charge', 'ip.clear.nursing', 'ip.indent.raise', 'ip.indents',
    'ip.nursing', 'ip.transfer', 'ip.view', 'lab.order.ip', 'op.view', 'op.vitals',
    'patient.view', 'stock.request');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.code = 'BILLING' AND p.code IN (
    'alerts.view', 'billing.view', 'billing.walkin', 'hospital.closing', 'ip.bill.final', 'ip.bill.interim',
    'ip.charge', 'ip.deposit', 'ip.tpa', 'ip.view', 'op.bill', 'op.view',
    'patient.view', 'stock.request');
