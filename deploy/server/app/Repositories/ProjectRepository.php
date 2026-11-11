<?php

namespace App\Repositories;

use PDO;

class ProjectRepository extends BaseRepository
{
    protected string $table = 'projects';
    protected bool $softDeletes = true;

    public function findProjectTypeIdByName(string $name): ?int
    {
        $stmt = $this->db()->prepare('SELECT id FROM project_types WHERE name = :n');
        $stmt->execute(['n' => $name]);
        $row = $stmt->fetch();
        return $row ? (int) $row['id'] : null;
    }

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
            $where[] = '(p.title LIKE :q1 OR p.address LIKE :q2 OR p.builder_name LIKE :q3)';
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
        if (isset($filters['minPrice']) && $filters['minPrice'] !== null && $filters['minPrice'] !== '') {
            $where[] = 'COALESCE(p.price_max, p.price_min) >= :minPrice';
            $params['minPrice'] = (float) $filters['minPrice'];
        }
        if (isset($filters['maxPrice']) && $filters['maxPrice'] !== null && $filters['maxPrice'] !== '') {
            $where[] = 'COALESCE(p.price_min, p.price_max) <= :maxPrice';
            $params['maxPrice'] = (float) $filters['maxPrice'];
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
                       ) AS owner_phone, pt.name AS project_type_name, pt.name_ta AS project_type_name_ta,
                       d.name AS district_name, d.name_ta AS district_name_ta,
                       c.name AS city_name, c.name_ta AS city_name_ta,
                       a.name AS area_name, a.name_ta AS area_name_ta
                FROM projects p
                LEFT JOIN project_types pt ON pt.id = p.project_type_id
                LEFT JOIN districts d ON d.id = p.district_id
                LEFT JOIN cities c ON c.id = p.city_id
                LEFT JOIN areas a ON a.id = p.area_id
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
                       ) AS owner_phone, pt.name AS project_type_name, pt.name_ta AS project_type_name_ta,
                    d.name AS district_name, d.name_ta AS district_name_ta,
                    c.name AS city_name, c.name_ta AS city_name_ta,
                    a.name AS area_name, a.name_ta AS area_name_ta
             FROM projects p
             LEFT JOIN project_types pt ON pt.id = p.project_type_id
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

    private function imagesFor(array $projectIds): array
    {
        if (!$projectIds) {
            return [];
        }
        $placeholders = implode(',', array_fill(0, count($projectIds), '?'));
        $stmt = $this->db()->prepare(
            "SELECT project_id, path FROM project_images WHERE project_id IN ($placeholders) ORDER BY sort_order, id"
        );
        $stmt->execute($projectIds);
        $out = [];
        foreach ($stmt->fetchAll() as $row) {
            $out[$row['project_id']][] = $row['path'];
        }
        return $out;
    }

    private function amenitiesFor(array $projectIds): array
    {
        if (!$projectIds) {
            return [];
        }
        $placeholders = implode(',', array_fill(0, count($projectIds), '?'));
        $stmt = $this->db()->prepare(
            "SELECT pa.project_id, am.code FROM project_amenities pa
             JOIN amenities am ON am.id = pa.amenity_id
             WHERE pa.project_id IN ($placeholders)"
        );
        $stmt->execute($projectIds);
        $out = [];
        foreach ($stmt->fetchAll() as $row) {
            $out[$row['project_id']][] = $row['code'];
        }
        return $out;
    }

    public function attachAmenities(int $projectId, array $amenityIds): void
    {
        $stmt = $this->db()->prepare('INSERT IGNORE INTO project_amenities (project_id, amenity_id) VALUES (:p, :a)');
        foreach ($amenityIds as $amenityId) {
            $stmt->execute(['p' => $projectId, 'a' => $amenityId]);
        }
    }

    public function attachImages(int $projectId, array $paths): void
    {
        $stmt = $this->db()->prepare(
            'INSERT INTO project_images (project_id, path, is_primary, sort_order) VALUES (:p, :path, :primary, :sort)'
        );
        foreach (array_values($paths) as $i => $path) {
            $stmt->execute(['p' => $projectId, 'path' => $path, 'primary' => $i === 0 ? 1 : 0, 'sort' => $i]);
        }
    }

    public function clearAmenities(int $projectId): void
    {
        $stmt = $this->db()->prepare('DELETE FROM project_amenities WHERE project_id = :p');
        $stmt->execute(['p' => $projectId]);
    }

    public function clearImages(int $projectId): void
    {
        $stmt = $this->db()->prepare('DELETE FROM project_images WHERE project_id = :p');
        $stmt->execute(['p' => $projectId]);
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
