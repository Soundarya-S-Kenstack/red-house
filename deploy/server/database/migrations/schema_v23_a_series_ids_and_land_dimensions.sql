-- ============================================================================
-- Cholan Properties — Schema v23
--   1. Public listing IDs move from "redhouse_1145" to the "A0001" series.
--   2. Properties gain plot length / width (feet) for Land / Site listings.
-- ============================================================================
-- Every existing listing (all 4 kinds, including soft-deleted rows so the
-- per-table unique keys stay satisfied) is renumbered A0001, A0002, ... in the
-- order it was posted. The shared counter is then set to the last number used,
-- so the next listing continues the series without a gap.
--
-- Safe to re-run: it recomputes the same numbering from created_at each time.
-- NOTE: IDs already shared with customers (redhouse_xxxx) change once.
-- ============================================================================

-- ---- 1. A-series public IDs -----------------------------------------------
CREATE TABLE IF NOT EXISTS id_counters (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY DEFAULT 1,
  next_value INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT IGNORE INTO id_counters (id, next_value) VALUES (1, 0);

DROP TEMPORARY TABLE IF EXISTS tmp_public_id_seq;
CREATE TEMPORARY TABLE tmp_public_id_seq (
  seq INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  kind VARCHAR(10) NOT NULL,
  rid INT UNSIGNED NOT NULL,
  KEY k_kind_rid (kind, rid)
) ENGINE=InnoDB;

INSERT INTO tmp_public_id_seq (kind, rid)
SELECT kind, id FROM (
  SELECT 'property' AS kind, id, created_at FROM properties
  UNION ALL SELECT 'project', id, created_at FROM projects
  UNION ALL SELECT 'product', id, created_at FROM products
  UNION ALL SELECT 'service', id, created_at FROM services
) all_listings
ORDER BY created_at, kind, id;

UPDATE properties p JOIN tmp_public_id_seq t ON t.kind = 'property' AND t.rid = p.id
   SET p.public_id = CONCAT('A', LPAD(t.seq, 4, '0'));
UPDATE projects p JOIN tmp_public_id_seq t ON t.kind = 'project' AND t.rid = p.id
   SET p.public_id = CONCAT('A', LPAD(t.seq, 4, '0'));
UPDATE products p JOIN tmp_public_id_seq t ON t.kind = 'product' AND t.rid = p.id
   SET p.public_id = CONCAT('A', LPAD(t.seq, 4, '0'));
UPDATE services p JOIN tmp_public_id_seq t ON t.kind = 'service' AND t.rid = p.id
   SET p.public_id = CONCAT('A', LPAD(t.seq, 4, '0'));

UPDATE id_counters SET next_value = (SELECT COALESCE(MAX(seq), 0) FROM tmp_public_id_seq) WHERE id = 1;

DROP TEMPORARY TABLE IF EXISTS tmp_public_id_seq;

-- ---- 2. Land / Site dimensions ---------------------------------------------
ALTER TABLE properties ADD COLUMN IF NOT EXISTS plot_length DECIMAL(10,2) NULL AFTER area_unit;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS plot_width  DECIMAL(10,2) NULL AFTER plot_length;
