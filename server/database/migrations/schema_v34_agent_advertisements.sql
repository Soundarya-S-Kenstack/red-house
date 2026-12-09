-- ============================================================================
-- Cholan Properties — Schema v34
--   Agents manage their own advertisements, shown on their public profile.
--   advertisements.agent_id (FK agents.id, cascade) + placement 'agent_profile'.
--   advertisements.link_url is dropped: ads no longer carry a destination link.
--   advertisement_images holds an ad's slideshow images (ordered); ads with no
--   rows there fall back to advertisements.image_url.
-- ============================================================================
-- Safe to re-run. Until it runs, every advertisements endpoint 500s once any
-- ad exists (homepage popup/banner included): they all read advertisement_images.
-- Before running on live, note any links that will be lost:
--   SELECT id, title, link_url FROM advertisements WHERE link_url IS NOT NULL;
-- ============================================================================

ALTER TABLE advertisements
  MODIFY placement ENUM('hero_popup','below_search','agent_profile') NOT NULL;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'advertisements' AND COLUMN_NAME = 'agent_id');
SET @sql := IF(@col = 0,
  'ALTER TABLE advertisements ADD COLUMN agent_id INT(10) UNSIGNED NULL DEFAULT NULL AFTER id',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @idx := (SELECT COUNT(*) FROM information_schema.STATISTICS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'advertisements' AND INDEX_NAME = 'idx_ads_agent');
SET @sql := IF(@idx = 0,
  'ALTER TABLE advertisements ADD INDEX idx_ads_agent (agent_id, placement, is_active)',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @fk := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'advertisements'
              AND CONSTRAINT_NAME = 'fk_ads_agent' AND CONSTRAINT_TYPE = 'FOREIGN KEY');
SET @sql := IF(@fk = 0,
  'ALTER TABLE advertisements ADD CONSTRAINT fk_ads_agent FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'advertisements' AND COLUMN_NAME = 'link_url');
SET @sql := IF(@col = 1,
  'ALTER TABLE advertisements DROP COLUMN link_url',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS advertisement_images (
    id INT(10) UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    advertisement_id INT(10) UNSIGNED NOT NULL,
    image_path VARCHAR(500) NOT NULL,
    display_order INT(10) UNSIGNED DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_advertisement_id (advertisement_id),

    CONSTRAINT fk_advertisement_images_advertisement
        FOREIGN KEY (advertisement_id)
        REFERENCES advertisements(id)
        ON DELETE CASCADE
) ENGINE=InnoDB;
