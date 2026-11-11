-- ============================================================================
-- Cholan Properties — Schema v15: Hero section background images
-- ============================================================================
-- Admin-managed background images for the homepage hero slider (previously
-- 3 images bundled into the frontend build at src/assets/bg*.webp with no
-- way to change them without a redeploy).
-- ============================================================================

USE cholan_properties;

CREATE TABLE IF NOT EXISTS hero_images (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  image_url VARCHAR(500) NOT NULL,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_hero_images_active_order (is_active, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
