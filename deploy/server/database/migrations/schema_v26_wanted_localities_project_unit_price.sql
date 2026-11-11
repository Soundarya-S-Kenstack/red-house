-- ============================================================================
-- Cholan Properties — Schema v26
--   1. Wanted posts keep *every* preferred locality the buyer picked. The
--      listing still resolves one area_id (the first pick) for filters and
--      agent matching; the full list lives in properties.localities,
--      comma-separated, the same way nearby_areas stores its list. Extra
--      localities used to be pushed into nearby_areas, so the page showed
--      only one location.
--   2. Projects get a single unit price — an amount per area unit
--      ("₹ 1.5 L per Cent"). price_unit holds a master price_units code
--      (per_sqft, per_cent, per_acre, ...).
-- ============================================================================
-- Safe to re-run (MariaDB IF NOT EXISTS). Run AFTER schema_v25.
-- ============================================================================

ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS localities VARCHAR(1000) NULL DEFAULT NULL AFTER area_id;

ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS unit_price DECIMAL(14,2) NULL DEFAULT NULL AFTER price_per_sqft,
  ADD COLUMN IF NOT EXISTS price_unit VARCHAR(30) NULL DEFAULT NULL AFTER unit_price;
