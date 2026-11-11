-- ============================================================================
-- Cholan Properties — Schema v17: Bilingual master data + duplicate names
-- ============================================================================
-- Two changes to the master/reference tables driven by the admin Master Data
-- screen:
--
-- 1. `name_ta` — the Tamil label. Until now admins crammed both languages into
--    the single `name` column ("House வீடு", "Site சைட்"), which made the
--    English name unusable for matching/slugs and impossible to render on its
--    own. `name` now holds English only and `name_ta` the Tamil counterpart;
--    both are edited side by side in the admin UI. Nullable throughout, so
--    every existing row stays valid and Tamil is filled in over time.
--
-- 2. Dropping the name/slug UNIQUE keys on districts + cities. Tamil Nadu has
--    genuinely repeated place names (a town and its district, or the same
--    village name in two districts), and the admin needs to add them. Slugs
--    stay indexed as plain (non-unique) KEYs so lookups remain fast, and the
--    application resolves ambiguity by id — never by slug alone.
--
-- Idempotent: safe to re-run. Uses IF NOT EXISTS / IF EXISTS (MariaDB 10.5+),
-- which is what XAMPP ships.
-- ============================================================================

USE cholan_properties;

-- ---- 1. Tamil name columns -------------------------------------------------

ALTER TABLE districts          ADD COLUMN IF NOT EXISTS name_ta VARCHAR(150) NULL AFTER name;
ALTER TABLE cities             ADD COLUMN IF NOT EXISTS name_ta VARCHAR(150) NULL AFTER name;
ALTER TABLE areas              ADD COLUMN IF NOT EXISTS name_ta VARCHAR(150) NULL AFTER name;
ALTER TABLE property_types     ADD COLUMN IF NOT EXISTS name_ta VARCHAR(150) NULL AFTER name;
ALTER TABLE product_categories ADD COLUMN IF NOT EXISTS name_ta VARCHAR(150) NULL AFTER name;
ALTER TABLE service_categories ADD COLUMN IF NOT EXISTS name_ta VARCHAR(150) NULL AFTER name;
ALTER TABLE project_categories ADD COLUMN IF NOT EXISTS name_ta VARCHAR(150) NULL AFTER name;
ALTER TABLE amenities          ADD COLUMN IF NOT EXISTS label_ta VARCHAR(150) NULL AFTER label;
ALTER TABLE project_types      ADD COLUMN IF NOT EXISTS name_ta VARCHAR(150) NULL AFTER name;
ALTER TABLE property_facing    ADD COLUMN IF NOT EXISTS name_ta VARCHAR(150) NULL AFTER name;
ALTER TABLE area_units         ADD COLUMN IF NOT EXISTS name_ta VARCHAR(150) NULL AFTER name;
ALTER TABLE price_units        ADD COLUMN IF NOT EXISTS name_ta VARCHAR(150) NULL AFTER name;

-- ---- 2. Allow duplicate district / city names ------------------------------
-- Districts: uq_districts_slug -> non-unique index.
ALTER TABLE districts DROP INDEX IF EXISTS uq_districts_slug;
ALTER TABLE districts ADD  INDEX IF NOT EXISTS idx_districts_slug (slug);

-- Cities: uq_cities_district_slug -> non-unique index on (district_id, slug).
ALTER TABLE cities DROP INDEX IF EXISTS uq_cities_district_slug;
ALTER TABLE cities ADD  INDEX IF NOT EXISTS idx_cities_district_slug (district_id, slug);

-- Areas keep uq_areas_city_slug: localities are disambiguated by their parent
-- city already, and the Overpass seeder relies on that key for its upsert.
-- Only districts and cities were called out as needing duplicates.

-- Property types keep uq_property_types (category, name) — a duplicate type
-- name inside one category would be indistinguishable in every dropdown.
