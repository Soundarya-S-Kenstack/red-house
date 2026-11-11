-- ============================================================================
-- Cholan Properties — Schema v16: Global public-facing listing IDs
-- ============================================================================
-- Every Property/Project/Product/Service gets a human-readable, globally
-- unique ID like redhouse_1000, redhouse_1001, redhouse_1002... shared across
-- all 4 listing kinds (a single counter, not one per table) so the number
-- alone is enough to identify a listing platform-wide.
--
-- `id_counters` is a 1-row ledger; `next_public_id()` (see PublicIdRepository)
-- claims the next value transactionally. `public_id` is nullable + unique per
-- table so existing rows can be back-filled without breaking NOT NULL inserts
-- mid-migration.
-- ============================================================================

USE cholan_properties;

CREATE TABLE IF NOT EXISTS id_counters (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY DEFAULT 1,
  next_value INT UNSIGNED NOT NULL DEFAULT 1000
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO id_counters (id, next_value) VALUES (1, 1000);

ALTER TABLE properties ADD COLUMN IF NOT EXISTS public_id VARCHAR(40) NULL AFTER uuid;
ALTER TABLE projects   ADD COLUMN IF NOT EXISTS public_id VARCHAR(40) NULL AFTER uuid;
ALTER TABLE products   ADD COLUMN IF NOT EXISTS public_id VARCHAR(40) NULL AFTER uuid;
ALTER TABLE services   ADD COLUMN IF NOT EXISTS public_id VARCHAR(40) NULL AFTER uuid;

ALTER TABLE properties ADD UNIQUE KEY IF NOT EXISTS uq_properties_public_id (public_id);
ALTER TABLE projects   ADD UNIQUE KEY IF NOT EXISTS uq_projects_public_id (public_id);
ALTER TABLE products   ADD UNIQUE KEY IF NOT EXISTS uq_products_public_id (public_id);
ALTER TABLE services   ADD UNIQUE KEY IF NOT EXISTS uq_services_public_id (public_id);
