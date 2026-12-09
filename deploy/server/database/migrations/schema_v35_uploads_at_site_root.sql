-- ============================================================================
-- Cholan Properties — Schema v35
--   Uploads move from public_html/server/public/uploads to public_html/uploads
--   (App\Core\Uploads, UPLOAD_DIR / UPLOAD_URL in .env). Rewrites every stored
--   link  .../server/public/uploads/...  ->  .../uploads/...
-- ============================================================================
-- Run AFTER the folder has been moved on the server. Safe to re-run (a link
-- already rewritten no longer matches). Columns or tables that don't exist
-- yet are skipped. Old links that are missed still work: server/public
-- redirects /uploads/... to the site root.
-- Check first how many links will change:
--   SELECT COUNT(*) FROM property_images WHERE path LIKE '%/server/public/uploads/%';
-- ============================================================================

SET @old := '/server/public/uploads/';
SET @new := '/uploads/';

-- property_images.path
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'property_images' AND COLUMN_NAME = 'path');
SET @sql := IF(@col = 1,
  'UPDATE `property_images` SET `path` = REPLACE(`path`, @old, @new) WHERE `path` LIKE CONCAT(''%'', @old, ''%'')',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- project_images.path
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'project_images' AND COLUMN_NAME = 'path');
SET @sql := IF(@col = 1,
  'UPDATE `project_images` SET `path` = REPLACE(`path`, @old, @new) WHERE `path` LIKE CONCAT(''%'', @old, ''%'')',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- product_images.path
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'product_images' AND COLUMN_NAME = 'path');
SET @sql := IF(@col = 1,
  'UPDATE `product_images` SET `path` = REPLACE(`path`, @old, @new) WHERE `path` LIKE CONCAT(''%'', @old, ''%'')',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- service_images.path
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'service_images' AND COLUMN_NAME = 'path');
SET @sql := IF(@col = 1,
  'UPDATE `service_images` SET `path` = REPLACE(`path`, @old, @new) WHERE `path` LIKE CONCAT(''%'', @old, ''%'')',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- advertisements.image_url
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'advertisements' AND COLUMN_NAME = 'image_url');
SET @sql := IF(@col = 1,
  'UPDATE `advertisements` SET `image_url` = REPLACE(`image_url`, @old, @new) WHERE `image_url` LIKE CONCAT(''%'', @old, ''%'')',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- advertisement_images.image_path
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'advertisement_images' AND COLUMN_NAME = 'image_path');
SET @sql := IF(@col = 1,
  'UPDATE `advertisement_images` SET `image_path` = REPLACE(`image_path`, @old, @new) WHERE `image_path` LIKE CONCAT(''%'', @old, ''%'')',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- hero_images.image_url
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'hero_images' AND COLUMN_NAME = 'image_url');
SET @sql := IF(@col = 1,
  'UPDATE `hero_images` SET `image_url` = REPLACE(`image_url`, @old, @new) WHERE `image_url` LIKE CONCAT(''%'', @old, ''%'')',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- users.avatar
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'avatar');
SET @sql := IF(@col = 1,
  'UPDATE `users` SET `avatar` = REPLACE(`avatar`, @old, @new) WHERE `avatar` LIKE CONCAT(''%'', @old, ''%'')',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- agents.documents
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'agents' AND COLUMN_NAME = 'documents');
SET @sql := IF(@col = 1,
  'UPDATE `agents` SET `documents` = REPLACE(`documents`, @old, @new) WHERE `documents` LIKE CONCAT(''%'', @old, ''%'')',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- projects.layout_plan_path
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'projects' AND COLUMN_NAME = 'layout_plan_path');
SET @sql := IF(@col = 1,
  'UPDATE `projects` SET `layout_plan_path` = REPLACE(`layout_plan_path`, @old, @new) WHERE `layout_plan_path` LIKE CONCAT(''%'', @old, ''%'')',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- projects.video_url
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'projects' AND COLUMN_NAME = 'video_url');
SET @sql := IF(@col = 1,
  'UPDATE `projects` SET `video_url` = REPLACE(`video_url`, @old, @new) WHERE `video_url` LIKE CONCAT(''%'', @old, ''%'')',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- properties.video_url
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'properties' AND COLUMN_NAME = 'video_url');
SET @sql := IF(@col = 1,
  'UPDATE `properties` SET `video_url` = REPLACE(`video_url`, @old, @new) WHERE `video_url` LIKE CONCAT(''%'', @old, ''%'')',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- settings.value
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'settings' AND COLUMN_NAME = 'value');
SET @sql := IF(@col = 1,
  'UPDATE `settings` SET `value` = REPLACE(`value`, @old, @new) WHERE `value` LIKE CONCAT(''%'', @old, ''%'')',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ----------------------------------------------------------------------------
-- The same links inside JSON (agents.documents, settings), where PHP's
-- json_encode stores every "/" as "\/".
-- ----------------------------------------------------------------------------
SET @old := '\\/server\\/public\\/uploads\\/';
SET @new := '\\/uploads\\/';

-- agents.documents (JSON)
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'agents' AND COLUMN_NAME = 'documents');
SET @sql := IF(@col = 1,
  'UPDATE `agents` SET `documents` = REPLACE(`documents`, @old, @new) WHERE INSTR(`documents`, @old) > 0',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- settings.value (JSON)
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'settings' AND COLUMN_NAME = 'value');
SET @sql := IF(@col = 1,
  'UPDATE `settings` SET `value` = REPLACE(`value`, @old, @new) WHERE INSTR(`value`, @old) > 0',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- advertisements.content (JSON)
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'advertisements' AND COLUMN_NAME = 'content');
SET @sql := IF(@col = 1,
  'UPDATE `advertisements` SET `content` = REPLACE(`content`, @old, @new) WHERE INSTR(`content`, @old) > 0',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
