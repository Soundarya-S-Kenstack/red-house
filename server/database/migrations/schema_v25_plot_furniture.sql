-- ============================================================================
-- Cholan Properties — Schema v25
--   Each site in a project can list its own furniture / fittings (Sofa, AC,
--   Wardrobe...). Stored as comma-separated amenity codes from the master
--   `amenities` table (group_name = 'furniture'), the same way
--   projects.nearby_areas stores its list.
-- ============================================================================
-- Safe to re-run (MariaDB IF NOT EXISTS).
-- ============================================================================

ALTER TABLE project_plots
  ADD COLUMN IF NOT EXISTS amenities VARCHAR(500) NULL DEFAULT NULL AFTER bedrooms;
