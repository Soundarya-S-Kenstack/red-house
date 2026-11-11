-- v21: Product units become bilingual master data.
--
-- IMPORT WITH:  mysql --default-character-set=utf8mb4 <db> < this_file.sql
-- Without that flag the client re-encodes the Tamil below as latin1 and the
-- name_ta values land double-encoded (verify with
-- `SELECT CHAR_LENGTH(name_ta) FROM product_units` -- 14, not 40).
--
-- `products.unit` used to be a free-text column fed by a hardcoded English
-- list in the product form ("per piece", "per box", ...), so Tamil users saw
-- English units and an admin could not add a new one without a code change.
-- This mirrors the existing `price_units` lookup exactly: same column shape,
-- same generic admin CRUD, same `code`-as-stored-value contract.
--
-- Note `products.unit` keeps storing the English `name`, not the `code` — the
-- existing rows already hold values like "per piece" and the public product
-- pages read the column directly. Seed codes are therefore slugs of the
-- current values so old and new rows stay comparable.

CREATE TABLE IF NOT EXISTS `product_units` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(30) NOT NULL,
  `name` varchar(60) NOT NULL,
  `name_ta` varchar(150) DEFAULT NULL,
  `sort_order` smallint(5) unsigned NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_product_units_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The five units the old hardcoded <Select> offered, in the same order, so
-- nothing a poster could previously choose disappears.
INSERT INTO `product_units` (`code`, `name`, `name_ta`, `sort_order`) VALUES
  ('per_piece', 'per piece', 'ஒரு துண்டுக்கு',   1),
  ('per_box',   'per box',   'ஒரு பெட்டிக்கு',   2),
  ('per_sqft',  'per sqft',  'ஒரு சதுர அடிக்கு', 3),
  ('per_bag',   'per bag',   'ஒரு மூட்டைக்கு',   4),
  ('per_set',   'per set',   'ஒரு தொகுப்புக்கு', 5)
ON DUPLICATE KEY UPDATE
  `name` = VALUES(`name`),
  `name_ta` = VALUES(`name_ta`),
  `sort_order` = VALUES(`sort_order`);
