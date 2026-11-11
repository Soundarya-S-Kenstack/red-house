-- ============================================================================
-- Cholan Properties — Schema v3: RBAC + Admin operations support
-- ============================================================================
-- Adds the Roles & Permissions module (permissions, role_permissions),
-- an audit_logs table for tracking admin actions on records, and a
-- moderated_at/moderated_by audit trail on the listing tables so the Super
-- Admin's Approve/Reject workflow is fully recorded.
--
-- Run after schema.sql and schema_v2.sql. Safe to re-run
-- (CREATE TABLE IF NOT EXISTS + guarded ALTERs).
-- ============================================================================

USE cholan_properties;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ----------------------------------------------------------------------------
-- Permissions + role_permissions (many-to-many) — the RBAC backbone.
-- A permission is a fine-grained capability slug (e.g. 'listings.approve');
-- roles are granted a set of them. The JWT carries the role slug and the
-- AuthMiddleware resolves the role's permissions on demand (cached per
-- request), so PermissionMiddleware::can('listings.approve') can gate a route.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS permissions (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug        VARCHAR(80)  NOT NULL,
  name        VARCHAR(120) NOT NULL,
  `group`     VARCHAR(60)  NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_permissions_slug (slug)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id       INT UNSIGNED NOT NULL,
  permission_id INT UNSIGNED NOT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (role_id, permission_id),
  KEY idx_role_permissions_permission (permission_id),
  CONSTRAINT fk_role_permissions_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  CONSTRAINT fk_role_permissions_permission FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- Audit logs — records who changed what, before/after. Distinct from
-- activity_logs (user-facing actions) in that this is the immutable trail the
-- Super Admin panel reads for moderation history and compliance.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actor_id     INT UNSIGNED NULL,
  action       VARCHAR(80)  NOT NULL,
  entity_type  VARCHAR(60)  NOT NULL,
  entity_id    INT UNSIGNED NULL,
  old_values   JSON NULL,
  new_values   JSON NULL,
  ip_address   VARCHAR(45) NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_audit_actor (actor_id),
  KEY idx_audit_entity (entity_type, entity_id),
  KEY idx_audit_created (created_at)
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;

-- ----------------------------------------------------------------------------
-- Moderation audit trail on the listing tables. Wrapped in a stored procedure
-- so re-running is safe on MySQL/MariaDB versions without
-- "ADD COLUMN IF NOT EXISTS".
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS cholan_v3_add_column;
DELIMITER //
CREATE PROCEDURE cholan_v3_add_column(
  IN tbl VARCHAR(64), IN col VARCHAR(64), IN def TEXT
)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl AND COLUMN_NAME = col
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE `', tbl, '` ADD COLUMN `', col, '` ', def);
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END //
DELIMITER ;

CALL cholan_v3_add_column('properties', 'moderated_by', 'INT UNSIGNED NULL');
CALL cholan_v3_add_column('properties', 'moderated_at', 'DATETIME NULL');
CALL cholan_v3_add_column('projects',   'moderated_by', 'INT UNSIGNED NULL');
CALL cholan_v3_add_column('projects',   'moderated_at', 'DATETIME NULL');
CALL cholan_v3_add_column('products',   'moderated_by', 'INT UNSIGNED NULL');
CALL cholan_v3_add_column('products',   'moderated_at', 'DATETIME NULL');
CALL cholan_v3_add_column('services',   'moderated_by', 'INT UNSIGNED NULL');
CALL cholan_v3_add_column('services',   'moderated_at', 'DATETIME NULL');

DROP PROCEDURE IF EXISTS cholan_v3_add_column;
