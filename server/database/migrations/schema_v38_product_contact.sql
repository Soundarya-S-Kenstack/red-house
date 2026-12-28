-- ============================================================================
-- Cholan Properties — Schema v38
--   Products keep the customer contact number a Super Admin types on the form
--   (products.contact_phone), as properties (v33), projects and services do.
-- ============================================================================
-- Safe to re-run. Until it runs, products still post and show normally; the
-- typed number is just not kept.
-- ============================================================================

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'products' AND COLUMN_NAME = 'contact_phone');
SET @sql := IF(@col = 0,
  'ALTER TABLE products ADD COLUMN contact_phone VARCHAR(15) NULL DEFAULT NULL AFTER unit',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
