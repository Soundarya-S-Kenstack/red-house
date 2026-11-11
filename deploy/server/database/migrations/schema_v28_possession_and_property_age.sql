-- ============================================================================
-- Cholan Properties — Schema v28
--   1. Projects / layouts can be "Upcoming" as well as Ready to Move and
--      Under Construction. Sell/rent properties keep the two original values;
--      the service layer enforces that.
--   2. Properties record their age as a range ("1-3" years) chosen from a
--      fixed list, rather than an exact number of years. Codes:
--      0-1, 1-3, 3-5, 5-10, 10+. The older numeric age_years column is left
--      in place for existing rows.
-- ============================================================================
-- Safe to re-run (MariaDB IF NOT EXISTS / MODIFY is idempotent). Run AFTER
-- schema_v27.
-- ============================================================================

ALTER TABLE projects
  MODIFY COLUMN possession_status ENUM('Ready to Move','Under Construction','Upcoming') NULL DEFAULT NULL;

ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS property_age VARCHAR(10) NULL DEFAULT NULL AFTER age_years;
