-- V3: login (Phase 1, task P1-01, owner Dharaneeswar).
-- Passwords are BCrypt hashes (cost 12), never plain text (compliance review section 3.4).
-- A session is a random token given to the browser once; only its SHA-256 hash is stored, so a copy of this table
-- cannot be used to sign in. Sessions end on sign-out, after the idle time, or at the maximum length.

CREATE TABLE user_credentials (
  id                    BIGINT       NOT NULL AUTO_INCREMENT,
  user_id               BIGINT       NOT NULL,
  password_hash         VARCHAR(100) NOT NULL,
  must_change_password  BOOLEAN      NOT NULL DEFAULT FALSE,
  password_changed_at   DATETIME(3)  NOT NULL,
  failed_attempts       INT          NOT NULL DEFAULT 0,
  locked_until          DATETIME(3)  NULL,
  last_login_at         DATETIME(3)  NULL,
  created_at            DATETIME(3)  NOT NULL,
  created_by            BIGINT       NULL,
  updated_at            DATETIME(3)  NOT NULL,
  updated_by            BIGINT       NULL,
  version               INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_credentials_user (user_id),
  CONSTRAINT fk_user_credentials_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE user_sessions (
  id            BIGINT       NOT NULL AUTO_INCREMENT,
  token_hash    VARCHAR(64)  NOT NULL,
  user_id       BIGINT       NOT NULL,
  started_at    DATETIME(3)  NOT NULL,
  last_seen_at  DATETIME(3)  NOT NULL,
  expires_at    DATETIME(3)  NOT NULL,
  ended_at      DATETIME(3)  NULL,
  end_reason    VARCHAR(20)  NULL,        -- SIGNED_OUT, IDLE, EXPIRED, PASSWORD_CHANGED, USER_INACTIVE
  client_ip     VARCHAR(45)  NULL,
  user_agent    VARCHAR(255) NULL,
  created_at    DATETIME(3)  NOT NULL,
  created_by    BIGINT       NULL,
  updated_at    DATETIME(3)  NOT NULL,
  updated_by    BIGINT       NULL,
  version       INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_sessions_token_hash (token_hash),
  KEY ix_user_sessions_user (user_id, ended_at),
  CONSTRAINT fk_user_sessions_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
