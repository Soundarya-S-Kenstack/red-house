-- ============================================================================
-- Cholan Properties — Schema v32
--   Joint Venture (JV) becomes its own listing type (properties.listing_type
--   = 'jv'): a landowner offering land to a developer for joint development.
--
--   The JV-specific details live as JSON on the property row
--   (properties.jv_details_json) — they are only ever read and written as a
--   whole with their listing:
--     { landmark, projectTypes[], landType, landArea, landAreaUnit,
--       terms[], ownerBuiltupShare, ownerProfitShare,
--       roadWidth, roadWidthUnit, contactPhone, whatsappPhone }
--   The land area is also copied (rounded) to area_min / area_max and its
--   unit to area_unit, so cards, sorting and area filters keep working.
-- ============================================================================
-- Safe to re-run. Run AFTER schema_v31. Until it runs, posting a JV fails;
-- every other post keeps working.
-- ============================================================================

ALTER TABLE properties
  MODIFY COLUMN listing_type ENUM('buy','rent','wanted','commercial','plot','pg','jv') NOT NULL;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'properties' AND COLUMN_NAME = 'jv_details_json');
SET @sql := IF(@col = 0,
  'ALTER TABLE properties ADD COLUMN jv_details_json LONGTEXT NULL DEFAULT NULL AFTER pg_details_json',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
