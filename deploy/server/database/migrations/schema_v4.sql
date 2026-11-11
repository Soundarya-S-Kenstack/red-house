-- ============================================================================
-- Cholan Properties — Schema v4: SMS Gateway config + OTP hardening
-- ============================================================================
-- Adds sms_gateway_config so the Ping4SMS credentials (API key, sender ID,
-- route, DLT template ID) are DB-driven instead of only .env-driven. Also
-- extends otp_codes with mobile number, gateway message id, verified flag and
-- request-rate helpers used by OtpService (6-digit + 3/15min throttle).
--
-- Run after schema_v3.sql. Safe to re-run.
-- ============================================================================

USE cholan_properties;

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS sms_gateway_config (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  provider       VARCHAR(40)  NOT NULL DEFAULT 'ping4sms',
  api_key        VARCHAR(255) NOT NULL,
  sender_id      VARCHAR(20)  NOT NULL,
  route          VARCHAR(10)  NOT NULL DEFAULT '4',
  template_id    VARCHAR(40)  NOT NULL,
  base_url       VARCHAR(255) NOT NULL DEFAULT 'https://site.ping4sms.com/api/smsapi',
  is_active      TINYINT(1)   NOT NULL DEFAULT 1,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sms_provider_active (provider, is_active)
) ENGINE=InnoDB;

-- Extend otp_codes for mobile OTP + delivery tracking. Guarded so re-run is safe.
DROP PROCEDURE IF EXISTS cholan_v4_add_column;
DELIMITER //
CREATE PROCEDURE cholan_v4_add_column(
  IN tbl VARCHAR(64), IN col VARCHAR(64), IN def TEXT
)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl AND COLUMN_NAME = col
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE `', tbl, '` ADD COLUMN `', col, '` ', def);
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END //
DELIMITER ;

CALL cholan_v4_add_column('otp_codes', 'mobile',       "VARCHAR(20) NULL AFTER identifier");
CALL cholan_v4_add_column('otp_codes', 'message_id',   "VARCHAR(80) NULL AFTER code_hash");
CALL cholan_v4_add_column('otp_codes', 'verified',     "TINYINT(1) NOT NULL DEFAULT 0 AFTER attempts");
CALL cholan_v4_add_column('otp_codes', 'provider',     "VARCHAR(40) NULL AFTER channel");
CALL cholan_v4_add_column('otp_codes', 'last_error',   "VARCHAR(255) NULL AFTER message_id");

DROP PROCEDURE IF EXISTS cholan_v4_add_column;

-- Add helper index for mobile-based lookups if not present.
SET @has_idx := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'otp_codes' AND INDEX_NAME = 'idx_otp_mobile'
);
SET @ddl := IF(@has_idx = 0, 'ALTER TABLE otp_codes ADD KEY idx_otp_mobile (mobile, purpose, created_at)', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
