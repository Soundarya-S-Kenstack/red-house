<?php

namespace App\Repositories;

use PDO;

class ProductRepository extends BaseRepository
{
    protected string $table = 'products';
    protected bool $softDeletes = true;

    public function search(array $filters, int $page = 1, int $limit = 500): array
    {
        $where = ['p.deleted_at IS NULL'];
        $params = [];

        if (!empty($filters['userId'])) {
            $where[] = 'p.user_id = :ownerUserId';
            $params['ownerUserId'] = (int) $filters['userId'];
        } else {
            $where[] = "p.status = 'active'";
            $where[] = '(p.expires_at IS NULL OR p.expires_at > NOW())';
        }

        if (!empty($filters['q'])) {
            $where[] = '(p.title LIKE :q1 OR p.description LIKE :q2 OR p.brand LIKE :q3)';
            // Native prepares (ATTR_EMULATE_PREPARES=false) reject a named
            // placeholder used more than once — every keyword search 500'd.
            $params['q1'] = $params['q2'] = $params['q3'] = '%' . $filters['q'] . '%';
        }
        if (!empty($filters['categoryId'])) {
            $where[] = '(p.category_id = :catId OR p.category_id IN (SELECT id FROM product_categories WHERE parent_id = :catId2))';
            $params['catId'] = (int) $filters['categoryId'];
            $params['catId2'] = (int) $filters['categoryId'];
        }
        if (!empty($filters['condition'])) {
            $where[] = 'p.condition_type = :condition';
            $params['condition'] = $filters['condition'];
        }
        if (isset($filters['minPrice']) && $filters['minPrice'] !== null && $filters['minPrice'] !== '') {
            $where[] = 'COALESCE(p.discount_price, p.price) >= :minPrice';
            $params['minPrice'] = (float) $filters['minPrice'];
        }
        if (isset($filters['maxPrice']) && $filters['maxPrice'] !== null && $filters['maxPrice'] !== '') {
            $where[] = 'COALESCE(p.discount_price, p.price) <= :maxPrice';
            $params['maxPrice'] = (float) $filters['maxPrice'];
        }

        $orderBy = match ($filters['sort'] ?? 'relevance') {
            'priceAsc' => 'p.price ASC',
            'priceDesc' => 'p.price DESC',
            'newest' => 'p.created_at DESC',
            default => 'p.featured DESC, p.created_at DESC',
        };

        $limit = max(1, min(500, $limit));
        $offset = max(0, ($page - 1) * $limit);

        $sql = 'SELECT p.*, c.name AS category_name, pc.name AS parent_category_name,
                       c.name_ta AS category_name_ta, pc.name_ta AS parent_category_name_ta,
                       d.name AS district_name, d.name_ta AS district_name_ta,
                       ci.name AS city_name, ci.name_ta AS city_name_ta,
                       a.name AS area_name, a.name_ta AS area_name_ta,
                       u.name_ta AS unit_name_ta
                FROM products p
                LEFT JOIN product_categories c ON c.id = p.category_id
                LEFT JOIN product_categories pc ON pc.id = c.parent_id
                LEFT JOIN districts d ON d.id = p.district_id
                LEFT JOIN cities ci ON ci.id = p.city_id
                LEFT JOIN areas a ON a.id = p.area_id
                LEFT JOIN product_units u ON u.name = p.unit
                WHERE ' . implode(' AND ', $where) . '
                ORDER BY ' . $orderBy . '
                LIMIT :limit OFFSET :offset';

        $stmt = $this->db()->prepare($sql);
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue('limit', $limit, PDO::PARAM_INT);
        $stmt->bindValue('offset', $offset, PDO::PARAM_INT);
        $stmt->execute();
        $rows = $stmt->fetchAll();

        if (!$rows) {
            return [];
        }

        $ids = array_column($rows, 'id');
        $images = $this->imagesFor($ids);
        $features = $this->featuresFor($ids);
        $items = $this->itemsFor($ids);
        foreach ($rows as &$row) {
            $row['_images'] = $images[$row['id']] ?? [];
            $row['_features'] = $features[$row['id']] ?? [];
            $row['_items'] = $items[$row['id']] ?? [];
        }

        return $rows;
    }

    public function findBySlugWithRelations(string $slug): ?array
    {
        $stmt = $this->db()->prepare(
            'SELECT p.*, c.name AS category_name, pc.name AS parent_category_name,
                    c.name_ta AS category_name_ta, pc.name_ta AS parent_category_name_ta,
                    d.name AS district_name, d.name_ta AS district_name_ta,
                    ci.name AS city_name, ci.name_ta AS city_name_ta,
                    a.name AS area_name, a.name_ta AS area_name_ta,
                    u.name_ta AS unit_name_ta
             FROM products p
             LEFT JOIN product_categories c ON c.id = p.category_id
             LEFT JOIN product_categories pc ON pc.id = c.parent_id
             LEFT JOIN districts d ON d.id = p.district_id
             LEFT JOIN cities ci ON ci.id = p.city_id
             LEFT JOIN areas a ON a.id = p.area_id
             LEFT JOIN product_units u ON u.name = p.unit
             WHERE p.slug = :slug AND p.deleted_at IS NULL'
        );
        $stmt->execute(['slug' => $slug]);
        $row = $stmt->fetch();
        if (!$row) {
            return null;
        }
        $row['_images'] = $this->imagesFor([$row['id']])[$row['id']] ?? [];
        $row['_features'] = $this->featuresFor([$row['id']])[$row['id']] ?? [];
        $row['_items'] = $this->itemsFor([$row['id']])[$row['id']] ?? [];
        return $row;
    }

    private function imagesFor(array $ids): array
    {
        if (!$ids) {
            return [];
        }
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $stmt = $this->db()->prepare("SELECT product_id, path FROM product_images WHERE product_id IN ($placeholders) ORDER BY sort_order, id");
        $stmt->execute($ids);
        $out = [];
        foreach ($stmt->fetchAll() as $row) {
            $out[$row['product_id']][] = $row['path'];
        }
        return $out;
    }

    private function featuresFor(array $ids): array
    {
        if (!$ids) {
            return [];
        }
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $stmt = $this->db()->prepare("SELECT product_id, `key`, `value` FROM product_features WHERE product_id IN ($placeholders) ORDER BY sort_order, id");
        $stmt->execute($ids);
        $out = [];
        foreach ($stmt->fetchAll() as $row) {
            $out[$row['product_id']][] = ['key' => $row['key'], 'value' => $row['value']];
        }
        return $out;
    }

    /**
     * product_items arrives with schema v36. Live code can ship before the
     * migration runs, so every item read/write checks for the table first —
     * otherwise every product page would 500 until it ran.
     */
    private function hasItemsTable(): bool
    {
        static $exists = null;
        if ($exists === null) {
            $stmt = $this->db()->prepare(
                "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'product_items'"
            );
            $stmt->execute();
            $exists = (int) $stmt->fetchColumn() > 0;
        }
        return $exists;
    }

    private function itemsFor(array $ids): array
    {
        if (!$ids || !$this->hasItemsTable()) {
            return [];
        }
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $stmt = $this->db()->prepare("SELECT id, product_id, name, price FROM product_items WHERE product_id IN ($placeholders) ORDER BY sort_order, id");
        $stmt->execute($ids);
        $out = [];
        foreach ($stmt->fetchAll() as $row) {
            $out[$row['product_id']][] = [
                'id' => (int) $row['id'],
                'name' => $row['name'],
                'price' => (int) $row['price'],
            ];
        }
        return $out;
    }

    /** Replaces a product's items; rows without a name are dropped. */
    public function replaceItems(int $productId, array $items): void
    {
        if (!$this->hasItemsTable()) {
            return;
        }
        $del = $this->db()->prepare('DELETE FROM product_items WHERE product_id = :p');
        $del->execute(['p' => $productId]);
        $stmt = $this->db()->prepare('INSERT INTO product_items (product_id, name, price, sort_order) VALUES (:p, :n, :pr, :s)');
        $i = 0;
        foreach ($items as $item) {
            $name = is_array($item) ? trim((string) ($item['name'] ?? '')) : '';
            if ($name === '') {
                continue;
            }
            $stmt->execute([
                'p' => $productId,
                'n' => mb_substr($name, 0, 150),
                'pr' => max(0, (int) ($item['price'] ?? 0)),
                's' => $i++,
            ]);
        }
    }

    public function attachImages(int $productId, array $paths): void
    {
        $stmt = $this->db()->prepare('INSERT INTO product_images (product_id, path, is_primary, sort_order) VALUES (:p, :path, :primary, :sort)');
        foreach (array_values($paths) as $i => $path) {
            $stmt->execute(['p' => $productId, 'path' => $path, 'primary' => $i === 0 ? 1 : 0, 'sort' => $i]);
        }
    }

    public function clearImages(int $productId): void
    {
        $stmt = $this->db()->prepare('DELETE FROM product_images WHERE product_id = :p');
        $stmt->execute(['p' => $productId]);
    }

    public function replaceFeatures(int $productId, array $features): void
    {
        $del = $this->db()->prepare('DELETE FROM product_features WHERE product_id = :p');
        $del->execute(['p' => $productId]);
        $stmt = $this->db()->prepare('INSERT INTO product_features (product_id, `key`, `value`, sort_order) VALUES (:p, :k, :v, :s)');
        foreach (array_values($features) as $i => $f) {
            if (empty($f['key'])) {
                continue;
            }
            $stmt->execute(['p' => $productId, 'k' => $f['key'], 'v' => $f['value'] ?? '', 's' => $i]);
        }
    }
}
