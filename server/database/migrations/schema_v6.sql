-- ============================================================================
-- Cholan Properties — Schema v6: Categories, price units, amenity groups
-- ============================================================================
-- Adds:
--   * property_types.parent_id     — subcategories under existing types
--   * project_categories           — new self-referencing categories table
--     projects.category_id / projects.subcategory_id
--   * amenities.group              — society / furniture / general
--   * price_units                  — currency/pricing units (per sqft, lakh, etc.)
--     properties.price_unit / products.price_unit
--
-- Run after schema_v5.sql. Safe to re-run.
-- ============================================================================

USE cholan_properties;

SET NAMES utf8mb4;

-- Helper procedure: add-column-if-missing.
DROP PROCEDURE IF EXISTS cholan_v6_add_column;
DELIMITER //
CREATE PROCEDURE cholan_v6_add_column(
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

-- ---- property_types: parent_id for subcategories ---------------------------
CALL cholan_v6_add_column('property_types', 'parent_id', "INT UNSIGNED NULL AFTER id");
CALL cholan_v6_add_column('property_types', 'slug',      "VARCHAR(120) NULL");

SET @has_idx := (SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_types' AND INDEX_NAME = 'idx_property_types_parent');
SET @ddl := IF(@has_idx = 0, 'ALTER TABLE property_types ADD KEY idx_property_types_parent (parent_id)', 'SELECT 1');
PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;

SET @has_fk := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_types' AND CONSTRAINT_NAME = 'fk_property_types_parent');
SET @ddl := IF(@has_fk = 0,
  'ALTER TABLE property_types ADD CONSTRAINT fk_property_types_parent FOREIGN KEY (parent_id) REFERENCES property_types(id) ON DELETE CASCADE',
  'SELECT 1');
PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;

-- Add subcategory_id column on properties (parent property_type_id stays).
CALL cholan_v6_add_column('properties', 'subcategory_id', "INT UNSIGNED NULL AFTER property_type_id");

SET @has_fk := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'properties' AND CONSTRAINT_NAME = 'fk_properties_subcategory');
SET @ddl := IF(@has_fk = 0,
  'ALTER TABLE properties ADD CONSTRAINT fk_properties_subcategory FOREIGN KEY (subcategory_id) REFERENCES property_types(id) ON DELETE SET NULL',
  'SELECT 1');
PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;

-- ---- project_categories (self-referencing) --------------------------------
CREATE TABLE IF NOT EXISTS project_categories (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  parent_id  INT UNSIGNED NULL,
  name       VARCHAR(100) NOT NULL,
  slug       VARCHAR(120) NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  UNIQUE KEY uq_project_categories_slug (slug),
  KEY idx_project_categories_parent (parent_id),
  CONSTRAINT fk_project_categories_parent FOREIGN KEY (parent_id) REFERENCES project_categories(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CALL cholan_v6_add_column('projects', 'category_id',    "INT UNSIGNED NULL");
CALL cholan_v6_add_column('projects', 'subcategory_id', "INT UNSIGNED NULL");

SET @has_fk := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'projects' AND CONSTRAINT_NAME = 'fk_projects_category');
SET @ddl := IF(@has_fk = 0,
  'ALTER TABLE projects ADD CONSTRAINT fk_projects_category FOREIGN KEY (category_id) REFERENCES project_categories(id) ON DELETE SET NULL',
  'SELECT 1');
PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;

SET @has_fk := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'projects' AND CONSTRAINT_NAME = 'fk_projects_subcategory');
SET @ddl := IF(@has_fk = 0,
  'ALTER TABLE projects ADD CONSTRAINT fk_projects_subcategory FOREIGN KEY (subcategory_id) REFERENCES project_categories(id) ON DELETE SET NULL',
  'SELECT 1');
PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;

-- ---- amenities.group ------------------------------------------------------
CALL cholan_v6_add_column('amenities', 'group_name',
  "VARCHAR(40) NOT NULL DEFAULT 'general' AFTER icon");

SET @has_idx := (SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'amenities' AND INDEX_NAME = 'idx_amenities_group');
SET @ddl := IF(@has_idx = 0, 'ALTER TABLE amenities ADD KEY idx_amenities_group (group_name)', 'SELECT 1');
PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;

-- ---- price_units master ---------------------------------------------------
CREATE TABLE IF NOT EXISTS price_units (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code       VARCHAR(30) NOT NULL,
  name       VARCHAR(60) NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_price_units_code (code)
) ENGINE=InnoDB;

INSERT IGNORE INTO price_units (code, name, sort_order) VALUES
  ('total',    'Total (Lump sum)', 1),
  ('per_sqft', 'Per Sq. Ft.',      2),
  ('per_sqm',  'Per Sq. Meter',    3),
  ('per_cent', 'Per Cent',         4),
  ('per_acre', 'Per Acre',         5),
  ('per_ground','Per Ground',      6),
  ('lakh',     'Lakh',             7),
  ('crore',    'Crore',            8),
  ('per_month','Per Month',        9);

CALL cholan_v6_add_column('properties', 'price_unit', "VARCHAR(30) NULL DEFAULT 'total'");
CALL cholan_v6_add_column('products',   'price_unit', "VARCHAR(30) NULL DEFAULT 'per piece'");

-- ---- default amenity groups: seed 'society' + 'furniture' amenities -------
INSERT IGNORE INTO amenities (code, label, icon, group_name) VALUES
  ('society_swimming_pool', 'Swimming Pool',     'Waves',       'society'),
  ('society_gym',           'Gymnasium',         'Dumbbell',    'society'),
  ('society_clubhouse',     'Club House',        'Building',    'society'),
  ('society_park',          'Park / Garden',     'Trees',       'society'),
  ('society_security',      '24x7 Security',     'ShieldCheck', 'society'),
  ('society_lift',          'Lift',              'ArrowUp',     'society'),
  ('society_cctv',          'CCTV Surveillance', 'Cctv',        'society'),
  ('society_powerbackup',   'Power Backup',      'Zap',         'society'),
  ('furn_sofa',             'Sofa',              'Sofa',        'furniture'),
  ('furn_bed',              'Bed',               'Bed',         'furniture'),
  ('furn_wardrobe',         'Wardrobe',          'Package',     'furniture'),
  ('furn_ac',               'Air Conditioner',   'Wind',        'furniture'),
  ('furn_fridge',           'Refrigerator',      'Snowflake',   'furniture'),
  ('furn_washing_machine',  'Washing Machine',   'WashingMachine','furniture'),
  ('furn_tv',               'Television',        'Tv',          'furniture'),
  ('furn_geyser',           'Geyser',            'Flame',       'furniture'),
  ('furn_dining_table',     'Dining Table',      'Utensils',    'furniture'),
  ('furn_curtains',         'Curtains',          'Blinds',      'furniture');

DROP PROCEDURE IF EXISTS cholan_v6_add_column;
