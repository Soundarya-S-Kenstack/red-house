-- ============================================================================
-- Cholan Properties — Schema v27
--   Wanted posts can name preferred locations across several cities and
--   districts ("Anna Nagar, Chennai" and "RS Puram, Coimbatore"), not just
--   several localities of one city. The full list is stored as JSON:
--     [{"district":"Chennai","city":"Chennai","locality":"Anna Nagar"}, ...]
--   The first entry is still written to district_id / city_id / area_id, so
--   filters, agent matching and the detail page keep working off those
--   columns. Only written when a post has more than one location.
-- ============================================================================
-- Safe to re-run (MariaDB IF NOT EXISTS). Run AFTER schema_v26.
-- ============================================================================

ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS preferred_locations TEXT NULL DEFAULT NULL AFTER localities;
