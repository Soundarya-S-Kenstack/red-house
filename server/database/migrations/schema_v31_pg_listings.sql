-- ============================================================================
-- Cholan Properties — Schema v31
--   PG / Hostel becomes its own listing type (properties.listing_type = 'pg'),
--   separate from rent homes and from apartment projects.
--
--   The PG-specific details live as JSON on the property row
--   (properties.pg_details_json) — they are only ever read and written as a
--   whole with their listing:
--     { pgFor[], suitedFor[], food{available, meals[]}, commonAreas[],
--       totalBeds, availableBeds,
--       sharing[{ type, rent, deposit, amenities[] }] }
--   The lowest sharing rent / deposit are copied to monthly_rent /
--   security_deposit so cards, sorting and price display keep working.
-- ============================================================================
-- Safe to re-run. Run AFTER schema_v30. Until it runs, posting a PG fails;
-- every other post keeps working.
-- ============================================================================

ALTER TABLE properties
  MODIFY COLUMN listing_type ENUM('buy','rent','wanted','commercial','plot','pg') NOT NULL;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'properties' AND COLUMN_NAME = 'pg_details_json');
SET @sql := IF(@col = 0,
  'ALTER TABLE properties ADD COLUMN pg_details_json LONGTEXT NULL DEFAULT NULL AFTER preferred_locations',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
