-- ============================================================================
-- Cholan Properties — Schema v37
--   Shorts: a vertical video feed posted by Channel Partners. A short either
--   promotes an existing listing or is a new promotion with its own details.
--   Design notes and the feed queries: server/docs/shorts-architecture.md
-- ============================================================================
-- Safe to re-run: only creates new tables, changes no existing one.
-- Needs agents, users, districts, cities and areas (all present since v1).
-- ============================================================================

CREATE TABLE IF NOT EXISTS `social_media_posts` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  -- Random token for share links. Not from id_counters: that ledger is the
  -- gap-free listing series and would serialise posting with listing creation.
  `public_id` varchar(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `agent_id` int(10) unsigned NOT NULL,
  `creation_type` enum('existing_listing','new_promotion') NOT NULL,
  -- Which table listing_id points at; both NULL for a new promotion.
  `listing_type` enum('property','project','product','service') DEFAULT NULL,
  `listing_id` int(10) unsigned DEFAULT NULL,
  -- Feed tab. Derived from the listing, or chosen for a new promotion.
  `category` enum('sale','rent','service','product') NOT NULL,
  `caption` varchar(2200) DEFAULT NULL,
  `hashtags` varchar(500) DEFAULT NULL,
  -- New promotions only. Listing shorts read these live from the listing.
  `title` varchar(200) DEFAULT NULL,
  `price_min` bigint(20) unsigned DEFAULT NULL,
  `price_max` bigint(20) unsigned DEFAULT NULL,
  `price_unit` varchar(30) DEFAULT NULL,
  `details_json` longtext DEFAULT NULL CHECK (`details_json` IS NULL OR json_valid(`details_json`)),
  -- Location filter. Copied from the listing, or chosen for a new promotion.
  `district_id` int(10) unsigned DEFAULT NULL,
  `city_id` int(10) unsigned DEFAULT NULL,
  `area_id` int(10) unsigned DEFAULT NULL,
  `visibility` enum('public','private') NOT NULL DEFAULT 'public',
  -- pending: waiting for a Super Admin. archived: hidden by its partner.
  `status` enum('draft','pending','published','rejected','archived','removed') NOT NULL DEFAULT 'draft',
  -- Why a Super Admin rejected or removed it; shown to its partner. NULL once approved.
  `review_note` varchar(500) DEFAULT NULL,
  `comments_enabled` tinyint(1) NOT NULL DEFAULT 1,
  `published_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` datetime DEFAULT NULL,
  -- One equality test for "may appear in the feed", so it can lead every index.
  `is_live` tinyint(1) GENERATED ALWAYS AS (
    if(`status` = 'published' AND `visibility` = 'public' AND `deleted_at` IS NULL AND `published_at` IS NOT NULL, 1, 0)
  ) STORED,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_smp_public_id` (`public_id`),
  KEY `idx_smp_feed` (`is_live`,`published_at`,`id`),
  KEY `idx_smp_feed_category` (`is_live`,`category`,`published_at`,`id`),
  KEY `idx_smp_feed_district` (`is_live`,`district_id`,`published_at`,`id`),
  KEY `idx_smp_feed_city` (`is_live`,`city_id`,`published_at`,`id`),
  KEY `idx_smp_agent` (`agent_id`,`is_live`,`published_at`,`id`),
  KEY `idx_smp_listing` (`listing_type`,`listing_id`),
  KEY `idx_smp_district` (`district_id`),
  KEY `idx_smp_city` (`city_id`),
  KEY `idx_smp_area` (`area_id`),
  CONSTRAINT `chk_smp_listing` CHECK (
    (`creation_type` = 'existing_listing' AND `listing_type` IS NOT NULL AND `listing_id` IS NOT NULL)
    OR (`creation_type` = 'new_promotion' AND `listing_type` IS NULL AND `listing_id` IS NULL)
  ),
  CONSTRAINT `fk_smp_agent` FOREIGN KEY (`agent_id`) REFERENCES `agents` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_smp_district` FOREIGN KEY (`district_id`) REFERENCES `districts` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_smp_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_smp_area` FOREIGN KEY (`area_id`) REFERENCES `areas` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Counters live apart from the post: every like/view writes here, so the post
-- row keeps its real updated_at and isn't locked by engagement traffic.
CREATE TABLE IF NOT EXISTS `social_post_stats` (
  `post_id` int(10) unsigned NOT NULL,
  `views_count` int(10) unsigned NOT NULL DEFAULT 0,
  `likes_count` int(10) unsigned NOT NULL DEFAULT 0,
  `comments_count` int(10) unsigned NOT NULL DEFAULT 0,
  `shares_count` int(10) unsigned NOT NULL DEFAULT 0,
  `bookmarks_count` int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY (`post_id`),
  CONSTRAINT `fk_sps_post` FOREIGN KEY (`post_id`) REFERENCES `social_media_posts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `social_post_media` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `post_id` int(10) unsigned NOT NULL,
  `media_type` enum('image','video') NOT NULL,
  -- listing_image stores the path, not the image id: saving a listing deletes
  -- and re-inserts its *_images rows, so their ids don't survive an edit.
  `source_type` enum('uploaded','listing_image','youtube') NOT NULL DEFAULT 'uploaded',
  -- File URL, or the YouTube video id when source_type = 'youtube'.
  `media_path` varchar(500) NOT NULL,
  `thumbnail_path` varchar(500) DEFAULT NULL,
  `duration_ms` int(10) unsigned DEFAULT NULL,
  `width` smallint(5) unsigned DEFAULT NULL,
  `height` smallint(5) unsigned DEFAULT NULL,
  `size_bytes` int(10) unsigned DEFAULT NULL,
  `processing_status` enum('ready','processing','failed') NOT NULL DEFAULT 'ready',
  `sort_order` smallint(5) unsigned NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_spm_post_order` (`post_id`,`sort_order`),
  CONSTRAINT `fk_spm_post` FOREIGN KEY (`post_id`) REFERENCES `social_media_posts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per viewer per short. viewer_key = UNHEX(MD5('u:<user id>')) when
-- signed in, UNHEX(MD5('g:<random browser id>')) for guests.
CREATE TABLE IF NOT EXISTS `social_post_views` (
  `viewer_key` binary(16) NOT NULL,
  `post_id` int(10) unsigned NOT NULL,
  `user_id` int(10) unsigned DEFAULT NULL,
  `watch_ms` int(10) unsigned NOT NULL DEFAULT 0,
  `completed` tinyint(1) NOT NULL DEFAULT 0,
  `first_viewed_at` datetime NOT NULL DEFAULT current_timestamp(),
  `last_viewed_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`viewer_key`,`post_id`),
  KEY `idx_spv_post` (`post_id`),
  KEY `idx_spv_user` (`user_id`),
  KEY `idx_spv_last_viewed` (`last_viewed_at`),
  CONSTRAINT `fk_spv_post` FOREIGN KEY (`post_id`) REFERENCES `social_media_posts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_spv_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `social_post_likes` (
  `user_id` int(10) unsigned NOT NULL,
  `post_id` int(10) unsigned NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`user_id`,`post_id`),
  KEY `idx_spl_post` (`post_id`),
  CONSTRAINT `fk_spl_post` FOREIGN KEY (`post_id`) REFERENCES `social_media_posts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_spl_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `social_post_bookmarks` (
  `user_id` int(10) unsigned NOT NULL,
  `post_id` int(10) unsigned NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`user_id`,`post_id`),
  KEY `idx_spb_user_recent` (`user_id`,`created_at`,`post_id`),
  KEY `idx_spb_post` (`post_id`),
  CONSTRAINT `fk_spb_post` FOREIGN KEY (`post_id`) REFERENCES `social_media_posts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_spb_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `social_post_comments` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `post_id` int(10) unsigned NOT NULL,
  `user_id` int(10) unsigned NOT NULL,
  -- One level of replies; the API rejects a reply to a reply.
  `parent_comment_id` int(10) unsigned DEFAULT NULL,
  `comment_text` varchar(1000) NOT NULL,
  `status` enum('active','hidden','deleted') NOT NULL DEFAULT 'active',
  `replies_count` int(10) unsigned NOT NULL DEFAULT 0,
  `edited_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_spc_thread` (`post_id`,`parent_comment_id`,`status`,`id`),
  KEY `idx_spc_parent` (`parent_comment_id`,`status`,`id`),
  KEY `idx_spc_user` (`user_id`),
  CONSTRAINT `fk_spc_post` FOREIGN KEY (`post_id`) REFERENCES `social_media_posts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_spc_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_spc_parent` FOREIGN KEY (`parent_comment_id`) REFERENCES `social_post_comments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `social_post_shares` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `post_id` int(10) unsigned NOT NULL,
  -- NULL for a guest.
  `user_id` int(10) unsigned DEFAULT NULL,
  `share_type` enum('whatsapp','copy_link','native','internal') NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_spsh_post` (`post_id`),
  KEY `idx_spsh_user` (`user_id`),
  CONSTRAINT `fk_spsh_post` FOREIGN KEY (`post_id`) REFERENCES `social_media_posts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_spsh_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `social_post_reports` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `post_id` int(10) unsigned NOT NULL,
  `reported_by` int(10) unsigned NOT NULL,
  `reason` enum('spam','misleading','inappropriate','fraud','other') NOT NULL,
  `description` varchar(1000) DEFAULT NULL,
  `status` enum('pending','reviewed','dismissed','action_taken') NOT NULL DEFAULT 'pending',
  -- A Super Admin (users.role_id = 1).
  `reviewed_by` int(10) unsigned DEFAULT NULL,
  `reviewed_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_spr_post_reporter` (`post_id`,`reported_by`),
  KEY `idx_spr_queue` (`status`,`id`),
  KEY `idx_spr_reporter` (`reported_by`),
  KEY `idx_spr_reviewer` (`reviewed_by`),
  CONSTRAINT `fk_spr_post` FOREIGN KEY (`post_id`) REFERENCES `social_media_posts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_spr_reporter` FOREIGN KEY (`reported_by`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_spr_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
