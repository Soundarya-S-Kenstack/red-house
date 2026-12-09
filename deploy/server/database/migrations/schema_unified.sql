-- ============================================================================
-- Cholan Properties — Unified Deployment Schema
-- ============================================================================
-- Single-file schema for hosting this site live. Generated from the actual
-- live database structure (the original schema.sql v1 file was lost/empty;
-- this supersedes schema.sql through schema_v11.sql — do not run those
-- individually against a fresh database, use this file instead).
--
-- Contains:
--   1. CREATE TABLE for all 50 tables (structure only, no user/listing data)
--   2. Seed data for reference/lookup tables only: states, districts, cities,
--      areas, amenities, area_units, price_units, property_facing,
--      property_types, project_types, project_categories, product_categories,
--      service_categories, roles, permissions, role_permissions
--
-- Deliberately EXCLUDED (must be set up separately after import):
--   - users, agents            -> create your own admin via the app's signup
--                                  flow or database/seeders/create_admin.php
--   - properties, projects, products, services and their images/features
--   - sms_gateway_config       -> holds a live API key; set this via the
--                                  admin settings UI, never commit it to SQL
--   - whatsapp_api_config, settings -> configure via the app after deploy
--   - refresh_tokens, login_history, audit_logs, otp_codes, notifications,
--     enquiries, wishlist, compare_list, saved_searches, search_leads,
--     activity_logs, api_logs, whatsapp_messages
--
-- Usage:
--   mysql -u root -p < schema_unified.sql
--   (creates the `cholan_properties` database if it doesn't exist)
-- ============================================================================


SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;
SET SQL_MODE = 'NO_AUTO_VALUE_ON_ZERO';

-- ----------------------------------------------------------------------------
-- 1. Table structure
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS `activity_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `activity_logs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned DEFAULT NULL,
  `action` varchar(80) NOT NULL,
  `entity_type` varchar(60) DEFAULT NULL,
  `entity_id` int(10) unsigned DEFAULT NULL,
  `meta` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`meta`)),
  `ip_address` varchar(45) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_activity_user` (`user_id`),
  KEY `idx_activity_entity` (`entity_type`,`entity_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `advertisements`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `advertisements` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `agent_id` int(10) unsigned DEFAULT NULL,
  `placement` enum('hero_popup','below_search','agent_profile') NOT NULL,
  `title` varchar(200) DEFAULT NULL,
  `image_url` varchar(500) DEFAULT NULL,
  `content` text DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `start_date` date DEFAULT NULL,
  `end_date` date DEFAULT NULL,
  `created_by` int(10) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_ads_placement` (`placement`,`is_active`),
  KEY `idx_ads_agent` (`agent_id`,`placement`,`is_active`),
  CONSTRAINT `fk_ads_agent` FOREIGN KEY (`agent_id`) REFERENCES `agents` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `advertisement_images`;
CREATE TABLE `advertisement_images` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `advertisement_id` int(10) unsigned NOT NULL,
  `image_path` varchar(500) NOT NULL,
  `display_order` int(10) unsigned DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_advertisement_id` (`advertisement_id`),
  CONSTRAINT `fk_advertisement_images_advertisement` FOREIGN KEY (`advertisement_id`) REFERENCES `advertisements` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `agents`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `agents` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned NOT NULL,
  `agency_name` varchar(150) DEFAULT NULL,
  `specialization` varchar(80) DEFAULT NULL,
  `bio` text DEFAULT NULL,
  `district_id` int(10) unsigned DEFAULT NULL,
  `city_id` int(10) unsigned DEFAULT NULL,
  `rating` decimal(2,1) NOT NULL DEFAULT 0.0,
  `listings_count` int(10) unsigned NOT NULL DEFAULT 0,
  `verified` tinyint(1) NOT NULL DEFAULT 0,
  `documents` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`documents`)),
  `suspended` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_agents_user` (`user_id`),
  KEY `idx_agents_district` (`district_id`),
  KEY `idx_agents_city` (`city_id`),
  CONSTRAINT `fk_agents_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `amenities`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `amenities` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(60) NOT NULL,
  `label` varchar(100) NOT NULL,
  `icon` varchar(60) DEFAULT NULL,
  `group_name` varchar(40) NOT NULL DEFAULT 'general',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_amenities_code` (`code`),
  KEY `idx_amenities_group` (`group_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `api_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `api_logs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `method` varchar(10) NOT NULL,
  `uri` varchar(255) NOT NULL,
  `status_code` smallint(5) unsigned NOT NULL,
  `duration_ms` int(10) unsigned NOT NULL DEFAULT 0,
  `user_id` int(10) unsigned DEFAULT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_api_logs_uri` (`uri`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `area_units`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `area_units` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(20) NOT NULL,
  `name` varchar(40) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_area_units_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `areas`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `areas` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `city_id` int(10) unsigned NOT NULL,
  `name` varchar(100) NOT NULL,
  `slug` varchar(120) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` datetime DEFAULT NULL,
  `latitude` decimal(10,7) DEFAULT NULL,
  `longitude` decimal(10,7) DEFAULT NULL,
  `source` varchar(30) NOT NULL DEFAULT 'seed',
  `osm_id` bigint(20) unsigned DEFAULT NULL,
  `osm_type` varchar(20) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_areas_city_slug` (`city_id`,`slug`),
  UNIQUE KEY `uq_areas_osm` (`city_id`,`osm_id`,`osm_type`),
  KEY `idx_areas_city` (`city_id`),
  KEY `idx_areas_city_name` (`city_id`,`name`),
  CONSTRAINT `fk_areas_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `audit_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `audit_logs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `actor_id` int(10) unsigned DEFAULT NULL,
  `action` varchar(80) NOT NULL,
  `entity_type` varchar(60) NOT NULL,
  `entity_id` int(10) unsigned DEFAULT NULL,
  `old_values` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`old_values`)),
  `new_values` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`new_values`)),
  `ip_address` varchar(45) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_audit_actor` (`actor_id`),
  KEY `idx_audit_entity` (`entity_type`,`entity_id`),
  KEY `idx_audit_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `cities`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `cities` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `district_id` int(10) unsigned NOT NULL,
  `name` varchar(100) NOT NULL,
  `slug` varchar(120) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` datetime DEFAULT NULL,
  `latitude` decimal(10,7) DEFAULT NULL,
  `longitude` decimal(10,7) DEFAULT NULL,
  `source` varchar(30) DEFAULT 'seed',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cities_district_slug` (`district_id`,`slug`),
  KEY `idx_cities_district` (`district_id`),
  CONSTRAINT `fk_cities_district` FOREIGN KEY (`district_id`) REFERENCES `districts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `compare_list`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `compare_list` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned NOT NULL,
  `listing_type` enum('property','project') NOT NULL,
  `listing_id` int(10) unsigned NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_compare` (`user_id`,`listing_type`,`listing_id`),
  CONSTRAINT `fk_compare_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `districts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `districts` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `state_id` int(10) unsigned NOT NULL DEFAULT 1,
  `name` varchar(100) NOT NULL,
  `slug` varchar(120) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` datetime DEFAULT NULL,
  `latitude` decimal(10,7) DEFAULT NULL,
  `longitude` decimal(10,7) DEFAULT NULL,
  `is_visible` tinyint(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_districts_slug` (`slug`),
  KEY `idx_districts_state` (`state_id`),
  CONSTRAINT `fk_districts_state` FOREIGN KEY (`state_id`) REFERENCES `states` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `enquiries`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `enquiries` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `listing_type` enum('property','project') NOT NULL,
  `listing_id` int(10) unsigned NOT NULL,
  `user_id` int(10) unsigned DEFAULT NULL,
  `name` varchar(120) NOT NULL,
  `phone` varchar(15) NOT NULL,
  `email` varchar(150) DEFAULT NULL,
  `message` varchar(500) DEFAULT NULL,
  `status` enum('new','contacted','closed') NOT NULL DEFAULT 'new',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_enquiries_listing` (`listing_type`,`listing_id`),
  KEY `idx_enquiries_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `login_history`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `login_history` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned DEFAULT NULL,
  `identifier` varchar(150) DEFAULT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `user_agent` varchar(255) DEFAULT NULL,
  `status` enum('success','failed') NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_login_history_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `notifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `notifications` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned NOT NULL,
  `type` varchar(60) NOT NULL,
  `title` varchar(150) NOT NULL,
  `body` varchar(500) DEFAULT NULL,
  `data` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`data`)),
  `read_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_notifications_user` (`user_id`),
  CONSTRAINT `fk_notifications_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `otp_codes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `otp_codes` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `identifier` varchar(150) NOT NULL,
  `mobile` varchar(20) DEFAULT NULL,
  `channel` enum('sms','email') NOT NULL DEFAULT 'sms',
  `provider` varchar(40) DEFAULT NULL,
  `purpose` varchar(40) NOT NULL DEFAULT 'login',
  `code_hash` varchar(255) NOT NULL,
  `message_id` varchar(80) DEFAULT NULL,
  `last_error` varchar(255) DEFAULT NULL,
  `attempts` tinyint(3) unsigned NOT NULL DEFAULT 0,
  `verified` tinyint(1) NOT NULL DEFAULT 0,
  `consumed_at` datetime DEFAULT NULL,
  `expires_at` datetime NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_otp_identifier` (`identifier`,`purpose`),
  KEY `idx_otp_mobile` (`mobile`,`purpose`,`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `password_resets`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `password_resets` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned NOT NULL,
  `token_hash` char(64) NOT NULL,
  `expires_at` datetime NOT NULL,
  `used_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_password_resets_hash` (`token_hash`),
  KEY `idx_password_resets_user` (`user_id`),
  CONSTRAINT `fk_password_resets_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `permissions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `slug` varchar(80) NOT NULL,
  `name` varchar(120) NOT NULL,
  `group` varchar(60) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_permissions_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `price_units`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `price_units` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(30) NOT NULL,
  `name` varchar(60) NOT NULL,
  `sort_order` smallint(5) unsigned NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_price_units_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `pricing_plans`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `pricing_plans` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `service_id` int(10) unsigned NOT NULL,
  `name` varchar(100) NOT NULL,
  `price` int(10) unsigned NOT NULL DEFAULT 0,
  `validity_days` int(10) unsigned DEFAULT NULL,
  `inclusions` text DEFAULT NULL,
  `sort_order` smallint(5) unsigned NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_pricing_plans_service` (`service_id`),
  CONSTRAINT `fk_pricing_plans_service` FOREIGN KEY (`service_id`) REFERENCES `services` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `product_categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `product_categories` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `parent_id` int(10) unsigned DEFAULT NULL,
  `name` varchar(100) NOT NULL,
  `slug` varchar(120) NOT NULL,
  `sort_order` smallint(5) unsigned NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_product_categories_slug` (`slug`),
  KEY `idx_product_categories_parent` (`parent_id`),
  CONSTRAINT `fk_product_categories_parent` FOREIGN KEY (`parent_id`) REFERENCES `product_categories` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `product_features`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `product_features` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `product_id` int(10) unsigned NOT NULL,
  `key` varchar(100) NOT NULL,
  `value` varchar(255) NOT NULL,
  `sort_order` smallint(5) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_product_features_product` (`product_id`),
  CONSTRAINT `fk_product_features_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `product_images`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `product_images` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `product_id` int(10) unsigned NOT NULL,
  `path` varchar(255) NOT NULL,
  `is_primary` tinyint(1) NOT NULL DEFAULT 0,
  `sort_order` smallint(5) unsigned NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_product_images_product` (`product_id`),
  CONSTRAINT `fk_product_images_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `products`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `products` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `uuid` char(36) NOT NULL,
  `slug` varchar(220) NOT NULL,
  `user_id` int(10) unsigned NOT NULL,
  `agent_id` int(10) unsigned DEFAULT NULL,
  `category_id` int(10) unsigned DEFAULT NULL,
  `title` varchar(200) NOT NULL,
  `brand` varchar(100) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `condition_type` enum('New','Used') NOT NULL DEFAULT 'New',
  `price` bigint(20) unsigned DEFAULT NULL,
  `discount_price` bigint(20) unsigned DEFAULT NULL,
  `unit` varchar(40) DEFAULT 'per piece',
  `district_id` int(10) unsigned DEFAULT NULL,
  `city_id` int(10) unsigned DEFAULT NULL,
  `area_id` int(10) unsigned DEFAULT NULL,
  `status` enum('draft','pending','active','rejected','expired','sold') NOT NULL DEFAULT 'pending',
  `rejection_reason` varchar(255) DEFAULT NULL,
  `featured` tinyint(1) NOT NULL DEFAULT 0,
  `views_count` int(10) unsigned NOT NULL DEFAULT 0,
  `created_by` int(10) unsigned DEFAULT NULL,
  `updated_by` int(10) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` datetime DEFAULT NULL,
  `moderated_by` int(10) unsigned DEFAULT NULL,
  `moderated_at` datetime DEFAULT NULL,
  `price_unit` varchar(30) DEFAULT 'per piece',
  `expires_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_products_uuid` (`uuid`),
  UNIQUE KEY `uq_products_slug` (`slug`),
  KEY `idx_products_category` (`category_id`),
  KEY `idx_products_status` (`status`),
  KEY `idx_products_user` (`user_id`),
  KEY `fk_products_agent` (`agent_id`),
  KEY `fk_products_district` (`district_id`),
  KEY `fk_products_city` (`city_id`),
  KEY `fk_products_area` (`area_id`),
  FULLTEXT KEY `ft_products_search` (`title`,`description`,`brand`),
  CONSTRAINT `fk_products_agent` FOREIGN KEY (`agent_id`) REFERENCES `agents` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_products_area` FOREIGN KEY (`area_id`) REFERENCES `areas` (`id`),
  CONSTRAINT `fk_products_category` FOREIGN KEY (`category_id`) REFERENCES `product_categories` (`id`),
  CONSTRAINT `fk_products_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`),
  CONSTRAINT `fk_products_district` FOREIGN KEY (`district_id`) REFERENCES `districts` (`id`),
  CONSTRAINT `fk_products_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `project_amenities`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `project_amenities` (
  `project_id` int(10) unsigned NOT NULL,
  `amenity_id` int(10) unsigned NOT NULL,
  PRIMARY KEY (`project_id`,`amenity_id`),
  KEY `fk_proj_amenities_amenity` (`amenity_id`),
  CONSTRAINT `fk_proj_amenities_amenity` FOREIGN KEY (`amenity_id`) REFERENCES `amenities` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_proj_amenities_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `project_categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `project_categories` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `parent_id` int(10) unsigned DEFAULT NULL,
  `name` varchar(100) NOT NULL,
  `slug` varchar(120) NOT NULL,
  `sort_order` smallint(5) unsigned NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_project_categories_slug` (`slug`),
  KEY `idx_project_categories_parent` (`parent_id`),
  CONSTRAINT `fk_project_categories_parent` FOREIGN KEY (`parent_id`) REFERENCES `project_categories` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `project_images`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `project_images` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `project_id` int(10) unsigned NOT NULL,
  `path` varchar(255) NOT NULL,
  `is_primary` tinyint(1) NOT NULL DEFAULT 0,
  `sort_order` smallint(5) unsigned NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_project_images_project` (`project_id`),
  CONSTRAINT `fk_project_images_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `project_plots`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `project_plots` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `project_id` int(10) unsigned NOT NULL,
  `site_number` varchar(40) NOT NULL,
  `property_type` enum('land','house') NOT NULL DEFAULT 'land',
  `status` enum('available','sold') NOT NULL DEFAULT 'available',
  `facing` varchar(40) DEFAULT NULL,
  `rate` decimal(14,2) DEFAULT NULL,
  `negotiable` tinyint(1) NOT NULL DEFAULT 0,
  `area_cents` decimal(10,2) DEFAULT NULL,
  `total_price` decimal(14,2) DEFAULT NULL,
  `land_area_cents` decimal(10,2) DEFAULT NULL,
  `builtup_sqft` decimal(10,2) DEFAULT NULL,
  `height_ft` decimal(6,2) DEFAULT NULL,
  `height_in` decimal(6,2) DEFAULT NULL,
  `width_ft` decimal(6,2) DEFAULT NULL,
  `width_in` decimal(6,2) DEFAULT NULL,
  `bedrooms` tinyint(3) unsigned DEFAULT NULL,
  `amenities` varchar(500) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `sort_order` smallint(5) unsigned NOT NULL DEFAULT 0,
  `created_by` int(10) unsigned DEFAULT NULL,
  `updated_by` int(10) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_project_plots_site` (`project_id`,`site_number`),
  KEY `idx_project_plots_project` (`project_id`),
  KEY `idx_project_plots_status` (`status`),
  CONSTRAINT `fk_project_plots_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `project_types`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `project_types` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(80) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_project_types_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `projects`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `projects` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `uuid` char(36) NOT NULL,
  `slug` varchar(220) NOT NULL,
  `user_id` int(10) unsigned NOT NULL,
  `agent_id` int(10) unsigned DEFAULT NULL,
  `title` varchar(200) NOT NULL,
  `builder_name` varchar(150) DEFAULT NULL,
  `project_type_id` int(10) unsigned DEFAULT NULL,
  `layout_type` varchar(80) DEFAULT NULL,
  `layout_plan_path` varchar(255) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `bhk_min` tinyint(3) unsigned DEFAULT NULL,
  `bhk_max` tinyint(3) unsigned DEFAULT NULL,
  `price_min` bigint(20) unsigned DEFAULT NULL,
  `price_max` bigint(20) unsigned DEFAULT NULL,
  `price_per_sqft` int(10) unsigned DEFAULT NULL,
  `unit_price` decimal(14,2) DEFAULT NULL,
  `price_unit` varchar(30) DEFAULT NULL,
  `payment_plan` varchar(255) DEFAULT NULL,
  `area_min` int(10) unsigned DEFAULT NULL,
  `area_max` int(10) unsigned DEFAULT NULL,
  `area_unit` varchar(20) DEFAULT 'sqft',
  `total_land_area` int(10) unsigned DEFAULT NULL,
  `total_units` int(10) unsigned DEFAULT NULL,
  `available_units` int(10) unsigned DEFAULT NULL,
  `rera_number` varchar(60) DEFAULT NULL,
  `possession_date` date DEFAULT NULL,
  `possession_status` enum('Ready to Move','Under Construction','Upcoming') DEFAULT NULL,
  `verified` tinyint(1) NOT NULL DEFAULT 0,
  `district_id` int(10) unsigned DEFAULT NULL,
  `city_id` int(10) unsigned DEFAULT NULL,
  `area_id` int(10) unsigned DEFAULT NULL,
  `address` varchar(255) DEFAULT NULL,
  `contact_phone` varchar(15) DEFAULT NULL,
  `whatsapp_phone` varchar(15) DEFAULT NULL,
  `about_us` text DEFAULT NULL,
  `lat` decimal(10,7) DEFAULT NULL,
  `lng` decimal(10,7) DEFAULT NULL,
  `launch_date` date DEFAULT NULL,
  `status` enum('draft','pending','active','rejected','expired') NOT NULL DEFAULT 'pending',
  `rejection_reason` varchar(255) DEFAULT NULL,
  `featured` tinyint(1) NOT NULL DEFAULT 0,
  `views_count` int(10) unsigned NOT NULL DEFAULT 0,
  `created_by` int(10) unsigned DEFAULT NULL,
  `updated_by` int(10) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` datetime DEFAULT NULL,
  `moderated_by` int(10) unsigned DEFAULT NULL,
  `moderated_at` datetime DEFAULT NULL,
  `category_id` int(10) unsigned DEFAULT NULL,
  `subcategory_id` int(10) unsigned DEFAULT NULL,
  `loan_available` tinyint(1) NOT NULL DEFAULT 0,
  `video_url` varchar(255) DEFAULT NULL,
  `nearby_areas` text DEFAULT NULL,
  `map_lat` decimal(10,7) DEFAULT NULL,
  `map_lng` decimal(10,7) DEFAULT NULL,
  `expires_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_projects_uuid` (`uuid`),
  UNIQUE KEY `uq_projects_slug` (`slug`),
  KEY `idx_projects_status` (`status`),
  KEY `idx_projects_district` (`district_id`),
  KEY `idx_projects_city` (`city_id`),
  KEY `idx_projects_user` (`user_id`),
  KEY `idx_projects_agent` (`agent_id`),
  KEY `fk_projects_type` (`project_type_id`),
  KEY `fk_projects_area` (`area_id`),
  KEY `fk_projects_category` (`category_id`),
  KEY `fk_projects_subcategory` (`subcategory_id`),
  FULLTEXT KEY `ft_projects_search` (`title`,`description`,`address`,`builder_name`),
  CONSTRAINT `fk_projects_agent` FOREIGN KEY (`agent_id`) REFERENCES `agents` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_projects_area` FOREIGN KEY (`area_id`) REFERENCES `areas` (`id`),
  CONSTRAINT `fk_projects_category` FOREIGN KEY (`category_id`) REFERENCES `project_categories` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_projects_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`),
  CONSTRAINT `fk_projects_district` FOREIGN KEY (`district_id`) REFERENCES `districts` (`id`),
  CONSTRAINT `fk_projects_subcategory` FOREIGN KEY (`subcategory_id`) REFERENCES `project_categories` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_projects_type` FOREIGN KEY (`project_type_id`) REFERENCES `project_types` (`id`),
  CONSTRAINT `fk_projects_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `properties`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `properties` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `uuid` char(36) NOT NULL,
  `slug` varchar(220) NOT NULL,
  `user_id` int(10) unsigned NOT NULL,
  `agent_id` int(10) unsigned DEFAULT NULL,
  `listing_type` enum('buy','rent','wanted','commercial','plot') NOT NULL,
  `wanted_for` enum('buy','rent_lease') DEFAULT NULL,
  `category` enum('residential','commercial','plot') NOT NULL DEFAULT 'residential',
  `property_type_id` int(10) unsigned DEFAULT NULL,
  `subcategory_id` int(10) unsigned DEFAULT NULL,
  `title` varchar(200) NOT NULL,
  `description` text DEFAULT NULL,
  `price_min` bigint(20) unsigned DEFAULT NULL,
  `price_max` bigint(20) unsigned DEFAULT NULL,
  `price_per_sqft` int(10) unsigned DEFAULT NULL,
  `negotiable` tinyint(1) NOT NULL DEFAULT 0,
  `rent_or_lease` enum('rent','lease') DEFAULT NULL,
  `monthly_rent` int(10) unsigned DEFAULT NULL,
  `security_deposit` int(10) unsigned DEFAULT NULL,
  `lease_deposit` int(10) unsigned DEFAULT NULL,
  `tenant_type` enum('family','bachelor','company','any') DEFAULT NULL,
  `maintenance_included` tinyint(1) DEFAULT NULL,
  `maintenance_amount` int(10) unsigned DEFAULT NULL,
  `budget_min` bigint(20) unsigned DEFAULT NULL,
  `budget_max` bigint(20) unsigned DEFAULT NULL,
  `bhk_min` tinyint(3) unsigned DEFAULT NULL,
  `bhk_max` tinyint(3) unsigned DEFAULT NULL,
  `bathrooms` tinyint(3) unsigned DEFAULT NULL,
  `parking` tinyint(3) unsigned DEFAULT NULL,
  `area_min` int(10) unsigned DEFAULT NULL,
  `area_max` int(10) unsigned DEFAULT NULL,
  `area_unit` varchar(20) DEFAULT 'sqft',
  `furnishing` enum('Unfurnished','Semi-Furnished','Fully-Furnished') DEFAULT NULL,
  `facing` varchar(20) DEFAULT NULL,
  `floor` varchar(20) DEFAULT NULL,
  `age_years` tinyint(3) unsigned DEFAULT NULL,
  `property_age` varchar(10) DEFAULT NULL,
  `possession_date` date DEFAULT NULL,
  `possession_status` enum('Ready to Move','Under Construction') DEFAULT NULL,
  `rera_number` varchar(60) DEFAULT NULL,
  `verified` tinyint(1) NOT NULL DEFAULT 0,
  `district_id` int(10) unsigned DEFAULT NULL,
  `city_id` int(10) unsigned DEFAULT NULL,
  `area_id` int(10) unsigned DEFAULT NULL,
  `localities` varchar(1000) DEFAULT NULL,
  `address` varchar(255) DEFAULT NULL,
  `pincode` varchar(10) DEFAULT NULL,
  `lat` decimal(10,7) DEFAULT NULL,
  `lng` decimal(10,7) DEFAULT NULL,
  `video_url` varchar(255) DEFAULT NULL,
  `status` enum('draft','pending','active','rejected','expired','sold') NOT NULL DEFAULT 'pending',
  `rejection_reason` varchar(255) DEFAULT NULL,
  `featured` tinyint(1) NOT NULL DEFAULT 0,
  `views_count` int(10) unsigned NOT NULL DEFAULT 0,
  `expires_at` datetime DEFAULT NULL,
  `created_by` int(10) unsigned DEFAULT NULL,
  `updated_by` int(10) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` datetime DEFAULT NULL,
  `moderated_by` int(10) unsigned DEFAULT NULL,
  `moderated_at` datetime DEFAULT NULL,
  `price_unit` varchar(30) DEFAULT 'total',
  `nearby_areas` text DEFAULT NULL,
  `map_lat` decimal(10,7) DEFAULT NULL,
  `map_lng` decimal(10,7) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_properties_uuid` (`uuid`),
  UNIQUE KEY `uq_properties_slug` (`slug`),
  KEY `idx_properties_listing_type` (`listing_type`),
  KEY `idx_properties_status` (`status`),
  KEY `idx_properties_district` (`district_id`),
  KEY `idx_properties_city` (`city_id`),
  KEY `idx_properties_area` (`area_id`),
  KEY `idx_properties_user` (`user_id`),
  KEY `idx_properties_agent` (`agent_id`),
  KEY `idx_properties_deleted` (`deleted_at`),
  KEY `fk_properties_type` (`property_type_id`),
  KEY `fk_properties_subcategory` (`subcategory_id`),
  FULLTEXT KEY `ft_properties_search` (`title`,`description`,`address`),
  CONSTRAINT `fk_properties_agent` FOREIGN KEY (`agent_id`) REFERENCES `agents` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_properties_area` FOREIGN KEY (`area_id`) REFERENCES `areas` (`id`),
  CONSTRAINT `fk_properties_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`),
  CONSTRAINT `fk_properties_district` FOREIGN KEY (`district_id`) REFERENCES `districts` (`id`),
  CONSTRAINT `fk_properties_subcategory` FOREIGN KEY (`subcategory_id`) REFERENCES `property_types` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_properties_type` FOREIGN KEY (`property_type_id`) REFERENCES `property_types` (`id`),
  CONSTRAINT `fk_properties_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `property_amenities`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `property_amenities` (
  `property_id` int(10) unsigned NOT NULL,
  `amenity_id` int(10) unsigned NOT NULL,
  PRIMARY KEY (`property_id`,`amenity_id`),
  KEY `fk_prop_amenities_amenity` (`amenity_id`),
  CONSTRAINT `fk_prop_amenities_amenity` FOREIGN KEY (`amenity_id`) REFERENCES `amenities` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_prop_amenities_property` FOREIGN KEY (`property_id`) REFERENCES `properties` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `property_facing`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `property_facing` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(40) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_facing_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `property_images`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `property_images` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `property_id` int(10) unsigned NOT NULL,
  `path` varchar(255) NOT NULL,
  `is_primary` tinyint(1) NOT NULL DEFAULT 0,
  `sort_order` smallint(5) unsigned NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_property_images_property` (`property_id`),
  CONSTRAINT `fk_property_images_property` FOREIGN KEY (`property_id`) REFERENCES `properties` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `property_types`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `property_types` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `parent_id` int(10) unsigned DEFAULT NULL,
  `category` enum('residential','commercial','plot') NOT NULL,
  `name` varchar(80) NOT NULL,
  `sort_order` smallint(5) unsigned NOT NULL DEFAULT 0,
  `slug` varchar(120) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_property_types` (`category`,`name`),
  KEY `idx_property_types_parent` (`parent_id`),
  CONSTRAINT `fk_property_types_parent` FOREIGN KEY (`parent_id`) REFERENCES `property_types` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `refresh_tokens`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `refresh_tokens` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned NOT NULL,
  `token_hash` char(64) NOT NULL,
  `user_agent` varchar(255) DEFAULT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `revoked` tinyint(1) NOT NULL DEFAULT 0,
  `expires_at` datetime NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_refresh_hash` (`token_hash`),
  KEY `idx_refresh_user` (`user_id`),
  CONSTRAINT `fk_refresh_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `role_permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `role_permissions` (
  `role_id` int(10) unsigned NOT NULL,
  `permission_id` int(10) unsigned NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`role_id`,`permission_id`),
  KEY `idx_role_permissions_permission` (`permission_id`),
  CONSTRAINT `fk_role_permissions_permission` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_role_permissions_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `roles` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `slug` varchar(40) NOT NULL,
  `name` varchar(80) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_roles_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `saved_searches`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `saved_searches` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned NOT NULL,
  `name` varchar(100) DEFAULT NULL,
  `filters` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`filters`)),
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `fk_saved_search_user` (`user_id`),
  CONSTRAINT `fk_saved_search_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `search_leads`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `search_leads` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `phone` varchar(15) NOT NULL,
  `name` varchar(150) DEFAULT NULL,
  `locality` varchar(100) DEFAULT NULL,
  `city` varchar(100) DEFAULT NULL,
  `district` varchar(100) DEFAULT NULL,
  `search_query` varchar(255) DEFAULT NULL,
  `sent_to_agents` tinyint(1) NOT NULL DEFAULT 0,
  `agents_notified` int(10) unsigned NOT NULL DEFAULT 0,
  `ip` varchar(45) DEFAULT NULL,
  `user_agent` varchar(255) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_search_leads_locality` (`locality`,`district`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `service_categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `service_categories` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `parent_id` int(10) unsigned DEFAULT NULL,
  `name` varchar(100) NOT NULL,
  `slug` varchar(120) NOT NULL,
  `sort_order` smallint(5) unsigned NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_service_categories_slug` (`slug`),
  KEY `idx_service_categories_parent` (`parent_id`),
  CONSTRAINT `fk_service_categories_parent` FOREIGN KEY (`parent_id`) REFERENCES `service_categories` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `service_features`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `service_features` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `service_id` int(10) unsigned NOT NULL,
  `key` varchar(100) NOT NULL,
  `value` varchar(255) NOT NULL,
  `sort_order` smallint(5) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_service_features_service` (`service_id`),
  CONSTRAINT `fk_service_features_service` FOREIGN KEY (`service_id`) REFERENCES `services` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `service_images`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `service_images` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `service_id` int(10) unsigned NOT NULL,
  `path` varchar(255) NOT NULL,
  `is_primary` tinyint(1) NOT NULL DEFAULT 0,
  `sort_order` smallint(5) unsigned NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_service_images_service` (`service_id`),
  CONSTRAINT `fk_service_images_service` FOREIGN KEY (`service_id`) REFERENCES `services` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `services`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `services` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `uuid` char(36) NOT NULL,
  `slug` varchar(220) NOT NULL,
  `user_id` int(10) unsigned NOT NULL,
  `agent_id` int(10) unsigned DEFAULT NULL,
  `category_id` int(10) unsigned DEFAULT NULL,
  `business_name` varchar(150) NOT NULL,
  `years_experience` tinyint(3) unsigned DEFAULT NULL,
  `contact_phone` varchar(15) DEFAULT NULL,
  `contact_email` varchar(150) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `district_id` int(10) unsigned DEFAULT NULL,
  `city_id` int(10) unsigned DEFAULT NULL,
  `area_id` int(10) unsigned DEFAULT NULL,
  `address` varchar(255) DEFAULT NULL,
  `status` enum('draft','pending','active','rejected','expired') NOT NULL DEFAULT 'pending',
  `rejection_reason` varchar(255) DEFAULT NULL,
  `featured` tinyint(1) NOT NULL DEFAULT 0,
  `views_count` int(10) unsigned NOT NULL DEFAULT 0,
  `created_by` int(10) unsigned DEFAULT NULL,
  `updated_by` int(10) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` datetime DEFAULT NULL,
  `moderated_by` int(10) unsigned DEFAULT NULL,
  `moderated_at` datetime DEFAULT NULL,
  `expires_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_services_uuid` (`uuid`),
  UNIQUE KEY `uq_services_slug` (`slug`),
  KEY `idx_services_category` (`category_id`),
  KEY `idx_services_status` (`status`),
  KEY `idx_services_user` (`user_id`),
  KEY `fk_services_agent` (`agent_id`),
  KEY `fk_services_district` (`district_id`),
  KEY `fk_services_city` (`city_id`),
  KEY `fk_services_area` (`area_id`),
  FULLTEXT KEY `ft_services_search` (`business_name`,`description`),
  CONSTRAINT `fk_services_agent` FOREIGN KEY (`agent_id`) REFERENCES `agents` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_services_area` FOREIGN KEY (`area_id`) REFERENCES `areas` (`id`),
  CONSTRAINT `fk_services_category` FOREIGN KEY (`category_id`) REFERENCES `service_categories` (`id`),
  CONSTRAINT `fk_services_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`),
  CONSTRAINT `fk_services_district` FOREIGN KEY (`district_id`) REFERENCES `districts` (`id`),
  CONSTRAINT `fk_services_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `settings` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `key` varchar(100) NOT NULL,
  `value` text DEFAULT NULL,
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_settings_key` (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `sms_gateway_config`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `sms_gateway_config` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `provider` varchar(40) NOT NULL DEFAULT 'ping4sms',
  `api_key` varchar(255) NOT NULL,
  `sender_id` varchar(20) NOT NULL,
  `route` varchar(10) NOT NULL DEFAULT '4',
  `template_id` varchar(40) NOT NULL,
  `base_url` varchar(255) NOT NULL DEFAULT 'https://site.ping4sms.com/api/smsapi',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sms_provider_active` (`provider`,`is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `states`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `states` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `slug` varchar(120) NOT NULL,
  `country` varchar(80) NOT NULL DEFAULT 'India',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_states_slug` (`slug`),
  KEY `idx_states_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `users` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `uuid` char(36) NOT NULL,
  `role_id` int(10) unsigned NOT NULL DEFAULT 3,
  `name` varchar(120) NOT NULL,
  `email` varchar(150) DEFAULT NULL,
  `phone` varchar(15) DEFAULT NULL,
  `password_hash` varchar(255) NOT NULL,
  `avatar` varchar(255) DEFAULT NULL,
  `status` enum('active','suspended','pending') NOT NULL DEFAULT 'active',
  `email_verified_at` datetime DEFAULT NULL,
  `phone_verified_at` datetime DEFAULT NULL,
  `created_by` int(10) unsigned DEFAULT NULL,
  `updated_by` int(10) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_uuid` (`uuid`),
  UNIQUE KEY `uq_users_email` (`email`),
  UNIQUE KEY `uq_users_phone` (`phone`),
  KEY `idx_users_role` (`role_id`),
  KEY `idx_users_deleted` (`deleted_at`),
  CONSTRAINT `fk_users_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `whatsapp_api_config`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `whatsapp_api_config` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `provider` varchar(60) NOT NULL DEFAULT 'bulky_watzup',
  `base_url` varchar(255) NOT NULL DEFAULT 'https://bulky.watzup.in/api/send/whatsapp',
  `api_secret` varchar(255) NOT NULL,
  `account_id` varchar(120) NOT NULL,
  `priority` tinyint(3) unsigned NOT NULL DEFAULT 2,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `notes` varchar(255) DEFAULT NULL,
  `created_by` int(10) unsigned DEFAULT NULL,
  `updated_by` int(10) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_whatsapp_cfg_active` (`is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `whatsapp_messages`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `whatsapp_messages` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `recipient` varchar(20) NOT NULL,
  `message` text NOT NULL,
  `purpose` varchar(40) NOT NULL DEFAULT 'general',
  `listing_kind` varchar(20) DEFAULT NULL,
  `listing_id` int(10) unsigned DEFAULT NULL,
  `status` enum('sent','failed') NOT NULL DEFAULT 'sent',
  `http_code` smallint(5) unsigned DEFAULT NULL,
  `response` text DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_wa_msg_listing` (`listing_kind`,`listing_id`),
  KEY `idx_wa_msg_purpose` (`purpose`),
  KEY `idx_wa_msg_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `wishlist`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `wishlist` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned NOT NULL,
  `listing_type` enum('property','project') NOT NULL,
  `listing_id` int(10) unsigned NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_wishlist` (`user_id`,`listing_type`,`listing_id`),
  CONSTRAINT `fk_wishlist_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Reference / lookup data
-- ----------------------------------------------------------------------------
/*!40000 ALTER TABLE `states` DISABLE KEYS */;
INSERT INTO `states` VALUES (1,'Tamil Nadu','tamil-nadu','India','2026-08-01 11:59:57','2026-08-01 11:59:57');
/*!40000 ALTER TABLE `states` ENABLE KEYS */;
/*!40000 ALTER TABLE `districts` DISABLE KEYS */;
INSERT INTO `districts` VALUES (1,1,'Ariyalur','ariyalur','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (2,1,'Chengalpattu','chengalpattu','2026-07-20 15:30:06','2026-08-01 23:00:51',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (3,1,'Chennai','chennai','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (4,1,'Coimbatore','coimbatore','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (5,1,'Cuddalore','cuddalore','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (6,1,'Dharmapuri','dharmapuri','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (7,1,'Dindigul','dindigul','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (8,1,'Erode','erode','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (9,1,'Kallakurichi','kallakurichi','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (10,1,'Kanchipuram','kanchipuram','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (11,1,'Kanyakumari','kanyakumari','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (12,1,'Karur','karur','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (13,1,'Krishnagiri','krishnagiri','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (14,1,'Madurai','madurai','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (15,1,'Mayiladuthurai','mayiladuthurai','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (16,1,'Nagapattinam','nagapattinam','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (17,1,'Namakkal','namakkal','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (18,1,'Nilgiris','nilgiris','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (19,1,'Perambalur','perambalur','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (20,1,'Pudukkottai','pudukkottai','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (21,1,'Ramanathapuram','ramanathapuram','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (22,1,'Ranipet','ranipet','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (23,1,'Salem','salem','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (24,1,'Sivaganga','sivaganga','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (25,1,'Tenkasi','tenkasi','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (26,1,'Thanjavur','thanjavur','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (27,1,'Theni','theni','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (28,1,'Thoothukudi','thoothukudi','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (29,1,'Tiruchirappalli','tiruchirappalli','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (30,1,'Tirunelveli','tirunelveli','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (31,1,'Tirupattur','tirupattur','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (32,1,'Tiruppur','tiruppur','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (33,1,'Tiruvallur','tiruvallur','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (34,1,'Tiruvannamalai','tiruvannamalai','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (35,1,'Tiruvarur','tiruvarur','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (36,1,'Vellore','vellore','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (37,1,'Viluppuram','viluppuram','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
INSERT INTO `districts` VALUES (38,1,'Virudhunagar','virudhunagar','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,1);
/*!40000 ALTER TABLE `districts` ENABLE KEYS */;
/*!40000 ALTER TABLE `cities` DISABLE KEYS */;
INSERT INTO `cities` VALUES (1,1,'Ariyalur','ariyalur-1','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (2,2,'Chengalpattu','chengalpattu-2','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (3,3,'Chennai','chennai-3','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (4,4,'Coimbatore','coimbatore-4','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (5,5,'Cuddalore','cuddalore-5','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (6,6,'Dharmapuri','dharmapuri-6','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (7,7,'Dindigul','dindigul-7','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (8,8,'Erode','erode-8','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (9,9,'Kallakurichi','kallakurichi-9','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (10,10,'Kanchipuram','kanchipuram-10','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (11,11,'Kanyakumari','kanyakumari-11','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (12,12,'Karur','karur-12','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (13,13,'Krishnagiri','krishnagiri-13','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (14,14,'Madurai','madurai-14','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (15,15,'Mayiladuthurai','mayiladuthurai-15','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (16,16,'Nagapattinam','nagapattinam-16','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (17,17,'Namakkal','namakkal-17','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (18,18,'Nilgiris','nilgiris-18','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (19,19,'Perambalur','perambalur-19','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (20,20,'Pudukkottai','pudukkottai-20','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (21,21,'Ramanathapuram','ramanathapuram-21','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (22,22,'Ranipet','ranipet-22','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (23,23,'Salem','salem-23','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (24,24,'Sivaganga','sivaganga-24','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (25,25,'Tenkasi','tenkasi-25','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (26,26,'Thanjavur','thanjavur-26','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (27,27,'Theni','theni-27','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (28,28,'Thoothukudi','thoothukudi-28','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (29,29,'Tiruchirappalli','tiruchirappalli-29','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (30,30,'Tirunelveli','tirunelveli-30','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (31,31,'Tirupattur','tirupattur-31','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (32,32,'Tiruppur','tiruppur-32','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (33,33,'Tiruvallur','tiruvallur-33','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (34,34,'Tiruvannamalai','tiruvannamalai-34','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (35,35,'Tiruvarur','tiruvarur-35','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (36,36,'Vellore','vellore-36','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (37,37,'Viluppuram','viluppuram-37','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
INSERT INTO `cities` VALUES (38,38,'Virudhunagar','virudhunagar-38','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed');
/*!40000 ALTER TABLE `cities` ENABLE KEYS */;
/*!40000 ALTER TABLE `areas` DISABLE KEYS */;
INSERT INTO `areas` VALUES (1,3,'Adyar','adyar-3','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (2,3,'Anna Nagar','anna-nagar-3','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (3,3,'Velachery','velachery-3','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (4,3,'T Nagar','t-nagar-3','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (5,3,'Nungambakkam','nungambakkam-3','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (6,3,'OMR','omr-3','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (7,3,'ECR','ecr-3','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (8,3,'Porur','porur-3','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (9,3,'Tambaram','tambaram-3','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (10,3,'Perungudi','perungudi-3','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (11,3,'Mylapore','mylapore-3','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (12,3,'Guindy','guindy-3','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (13,3,'Sholinganallur','sholinganallur-3','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (14,3,'Medavakkam','medavakkam-3','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (15,3,'Kilpauk','kilpauk-3','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (16,4,'RS Puram','rs-puram-4','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (17,4,'Saibaba Colony','saibaba-colony-4','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (18,4,'Peelamedu','peelamedu-4','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (19,4,'Race Course','race-course-4','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (20,4,'Vadavalli','vadavalli-4','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (21,4,'Singanallur','singanallur-4','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (22,4,'Ganapathy','ganapathy-4','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (23,4,'Sundarapuram','sundarapuram-4','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (24,4,'Kovaipudur','kovaipudur-4','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (25,4,'Thudiyalur','thudiyalur-4','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (26,14,'Anna Nagar','anna-nagar-14','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (27,14,'KK Nagar','kk-nagar-14','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (28,14,'Tallakulam','tallakulam-14','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (29,14,'Simmakkal','simmakkal-14','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (30,14,'Vilangudi','vilangudi-14','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (31,14,'Iyer Bungalow','iyer-bungalow-14','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (32,14,'Uthangudi','uthangudi-14','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (33,14,'Villapuram','villapuram-14','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (34,14,'Byepass Road','byepass-road-14','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (35,14,'Alagar Kovil Road','alagar-kovil-road-14','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (36,29,'Srirangam','srirangam-29','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (37,29,'Thiruvanaikoil','thiruvanaikoil-29','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (38,29,'Thillai Nagar','thillai-nagar-29','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (39,29,'Cantonment','cantonment-29','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (40,29,'KK Nagar','kk-nagar-29','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (41,29,'Woraiyur','woraiyur-29','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (42,29,'Puthur','puthur-29','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (43,29,'Karumandapam','karumandapam-29','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (44,29,'Ariyamangalam','ariyamangalam-29','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (45,29,'Crawford','crawford-29','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (46,23,'Fairlands','fairlands-23','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (47,23,'Suramangalam','suramangalam-23','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (48,23,'Hasthampatti','hasthampatti-23','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (49,23,'Alagapuram','alagapuram-23','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (50,23,'Ammapet','ammapet-23','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (51,23,'Kondalampatti','kondalampatti-23','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (52,23,'Yercaud Road','yercaud-road-23','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (53,23,'Shevapet','shevapet-23','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (54,30,'Palayamkottai','palayamkottai-30','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (55,30,'Vannarpettai','vannarpettai-30','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (56,30,'Melapalayam','melapalayam-30','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (57,30,'Perumalpuram','perumalpuram-30','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (58,30,'Reddiyarpatti','reddiyarpatti-30','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (59,30,'Maharaja Nagar','maharaja-nagar-30','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (60,8,'Perundurai Road','perundurai-road-8','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (61,8,'Nasiyanur','nasiyanur-8','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (62,8,'Thindal','thindal-8','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (63,8,'Surampatti','surampatti-8','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (64,8,'Karungalpalayam','karungalpalayam-8','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (65,8,'Bhavani','bhavani-8','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (66,36,'Katpadi','katpadi-36','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (67,36,'Sathuvachari','sathuvachari-36','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (68,36,'Bagayam','bagayam-36','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (69,36,'Gandhi Nagar','gandhi-nagar-36','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (70,36,'Thorapadi','thorapadi-36','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (71,26,'Medical College Road','medical-college-road-26','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (72,26,'Vallam','vallam-26','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (73,26,'Nanjikkottai','nanjikkottai-26','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (74,26,'Ramanathapuram','ramanathapuram-26','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (75,26,'Karanthai','karanthai-26','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (76,32,'Avinashi Road','avinashi-road-32','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (77,32,'Kumaran Nagar','kumaran-nagar-32','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (78,32,'Mangalam','mangalam-32','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (79,32,'Perumanallur','perumanallur-32','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (80,32,'Kongu Nagar','kongu-nagar-32','2026-07-20 15:30:06','2026-07-20 15:30:06',NULL,NULL,NULL,'seed',NULL,NULL);
INSERT INTO `areas` VALUES (81,1,'Kuringipadi','kuringipadi','2026-08-01 22:39:03','2026-08-01 22:39:03',NULL,NULL,NULL,'user',NULL,NULL);
/*!40000 ALTER TABLE `areas` ENABLE KEYS */;
/*!40000 ALTER TABLE `amenities` DISABLE KEYS */;
INSERT INTO `amenities` VALUES (1,'lift','Lift','ArrowUpDown','general','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `amenities` VALUES (2,'power_backup','Power Backup','BatteryCharging','general','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `amenities` VALUES (3,'parking','Parking','Car','general','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `amenities` VALUES (4,'gym','Gym','Dumbbell','general','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `amenities` VALUES (5,'pool','Swimming Pool','Waves','general','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `amenities` VALUES (6,'clubhouse','Clubhouse','Landmark','general','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `amenities` VALUES (7,'garden','Garden','Trees','general','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `amenities` VALUES (8,'kids_play','Kids Play Area','Baby','general','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `amenities` VALUES (9,'cctv','CCTV','Camera','general','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `amenities` VALUES (10,'security','24x7 Security','ShieldCheck','general','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `amenities` VALUES (11,'rainwater','Rainwater Harvesting','CloudRain','general','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `amenities` VALUES (12,'vaastu','Vaastu Compliant','Compass','general','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `amenities` VALUES (13,'wifi','Wi-Fi','Wifi','general','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `amenities` VALUES (14,'servant','Servant Quarter','UserRound','general','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `amenities` VALUES (15,'solar','Solar','Sun','general','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `amenities` VALUES (16,'gas','Piped Gas','Flame','general','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `amenities` VALUES (17,'temple','Temple Nearby','Church','general','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `amenities` VALUES (18,'school','School Nearby','GraduationCap','general','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `amenities` VALUES (19,'hospital','Hospital Nearby','Cross','general','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `amenities` VALUES (20,'metro','Metro/Bus Access','TrainFront','general','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `amenities` VALUES (21,'society_swimming_pool','Swimming Pool','Waves','society','2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `amenities` VALUES (22,'society_gym','Gymnasium','Dumbbell','society','2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `amenities` VALUES (23,'society_clubhouse','Club House','Building','society','2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `amenities` VALUES (24,'society_park','Park / Garden','Trees','society','2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `amenities` VALUES (25,'society_security','24x7 Security','ShieldCheck','society','2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `amenities` VALUES (26,'society_lift','Lift','ArrowUp','society','2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `amenities` VALUES (27,'society_cctv','CCTV Surveillance','Cctv','society','2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `amenities` VALUES (28,'society_powerbackup','Power Backup','Zap','society','2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `amenities` VALUES (29,'furn_sofa','Sofa','Sofa','furniture','2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `amenities` VALUES (30,'furn_bed','Bed','Bed','furniture','2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `amenities` VALUES (31,'furn_wardrobe','Wardrobe','Package','furniture','2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `amenities` VALUES (32,'furn_ac','Air Conditioner','Wind','furniture','2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `amenities` VALUES (33,'furn_fridge','Refrigerator','Snowflake','furniture','2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `amenities` VALUES (34,'furn_washing_machine','Washing Machine','WashingMachine','furniture','2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `amenities` VALUES (35,'furn_tv','Television','Tv','furniture','2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `amenities` VALUES (36,'furn_geyser','Geyser','Flame','furniture','2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `amenities` VALUES (37,'furn_dining_table','Dining Table','Utensils','furniture','2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `amenities` VALUES (38,'furn_curtains','Curtains','Blinds','furniture','2026-08-01 12:00:00','2026-08-01 12:00:00');
/*!40000 ALTER TABLE `amenities` ENABLE KEYS */;
/*!40000 ALTER TABLE `area_units` DISABLE KEYS */;
INSERT INTO `area_units` VALUES (1,'sqft','Square Feet');
INSERT INTO `area_units` VALUES (2,'sqm','Square Meters');
INSERT INTO `area_units` VALUES (3,'cents','Cents');
INSERT INTO `area_units` VALUES (4,'acres','Acres');
INSERT INTO `area_units` VALUES (5,'ground','Ground');
/*!40000 ALTER TABLE `area_units` ENABLE KEYS */;
/*!40000 ALTER TABLE `price_units` DISABLE KEYS */;
INSERT INTO `price_units` VALUES (1,'total','Total (Lump sum)',1,'2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `price_units` VALUES (2,'per_sqft','Per Sq. Ft.',2,'2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `price_units` VALUES (3,'per_sqm','Per Sq. Meter',3,'2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `price_units` VALUES (4,'per_cent','Per Cent',4,'2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `price_units` VALUES (5,'per_acre','Per Acre',5,'2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `price_units` VALUES (6,'per_ground','Per Ground',6,'2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `price_units` VALUES (7,'lakh','Lakh',7,'2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `price_units` VALUES (8,'crore','Crore',8,'2026-08-01 12:00:00','2026-08-01 12:00:00');
INSERT INTO `price_units` VALUES (9,'per_month','Per Month',9,'2026-08-01 12:00:00','2026-08-01 12:00:00');
/*!40000 ALTER TABLE `price_units` ENABLE KEYS */;
/*!40000 ALTER TABLE `property_facing` DISABLE KEYS */;
INSERT INTO `property_facing` VALUES (3,'East');
INSERT INTO `property_facing` VALUES (1,'North');
INSERT INTO `property_facing` VALUES (5,'North-East');
INSERT INTO `property_facing` VALUES (6,'North-West');
INSERT INTO `property_facing` VALUES (2,'South');
INSERT INTO `property_facing` VALUES (7,'South-East');
INSERT INTO `property_facing` VALUES (8,'South-West');
INSERT INTO `property_facing` VALUES (4,'West');
/*!40000 ALTER TABLE `property_facing` ENABLE KEYS */;
/*!40000 ALTER TABLE `property_types` DISABLE KEYS */;
INSERT INTO `property_types` VALUES (1,NULL,'residential','Apartment',0,NULL);
INSERT INTO `property_types` VALUES (2,NULL,'residential','Independent House',1,NULL);
INSERT INTO `property_types` VALUES (3,NULL,'residential','Villa',2,NULL);
INSERT INTO `property_types` VALUES (4,NULL,'residential','Builder Floor',3,NULL);
INSERT INTO `property_types` VALUES (5,NULL,'residential','Studio',4,NULL);
INSERT INTO `property_types` VALUES (6,NULL,'residential','Farmhouse',5,NULL);
INSERT INTO `property_types` VALUES (7,NULL,'residential','PG',6,NULL);
INSERT INTO `property_types` VALUES (8,NULL,'commercial','Office',0,NULL);
INSERT INTO `property_types` VALUES (9,NULL,'commercial','Retail Shop',1,NULL);
INSERT INTO `property_types` VALUES (10,NULL,'commercial','Warehouse',2,NULL);
INSERT INTO `property_types` VALUES (11,NULL,'commercial','Showroom',3,NULL);
INSERT INTO `property_types` VALUES (12,NULL,'commercial','Co-working',4,NULL);
INSERT INTO `property_types` VALUES (13,NULL,'commercial','Industrial',5,NULL);
INSERT INTO `property_types` VALUES (14,NULL,'plot','Residential Plot',0,NULL);
INSERT INTO `property_types` VALUES (15,NULL,'plot','Commercial Plot',1,NULL);
INSERT INTO `property_types` VALUES (16,NULL,'plot','Agricultural Land',2,NULL);
INSERT INTO `property_types` VALUES (17,NULL,'plot','Industrial Plot',3,NULL);
/*!40000 ALTER TABLE `property_types` ENABLE KEYS */;
/*!40000 ALTER TABLE `project_types` DISABLE KEYS */;
INSERT INTO `project_types` VALUES (1,'Apartment');
INSERT INTO `project_types` VALUES (2,'Layout');
/*!40000 ALTER TABLE `project_types` ENABLE KEYS */;
/*!40000 ALTER TABLE `project_categories` DISABLE KEYS */;
/*!40000 ALTER TABLE `project_categories` ENABLE KEYS */;
/*!40000 ALTER TABLE `product_categories` DISABLE KEYS */;
INSERT INTO `product_categories` VALUES (1,NULL,'Furniture','furniture',0,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `product_categories` VALUES (2,1,'Sofa','sofa-1',0,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `product_categories` VALUES (3,1,'Bed','bed-1',1,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `product_categories` VALUES (4,1,'Dining Table','dining-table-1',2,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `product_categories` VALUES (5,1,'Wardrobe','wardrobe-1',3,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `product_categories` VALUES (6,NULL,'Home Appliances','home-appliances',1,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `product_categories` VALUES (7,6,'Refrigerator','refrigerator-6',0,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `product_categories` VALUES (8,6,'Washing Machine','washing-machine-6',1,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `product_categories` VALUES (9,6,'Air Conditioner','air-conditioner-6',2,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `product_categories` VALUES (10,6,'Television','television-6',3,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `product_categories` VALUES (11,NULL,'Building Materials','building-materials',2,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `product_categories` VALUES (12,11,'Cement','cement-11',0,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `product_categories` VALUES (13,11,'Bricks & Blocks','bricks-blocks-11',1,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `product_categories` VALUES (14,11,'Steel & TMT Bars','steel-tmt-bars-11',2,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `product_categories` VALUES (15,11,'Tiles & Sanitaryware','tiles-sanitaryware-11',3,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `product_categories` VALUES (16,NULL,'Home Decor','home-decor',3,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `product_categories` VALUES (17,16,'Curtains & Blinds','curtains-blinds-16',0,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `product_categories` VALUES (18,16,'Lighting','lighting-16',1,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `product_categories` VALUES (19,16,'Wall Art','wall-art-16',2,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
/*!40000 ALTER TABLE `product_categories` ENABLE KEYS */;
/*!40000 ALTER TABLE `service_categories` DISABLE KEYS */;
INSERT INTO `service_categories` VALUES (1,NULL,'Interior Design','interior-design',0,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `service_categories` VALUES (2,1,'Home Interiors','home-interiors-1',0,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `service_categories` VALUES (3,1,'Office Interiors','office-interiors-1',1,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `service_categories` VALUES (4,NULL,'Home Cleaning','home-cleaning',1,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `service_categories` VALUES (5,4,'Deep Cleaning','deep-cleaning-4',0,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `service_categories` VALUES (6,4,'Pest Control','pest-control-4',1,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `service_categories` VALUES (7,NULL,'Legal Services','legal-services',2,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `service_categories` VALUES (8,7,'Property Registration','property-registration-7',0,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `service_categories` VALUES (9,7,'Legal Documentation','legal-documentation-7',1,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `service_categories` VALUES (10,NULL,'Packers & Movers','packers-movers',3,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `service_categories` VALUES (11,10,'Local Shifting','local-shifting-10',0,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `service_categories` VALUES (12,10,'Office Relocation','office-relocation-10',1,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `service_categories` VALUES (13,NULL,'Home Renovation','home-renovation',4,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `service_categories` VALUES (14,13,'Painting','painting-13',0,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `service_categories` VALUES (15,13,'Plumbing','plumbing-13',1,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
INSERT INTO `service_categories` VALUES (16,13,'Electrical','electrical-13',2,'2026-07-20 18:55:56','2026-07-20 18:55:56',NULL);
/*!40000 ALTER TABLE `service_categories` ENABLE KEYS */;
/*!40000 ALTER TABLE `roles` DISABLE KEYS */;
INSERT INTO `roles` VALUES (1,'super_admin','Super Admin','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `roles` VALUES (2,'agent','Agent','2026-07-20 15:30:06','2026-07-20 15:30:06');
INSERT INTO `roles` VALUES (3,'user','Buyer / Tenant','2026-07-20 15:30:06','2026-07-20 15:30:06');
/*!40000 ALTER TABLE `roles` ENABLE KEYS */;
/*!40000 ALTER TABLE `permissions` DISABLE KEYS */;
INSERT INTO `permissions` VALUES (1,'listings.view','View all listings','Listings','2026-07-20 19:27:03','2026-07-20 19:27:03');
INSERT INTO `permissions` VALUES (2,'listings.approve','Approve / reject listings','Listings','2026-07-20 19:27:03','2026-07-20 19:27:03');
INSERT INTO `permissions` VALUES (3,'listings.delete','Delete any listing','Listings','2026-07-20 19:27:03','2026-07-20 19:27:03');
INSERT INTO `permissions` VALUES (4,'listings.feature','Feature / unfeature listings','Listings','2026-07-20 19:27:03','2026-07-20 19:27:03');
INSERT INTO `permissions` VALUES (5,'users.view','View users','Users','2026-07-20 19:27:03','2026-07-20 19:27:03');
INSERT INTO `permissions` VALUES (6,'users.manage','Create / update / suspend users','Users','2026-07-20 19:27:03','2026-07-20 19:27:03');
INSERT INTO `permissions` VALUES (7,'agents.view','View agents','Agents','2026-07-20 19:27:03','2026-07-20 19:27:03');
INSERT INTO `permissions` VALUES (8,'agents.manage','Verify / suspend agents','Agents','2026-07-20 19:27:03','2026-07-20 19:27:03');
INSERT INTO `permissions` VALUES (9,'master.view','View master data','Master Data','2026-07-20 19:27:03','2026-07-20 19:27:03');
INSERT INTO `permissions` VALUES (10,'master.manage','Manage master data (locations, categories, amenities…)','Master Data','2026-07-20 19:27:03','2026-07-20 19:27:03');
INSERT INTO `permissions` VALUES (11,'roles.manage','Manage roles and permissions','Roles','2026-07-20 19:27:03','2026-07-20 19:27:03');
INSERT INTO `permissions` VALUES (12,'analytics.view','View analytics dashboard','Analytics','2026-07-20 19:27:03','2026-07-20 19:27:03');
INSERT INTO `permissions` VALUES (13,'settings.manage','Manage platform settings','Settings','2026-07-20 19:27:03','2026-07-20 19:27:03');
INSERT INTO `permissions` VALUES (14,'audit.view','View audit logs','Audit','2026-07-20 19:27:03','2026-07-20 19:27:03');
INSERT INTO `permissions` VALUES (15,'own.listings.manage','Manage own listings','Agent','2026-07-20 19:27:03','2026-07-20 19:27:03');
INSERT INTO `permissions` VALUES (16,'own.leads.view','View own leads / enquiries','Agent','2026-07-20 19:27:03','2026-07-20 19:27:03');
/*!40000 ALTER TABLE `permissions` ENABLE KEYS */;
/*!40000 ALTER TABLE `role_permissions` DISABLE KEYS */;
INSERT INTO `role_permissions` VALUES (1,1,'2026-07-20 19:27:03');
INSERT INTO `role_permissions` VALUES (1,2,'2026-07-20 19:27:03');
INSERT INTO `role_permissions` VALUES (1,3,'2026-07-20 19:27:03');
INSERT INTO `role_permissions` VALUES (1,4,'2026-07-20 19:27:03');
INSERT INTO `role_permissions` VALUES (1,5,'2026-07-20 19:27:03');
INSERT INTO `role_permissions` VALUES (1,6,'2026-07-20 19:27:03');
INSERT INTO `role_permissions` VALUES (1,7,'2026-07-20 19:27:03');
INSERT INTO `role_permissions` VALUES (1,8,'2026-07-20 19:27:03');
INSERT INTO `role_permissions` VALUES (1,9,'2026-07-20 19:27:03');
INSERT INTO `role_permissions` VALUES (1,10,'2026-07-20 19:27:03');
INSERT INTO `role_permissions` VALUES (1,11,'2026-07-20 19:27:03');
INSERT INTO `role_permissions` VALUES (1,12,'2026-07-20 19:27:03');
INSERT INTO `role_permissions` VALUES (1,13,'2026-07-20 19:27:03');
INSERT INTO `role_permissions` VALUES (1,14,'2026-07-20 19:27:03');
INSERT INTO `role_permissions` VALUES (1,15,'2026-07-20 19:27:03');
INSERT INTO `role_permissions` VALUES (1,16,'2026-07-20 19:27:03');
INSERT INTO `role_permissions` VALUES (2,15,'2026-07-20 19:27:03');
INSERT INTO `role_permissions` VALUES (2,16,'2026-07-20 19:27:03');
/*!40000 ALTER TABLE `role_permissions` ENABLE KEYS */;

SET FOREIGN_KEY_CHECKS = 1;
