-- One-time setup of MySQL 8 on a developer laptop. Run as the MySQL root user:
--   mysql -u root -p < backend/db/create-local-databases.sql
-- Creates the app database, the test database and the local user the backend uses by default
-- (application.yml: HMS_DB_USERNAME=hms, HMS_DB_PASSWORD=hms_local). Laptop only - never use this password on a server.
-- Safe to run again.

CREATE DATABASE IF NOT EXISTS nallam_hms      CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE DATABASE IF NOT EXISTS nallam_hms_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

CREATE USER IF NOT EXISTS 'hms'@'localhost' IDENTIFIED BY 'hms_local';
CREATE USER IF NOT EXISTS 'hms'@'127.0.0.1' IDENTIFIED BY 'hms_local';

GRANT ALL PRIVILEGES ON nallam_hms.*      TO 'hms'@'localhost';
GRANT ALL PRIVILEGES ON nallam_hms_test.* TO 'hms'@'localhost';
GRANT ALL PRIVILEGES ON nallam_hms.*      TO 'hms'@'127.0.0.1';
GRANT ALL PRIVILEGES ON nallam_hms_test.* TO 'hms'@'127.0.0.1';
FLUSH PRIVILEGES;
