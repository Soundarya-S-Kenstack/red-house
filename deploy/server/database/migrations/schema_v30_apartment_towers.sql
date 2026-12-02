-- ============================================================================
-- Cholan Properties — Schema v30
--   Apartment projects carry a tower-by-tower breakdown: each tower has a
--   name, total floors and one row per unit type (1-4 BHK, Penthouse) with
--   available / sold counts, carpet & built-up area, price, negotiable,
--   furniture, loan assistance, possession status and available-from date.
--
--   Stored as JSON on the project row (projects.towers_json) — it is only
--   ever read and written as a whole with its project. The project's bhk,
--   price, area and unit totals are derived from it so search and cards keep
--   working unchanged.
-- ============================================================================
-- Safe to re-run. Run AFTER schema_v29. Until it runs, posting an apartment
-- with towers fails; every other project post keeps working.
-- ============================================================================

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'projects' AND COLUMN_NAME = 'towers_json');
SET @sql := IF(@col = 0,
  'ALTER TABLE projects ADD COLUMN towers_json LONGTEXT NULL DEFAULT NULL AFTER available_units',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
