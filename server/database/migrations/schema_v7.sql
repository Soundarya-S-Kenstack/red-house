-- ============================================================================
-- Cholan Properties — Schema v7: Ads, Search Leads, Project enhancements,
-- listing expiry defaults, WhatsApp sharing support
-- ============================================================================
-- Run after schema_v6.sql. Safe to re-run.
-- ============================================================================

USE cholan_properties;

SET NAMES utf8mb4;

-- Helper procedure: add-column-if-missing.
DROP PROCEDURE IF EXISTS cholan_v7_add_column;
DELIMITER //
CREATE PROCEDURE cholan_v7_add_column(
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

-- ----------------------------------------------------------------------------
-- Advertisements (admin-managed, hero popup + below search bar)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS advertisements (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  placement   ENUM('hero_popup','below_search') NOT NULL,
  title       VARCHAR(200) NULL,
  image_url   VARCHAR(500) NULL,
  link_url    VARCHAR(500) NULL,
  content     TEXT NULL,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  start_date  DATE NULL,
  end_date    DATE NULL,
  created_by  INT UNSIGNED NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ads_placement (placement, is_active)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- Search Leads (phone capture on locality search)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS search_leads (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  phone          VARCHAR(15) NOT NULL,
  locality       VARCHAR(100) NULL,
  city           VARCHAR(100) NULL,
  district       VARCHAR(100) NULL,
  search_query   VARCHAR(255) NULL,
  sent_to_agents TINYINT(1) NOT NULL DEFAULT 0,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_search_leads_locality (locality, district)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- Properties: add nearby_areas, ensure description + map columns exist
-- ----------------------------------------------------------------------------
CALL cholan_v7_add_column('properties', 'nearby_areas', "TEXT NULL");
CALL cholan_v7_add_column('properties', 'map_lat', "DECIMAL(10,7) NULL");
CALL cholan_v7_add_column('properties', 'map_lng', "DECIMAL(10,7) NULL");

-- ----------------------------------------------------------------------------
-- Projects: add loan_available, video_url, nearby_areas, map pin columns
-- Remove builder_name / price / units / BHK from UI only (columns kept for
-- backward compat). Change project_types to only Apartment + Layout.
-- ----------------------------------------------------------------------------
CALL cholan_v7_add_column('projects', 'loan_available', "TINYINT(1) NOT NULL DEFAULT 0");
CALL cholan_v7_add_column('projects', 'video_url', "VARCHAR(255) NULL");
CALL cholan_v7_add_column('projects', 'nearby_areas', "TEXT NULL");
CALL cholan_v7_add_column('projects', 'map_lat', "DECIMAL(10,7) NULL");
CALL cholan_v7_add_column('projects', 'map_lng', "DECIMAL(10,7) NULL");
CALL cholan_v7_add_column('projects', 'expires_at', "DATETIME NULL");

-- Ensure expires_at exists on products and services
CALL cholan_v7_add_column('products', 'expires_at', "DATETIME NULL");
CALL cholan_v7_add_column('services', 'expires_at', "DATETIME NULL");

-- Ensure project_types has Apartment and Layout
INSERT IGNORE INTO project_types (name) VALUES ('Apartment'), ('Layout');

-- Prune non Apartment/Layout project types that no project references
DELETE ptype FROM project_types ptype
LEFT JOIN projects pr ON pr.project_type_id = ptype.id
WHERE ptype.name NOT IN ('Apartment', 'Layout') AND pr.id IS NULL;

-- Remove PG property type (only if no property references it)
DELETE pt FROM property_types pt
LEFT JOIN properties p ON p.property_type_id = pt.id
WHERE pt.name = 'PG' AND p.id IS NULL;

-- Clean up procedure
DROP PROCEDURE IF EXISTS cholan_v7_add_column;
