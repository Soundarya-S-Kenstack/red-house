-- ============================================================================
-- Cholan Properties — Schema v13: OSM provenance on cities
-- ============================================================================
-- Adds osm_id/osm_type to `cities`, mirroring what `areas` already has.
-- Needed by seed_towns_from_overpass.php, which discovers every town/city
-- within ~40km of each district's headquarters (previously districts had
-- exactly 1 city each — the district HQ only — so most real towns within a
-- district were simply never in the database for a locality to attach to).
-- ============================================================================

USE cholan_properties;

ALTER TABLE cities
  ADD COLUMN osm_id BIGINT UNSIGNED DEFAULT NULL AFTER source,
  ADD COLUMN osm_type VARCHAR(20) DEFAULT NULL AFTER osm_id,
  ADD UNIQUE KEY uq_cities_district_osm (district_id, osm_id, osm_type);
