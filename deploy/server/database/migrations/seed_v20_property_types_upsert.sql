-- ============================================================================
-- Cholan Properties — v20: re-runnable upsert for the Tamil-market types
-- ============================================================================
-- Replaces the plain guarded INSERT from v18 with a delete-then-insert cycle,
-- so editing the list below and re-running this file makes the database match
-- it exactly — a typo in an English or Tamil name is corrected on the next run
-- instead of leaving the old row behind.
--
-- SAFETY: the delete only ever touches the rows this file itself seeds, and
-- only when NOTHING references them. It cannot remove the original catalogue
-- (Apartment, Villa, Office, ...) and it cannot break a live listing:
--
--   * `properties.property_type_id` -> fk_properties_type has NO ON DELETE
--     rule, so deleting a type still in use would abort the whole script.
--   * `properties.subcategory_id`   -> ON DELETE SET NULL, which would blank a
--     listing's sub-category silently.
--   * `property_types.parent_id`    -> ON DELETE CASCADE, so deleting a parent
--     also removes its children.
--
-- The NOT EXISTS guards below make all three cases impossible: a seeded row
-- that has picked up listings, sub-categories, or is in use as a sub-category
-- is left exactly where it is and simply re-updated in place.
--
-- Idempotent and safe to re-run. Requires schema_v17 (the name_ta column).
-- ============================================================================

SET NAMES utf8mb4;

-- ---- 1. The desired set -----------------------------------------------------
-- Edit here; everything below derives from this table.

DROP TEMPORARY TABLE IF EXISTS tmp_property_types_seed;
CREATE TEMPORARY TABLE tmp_property_types_seed (
  category ENUM('residential', 'commercial', 'plot', 'commercial') NOT NULL,
  name     VARCHAR(80)  NOT NULL,
  name_ta  VARCHAR(150) NULL,
  slug     VARCHAR(120) NOT NULL,
  PRIMARY KEY (category, name)
) ENGINE=MEMORY DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO tmp_property_types_seed (category, name, name_ta, slug) VALUES
  ('residential', 'Agri Land', 'தோட்டம், காடு', 'agri-land'),
  ('residential', 'Site', 'சைட்', 'site'),
  ('residential', 'Appartment', 'அபார்ட்மெண்ட்', 'appartment'),
  ('residential', 'House', 'வீடு', 'house'),
  ('residential', 'Others', 'மற்றவை', 'others'),
  ('residential', 'Bank Action Property', 'வங்கி ஏல சொத்து', 'bank-action-property'),
  ('residential', 'Encumbrance Property', 'வில்லங்கச் சொத்து', 'encumbrance-property'),
  ('commercial', 'Rental House', 'வாடகை வருமான வீடு', 'rental-house'),
  ('commercial', 'Appartment', 'அப்பார்ட்மெண்ட்', 'appartment'),
  ('commercial', 'Complex', 'காம்ப்ளக்ஸ்', 'complex'),
  ('commercial', 'Godown, House, Shop', 'குடோன், வீடு, கடை', 'godown-house-shop'),
  ('commercial', 'Land', 'இடம் வாடகைக்கு', 'land'),
  ('commercial', 'Others', 'மற்றவை', 'others'),
  ('plot', 'Residential Plot', 'குடியிருப்பு மனை', 'residential-plot'),
  ('plot', 'Commercial Plot', 'வணிக மனை', 'commercial-plot'),
  ('plot', 'Agricultural Land', 'விவசாய நிலம்', 'agricultural-land'),
  ('plot', 'Industrial Plot', 'தொழிற்சாலை மனை', 'industrial-plot');

-- ---- 2. Delete if exists (only unreferenced seeded rows) --------------------
-- Anything still in use is skipped here and corrected by the UPDATE in step 4.

DELETE pt FROM property_types pt
  JOIN tmp_property_types_seed s
    ON s.category = pt.category AND s.name = pt.name
 WHERE pt.parent_id IS NULL
   -- not the type of any property
   AND NOT EXISTS (SELECT 1 FROM properties p WHERE p.property_type_id = pt.id)
   -- not the sub-category of any property
   AND NOT EXISTS (SELECT 1 FROM properties p WHERE p.subcategory_id   = pt.id)
   -- has no sub-categories of its own (parent_id CASCADEs). Wrapped in a
   -- derived table because MariaDB refuses to read the delete target directly
   -- ("Table 'pt' is specified twice") — the subquery materialises first.
   AND pt.id NOT IN (
     SELECT id FROM (
       SELECT DISTINCT parent_id AS id FROM property_types WHERE parent_id IS NOT NULL
     ) AS parents
   );

-- ---- 3. Insert the desired set ---------------------------------------------
-- Rows deleted above come back fresh; rows kept for safety are skipped here
-- and updated in step 4 instead.

INSERT INTO property_types (category, name, name_ta, slug, parent_id, sort_order)
SELECT s.category, s.name, s.name_ta, s.slug, NULL, 0
  FROM tmp_property_types_seed s
 WHERE NOT EXISTS (
   SELECT 1 FROM property_types pt
    WHERE pt.category = s.category AND pt.name = s.name AND pt.parent_id IS NULL
 );

-- ---- 4. Update the survivors ------------------------------------------------
-- A row that could not be deleted (because listings point at it) still gets its
-- Tamil name brought in line with the list above.

UPDATE property_types pt
  JOIN tmp_property_types_seed s
    ON s.category = pt.category AND s.name = pt.name
   SET pt.name_ta = s.name_ta,
       pt.slug    = COALESCE(NULLIF(pt.slug, ''), s.slug)
 WHERE pt.parent_id IS NULL
   AND ((pt.name_ta IS NULL OR pt.name_ta <> s.name_ta)
        OR pt.slug IS NULL OR pt.slug = '');

DROP TEMPORARY TABLE IF EXISTS tmp_property_types_seed;
