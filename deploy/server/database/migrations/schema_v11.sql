-- ============================================================================
-- Cholan Properties — Schema v11: WhatsApp API configuration
-- ============================================================================
-- Stores credentials for the Bulky Watzup WhatsApp gateway
-- (https://bulky.watzup.in/api/send/whatsapp) so the secret and account id are
-- managed from the admin panel instead of being redeployed with the code.
--
-- Mirrors the shape of sms_gateway_config: one active row is used, older rows
-- are kept for audit/rollback.
-- ============================================================================

USE cholan_properties;

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS whatsapp_api_config (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  provider     VARCHAR(60)  NOT NULL DEFAULT 'bulky_watzup',
  base_url     VARCHAR(255) NOT NULL DEFAULT 'https://bulky.watzup.in/api/send/whatsapp',
  api_secret   VARCHAR(255) NOT NULL,
  account_id   VARCHAR(120) NOT NULL,
  -- 1 = send immediately, 2 = normal queue (Bulky Watzup "priority" field).
  priority     TINYINT UNSIGNED NOT NULL DEFAULT 2,
  is_active    TINYINT(1)   NOT NULL DEFAULT 1,
  notes        VARCHAR(255) NULL,

  created_by   INT UNSIGNED NULL,
  updated_by   INT UNSIGNED NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  KEY idx_whatsapp_cfg_active (is_active)
) ENGINE=InnoDB;

-- Outbound log: one row per send attempt, so failed notifications are
-- diagnosable and the 5-day expiry reminder is not sent twice.
CREATE TABLE IF NOT EXISTS whatsapp_messages (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  recipient     VARCHAR(20)  NOT NULL,
  message       TEXT         NOT NULL,
  purpose       VARCHAR(40)  NOT NULL DEFAULT 'general',
  listing_kind  VARCHAR(20)  NULL,
  listing_id    INT UNSIGNED NULL,
  status        ENUM('sent','failed') NOT NULL DEFAULT 'sent',
  http_code     SMALLINT UNSIGNED NULL,
  response      TEXT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

  KEY idx_wa_msg_listing (listing_kind, listing_id),
  KEY idx_wa_msg_purpose (purpose),
  KEY idx_wa_msg_created (created_at)
) ENGINE=InnoDB;
