-- ============================================================================
-- Cholan Properties — Schema v9: Project plots (interactive plot map)
-- ============================================================================
-- Adds a `project_plots` child table so each project can hold a set of
-- individual plots (Land or House) with per-plot pricing, spec, and
-- available/sold status. Powers the project-page plot map.
-- ============================================================================

USE cholan_properties;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS project_plots (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id      INT UNSIGNED NOT NULL,
  site_number     VARCHAR(40)  NOT NULL,
  property_type   ENUM('land','house') NOT NULL DEFAULT 'land',
  status          ENUM('available','sold') NOT NULL DEFAULT 'available',

  -- Land + House shared
  facing          VARCHAR(40)  NULL,
  rate            DECIMAL(14,2) NULL,
  negotiable      TINYINT(1)   NOT NULL DEFAULT 0,

  -- Land-only
  area_cents      DECIMAL(10,2) NULL,
  total_price     DECIMAL(14,2) NULL,

  -- House-only
  land_area_cents DECIMAL(10,2) NULL,
  builtup_sqft    DECIMAL(10,2) NULL,
  height_ft       DECIMAL(6,2)  NULL,
  height_in       DECIMAL(6,2)  NULL,
  width_ft        DECIMAL(6,2)  NULL,
  width_in        DECIMAL(6,2)  NULL,
  bedrooms        TINYINT UNSIGNED NULL,

  notes           TEXT NULL,
  sort_order      SMALLINT UNSIGNED NOT NULL DEFAULT 0,

  created_by      INT UNSIGNED NULL,
  updated_by      INT UNSIGNED NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at      DATETIME NULL,

  UNIQUE KEY uq_project_plots_site (project_id, site_number),
  KEY idx_project_plots_project (project_id),
  KEY idx_project_plots_status  (status),
  CONSTRAINT fk_project_plots_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;
