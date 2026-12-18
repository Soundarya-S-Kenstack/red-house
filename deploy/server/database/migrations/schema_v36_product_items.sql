-- ============================================================================
-- Cholan Properties — Schema v36
--   product_items: one product listing can hold several items, each with a
--   name and a price (the product equivalent of a service's pricing_plans).
-- ============================================================================
-- Safe to re-run. Until it runs, products still list, show and post normally:
-- ProductRepository checks for this table and skips items when it is missing,
-- so items typed on the form are simply not saved yet.
-- ============================================================================

CREATE TABLE IF NOT EXISTS `product_items` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `product_id` int(10) unsigned NOT NULL,
  `name` varchar(150) NOT NULL,
  `price` int(10) unsigned NOT NULL DEFAULT 0,
  `sort_order` smallint(5) unsigned NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_product_items_product` (`product_id`),
  CONSTRAINT `fk_product_items_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
