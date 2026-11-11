-- ============================================================================
-- Cholan Properties — Schema v5: Location module
-- ============================================================================
-- Adds states table + state_id column on districts (defaulted to Tamil Nadu).
-- Adds latitude/longitude/source columns on areas so it doubles as the
-- 'localities' store fed by the Overpass API cache. The physical table stays
-- named `areas` (existing FK from properties/wanted/etc.); the new location
-- APIs simply expose it as 'localities'.
--
-- Run after schema_v4.sql. Safe to re-run.
-- ============================================================================

USE cholan_properties;

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS states (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(100) NOT NULL,
  slug        VARCHAR(120) NOT NULL,
  country     VARCHAR(80)  NOT NULL DEFAULT 'India',
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_states_slug (slug),
  KEY idx_states_name (name)
) ENGINE=InnoDB;

-- Seed Tamil Nadu (id fixed at 1 so districts.state_id default aligns).
INSERT INTO states (id, name, slug) VALUES (1, 'Tamil Nadu', 'tamil-nadu')
  ON DUPLICATE KEY UPDATE name = VALUES(name);

-- Add state_id / lat / lng / source columns guarded so re-run is safe.
DROP PROCEDURE IF EXISTS cholan_v5_add_column;
DELIMITER //
CREATE PROCEDURE cholan_v5_add_column(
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

CALL cholan_v5_add_column('districts', 'state_id',    "INT UNSIGNED NOT NULL DEFAULT 1 AFTER id");
CALL cholan_v5_add_column('districts', 'latitude',    "DECIMAL(10,7) NULL");
CALL cholan_v5_add_column('districts', 'longitude',   "DECIMAL(10,7) NULL");
CALL cholan_v5_add_column('cities',    'latitude',    "DECIMAL(10,7) NULL");
CALL cholan_v5_add_column('cities',    'longitude',   "DECIMAL(10,7) NULL");
CALL cholan_v5_add_column('cities',    'source',      "VARCHAR(30) NULL DEFAULT 'seed'");
CALL cholan_v5_add_column('areas',     'latitude',    "DECIMAL(10,7) NULL");
CALL cholan_v5_add_column('areas',     'longitude',   "DECIMAL(10,7) NULL");
CALL cholan_v5_add_column('areas',     'source',      "VARCHAR(30) NOT NULL DEFAULT 'seed'");
CALL cholan_v5_add_column('areas',     'osm_id',      "BIGINT UNSIGNED NULL");
CALL cholan_v5_add_column('areas',     'osm_type',    "VARCHAR(20) NULL");

DROP PROCEDURE IF EXISTS cholan_v5_add_column;

-- Backfill state_id for districts inserted before v5.
UPDATE districts SET state_id = 1 WHERE state_id IS NULL OR state_id = 0;

-- Add index helpers if missing.
SET @has_idx := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'districts' AND INDEX_NAME = 'idx_districts_state');
SET @ddl := IF(@has_idx = 0, 'ALTER TABLE districts ADD KEY idx_districts_state (state_id)', 'SELECT 1');
PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;

SET @has_idx := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'areas' AND INDEX_NAME = 'idx_areas_city_name');
SET @ddl := IF(@has_idx = 0, 'ALTER TABLE areas ADD KEY idx_areas_city_name (city_id, name)', 'SELECT 1');
PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;

SET @has_idx := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'areas' AND INDEX_NAME = 'uq_areas_osm');
SET @ddl := IF(@has_idx = 0, 'ALTER TABLE areas ADD UNIQUE KEY uq_areas_osm (city_id, osm_id, osm_type)', 'SELECT 1');
PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;

-- Foreign key districts.state_id → states.id (only add if absent).
SET @has_fk := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'districts' AND CONSTRAINT_NAME = 'fk_districts_state');
SET @ddl := IF(@has_fk = 0,
  'ALTER TABLE districts ADD CONSTRAINT fk_districts_state FOREIGN KEY (state_id) REFERENCES states(id) ON DELETE RESTRICT',
  'SELECT 1');
PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;
