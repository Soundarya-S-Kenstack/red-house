-- ============================================================================
-- Cholan Properties — Schema v10: Project contact + about fields
-- ============================================================================
-- The project posting form collects a contact number, a WhatsApp number and an
-- "about us" blurb for the builder/layout promoter. These had no home on the
-- projects table, so they are added here.
--
-- Existing columns already cover the rest of that form:
--   Google map pin    -> map_lat / map_lng
--   No of site        -> total_units
--   Available site    -> available_units
--   Per-site rows     -> project_plots (schema_v9)
-- ============================================================================

USE cholan_properties;

SET NAMES utf8mb4;

DROP PROCEDURE IF EXISTS cholan_v10_add_column;
DELIMITER //
CREATE PROCEDURE cholan_v10_add_column(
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

CALL cholan_v10_add_column('projects', 'contact_phone',  "VARCHAR(15) NULL AFTER address");
CALL cholan_v10_add_column('projects', 'whatsapp_phone', "VARCHAR(15) NULL AFTER contact_phone");
CALL cholan_v10_add_column('projects', 'about_us',       "TEXT NULL AFTER whatsapp_phone");

DROP PROCEDURE IF EXISTS cholan_v10_add_column;
