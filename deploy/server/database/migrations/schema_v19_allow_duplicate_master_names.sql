-- ============================================================================
-- Cholan Properties — Schema v19: allow duplicate master-data names
-- ============================================================================
-- Removes the UNIQUE constraints that rejected a second row with the same
-- display name. The admin decides what is legitimate: Tamil Nadu repeats place
-- names constantly (a town and its district, the same village name in two
-- districts), and the business also wants the same type/category name to be
-- addable more than once.
--
-- Everything in the app resolves these rows by `id`, so a duplicate name is a
-- display concern, not a data-integrity one. Slug columns stay in place and
-- keep a plain (non-unique) index, so lookups stay fast.
--
-- v17 already freed districts and cities(district_id, slug). This finishes the
-- job for areas, property types and the product/service/project categories.
--
-- DELIBERATELY KEPT — these are functional identifiers, not display names:
--   * amenities.code        — PropertyService/ProjectService resolve a
--                             listing's amenities via findByCode(); duplicate
--                             codes would silently attach the wrong amenity.
--   * area_units.code       — listings store the code string ('sqft'), not an
--   * price_units.code        id, so a duplicate code makes the unit ambiguous.
--   * cities/areas OSM keys — how the Overpass seeder recognises a locality it
--                             has already imported. Dropping them would make
--                             every re-seed insert thousands of duplicates.
-- Duplicate *names* are now allowed in all of those tables regardless; only the
-- machine-facing key stays unique.
--
-- Idempotent: safe to re-run (MariaDB 10.5+ IF EXISTS / IF NOT EXISTS).
-- ============================================================================

USE cholan_properties;

SET NAMES utf8mb4;

-- ---- Areas: allow the same locality name twice under one city --------------
ALTER TABLE areas DROP INDEX IF EXISTS uq_areas_city_slug;
ALTER TABLE areas ADD  INDEX IF NOT EXISTS idx_areas_city_slug (city_id, slug);

-- ---- Property types: allow a repeated name inside a category ---------------
ALTER TABLE property_types DROP INDEX IF EXISTS uq_property_types;
ALTER TABLE property_types ADD  INDEX IF NOT EXISTS idx_property_types_category_name (category, name);

-- ---- Product / service / project categories --------------------------------
ALTER TABLE product_categories DROP INDEX IF EXISTS uq_product_categories_slug;
ALTER TABLE product_categories ADD  INDEX IF NOT EXISTS idx_product_categories_slug (slug);

ALTER TABLE service_categories DROP INDEX IF EXISTS uq_service_categories_slug;
ALTER TABLE service_categories ADD  INDEX IF NOT EXISTS idx_service_categories_slug (slug);

ALTER TABLE project_categories DROP INDEX IF EXISTS uq_project_categories_slug;
ALTER TABLE project_categories ADD  INDEX IF NOT EXISTS idx_project_categories_slug (slug);

-- ---- Lookup tables: names become free, codes stay unique -------------------
ALTER TABLE project_types DROP INDEX IF EXISTS uq_project_types_name;
ALTER TABLE project_types ADD  INDEX IF NOT EXISTS idx_project_types_name (name);

ALTER TABLE property_facing DROP INDEX IF EXISTS uq_facing_name;
ALTER TABLE property_facing ADD  INDEX IF NOT EXISTS idx_facing_name (name);

-- ---- Re-assert the v17 changes so a database that skipped v17 still ends up
-- ---- in the same state as one that ran it.
ALTER TABLE districts DROP INDEX IF EXISTS uq_districts_slug;
ALTER TABLE districts ADD  INDEX IF NOT EXISTS idx_districts_slug (slug);

ALTER TABLE cities DROP INDEX IF EXISTS uq_cities_district_slug;
ALTER TABLE cities ADD  INDEX IF NOT EXISTS idx_cities_district_slug (district_id, slug);
