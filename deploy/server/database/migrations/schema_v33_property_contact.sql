-- ============================================================================
-- Cholan Properties — Schema v33
--   Properties keep the contact name / mobile typed on the post form
--   (properties.contact_name, properties.contact_phone). Buyers' Call and
--   WhatsApp buttons use it over the poster's account phone, so a listing an
--   admin posts on behalf of a seller reaches the seller, not the admin.
-- ============================================================================
-- Safe to re-run. Until it runs, posting still works (the columns are only
-- written once they exist) but the typed number is not kept.
-- ============================================================================

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'properties' AND COLUMN_NAME = 'contact_name');
SET @sql := IF(@col = 0,
  'ALTER TABLE properties ADD COLUMN contact_name VARCHAR(120) NULL DEFAULT NULL AFTER address',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'properties' AND COLUMN_NAME = 'contact_phone');
SET @sql := IF(@col = 0,
  'ALTER TABLE properties ADD COLUMN contact_phone VARCHAR(15) NULL DEFAULT NULL AFTER contact_name',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
