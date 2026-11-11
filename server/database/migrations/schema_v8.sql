-- ============================================================================
-- Cholan Properties — Schema v8: Add is_visible column to districts table
-- ============================================================================

USE cholan_properties;

SET NAMES utf8mb4;

DROP PROCEDURE IF EXISTS cholan_v8_add_column;
DELIMITER //
CREATE PROCEDURE cholan_v8_add_column(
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

CALL cholan_v8_add_column('districts', 'is_visible', "TINYINT(1) NOT NULL DEFAULT 1");

DROP PROCEDURE IF EXISTS cholan_v8_add_column;
