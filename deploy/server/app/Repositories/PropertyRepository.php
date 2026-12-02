<?php

namespace App\Repositories;

use PDO;

class PropertyRepository extends BaseRepository
{
    protected string $table = 'properties';
    protected bool $softDeletes = true;

    /** @var array<string,bool> */
    private static array $columnCache = [];

    /**
     * Whether the properties table has a column yet — lets a write skip a
     * column a not-yet-migrated DB lacks instead of 500ing the whole post.
     */
    public function hasColumn(string $column): bool
    {
        if (!array_key_exists($column, self::$columnCache)) {
            $stmt = $this->db()->prepare(
                'SELECT COUNT(*) FROM information_schema.COLUMNS
                  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :t AND COLUMN_NAME = :c'
            );
            $stmt->execute(['t' => $this->table, 'c' => $column]);
            self::$columnCache[$column] = (int) $stmt->fetchColumn() > 0;
        }
        return self::$columnCache[$column];
    }

    /**
     * Server-side filter + sort + pagination, mirroring the semantics of the
     * frontend's lib/filter.js (applyFilters/applySort) so the same query
     * params the UI builds via filtersToQuery() can be sent straight to the API.
     */
    public function search(array $filters, int $page = 1, int $limit = 500): array
    {
        $where = ['p.deleted_at IS NULL'];
        $params = [];

        if (!empty($filters['userId'])) {
            // Owner viewing "my listings": show every status, not just active.
            $where[] = 'p.user_id = :ownerUserId';
            $params['ownerUserId'] = (int) $filters['userId'];
        } else {
            $where[] = "p.status = 'active'";
            $where[] = '(p.expires_at IS NULL OR p.expires_at > NOW())';
        }

        if (!empty($filters['listingType'])) {
            $where[] = 'p.listing_type = :listingType';
            $params['listingType'] = $filters['listingType'];
        }
        if (!empty($filters['q'])) {
            $where[] = '(p.title LIKE :q1 OR p.address LIKE :q2 OR p.description LIKE :q3)';
            // Native prepares (ATTR_EMULATE_PREPARES=false) reject a named
            // placeholder used more than once — every keyword search 500'd.
            $params['q1'] = $params['q2'] = $params['q3'] = '%' . $filters['q'] . '%';
        }
        if (!empty($filters['district'])) {
            [$in, $p] = $this->inClause('d.name', $filters['district'], 'dist');
            $where[] = $in;
            $params = array_merge($params, $p);
        }
        if (!empty($filters['city'])) {
            [$in, $p] = $this->inClause('c.name', $filters['city'], 'city');
            $where[] = $in;
            $params = array_merge($params, $p);
        }
        if (!empty($filters['locality'])) {
            [$in, $p] = $this->inClause('a.name', $filters['locality'], 'loc');
            $where[] = $in;
            $params = array_merge($params, $p);
        }
        if (!empty($filters['type'])) {
            [$in, $p] = $this->inClause('pt.name', $filters['type'], 'type');
            $where[] = $in;
            $params = array_merge($params, $p);
        }
        if (!empty($filters['bhk'])) {
            $bhkVals = array_map('intval', (array) $filters['bhk']);
            $orParts = [];
            foreach ($bhkVals as $i => $v) {
                $key = "bhk{$i}";
                $orParts[] = "(p.bhk_min <= :$key AND (p.bhk_max IS NULL OR p.bhk_max >= :$key))";
                $params[$key] = $v;
            }
            if ($orParts) {
                $where[] = '(' . implode(' OR ', $orParts) . ')';
            }
        }
        if (isset($filters['minPrice']) && $filters['minPrice'] !== null && $filters['minPrice'] !== '') {
            $where[] = 'COALESCE(p.price_max, p.price_min) >= :minPrice';
            $params['minPrice'] = (float) $filters['minPrice'];
        }
        if (isset($filters['maxPrice']) && $filters['maxPrice'] !== null && $filters['maxPrice'] !== '') {
            $where[] = 'COALESCE(p.price_min, p.price_max) <= :maxPrice';
            $params['maxPrice'] = (float) $filters['maxPrice'];
        }
        if (isset($filters['minArea']) && $filters['minArea'] !== null && $filters['minArea'] !== '') {
            $where[] = 'COALESCE(p.area_max, p.area_min) >= :minArea';
            $params['minArea'] = (float) $filters['minArea'];
        }
        if (isset($filters['maxArea']) && $filters['maxArea'] !== null && $filters['maxArea'] !== '') {
            $where[] = 'COALESCE(p.area_min, p.area_max) <= :maxArea';
            $params['maxArea'] = (float) $filters['maxArea'];
        }
        if (!empty($filters['possession'])) {
            [$in, $p] = $this->inClause('p.possession_status', $filters['possession'], 'poss');
            $where[] = $in;
            $params = array_merge($params, $p);
        }
        if (!empty($filters['furnishing'])) {
            [$in, $p] = $this->inClause('p.furnishing', $filters['furnishing'], 'furn');
            $where[] = $in;
            $params = array_merge($params, $p);
        }
        if (!empty($filters['reraOnly'])) {
            $where[] = "p.rera_number IS NOT NULL AND p.rera_number != ''";
        }
        if (!empty($filters['verifiedOnly'])) {
            $where[] = 'p.verified = 1';
        }
        if (!empty($filters['amenities'])) {
            $amenityCodes = (array) $filters['amenities'];
            $placeholders = [];
            foreach ($amenityCodes as $i => $code) {
                $key = "amen{$i}";
                $placeholders[] = ":$key";
                $params[$key] = $code;
            }
            $where[] = 'p.id IN (
                SELECT pa.property_id FROM property_amenities pa
                JOIN amenities am ON am.id = pa.amenity_id
                WHERE am.code IN (' . implode(',', $placeholders) . ')
                GROUP BY pa.property_id
                HAVING COUNT(DISTINCT am.code) = ' . count($amenityCodes) . '
            )';
        }
        $orderBy = match ($filters['sort'] ?? 'relevance') {
            'priceAsc' => 'p.price_min ASC',
            'priceDesc' => 'p.price_min DESC',
            'newest' => 'p.created_at DESC',
            'areaAsc' => 'p.area_min ASC',
            'areaDesc' => 'p.area_min DESC',
            default => 'p.featured DESC, p.created_at DESC',
        };

        $limit = max(1, min(500, $limit));
        $offset = max(0, ($page - 1) * $limit);

        $sql = 'SELECT p.*,
                       -- Number buyers call / WhatsApp directly: the assigned
                       -- channel partner phone, else the poster phone.
                       COALESCE(
                           (SELECT ou.phone FROM agents oa JOIN users ou ON ou.id = oa.user_id
                             WHERE oa.id = p.agent_id AND oa.deleted_at IS NULL LIMIT 1),
                           (SELECT pu.phone FROM users pu WHERE pu.id = p.user_id LIMIT 1)
                       ) AS owner_phone, pt.name AS property_type_name, sub.name AS subcategory_name,
                       pt.name_ta AS property_type_name_ta, sub.name_ta AS subcategory_name_ta,
                       d.name AS district_name, d.name_ta AS district_name_ta,
                       c.name AS city_name, c.name_ta AS city_name_ta,
                       a.name AS area_name, a.name_ta AS area_name_ta
                FROM properties p
                LEFT JOIN property_types pt ON pt.id = p.property_type_id
                LEFT JOIN property_types sub ON sub.id = p.subcategory_id
                LEFT JOIN districts d ON d.id = p.district_id
                LEFT JOIN cities c ON c.id = p.city_id
                LEFT JOIN areas a ON a.id = p.area_id
                WHERE ' . implode(' AND ', array_values(array_filter($where))) . '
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
        $amenities = $this->amenitiesFor($ids);

        foreach ($rows as &$row) {
            $row['_images'] = $images[$row['id']] ?? [];
            $row['_amenities'] = $amenities[$row['id']] ?? [];
        }

        return $rows;
    }

    public function findBySlugWithRelations(string $slug): ?array
    {
        $stmt = $this->db()->prepare(
            'SELECT p.*,
                       -- Number buyers call / WhatsApp directly: the assigned
                       -- channel partner phone, else the poster phone.
                       COALESCE(
                           (SELECT ou.phone FROM agents oa JOIN users ou ON ou.id = oa.user_id
                             WHERE oa.id = p.agent_id AND oa.deleted_at IS NULL LIMIT 1),
                           (SELECT pu.phone FROM users pu WHERE pu.id = p.user_id LIMIT 1)
                       ) AS owner_phone, pt.name AS property_type_name, sub.name AS subcategory_name,
                    pt.name_ta AS property_type_name_ta, sub.name_ta AS subcategory_name_ta,
                    d.name AS district_name, d.name_ta AS district_name_ta,
                    c.name AS city_name, c.name_ta AS city_name_ta,
                    a.name AS area_name, a.name_ta AS area_name_ta
             FROM properties p
             LEFT JOIN property_types pt ON pt.id = p.property_type_id
             LEFT JOIN property_types sub ON sub.id = p.subcategory_id
             LEFT JOIN districts d ON d.id = p.district_id
             LEFT JOIN cities c ON c.id = p.city_id
             LEFT JOIN areas a ON a.id = p.area_id
             WHERE p.slug = :slug AND p.deleted_at IS NULL'
        );
        $stmt->execute(['slug' => $slug]);
        $row = $stmt->fetch();
        if (!$row) {
            return null;
        }
        $row['_images'] = $this->imagesFor([$row['id']])[$row['id']] ?? [];
        $row['_amenities'] = $this->amenitiesFor([$row['id']])[$row['id']] ?? [];
        return $row;
    }

    private function imagesFor(array $propertyIds): array
    {
        if (!$propertyIds) {
            return [];
        }
        $placeholders = implode(',', array_fill(0, count($propertyIds), '?'));
        $stmt = $this->db()->prepare(
            "SELECT property_id, path FROM property_images WHERE property_id IN ($placeholders) ORDER BY sort_order, id"
        );
        $stmt->execute($propertyIds);
        $out = [];
        foreach ($stmt->fetchAll() as $row) {
            $out[$row['property_id']][] = $row['path'];
        }
        return $out;
    }

    private function amenitiesFor(array $propertyIds): array
    {
        if (!$propertyIds) {
            return [];
        }
        $placeholders = implode(',', array_fill(0, count($propertyIds), '?'));
        $stmt = $this->db()->prepare(
            "SELECT pa.property_id, am.code FROM property_amenities pa
             JOIN amenities am ON am.id = pa.amenity_id
             WHERE pa.property_id IN ($placeholders)"
        );
        $stmt->execute($propertyIds);
        $out = [];
        foreach ($stmt->fetchAll() as $row) {
            $out[$row['property_id']][] = $row['code'];
        }
        return $out;
    }

    public function attachAmenities(int $propertyId, array $amenityIds): void
    {
        $stmt = $this->db()->prepare('INSERT IGNORE INTO property_amenities (property_id, amenity_id) VALUES (:p, :a)');
        foreach ($amenityIds as $amenityId) {
            $stmt->execute(['p' => $propertyId, 'a' => $amenityId]);
        }
    }

    public function attachImages(int $propertyId, array $paths): void
    {
        $stmt = $this->db()->prepare(
            'INSERT INTO property_images (property_id, path, is_primary, sort_order) VALUES (:p, :path, :primary, :sort)'
        );
        foreach (array_values($paths) as $i => $path) {
            $stmt->execute(['p' => $propertyId, 'path' => $path, 'primary' => $i === 0 ? 1 : 0, 'sort' => $i]);
        }
    }

    public function clearAmenities(int $propertyId): void
    {
        $stmt = $this->db()->prepare('DELETE FROM property_amenities WHERE property_id = :p');
        $stmt->execute(['p' => $propertyId]);
    }

    public function clearImages(int $propertyId): void
    {
        $stmt = $this->db()->prepare('DELETE FROM property_images WHERE property_id = :p');
        $stmt->execute(['p' => $propertyId]);
    }

    private function inClause(string $column, array $values, string $prefix): array
    {
        $placeholders = [];
        $params = [];
        foreach (array_values($values) as $i => $v) {
            $key = "{$prefix}{$i}";
            $placeholders[] = ":$key";
            $params[$key] = $v;
        }
        return ["$column IN (" . implode(',', $placeholders) . ')', $params];
    }
}
