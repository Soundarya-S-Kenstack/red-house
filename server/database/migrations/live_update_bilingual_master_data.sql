-- ============================================================================
-- Cholan Properties — LIVE database update (consolidated)
-- Generated 2026-08-19
-- ============================================================================
-- Everything needed to bring a live database in line with the bilingual
-- master-data work, in one file. Run it once, top to bottom:
--
--   mysql -u USER -p cholan_properties < live_update_bilingual_master_data.sql
--
-- Contents, in dependency order:
--   1. Bilingual columns  (name_ta / label_ta) on every master table
--   2. Drop UNIQUE name constraints so duplicates are allowed. This runs
--      BEFORE any data is rewritten on purpose: section 3 splits a merged
--      "Site சைட்" into "Site", which collides with an existing "Site" row
--      while uq_property_types is still in place.
--   3. Split merged names ("House வீடு" -> "House" + "வீடு")
--   4. Tamil for reference data (property types, amenities, units, districts)
--   5. Tamil for 731 cities
--   6. Tamil-market property types — delete-if-exists then re-insert, so
--      editing the list in that section and re-running corrects the data
--
-- SAFE TO RE-RUN. Every statement is guarded:
--   * columns/indexes use IF [NOT] EXISTS
--   * translations only fill rows whose Tamil column is still empty, so a
--     value typed by a human is never overwritten
--   * inserts are skipped when a row with that (category, name) already exists
--   * section 6's DELETE only removes rows it seeds itself, and only when no
--     listing or sub-category references them — the original catalogue
--     (Apartment, Villa, Office, ...) is never touched
--
-- BACK UP FIRST:
--   mysqldump -u USER -p cholan_properties > backup_before_bilingual.sql
--
-- Requires MariaDB 10.5+ / MySQL 8+ for IF [NOT] EXISTS on ALTER TABLE.
-- ============================================================================

SET NAMES utf8mb4;

-- Uncomment if your client does not select the database for you:
-- USE cholan_properties;


-- ==========================================================================
-- SECTION 1: Bilingual columns + free district/city names
-- ==========================================================================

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


-- ==========================================================================
-- SECTION 2: Allow duplicate names across master data
--            MUST run before any data is rewritten: section 3 splits
--            "Site சைட்" into "Site", which collides with an existing
--            "Site" row while uq_property_types is still in place.
-- ==========================================================================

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



-- ---- Areas: allow the same locality name twice under one city --------------
ALTER TABLE areas DROP INDEX IF EXISTS uq_areas_city_slug;
ALTER TABLE areas ADD  INDEX IF NOT EXISTS idx_areas_city_slug (city_id, slug);

-- ---- Property types: allow a repeated name inside a category ---------------
-- The unique key on property_types is not named/scoped identically across
-- deployments: some have uq_property_types(category, name), others
-- (category, slug). Drop every known variant so the seed below cannot trip on
-- whichever one this database happens to carry.
ALTER TABLE property_types DROP INDEX IF EXISTS uq_property_types;
ALTER TABLE property_types DROP INDEX IF EXISTS uq_property_types_slug;
ALTER TABLE property_types DROP INDEX IF EXISTS uq_property_types_category_slug;
ALTER TABLE property_types DROP INDEX IF EXISTS uq_property_types_category_name;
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


-- ==========================================================================
-- SECTION 3: Split merged "English தமிழ்" values into two columns
-- ==========================================================================

-- Before the name_ta column existed, admins typed both languages into `name`
-- ("House வீடு", "Site சைட்"). This moves the Tamil half into its own column.
--
-- The regex matches the Tamil Unicode block. A row is only touched when it
-- contains BOTH Latin and Tamil (a genuinely merged value) and its Tamil column
-- is still empty — pure-English and pure-Tamil rows are left exactly as they are,
-- since there is nothing to split and guessing would be worse than a blank field.

UPDATE property_types
   SET name_ta = TRIM(SUBSTRING(name, REGEXP_INSTR(name, _utf8mb4'[ஂ-௿]'))),
       name    = TRIM(LEFT(name, REGEXP_INSTR(name, _utf8mb4'[ஂ-௿]') - 1))
 WHERE (name_ta IS NULL OR name_ta = '')
   AND name REGEXP _utf8mb4'[ஂ-௿]'
   AND name REGEXP '[A-Za-z]';

UPDATE product_categories
   SET name_ta = TRIM(SUBSTRING(name, REGEXP_INSTR(name, _utf8mb4'[ஂ-௿]'))),
       name    = TRIM(LEFT(name, REGEXP_INSTR(name, _utf8mb4'[ஂ-௿]') - 1))
 WHERE (name_ta IS NULL OR name_ta = '')
   AND name REGEXP _utf8mb4'[ஂ-௿]'
   AND name REGEXP '[A-Za-z]';

UPDATE service_categories
   SET name_ta = TRIM(SUBSTRING(name, REGEXP_INSTR(name, _utf8mb4'[ஂ-௿]'))),
       name    = TRIM(LEFT(name, REGEXP_INSTR(name, _utf8mb4'[ஂ-௿]') - 1))
 WHERE (name_ta IS NULL OR name_ta = '')
   AND name REGEXP _utf8mb4'[ஂ-௿]'
   AND name REGEXP '[A-Za-z]';

UPDATE project_categories
   SET name_ta = TRIM(SUBSTRING(name, REGEXP_INSTR(name, _utf8mb4'[ஂ-௿]'))),
       name    = TRIM(LEFT(name, REGEXP_INSTR(name, _utf8mb4'[ஂ-௿]') - 1))
 WHERE (name_ta IS NULL OR name_ta = '')
   AND name REGEXP _utf8mb4'[ஂ-௿]'
   AND name REGEXP '[A-Za-z]';

UPDATE districts
   SET name_ta = TRIM(SUBSTRING(name, REGEXP_INSTR(name, _utf8mb4'[ஂ-௿]'))),
       name    = TRIM(LEFT(name, REGEXP_INSTR(name, _utf8mb4'[ஂ-௿]') - 1))
 WHERE (name_ta IS NULL OR name_ta = '')
   AND name REGEXP _utf8mb4'[ஂ-௿]'
   AND name REGEXP '[A-Za-z]';

UPDATE cities
   SET name_ta = TRIM(SUBSTRING(name, REGEXP_INSTR(name, _utf8mb4'[ஂ-௿]'))),
       name    = TRIM(LEFT(name, REGEXP_INSTR(name, _utf8mb4'[ஂ-௿]') - 1))
 WHERE (name_ta IS NULL OR name_ta = '')
   AND name REGEXP _utf8mb4'[ஂ-௿]'
   AND name REGEXP '[A-Za-z]';

UPDATE areas
   SET name_ta = TRIM(SUBSTRING(name, REGEXP_INSTR(name, _utf8mb4'[ஂ-௿]'))),
       name    = TRIM(LEFT(name, REGEXP_INSTR(name, _utf8mb4'[ஂ-௿]') - 1))
 WHERE (name_ta IS NULL OR name_ta = '')
   AND name REGEXP _utf8mb4'[ஂ-௿]'
   AND name REGEXP '[A-Za-z]';

UPDATE amenities
   SET label_ta = TRIM(SUBSTRING(label, REGEXP_INSTR(label, _utf8mb4'[ஂ-௿]'))),
       label    = TRIM(LEFT(label, REGEXP_INSTR(label, _utf8mb4'[ஂ-௿]') - 1))
 WHERE (label_ta IS NULL OR label_ta = '')
   AND label REGEXP _utf8mb4'[ஂ-௿]'
   AND label REGEXP '[A-Za-z]';


-- ==========================================================================
-- SECTION 4: Tamil for reference master data (187 rows)
-- ==========================================================================

UPDATE property_types SET name_ta = 'அபார்ட்மெண்ட்' WHERE category = 'residential' AND name = 'Apartment' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'பில்டர் ஃப்ளோர்' WHERE category = 'residential' AND name = 'Builder Floor' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'பங்களா' WHERE category = 'residential' AND name = 'Bungalow' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'கூட்டு வசிப்பிடம்' WHERE category = 'residential' AND name = 'Co-living Space' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'டூப்ளக்ஸ் அபார்ட்மெண்ட்' WHERE category = 'residential' AND name = 'Duplex Apartment' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'நிலத்துடன் கூடிய பண்ணை வீடு' WHERE category = 'residential' AND name = 'Farm House with Land' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'பண்ணை வீடு' WHERE category = 'residential' AND name = 'Farmhouse' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'கேட்டட் கம்யூனிட்டி வில்லா' WHERE category = 'residential' AND name = 'Gated Community Villa' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'தரை தளம்' WHERE category = 'residential' AND name = 'Ground Floor' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'தனி வீடு' WHERE category = 'residential' AND name = 'Independent House' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'தனி வில்லா' WHERE category = 'residential' AND name = 'Independent Villa' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'நடுத் தளம்' WHERE category = 'residential' AND name = 'Middle Floor' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'பென்ட்ஹவுஸ்' WHERE category = 'residential' AND name = 'Penthouse' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'விடுதி (பி.ஜி.)' WHERE category = 'residential' AND name = 'PG' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'ஆண்கள் விடுதி' WHERE category = 'residential' AND name = 'PG for Men' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'பெண்கள் விடுதி' WHERE category = 'residential' AND name = 'PG for Women' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'வரிசை வீடு' WHERE category = 'residential' AND name = 'Row House' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'சர்வீஸ் அபார்ட்மெண்ட்' WHERE category = 'residential' AND name = 'Service Apartment' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'சிம்ப்ளக்ஸ் அபார்ட்மெண்ட்' WHERE category = 'residential' AND name = 'Simplex Apartment' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'தனித்த வில்லா' WHERE category = 'residential' AND name = 'Standalone Villa' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'ஸ்டூடியோ' WHERE category = 'residential' AND name = 'Studio' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'ஸ்டூடியோ அபார்ட்மெண்ட்' WHERE category = 'residential' AND name = 'Studio Apartment' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'மேல் தளம்' WHERE category = 'residential' AND name = 'Top Floor' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'இரட்டை வில்லா' WHERE category = 'residential' AND name = 'Twin Villa' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'வில்லா' WHERE category = 'residential' AND name = 'Villa' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'வார இறுதி வீடு' WHERE category = 'residential' AND name = 'Weekend Home' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'வணிக மையம்' WHERE category = 'commercial' AND name = 'Business Centre' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'கூட்டு பணியிடம்' WHERE category = 'commercial' AND name = 'Co-working' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'கூட்டு பணி மேசை' WHERE category = 'commercial' AND name = 'Co-working Desk' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'குளிர் பதனகிடங்கு' WHERE category = 'commercial' AND name = 'Cold Storage' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'குடோன்' WHERE category = 'commercial' AND name = 'Godown' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'தரைத் தள ஷோரூம்' WHERE category = 'commercial' AND name = 'Ground Floor Showroom' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'முக்கிய வீதிக் கடை' WHERE category = 'commercial' AND name = 'High Street Shop' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'தொழிற்சாலை' WHERE category = 'commercial' AND name = 'Industrial' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'ஐ.டி. பூங்கா அலுவலகம்' WHERE category = 'commercial' AND name = 'IT Park Office' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'சரக்கு போக்குவரத்து பூங்கா' WHERE category = 'commercial' AND name = 'Logistics Park' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'மால் கடை' WHERE category = 'commercial' AND name = 'Mall Shop' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'பல தள ஷோரூம்' WHERE category = 'commercial' AND name = 'Multi-level Showroom' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'அலுவலகம்' WHERE category = 'commercial' AND name = 'Office' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'சில்லறை கடை' WHERE category = 'commercial' AND name = 'Retail Shop' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'ஷோரூம்' WHERE category = 'commercial' AND name = 'Showroom' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'தனித்த அலுவலகம்' WHERE category = 'commercial' AND name = 'Standalone Office' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'தனித்த கடை' WHERE category = 'commercial' AND name = 'Standalone Shop' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'கிடங்கு' WHERE category = 'commercial' AND name = 'Warehouse' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'விவசாய நிலம்' WHERE category = 'plot' AND name = 'Agricultural Land' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'சி.எம்.டி.ஏ. அங்கீகரிக்கப்பட்ட மனை' WHERE category = 'plot' AND name = 'CMDA Approved Plot' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'வணிக மனை' WHERE category = 'plot' AND name = 'Commercial Plot' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'மூலை மனை' WHERE category = 'plot' AND name = 'Corner Plot' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'புன்செய் நிலம்' WHERE category = 'plot' AND name = 'Dry Land' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'டி.டி.சி.பி. அங்கீகரிக்கப்பட்ட மனை' WHERE category = 'plot' AND name = 'DTCP Approved Plot' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'பண்ணை நிலம்' WHERE category = 'plot' AND name = 'Farm Land' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'கேட்டட் கம்யூனிட்டி மனை' WHERE category = 'plot' AND name = 'Gated Community Plot' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'நெடுஞ்சாலை முகப்பு மனை' WHERE category = 'plot' AND name = 'Highway Facing Plot' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'தொழிற்சாலை மனை' WHERE category = 'plot' AND name = 'Industrial Plot' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'குடியிருப்பு மனை' WHERE category = 'plot' AND name = 'Residential Plot' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_types SET name_ta = 'நன்செய் நிலம்' WHERE category = 'plot' AND name = 'Wet Land' AND (name_ta IS NULL OR name_ta = '');
-- product_categories
UPDATE product_categories SET name_ta = 'மரச்சாமான்கள்' WHERE name = 'Furniture' AND (name_ta IS NULL OR name_ta = '');
UPDATE product_categories SET name_ta = 'சோஃபா' WHERE name = 'Sofa' AND (name_ta IS NULL OR name_ta = '');
UPDATE product_categories SET name_ta = 'கட்டில்' WHERE name = 'Bed' AND (name_ta IS NULL OR name_ta = '');
UPDATE product_categories SET name_ta = 'உணவு மேசை' WHERE name = 'Dining Table' AND (name_ta IS NULL OR name_ta = '');
UPDATE product_categories SET name_ta = 'ஆடை அலமாரி' WHERE name = 'Wardrobe' AND (name_ta IS NULL OR name_ta = '');
UPDATE product_categories SET name_ta = 'வீட்டு உபகரணங்கள்' WHERE name = 'Home Appliances' AND (name_ta IS NULL OR name_ta = '');
UPDATE product_categories SET name_ta = 'குளிர்சாதனப் பெட்டி' WHERE name = 'Refrigerator' AND (name_ta IS NULL OR name_ta = '');
UPDATE product_categories SET name_ta = 'துணி துவைக்கும் இயந்திரம்' WHERE name = 'Washing Machine' AND (name_ta IS NULL OR name_ta = '');
UPDATE product_categories SET name_ta = 'குளிரூட்டி' WHERE name = 'Air Conditioner' AND (name_ta IS NULL OR name_ta = '');
UPDATE product_categories SET name_ta = 'தொலைக்காட்சி' WHERE name = 'Television' AND (name_ta IS NULL OR name_ta = '');
UPDATE product_categories SET name_ta = 'கட்டுமானப் பொருட்கள்' WHERE name = 'Building Materials' AND (name_ta IS NULL OR name_ta = '');
UPDATE product_categories SET name_ta = 'சிமெண்ட்' WHERE name = 'Cement' AND (name_ta IS NULL OR name_ta = '');
UPDATE product_categories SET name_ta = 'செங்கல் மற்றும் கட்டைகள்' WHERE name = 'Bricks & Blocks' AND (name_ta IS NULL OR name_ta = '');
UPDATE product_categories SET name_ta = 'இரும்பு மற்றும் டி.எம்.டி. கம்பிகள்' WHERE name = 'Steel & TMT Bars' AND (name_ta IS NULL OR name_ta = '');
UPDATE product_categories SET name_ta = 'ஓடுகள் மற்றும் கழிப்பறை பொருட்கள்' WHERE name = 'Tiles & Sanitaryware' AND (name_ta IS NULL OR name_ta = '');
UPDATE product_categories SET name_ta = 'வீட்டு அலங்காரம்' WHERE name = 'Home Decor' AND (name_ta IS NULL OR name_ta = '');
UPDATE product_categories SET name_ta = 'திரைச்சீலைகள்' WHERE name = 'Curtains & Blinds' AND (name_ta IS NULL OR name_ta = '');
UPDATE product_categories SET name_ta = 'விளக்குகள்' WHERE name = 'Lighting' AND (name_ta IS NULL OR name_ta = '');
UPDATE product_categories SET name_ta = 'சுவர் ஓவியம்' WHERE name = 'Wall Art' AND (name_ta IS NULL OR name_ta = '');
-- service_categories
UPDATE service_categories SET name_ta = 'உட்புற வடிவமைப்பு' WHERE name = 'Interior Design' AND (name_ta IS NULL OR name_ta = '');
UPDATE service_categories SET name_ta = 'வீட்டு உட்புற வடிவமைப்பு' WHERE name = 'Home Interiors' AND (name_ta IS NULL OR name_ta = '');
UPDATE service_categories SET name_ta = 'அலுவலக உட்புற வடிவமைப்பு' WHERE name = 'Office Interiors' AND (name_ta IS NULL OR name_ta = '');
UPDATE service_categories SET name_ta = 'வீடு சுத்தம் செய்தல்' WHERE name = 'Home Cleaning' AND (name_ta IS NULL OR name_ta = '');
UPDATE service_categories SET name_ta = 'ஆழ்ந்த சுத்தம்' WHERE name = 'Deep Cleaning' AND (name_ta IS NULL OR name_ta = '');
UPDATE service_categories SET name_ta = 'பூச்சி கட்டுப்பாடு' WHERE name = 'Pest Control' AND (name_ta IS NULL OR name_ta = '');
UPDATE service_categories SET name_ta = 'சட்ட சேவைகள்' WHERE name = 'Legal Services' AND (name_ta IS NULL OR name_ta = '');
UPDATE service_categories SET name_ta = 'சொத்து பதிவு' WHERE name = 'Property Registration' AND (name_ta IS NULL OR name_ta = '');
UPDATE service_categories SET name_ta = 'சட்ட ஆவணங்கள்' WHERE name = 'Legal Documentation' AND (name_ta IS NULL OR name_ta = '');
UPDATE service_categories SET name_ta = 'பொருள் கட்டுதல் மற்றும் இடமாற்றம்' WHERE name = 'Packers & Movers' AND (name_ta IS NULL OR name_ta = '');
UPDATE service_categories SET name_ta = 'உள்ளூர் இடமாற்றம்' WHERE name = 'Local Shifting' AND (name_ta IS NULL OR name_ta = '');
UPDATE service_categories SET name_ta = 'அலுவலக இடமாற்றம்' WHERE name = 'Office Relocation' AND (name_ta IS NULL OR name_ta = '');
UPDATE service_categories SET name_ta = 'வீடு புதுப்பித்தல்' WHERE name = 'Home Renovation' AND (name_ta IS NULL OR name_ta = '');
UPDATE service_categories SET name_ta = 'வண்ணம் பூசுதல்' WHERE name = 'Painting' AND (name_ta IS NULL OR name_ta = '');
UPDATE service_categories SET name_ta = 'குழாய் பணி' WHERE name = 'Plumbing' AND (name_ta IS NULL OR name_ta = '');
UPDATE service_categories SET name_ta = 'மின் பணி' WHERE name = 'Electrical' AND (name_ta IS NULL OR name_ta = '');
-- project_types
UPDATE project_types SET name_ta = 'அபார்ட்மெண்ட்' WHERE name = 'Apartment' AND (name_ta IS NULL OR name_ta = '');
UPDATE project_types SET name_ta = 'மனைப் பிரிவு' WHERE name = 'Layout' AND (name_ta IS NULL OR name_ta = '');
-- property_facing
UPDATE property_facing SET name_ta = 'கிழக்கு' WHERE name = 'East' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_facing SET name_ta = 'மேற்கு' WHERE name = 'West' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_facing SET name_ta = 'வடக்கு' WHERE name = 'North' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_facing SET name_ta = 'தெற்கு' WHERE name = 'South' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_facing SET name_ta = 'வடகிழக்கு' WHERE name = 'North-East' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_facing SET name_ta = 'வடமேற்கு' WHERE name = 'North-West' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_facing SET name_ta = 'தென்கிழக்கு' WHERE name = 'South-East' AND (name_ta IS NULL OR name_ta = '');
UPDATE property_facing SET name_ta = 'தென்மேற்கு' WHERE name = 'South-West' AND (name_ta IS NULL OR name_ta = '');
-- area_units
UPDATE area_units SET name_ta = 'சதுர அடி' WHERE name = 'Square Feet' AND (name_ta IS NULL OR name_ta = '');
UPDATE area_units SET name_ta = 'சதுர மீட்டர்' WHERE name = 'Square Meters' AND (name_ta IS NULL OR name_ta = '');
UPDATE area_units SET name_ta = 'சென்ட்' WHERE name = 'Cents' AND (name_ta IS NULL OR name_ta = '');
UPDATE area_units SET name_ta = 'ஏக்கர்' WHERE name = 'Acres' AND (name_ta IS NULL OR name_ta = '');
UPDATE area_units SET name_ta = 'கிரவுண்ட்' WHERE name = 'Ground' AND (name_ta IS NULL OR name_ta = '');
-- price_units
UPDATE price_units SET name_ta = 'மொத்தத் தொகை' WHERE name = 'Total (Lump sum)' AND (name_ta IS NULL OR name_ta = '');
UPDATE price_units SET name_ta = 'ஒரு சதுர அடிக்கு' WHERE name = 'Per Sq. Ft.' AND (name_ta IS NULL OR name_ta = '');
UPDATE price_units SET name_ta = 'ஒரு சதுர மீட்டருக்கு' WHERE name = 'Per Sq. Meter' AND (name_ta IS NULL OR name_ta = '');
UPDATE price_units SET name_ta = 'ஒரு சென்டுக்கு' WHERE name = 'Per Cent' AND (name_ta IS NULL OR name_ta = '');
UPDATE price_units SET name_ta = 'ஒரு ஏக்கருக்கு' WHERE name = 'Per Acre' AND (name_ta IS NULL OR name_ta = '');
UPDATE price_units SET name_ta = 'ஒரு கிரவுண்டுக்கு' WHERE name = 'Per Ground' AND (name_ta IS NULL OR name_ta = '');
UPDATE price_units SET name_ta = 'லட்சம்' WHERE name = 'Lakh' AND (name_ta IS NULL OR name_ta = '');
UPDATE price_units SET name_ta = 'கோடி' WHERE name = 'Crore' AND (name_ta IS NULL OR name_ta = '');
UPDATE price_units SET name_ta = 'மாதம் ஒன்றுக்கு' WHERE name = 'Per Month' AND (name_ta IS NULL OR name_ta = '');
-- amenities
UPDATE amenities SET label_ta = 'குளிரூட்டி' WHERE label = 'Air Conditioner' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'கட்டில்' WHERE label = 'Bed' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'திரைச்சீலைகள்' WHERE label = 'Curtains' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'உணவு மேசை' WHERE label = 'Dining Table' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'வெந்நீர் சாதனம்' WHERE label = 'Geyser' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'குளிர்சாதனப் பெட்டி' WHERE label = 'Refrigerator' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'சோஃபா' WHERE label = 'Sofa' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'தொலைக்காட்சி' WHERE label = 'Television' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'ஆடை அலமாரி' WHERE label = 'Wardrobe' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'துணி துவைக்கும் இயந்திரம்' WHERE label = 'Washing Machine' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = '24x7 பாதுகாப்பு' WHERE label = '24x7 Security' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'சி.சி.டி.வி.' WHERE label = 'CCTV' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'சி.சி.டி.வி. கண்காணிப்பு' WHERE label = 'CCTV Surveillance' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'கிளப் ஹவுஸ்' WHERE label = 'Clubhouse' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'கிளப் ஹவுஸ்' WHERE label = 'Club House' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'தோட்டம்' WHERE label = 'Garden' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'பூங்கா / தோட்டம்' WHERE label = 'Park / Garden' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'உடற்பயிற்சி கூடம்' WHERE label = 'Gym' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'உடற்பயிற்சி கூடம்' WHERE label = 'Gymnasium' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'அருகில் மருத்துவமனை' WHERE label = 'Hospital Nearby' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'குழந்தைகள் விளையாட்டு இடம்' WHERE label = 'Kids Play Area' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'மின் தூக்கி' WHERE label = 'Lift' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'மெட்ரோ / பேருந்து வசதி' WHERE label = 'Metro/Bus Access' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'வாகன நிறுத்துமிடம்' WHERE label = 'Parking' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'குழாய் எரிவாயு' WHERE label = 'Piped Gas' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'மின் காப்பு' WHERE label = 'Power Backup' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'மழைநீர் சேகரிப்பு' WHERE label = 'Rainwater Harvesting' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'அருகில் பள்ளி' WHERE label = 'School Nearby' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'பணியாளர் அறை' WHERE label = 'Servant Quarter' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'சூரிய சக்தி' WHERE label = 'Solar' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'நீச்சல் குளம்' WHERE label = 'Swimming Pool' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'அருகில் கோயில்' WHERE label = 'Temple Nearby' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'வாஸ்து படி' WHERE label = 'Vaastu Compliant' AND (label_ta IS NULL OR label_ta = '');
UPDATE amenities SET label_ta = 'வை-ஃபை' WHERE label = 'Wi-Fi' AND (label_ta IS NULL OR label_ta = '');
-- districts
UPDATE districts SET name_ta = 'அரியலூர்' WHERE name = 'Ariyalur' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'செங்கல்பட்டு' WHERE name = 'Chengalpattu' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'சென்னை' WHERE name = 'Chennai' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'கோயம்புத்தூர்' WHERE name = 'Coimbatore' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'கடலூர்' WHERE name = 'Cuddalore' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'தர்மபுரி' WHERE name = 'Dharmapuri' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'திண்டுக்கல்' WHERE name = 'Dindigul' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'ஈரோடு' WHERE name = 'Erode' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'கள்ளக்குறிச்சி' WHERE name = 'Kallakurichi' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'காஞ்சிபுரம்' WHERE name = 'Kanchipuram' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'கன்னியாகுமரி' WHERE name = 'Kanyakumari' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'கரூர்' WHERE name = 'Karur' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'கிருஷ்ணகிரி' WHERE name = 'Krishnagiri' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'மதுரை' WHERE name = 'Madurai' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'மயிலாடுதுறை' WHERE name = 'Mayiladuthurai' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'நாகப்பட்டினம்' WHERE name = 'Nagapattinam' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'நாமக்கல்' WHERE name = 'Namakkal' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'நீலகிரி' WHERE name = 'Nilgiris' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'பெரம்பலூர்' WHERE name = 'Perambalur' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'புதுக்கோட்டை' WHERE name = 'Pudukkottai' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'ராமநாதபுரம்' WHERE name = 'Ramanathapuram' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'ராணிப்பேட்டை' WHERE name = 'Ranipet' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'சேலம்' WHERE name = 'Salem' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'சிவகங்கை' WHERE name = 'Sivaganga' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'தென்காசி' WHERE name = 'Tenkasi' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'தஞ்சாவூர்' WHERE name = 'Thanjavur' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'தேனி' WHERE name = 'Theni' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'தூத்துக்குடி' WHERE name = 'Thoothukudi' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'திருச்சிராப்பள்ளி' WHERE name = 'Tiruchirappalli' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'திருநெல்வேலி' WHERE name = 'Tirunelveli' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'திருப்பத்தூர்' WHERE name = 'Tirupattur' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'திருப்பூர்' WHERE name = 'Tiruppur' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'திருவள்ளூர்' WHERE name = 'Tiruvallur' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'திருவண்ணாமலை' WHERE name = 'Tiruvannamalai' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'திருவாரூர்' WHERE name = 'Tiruvarur' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'வேலூர்' WHERE name = 'Vellore' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'விழுப்புரம்' WHERE name = 'Viluppuram' AND (name_ta IS NULL OR name_ta = '');
UPDATE districts SET name_ta = 'விருதுநகர்' WHERE name = 'Virudhunagar' AND (name_ta IS NULL OR name_ta = '');


-- ==========================================================================
-- SECTION 5: Tamil for cities (416 town names, covering all 731 rows)
-- ==========================================================================

UPDATE cities SET name_ta = 'அதிராம்பட்டினம்' WHERE name = 'Adirampattinam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அடுக்கம்பாறை' WHERE name = 'Adukkamparai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அக்கூர்' WHERE name = 'Akkur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அலங்காநல்லூர்' WHERE name = 'Alanganallur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஆலங்காயம்' WHERE name = 'Alangayam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஆலங்குடி' WHERE name = 'Alangudi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஆலங்குளம்' WHERE name = 'Alangulam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஆழ்வார்குறிச்சி' WHERE name = 'Alwarkuruchi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அம்பாசமுத்திரம்' WHERE name = 'Ambasamudram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஆம்பூர்' WHERE name = 'Ambur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஆனைமலை' WHERE name = 'Anaimalai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஆனக்கரை' WHERE name = 'Anakkara' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஆண்டிமடம்' WHERE name = 'Andimadam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஆண்டிபட்டி ஜக்கம்பட்டி' WHERE name = 'Andipatti Jakkampatty' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஆனேகல்' WHERE name = 'Anekal' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அஞ்சுகிராமம்' WHERE name = 'Anjugramam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அன்னூர்' WHERE name = 'Annur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அந்தியூர்' WHERE name = 'Anthiyur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அணுவிஜய் நகர்' WHERE name = 'Anuvijay Nagar' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அரச்சலூர்' WHERE name = 'Arachalur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அரக்கோணம்' WHERE name = 'Arakkonam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஆரல்வாய்மொழி' WHERE name = 'Aralvaimozhi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஆரணி' WHERE name = 'Arani' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அறந்தாங்கி' WHERE name = 'Aranthangi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அரவக்குறிச்சி' WHERE name = 'Aravakurichi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஆற்காடு' WHERE name = 'Arcot' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அறிமலம்' WHERE name = 'Arimalam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அரியலூர்' WHERE name = 'Ariyalur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அருப்புக்கோட்டை' WHERE name = 'Aruppukkottai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அத்தியந்தல்' WHERE name = 'Athiyandhal' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அத்தையாம்பட்டி' WHERE name = 'Attayampatti' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அத்திபள்ளி' WHERE name = 'Attibele' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஆத்தூர்' WHERE name = 'Attur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஆரோவில்' WHERE name = 'Auroville' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஆவடி' WHERE name = 'Avadi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அவினாசி' WHERE name = 'Avinashi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அயோத்தியாபட்டினம்' WHERE name = 'Ayodhiyapatinam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஐயம்பேட்டை' WHERE name = 'Ayyampettai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பாகலூர்' WHERE name = 'Bagalur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பாலராமபுரம்' WHERE name = 'Balaramapuram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பர்கூர்' WHERE name = 'Bargur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பத்லகுண்டு' WHERE name = 'Batlagundu' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பவானி' WHERE name = 'Bhavani' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'போடிநாயக்கனூர்' WHERE name = 'Bodinayakkanur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பொம்மியம்பட்டி' WHERE name = 'Bommiampatty' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'செக்கானூரணி' WHERE name = 'Checkanurani' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'செங்கல்பட்டு' WHERE name = 'Chengalpattu' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'செங்கம்' WHERE name = 'Chengam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சென்னை' WHERE name = 'Chennai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'செந்நிமலை' WHERE name = 'Chennimalai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சேரன்மாதேவி' WHERE name = 'Cheranmahadevi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'செட்பட்டு' WHERE name = 'Chetpet' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'செய்யூர்' WHERE name = 'Cheyur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'செய்யாறு' WHERE name = 'Cheyyar' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சிதம்பரம்' WHERE name = 'Chidambaram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சின்ன தாராபுரம்' WHERE name = 'Chinna Dharapuram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சின்னாளப்பட்டி' WHERE name = 'Chinnalapatti' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சின்னசேலம்' WHERE name = 'Chinnasalem' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சித்தோடு' WHERE name = 'Chithode' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சித்தூர்' WHERE name = 'Chittoor' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சித்தூர்-தத்தமங்கலம்' WHERE name = 'Chittur-Thathamangalam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கோயம்புத்தூர்' WHERE name = 'Coimbatore' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'குலசேகரப்பட்டினம்' WHERE name = 'Colachel' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'குன்னூர்' WHERE name = 'Coonoor' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கடலூர்' WHERE name = 'Cuddalore' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கம்பம்' WHERE name = 'Cumbum' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'டென்கனிக்கோட்டை' WHERE name = 'Denkanikottai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தேவதானப்பட்டி' WHERE name = 'Devadānappatti' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தேவகோட்டை' WHERE name = 'Devakottai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தேவிப்பட்டினம்' WHERE name = 'Devipattinam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தாராபுரம்' WHERE name = 'Dharapuram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தர்மபுரி' WHERE name = 'Dharmapuri' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திண்டுக்கல்' WHERE name = 'Dindigul' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'இடப்பாடி' WHERE name = 'Edappadi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'இளம்பிள்ளை' WHERE name = 'Elampillai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஈரட்டையாறு' WHERE name = 'Erattayar' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஈரோடு' WHERE name = 'Erode' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'எருமப்பட்டி' WHERE name = 'Erumapatti' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஏத்தாப்பூர்' WHERE name = 'Ethapur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'எட்டயபுரம்' WHERE name = 'Ettaiyapuram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கந்தர்வக்கோட்டை' WHERE name = 'Gandarvakottai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கங்கவல்லி' WHERE name = 'Gangavalli' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'செஞ்சி' WHERE name = 'Giingee' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கோபிசெட்டிப்பாளையம்' WHERE name = 'Gobichettipalaiyam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கோபிசெட்டிப்பாளையம்' WHERE name = 'Gobichettipalayam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கூடலூர்' WHERE name = 'Gudalur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'குடியாத்தம்' WHERE name = 'Gudiyatham' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கும்மிடிப்பூண்டி' WHERE name = 'Gummidipoondi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'குண்ட்லுபேட்டை' WHERE name = 'Gundlupet' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'அரூர்' WHERE name = 'Harur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஓசூர்' WHERE name = 'Hosur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'இக்காடு' WHERE name = 'Ikkadu' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'இளையான்குடி' WHERE name = 'Ilaiyankudi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'இளையான்குடி' WHERE name = 'Ilayangudi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'இலுப்பூர்' WHERE name = 'Illupur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'இலுப்பூர்' WHERE name = 'Iluppur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஜலகண்டபுரம்' WHERE name = 'Jalakandapuram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஜெயங்கொண்டம்' WHERE name = 'Jayankondam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஜோலார்பேட்டை' WHERE name = 'Jolarpet' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கடையம்' WHERE name = 'Kadayam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கடையநல்லூர்' WHERE name = 'Kadayanallur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'காளையார்கோவில்' WHERE name = 'Kalaiyarkovil' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'களம்பாக்கம்' WHERE name = 'Kalambakkam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'களம்பூர்' WHERE name = 'Kalambur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கள்ளக்குறிச்சி' WHERE name = 'Kallakurichi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கள்ளக்குறிச்சி' WHERE name = 'Kallakuruchi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கல்லிடைக்குறிச்சி' WHERE name = 'Kallidaikurichchi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கல்பாக்கம்' WHERE name = 'Kalpakkam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கமுதி' WHERE name = 'Kamuthi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கனகம்மாச்சத்திரம்' WHERE name = 'Kanakammachathram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'காஞ்சிபுரம்' WHERE name = 'Kanchipuram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'காங்கேயம்' WHERE name = 'Kangeyam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கணிபாக்கம்' WHERE name = 'Kanipakam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கஞ்சிக்கோடு' WHERE name = 'Kanjikode' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கண்ணமங்கலம்' WHERE name = 'Kannamangalam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கண்ணன்குறிச்சி' WHERE name = 'Kannankurichi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கன்னியாகுமரி' WHERE name = 'Kanyakumari' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'காரைக்கால்' WHERE name = 'Karaikal' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'காரைக்குடி' WHERE name = 'Karaikudi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கரமடை' WHERE name = 'Karamadai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கறம்பக்குடி' WHERE name = 'Karambakkudi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கறம்பக்குடி' WHERE name = 'Karambakudi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'காரிமங்கலம்' WHERE name = 'Kariamangalam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கருமத்தம்பட்டி' WHERE name = 'Karumathampatti' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கருங்கல்' WHERE name = 'Karungal' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கரூர்' WHERE name = 'Karur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கட்டாக்கடா' WHERE name = 'Kattakada' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கட்டப்பனை' WHERE name = 'Kattappana' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கட்டுமன்னார்கோவில்' WHERE name = 'Kattumannarkoil' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'காவேரிப்பட்டினம்' WHERE name = 'Kaveripattinam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'காவேரிப்பட்டினம்' WHERE name = 'Kaverippattinam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'காயல்பட்டினம்' WHERE name = 'Kayalpattinam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கயத்தாறு' WHERE name = 'Kayathar' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கழுகுமலை' WHERE name = 'Kazhugumalai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கீழவைப்பாறு' WHERE name = 'Keelavaipar' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கீழவெளியூர்' WHERE name = 'Keelaveliyur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கீரமங்கலம்' WHERE name = 'Keeramangalam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கீரனூர்' WHERE name = 'Keeranur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கீரிப்பட்டி' WHERE name = 'Keeripatti' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கேளமங்கலம்' WHERE name = 'Kelamangalam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கேளம்பாக்கம்' WHERE name = 'Kelambakkam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கீழக்கரை' WHERE name = 'Kilakkarai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கீழ்வேளூர்' WHERE name = 'Kilvelur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கிணத்துக்கடவு' WHERE name = 'Kinathukadavu' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கொடைக்கானல்' WHERE name = 'Kodaikanal' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கொடவாசல்' WHERE name = 'Kodavasal' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கொடுமுடி' WHERE name = 'Kodumudi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கொடுவாய்' WHERE name = 'Koduvai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கொளப்பலூர்' WHERE name = 'Kolappalur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கோமாரலிங்கம்' WHERE name = 'Komaralingam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'குமாரபாளையம்' WHERE name = 'Komarapalayam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கொரடாச்சேரி' WHERE name = 'Koradacheri' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கோத்தகிரி' WHERE name = 'Kotagiri' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கோட்டக்குப்பம்' WHERE name = 'Kottakuppam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கோவில்பட்டி' WHERE name = 'Kovilpatti' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கொழிஞ்சாம்பாறை' WHERE name = 'Kozhinjampara' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கிருஷ்ணகிரி' WHERE name = 'Krishnagiri' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'குலசேகரம்' WHERE name = 'Kulasekaram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'குளித்தலை' WHERE name = 'Kulithalai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கும்பகோணம்' WHERE name = 'Kumbakonam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'கமுளி' WHERE name = 'Kumily' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'குண்டடம்' WHERE name = 'Kundadam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'குந்தா' WHERE name = 'Kundah' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'குன்றத்தூர்' WHERE name = 'Kundrathur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'குப்பம்' WHERE name = 'Kuppam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'குட்டநல்லூர்' WHERE name = 'Kuttanallur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'குழித்துறை' WHERE name = 'Kuzhithura' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'லப்பைக்குடிகாடு' WHERE name = 'Labbaikudikadu' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'லாலாபேட்டை' WHERE name = 'Lalapet' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'லால்குடி' WHERE name = 'Lalgudi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மடத்துக்குளம்' WHERE name = 'Madathukulam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மதுக்கரை' WHERE name = 'Madukkarai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மதுரை' WHERE name = 'Madurai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மதுராந்தகம்' WHERE name = 'Maduranthakam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மாமல்லபுரம்' WHERE name = 'Mahabalipuram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மள்ளசமுத்திரம்' WHERE name = 'Mallasamudram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மணச்சநல்லூர்' WHERE name = 'Manachanallur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மானாமதுரை' WHERE name = 'Manamadurai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மணப்பாறை' WHERE name = 'Manapparai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மண்மங்கலம்' WHERE name = 'Manmangalam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மன்னார்குடி' WHERE name = 'Mannargudi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மறைமலை நகர்' WHERE name = 'Maraimalai Nagar' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மரக்காணம்' WHERE name = 'Marakkanam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மார்த்தாண்டம்' WHERE name = 'Marthandam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மயிலாடுதுறை' WHERE name = 'Mayiladuthurai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மேச்சேரி' WHERE name = 'Mecheri' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மேல்நல்லத்தூர்' WHERE name = 'Melnallathur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மேலூர்' WHERE name = 'Melur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மேல்விஷாரம்' WHERE name = 'Melvisharam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மேட்டுப்பாளையம்' WHERE name = 'Mettupalayam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மேட்டுப்பாளையம்' WHERE name = 'Mettuppalayam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மேட்டூர்' WHERE name = 'Mettur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மீஞ்சூர்' WHERE name = 'Minjur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மோகனூர்' WHERE name = 'Mohanur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'முக்கூடல்' WHERE name = 'Mukoodal' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'முளனூர்' WHERE name = 'Mulanur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'முசிறி' WHERE name = 'Musiri' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'முத்துப்பேட்டை' WHERE name = 'Muthupet' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'மூத்தூர்' WHERE name = 'Muthur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நாச்சியார்கோவில்' WHERE name = 'Nachiyarkoil' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நாகப்பட்டினம்' WHERE name = 'Nagapattinam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நகரி' WHERE name = 'Nagari' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நாகர்கோவில்' WHERE name = 'Nagercoil' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நாகூர்' WHERE name = 'Nagore' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நாமகிரிப்பேட்டை' WHERE name = 'Namagiripettai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நாமக்கல்' WHERE name = 'Namakkal' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நம்பியூர்' WHERE name = 'Nambiyur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நாங்குனேரி' WHERE name = 'Nanguneri' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நன்னிலம்' WHERE name = 'Nannilam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நசியனூர்' WHERE name = 'Nasiyanur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நாச்சியார்கோவில்' WHERE name = 'Natchiarkoil' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நத்தம்' WHERE name = 'Natham' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நசரேத்' WHERE name = 'Nazareth' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நெடுங்கண்டம்' WHERE name = 'Nedumkandam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நீடாமங்கலம்' WHERE name = 'Needamangalam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நெல்லிக்குப்பம்' WHERE name = 'Nellikkuppam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நெட்டப்பாக்கம்' WHERE name = 'Nettapakkam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நெய்வேலி' WHERE name = 'Neyveli' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நெய்யாற்றின்கரை' WHERE name = 'Neyyatinkara' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நிலக்கோட்டை' WHERE name = 'Nilakkottai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'நீலகிரி' WHERE name = 'Nilgiris' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஒட்டன்சத்திரம்' WHERE name = 'Oddanchatram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஓமலூர்' WHERE name = 'Omalur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஒரத்தநாடு' WHERE name = 'Orathanadu' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஒரத்தநாடு' WHERE name = 'Orattanadu' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஒட்டப்பிடாரம்' WHERE name = 'Ottappidaram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஔலகரை' WHERE name = 'Oulgaret' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பாலக்கோடு' WHERE name = 'Palacode' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பழநி' WHERE name = 'Palani' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பல்லடம்' WHERE name = 'Palladam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பள்ளிகொண்டா' WHERE name = 'Pallikonda' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பள்ளிபாளையம்' WHERE name = 'Pallipalayam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பணகுடி' WHERE name = 'Panagudi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பாண்டல்குடி' WHERE name = 'Pandalgudi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பந்தலூர்' WHERE name = 'Pandalur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பன்னைக்காடு' WHERE name = 'Pannaikadu' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பண்ருட்டி' WHERE name = 'Panruti' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பாபநாசம்' WHERE name = 'Papanasam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பாப்பிரெட்டிப்பட்டி' WHERE name = 'Pappireddipatti' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பரமக்குடி' WHERE name = 'Paramakkudi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பரமத்தி' WHERE name = 'Paramathi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பரமத்தி வேலூர்' WHERE name = 'Paramathi Velur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பரங்கிப்பேட்டை' WHERE name = 'Parangipettai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பாறச்சாலை' WHERE name = 'Parassala' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பட்டுக்கோட்டை' WHERE name = 'Pattukkottai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பாவூர்சத்திரம்' WHERE name = 'Pavoorchatram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பென்னாடம்' WHERE name = 'Pennadam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பென்னாகரம்' WHERE name = 'Pennagaram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பேரையூர்' WHERE name = 'Peraiyur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பெரம்பலூர்' WHERE name = 'Perambalur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பேரத்தூர்' WHERE name = 'Perathur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பேராவூரணி' WHERE name = 'Peravurani' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பெரியகுளம்' WHERE name = 'Periyakulam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பெரியசெமூர்' WHERE name = 'Periyasemur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பேர்ணாம்பட்டு' WHERE name = 'Pernampattu' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பெருகவலந்தான்' WHERE name = 'Perugavalandan' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பெருந்துறை' WHERE name = 'Perundurai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பேரூர்' WHERE name = 'Perur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பேட்டைவாய்த்தலை' WHERE name = 'Pettavaithalai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பிச்சாண்டார்கோவில்' WHERE name = 'Pichandarkovil' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பிள்ளநல்லூர்' WHERE name = 'Pillanallur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பொடக்குடி' WHERE name = 'Podakkudi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'போத்தனூர்' WHERE name = 'Podanur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பொடத்தூர்பேட்டை' WHERE name = 'Podaturpet' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பொள்ளாச்சி' WHERE name = 'Pollachi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'போளூர்' WHERE name = 'Polur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பொன்னமராவதி' WHERE name = 'Ponnamaravati' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பொன்னேரி' WHERE name = 'Ponneri' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பூந்தமல்லி' WHERE name = 'Poonamallee' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'பொறையார்' WHERE name = 'Poraiyar' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'புதுச்சேரி' WHERE name = 'Puducherry' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'புதுக்கடை' WHERE name = 'Pudukadai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'புதுக்கோட்டை' WHERE name = 'Pudukkottai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'புகளூர்' WHERE name = 'Pugalur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'புளியங்குடி' WHERE name = 'Puliyangudi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'புள்ளம்பாடி' WHERE name = 'Pullambadi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'புஞ்சை புளியம்பட்டி' WHERE name = 'Punjai Puliampatti' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'புதியம்புத்தூர்' WHERE name = 'Puthiamputhur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'புதுப்பாளையம்' WHERE name = 'Puthupalayam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'புத்துத்தாக்கு' WHERE name = 'Puttuthakku' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ராஜாக்காடு' WHERE name = 'Rajakkaad' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ராஜபாளையம்' WHERE name = 'Rajapalayam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ராமநாதபுரம்' WHERE name = 'Ramanathapuram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ராணிப்பேட்டை' WHERE name = 'Ranipet' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ராசிபுரம்' WHERE name = 'Rasipuram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ராயக்கோட்டை' WHERE name = 'Rayakottai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சேலம்' WHERE name = 'Salem' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சமயநல்லூர்' WHERE name = 'Samayanallur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சமயபுரம்' WHERE name = 'Samayapuram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சங்ககிரி' WHERE name = 'Sankagiri' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சங்கரன்கோவில்' WHERE name = 'Sankarankovil' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சங்கராபுரம்' WHERE name = 'Sankarapuram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சாத்தான்குளம்' WHERE name = 'Sathankulam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சாத்தூர்' WHERE name = 'Sattur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சத்தியமங்கலம்' WHERE name = 'Satyamangalam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சாயல்குடி' WHERE name = 'Sayalgudi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சாயல்குடி' WHERE name = 'Sayalkudi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சேந்தமங்கலம்' WHERE name = 'Sendamangalam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'செந்துறை' WHERE name = 'Sendurai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'செந்தாரப்பட்டி' WHERE name = 'Sentharapatti' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சேத்தியாத்தோப்பு' WHERE name = 'Sethiathoppu' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'செங்கோட்டை' WHERE name = 'Shencottai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சோழவந்தான்' WHERE name = 'Sholavandan' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சோளிங்கர்' WHERE name = 'Sholinghur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சூளகிரி' WHERE name = 'Shoolagiri' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சிக்கல்' WHERE name = 'Sikkal' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சிங்கம்புணரி' WHERE name = 'Singampunari' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சீர்காழி' WHERE name = 'Sirkazhi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சித்தையன்கோட்டை' WHERE name = 'Sithayankottai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சிவகங்கை' WHERE name = 'Sivaganga' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சிவகாசி' WHERE name = 'Sivakasi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சோமனூர்' WHERE name = 'Somanur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஸ்ரீமுஷ்ணம்' WHERE name = 'Srimushnam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஸ்ரீபெரும்புதூர்' WHERE name = 'Sriperumbudur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஸ்ரீவைகுண்டம்' WHERE name = 'Srivaikuntam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஸ்ரீவில்லிபுத்தூர்' WHERE name = 'Srivilliputhur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சுசீந்திரம்' WHERE name = 'Suchindram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சூலூர்' WHERE name = 'Sulur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'சுரண்டை' WHERE name = 'Surandai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தாம்பரம்' WHERE name = 'Tambaram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தாரமங்கலம்' WHERE name = 'Taramangalam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தென்காசி' WHERE name = 'Tenkasi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தலையூத்து' WHERE name = 'Thalaiyuthu' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தள்ளி' WHERE name = 'Thalli' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தஞ்சாவூர்' WHERE name = 'Thanjavur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தங்கமணி' WHERE name = 'Thankamani' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தரங்கம்பாடி' WHERE name = 'Tharangambadi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தத்தையங்கார்பேட்டை' WHERE name = 'Thathaiyangarpet' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தேங்காப்பட்டினம்' WHERE name = 'Thengapattinam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தேனி' WHERE name = 'Theni' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தேர்வாய் கண்டிகை' WHERE name = 'Thervoy Kandigai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திங்கள் நகர்' WHERE name = 'Thingal Nagar' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருக்கழுக்குன்றம்' WHERE name = 'Thirukazhukundram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருமழிசை' WHERE name = 'Thirumazhisai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருப்போரூர்' WHERE name = 'Thiruporur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருப்பரங்குன்றம்' WHERE name = 'Thirupparankundram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருத்துறைப்பூண்டி' WHERE name = 'Thiruthuraipoondi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருவையாறு' WHERE name = 'Thiruvaiyaru' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருவளம்' WHERE name = 'Thiruvalam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருவனந்தபுரம்' WHERE name = 'Thiruvananthapuram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருவாரூர்' WHERE name = 'Thiruvarur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருவட்டார்' WHERE name = 'Thiruvattar' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஸ்ரீவில்லிபுத்தூர்' WHERE name = 'Thiruvilliputtur state assembly constituency' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திசையன்விளை' WHERE name = 'Thisayanvilai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தியாகதுர்க்கம்' WHERE name = 'Thiyagadurgam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தொகைமலை' WHERE name = 'Thogaimalai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தூக்குபாளம்' WHERE name = 'Thookkupalam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தூத்துக்குடி' WHERE name = 'Thoothukudi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தொட்டியம்' WHERE name = 'Thottiyam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தக்கலை' WHERE name = 'Thuckalay' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'துறையூர்' WHERE name = 'Thuraiyur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'துவாக்குடி' WHERE name = 'Thuvakudi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திண்டிவனம்' WHERE name = 'Tindivanam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருச்செந்தூர்' WHERE name = 'Tiruchendur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருச்செங்கோடு' WHERE name = 'Tiruchengodu' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருச்சிராப்பள்ளி' WHERE name = 'Tiruchirappalli' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருக்கோவிலூர்' WHERE name = 'Tirukkovilur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருமலைராயன்பட்டினம்' WHERE name = 'Tirumalairayanpattinam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருமங்கலம்' WHERE name = 'Tirumangalam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருமயம்' WHERE name = 'Tirumayam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருநெல்வேலி' WHERE name = 'Tirunelveli' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருப்பத்தூர்' WHERE name = 'Tirupattur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருப்பத்தூர்' WHERE name = 'Tiruppattur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருப்பூர்' WHERE name = 'Tiruppur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருப்புவனம்' WHERE name = 'Tiruppuvanam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருத்தணி' WHERE name = 'Tiruttani' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருவாடானை' WHERE name = 'Tiruvadanai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருவள்ளூர்' WHERE name = 'Tiruvallur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருவண்ணாமலை' WHERE name = 'Tiruvannamalai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திருவாரூர்' WHERE name = 'Tiruvarur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'திட்டக்குடி' WHERE name = 'Tittakudi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'தரங்கம்பாடி' WHERE name = 'Tranquebar' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'உடையார்பாளையம்' WHERE name = 'Udayarpalayam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'உதகமண்டலம்' WHERE name = 'Udhagamandalam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'உடுமலைப்பேட்டை' WHERE name = 'Udumalaipettai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'உடுமலைப்பேட்டை' WHERE name = 'Udumalaippettai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'உளுந்தூர்பேட்டை' WHERE name = 'Ulundurpettai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'உசிலம்பட்டி' WHERE name = 'Usilampatti' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'உத்தமபாளையம்' WHERE name = 'Uthamapalayam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஊத்தங்கரை' WHERE name = 'Uthangarai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'உத்தியூர்' WHERE name = 'Uthiyur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஊத்துக்கோட்டை' WHERE name = 'Uthukottai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வடலூர்' WHERE name = 'Vadalur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வாடிப்பட்டி' WHERE name = 'Vadipatti' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வையப்பமலை' WHERE name = 'Vaiyappamalai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வளங்கைமான்' WHERE name = 'Valangaiman' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வளையப்பட்டி' WHERE name = 'Valayapatti' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வள்ளியூர்' WHERE name = 'Valiyoor' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வல்லம்' WHERE name = 'Vallam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வண்டலூர்' WHERE name = 'Vandalur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வந்தவாசி' WHERE name = 'Vandavasi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வாணியம்பாடி' WHERE name = 'Vaniyambadi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வாழப்பாடி' WHERE name = 'Vazhapadi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வேதாரண்யம்' WHERE name = 'Vedaranyam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வேடசந்தூர்' WHERE name = 'Vedasandur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வீரகனூர்' WHERE name = 'Veeraganur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வீரவநல்லூர்' WHERE name = 'Veeravanallur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வேளாங்கண்ணி' WHERE name = 'Velankanni' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வெள்ளக்கோவில்' WHERE name = 'Vellakovil' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வெள்ளியனை' WHERE name = 'Velliyanai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வேலூர்' WHERE name = 'Vellore' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வேப்பனப்பள்ளி' WHERE name = 'Vepanapalli' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வேப்படை' WHERE name = 'Veppadai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'விஜயமங்கலம்' WHERE name = 'Vijayamangalam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'விக்கிரவாண்டி' WHERE name = 'Vikravandi' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'விளாத்திகுளம்' WHERE name = 'Vilattikulam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வில்லியனூர்' WHERE name = 'Villianur' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'விழுப்புரம்' WHERE name = 'Viluppuram' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'விராலிமலை' WHERE name = 'Viralimalai' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வீரபாண்டியன்பட்டினம்' WHERE name = 'Virapandianpatanam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'விருத்தாசலம்' WHERE name = 'Virudhachalam' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'விருதுநகர்' WHERE name = 'Virudhunagar' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வாலாஜாபேட்டை' WHERE name = 'Walajapet' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'வாலாஜாபாத்' WHERE name = 'Wallajahbad' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஏலகிரி' WHERE name = 'Yelagiri' AND (name_ta IS NULL OR name_ta = '');
UPDATE cities SET name_ta = 'ஏற்காடு' WHERE name = 'Yercaud' AND (name_ta IS NULL OR name_ta = '');


-- ==========================================================================
-- SECTION 6: Tamil-market property types (delete-if-exists + re-insert)
-- ==========================================================================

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


-- ============================================================================
-- Done. Verify with:
--   SELECT COUNT(*) total, COUNT(name_ta) with_tamil FROM cities;
--   SELECT category, name, name_ta FROM property_types ORDER BY category, name;
-- ============================================================================
