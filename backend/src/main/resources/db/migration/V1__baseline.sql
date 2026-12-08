-- V1: baseline (Day 2, project setup)
-- Conventions for every table (lab spec section 24): InnoDB, utf8mb4, times in UTC as DATETIME(3),
-- money as DECIMAL(12,2), and the audit columns created_at / created_by / updated_at / updated_by / version
-- (see com.nallam.hms.common.persistence.BaseEntity).
-- Rule: a migration that has run on any shared database is never edited. Change things with a new V<n>__ file.

CREATE TABLE system_info (
  id          BIGINT       NOT NULL AUTO_INCREMENT,
  info_key    VARCHAR(60)  NOT NULL,
  info_value  VARCHAR(255) NOT NULL,
  created_at  DATETIME(3)  NOT NULL,
  created_by  BIGINT       NULL,
  updated_at  DATETIME(3)  NOT NULL,
  updated_by  BIGINT       NULL,
  version     INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_system_info_key (info_key)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

INSERT INTO system_info (info_key, info_value, created_at, updated_at) VALUES
  ('schema.baseline', 'Project setup (Phase 1, Day 2)', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)),
  ('storage.time_zone', 'UTC', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3));
