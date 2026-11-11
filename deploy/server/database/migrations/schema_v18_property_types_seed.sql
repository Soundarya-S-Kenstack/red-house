-- ============================================================================
-- Cholan Properties — Schema v18: Tamil-market property types
-- ============================================================================
-- Adds the residential/commercial property types the business actually uses in
-- Tamil Nadu listings, each with its Tamil name in `name_ta`.
--
-- The four `plot` types requested (Residential / Commercial / Agricultural /
-- Industrial) are NOT inserted here: they already exist in property_types from
-- the original seed, with Tamil names. This migration only tops up their
-- name_ta if it is still empty, rather than creating duplicates.
--
-- Requires schema_v17_bilingual_master_data.sql (adds the name_ta column).
--
-- Idempotent: every insert is guarded on (category, name) not already existing,
-- so re-running changes nothing. Safe to run on local and live alike.
-- ============================================================================

USE cholan_properties;

SET NAMES utf8mb4;

-- ---- Residential ------------------------------------------------------------
INSERT INTO property_types (category, name, name_ta, parent_id, sort_order)
SELECT * FROM (
  SELECT 'residential' AS category, 'Agri Land'            AS name, 'தோட்டம், காடு'      AS name_ta, NULL AS parent_id, 0 AS sort_order UNION ALL
  SELECT 'residential', 'Site',                 'சைட்',                NULL, 0 UNION ALL
  SELECT 'residential', 'Appartment',           'அபார்ட்மெண்ட்',        NULL, 0 UNION ALL
  SELECT 'residential', 'House',                'வீடு',                NULL, 0 UNION ALL
  SELECT 'residential', 'Others',               'மற்றவை',              NULL, 0 UNION ALL
  SELECT 'residential', 'Bank Action Property', 'வங்கி ஏல சொத்து',      NULL, 0 UNION ALL
  SELECT 'residential', 'Encumbrance Property', 'வில்லங்கச் சொத்து',    NULL, 0
) AS src
WHERE NOT EXISTS (
  SELECT 1 FROM property_types pt
   WHERE pt.category = src.category AND pt.name = src.name AND pt.parent_id IS NULL
);

-- ---- Commercial -------------------------------------------------------------
INSERT INTO property_types (category, name, name_ta, parent_id, sort_order)
SELECT * FROM (
  SELECT 'commercial' AS category, 'Rental House' AS name, 'வாடகை வருமான வீடு' AS name_ta, NULL AS parent_id, 0 AS sort_order UNION ALL
  SELECT 'commercial', 'Appartment',          'அப்பார்ட்மெண்ட்',            NULL, 0 UNION ALL
  SELECT 'commercial', 'Complex',             'காம்ப்ளக்ஸ்',                NULL, 0 UNION ALL
  SELECT 'commercial', 'Godown, House, Shop', 'குடோன், வீடு, கடை',          NULL, 0 UNION ALL
  SELECT 'commercial', 'Land',                'இடம் வாடகைக்கு',            NULL, 0 UNION ALL
  SELECT 'commercial', 'Others',              'மற்றவை',                    NULL, 0
) AS src
WHERE NOT EXISTS (
  SELECT 1 FROM property_types pt
   WHERE pt.category = src.category AND pt.name = src.name AND pt.parent_id IS NULL
);

-- ---- Plot -------------------------------------------------------------------
-- Already present from the original seed. Insert only if a database somehow
-- lacks them, then backfill Tamil names on rows that still have none.
INSERT INTO property_types (category, name, name_ta, parent_id, sort_order)
SELECT * FROM (
  SELECT 'plot' AS category, 'Residential Plot' AS name, 'குடியிருப்பு மனை' AS name_ta, NULL AS parent_id, 0 AS sort_order UNION ALL
  SELECT 'plot', 'Commercial Plot',   'வணிக மனை',         NULL, 0 UNION ALL
  SELECT 'plot', 'Agricultural Land', 'விவசாய நிலம்',      NULL, 0 UNION ALL
  SELECT 'plot', 'Industrial Plot',   'தொழிற்சாலை மனை',    NULL, 0
) AS src
WHERE NOT EXISTS (
  SELECT 1 FROM property_types pt
   WHERE pt.category = src.category AND pt.name = src.name AND pt.parent_id IS NULL
);

UPDATE property_types SET name_ta = 'குடியிருப்பு மனை' WHERE category = 'plot' AND name = 'Residential Plot'  AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'வணிக மனை'         WHERE category = 'plot' AND name = 'Commercial Plot'   AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'விவசாய நிலம்'      WHERE category = 'plot' AND name = 'Agricultural Land' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'தொழிற்சாலை மனை'    WHERE category = 'plot' AND name = 'Industrial Plot'   AND (name_ta IS NULL OR name_ta = '');
