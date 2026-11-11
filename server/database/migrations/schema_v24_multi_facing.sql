-- ============================================================================
-- Cholan Properties — Schema v24
--   Wanted posts can accept several facings ("North, East, North-East"),
--   stored comma-separated in properties.facing. VARCHAR(20) held a single
--   direction only; under strict SQL mode a longer value fails the insert.
-- ============================================================================
-- Safe to re-run. Run AFTER schema_v23 (which live has not had yet).
-- ============================================================================

ALTER TABLE properties MODIFY COLUMN facing VARCHAR(120) NULL DEFAULT NULL;
