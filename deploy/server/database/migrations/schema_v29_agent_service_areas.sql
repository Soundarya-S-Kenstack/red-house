-- ============================================================================
-- Cholan Properties — Schema v29
--   Channel partners can serve several towns and districts. Each row is one
--   service area: a district, optionally narrowed to one town (city_id NULL
--   means the whole district). Search leads and new-listing alerts reach a
--   partner whose service areas cover the location.
--
--   agents.district_id / city_id stay as the partner's primary area (the
--   first one picked) — profile pages and older matching read those.
-- ============================================================================
-- Safe to re-run. Run AFTER schema_v28. The code checks for this table and
-- falls back to the primary area alone until it exists.
-- ============================================================================

CREATE TABLE IF NOT EXISTS agent_service_areas (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  agent_id    INT UNSIGNED NOT NULL,
  district_id INT UNSIGNED NOT NULL,
  city_id     INT UNSIGNED NULL DEFAULT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_asa_agent (agent_id),
  KEY idx_asa_district (district_id),
  KEY idx_asa_city (city_id),
  CONSTRAINT fk_asa_agent    FOREIGN KEY (agent_id)    REFERENCES agents(id)    ON DELETE CASCADE,
  CONSTRAINT fk_asa_district FOREIGN KEY (district_id) REFERENCES districts(id),
  CONSTRAINT fk_asa_city     FOREIGN KEY (city_id)     REFERENCES cities(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Existing partners: their registered district (and town, if any) becomes
-- their first service area. Skipped for partners that already have rows. Old
-- seed partners point at city ids that no longer exist; those keep the
-- district only.
INSERT INTO agent_service_areas (agent_id, district_id, city_id)
SELECT a.id, d.id, c.id
  FROM agents a
  JOIN districts d ON d.id = a.district_id
  LEFT JOIN cities c ON c.id = a.city_id AND c.district_id = d.id
 WHERE NOT EXISTS (SELECT 1 FROM agent_service_areas s WHERE s.agent_id = a.id);
