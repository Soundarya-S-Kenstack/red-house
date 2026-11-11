-- ============================================================================
-- Cholan Properties — Schema v2: Products, Services, and auth extensions
-- ============================================================================
-- Adds the Product and Service domains (Product Posting Flow / Service
-- Posting Flow from the requirements doc), plus password-reset support.
-- Run after schema.sql. Safe to re-run (CREATE TABLE IF NOT EXISTS).
-- ============================================================================

USE cholan_properties;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ----------------------------------------------------------------------------
-- Products
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS product_categories (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  parent_id  INT UNSIGNED NULL,
  name       VARCHAR(100) NOT NULL,
  slug       VARCHAR(120) NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  UNIQUE KEY uq_product_categories_slug (slug),
  KEY idx_product_categories_parent (parent_id),
  CONSTRAINT fk_product_categories_parent FOREIGN KEY (parent_id) REFERENCES product_categories(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS products (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  uuid           CHAR(36) NOT NULL,
  slug           VARCHAR(220) NOT NULL,
  user_id        INT UNSIGNED NOT NULL,
  agent_id       INT UNSIGNED NULL,
  category_id    INT UNSIGNED NULL,
  title          VARCHAR(200) NOT NULL,
  brand          VARCHAR(100) NULL,
  description    TEXT NULL,
  condition_type ENUM('New','Used') NOT NULL DEFAULT 'New',
  price          BIGINT UNSIGNED NULL,
  discount_price BIGINT UNSIGNED NULL,
  unit           VARCHAR(40) NULL DEFAULT 'per piece',
  district_id    INT UNSIGNED NULL,
  city_id        INT UNSIGNED NULL,
  area_id        INT UNSIGNED NULL,
  status         ENUM('draft','pending','active','rejected','expired','sold') NOT NULL DEFAULT 'pending',
  rejection_reason VARCHAR(255) NULL,
  featured       TINYINT(1) NOT NULL DEFAULT 0,
  views_count    INT UNSIGNED NOT NULL DEFAULT 0,
  created_by     INT UNSIGNED NULL,
  updated_by     INT UNSIGNED NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at     DATETIME NULL,
  UNIQUE KEY uq_products_uuid (uuid),
  UNIQUE KEY uq_products_slug (slug),
  KEY idx_products_category (category_id),
  KEY idx_products_status (status),
  KEY idx_products_user (user_id),
  FULLTEXT KEY ft_products_search (title, description, brand),
  CONSTRAINT fk_products_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_products_agent FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE SET NULL,
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES product_categories(id),
  CONSTRAINT fk_products_district FOREIGN KEY (district_id) REFERENCES districts(id),
  CONSTRAINT fk_products_city FOREIGN KEY (city_id) REFERENCES cities(id),
  CONSTRAINT fk_products_area FOREIGN KEY (area_id) REFERENCES areas(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS product_images (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id INT UNSIGNED NOT NULL,
  path       VARCHAR(255) NOT NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_product_images_product (product_id),
  CONSTRAINT fk_product_images_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS product_features (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id INT UNSIGNED NOT NULL,
  `key`      VARCHAR(100) NOT NULL,
  `value`    VARCHAR(255) NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  KEY idx_product_features_product (product_id),
  CONSTRAINT fk_product_features_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- Services
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS service_categories (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  parent_id  INT UNSIGNED NULL,
  name       VARCHAR(100) NOT NULL,
  slug       VARCHAR(120) NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  UNIQUE KEY uq_service_categories_slug (slug),
  KEY idx_service_categories_parent (parent_id),
  CONSTRAINT fk_service_categories_parent FOREIGN KEY (parent_id) REFERENCES service_categories(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS services (
  id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  uuid              CHAR(36) NOT NULL,
  slug              VARCHAR(220) NOT NULL,
  user_id           INT UNSIGNED NOT NULL,
  agent_id          INT UNSIGNED NULL,
  category_id       INT UNSIGNED NULL,
  business_name     VARCHAR(150) NOT NULL,
  years_experience  TINYINT UNSIGNED NULL,
  contact_phone     VARCHAR(15) NULL,
  contact_email     VARCHAR(150) NULL,
  description       TEXT NULL,
  district_id       INT UNSIGNED NULL,
  city_id           INT UNSIGNED NULL,
  area_id           INT UNSIGNED NULL,
  address           VARCHAR(255) NULL,
  status            ENUM('draft','pending','active','rejected','expired') NOT NULL DEFAULT 'pending',
  rejection_reason  VARCHAR(255) NULL,
  featured          TINYINT(1) NOT NULL DEFAULT 0,
  views_count       INT UNSIGNED NOT NULL DEFAULT 0,
  created_by        INT UNSIGNED NULL,
  updated_by        INT UNSIGNED NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at        DATETIME NULL,
  UNIQUE KEY uq_services_uuid (uuid),
  UNIQUE KEY uq_services_slug (slug),
  KEY idx_services_category (category_id),
  KEY idx_services_status (status),
  KEY idx_services_user (user_id),
  FULLTEXT KEY ft_services_search (business_name, description),
  CONSTRAINT fk_services_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_services_agent FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE SET NULL,
  CONSTRAINT fk_services_category FOREIGN KEY (category_id) REFERENCES service_categories(id),
  CONSTRAINT fk_services_district FOREIGN KEY (district_id) REFERENCES districts(id),
  CONSTRAINT fk_services_city FOREIGN KEY (city_id) REFERENCES cities(id),
  CONSTRAINT fk_services_area FOREIGN KEY (area_id) REFERENCES areas(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS service_images (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  service_id INT UNSIGNED NOT NULL,
  path       VARCHAR(255) NOT NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_service_images_service (service_id),
  CONSTRAINT fk_service_images_service FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS service_features (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  service_id INT UNSIGNED NOT NULL,
  `key`      VARCHAR(100) NOT NULL,
  `value`    VARCHAR(255) NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  KEY idx_service_features_service (service_id),
  CONSTRAINT fk_service_features_service FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS pricing_plans (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  service_id  INT UNSIGNED NOT NULL,
  name        VARCHAR(100) NOT NULL,
  price       INT UNSIGNED NOT NULL DEFAULT 0,
  validity_days INT UNSIGNED NULL,
  inclusions  TEXT NULL,
  sort_order  SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_pricing_plans_service (service_id),
  CONSTRAINT fk_pricing_plans_service FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- Auth extensions: password reset (email-link based), agent applications
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS password_resets (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at    DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_password_resets_hash (token_hash),
  KEY idx_password_resets_user (user_id),
  CONSTRAINT fk_password_resets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;
