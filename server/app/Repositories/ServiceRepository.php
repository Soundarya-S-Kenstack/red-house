<?php

namespace App\Repositories;

use PDO;

class ServiceRepository extends BaseRepository
{
    protected string $table = 'services';
    protected bool $softDeletes = true;

    public function search(array $filters, int $page = 1, int $limit = 500): array
    {
        $where = ['s.deleted_at IS NULL'];
        $params = [];

        if (!empty($filters['userId'])) {
            $where[] = 's.user_id = :ownerUserId';
            $params['ownerUserId'] = (int) $filters['userId'];
        } else {
            $where[] = "s.status = 'active'";
            $where[] = '(s.expires_at IS NULL OR s.expires_at > NOW())';
        }

        if (!empty($filters['q'])) {
            $where[] = '(s.business_name LIKE :q1 OR s.description LIKE :q2)';
            // Native prepares (ATTR_EMULATE_PREPARES=false) reject a named
            // placeholder used more than once — every keyword search 500'd.
            $params['q1'] = $params['q2'] = '%' . $filters['q'] . '%';
        }
        if (!empty($filters['categoryId'])) {
            $where[] = '(s.category_id = :catId OR s.category_id IN (SELECT id FROM service_categories WHERE parent_id = :catId2))';
            $params['catId'] = (int) $filters['categoryId'];
            $params['catId2'] = (int) $filters['categoryId'];
        }
        if (!empty($filters['district'])) {
            $where[] = 'd.name = :district';
            $params['district'] = $filters['district'];
        }
        if (!empty($filters['city'])) {
            $where[] = 'ci.name = :city';
            $params['city'] = $filters['city'];
        }

        $orderBy = match ($filters['sort'] ?? 'relevance') {
            'newest' => 's.created_at DESC',
            default => 's.featured DESC, s.created_at DESC',
        };

        $limit = max(1, min(500, $limit));
        $offset = max(0, ($page - 1) * $limit);

        $sql = 'SELECT s.*, c.name AS category_name, pc.name AS parent_category_name,
                       c.name_ta AS category_name_ta, pc.name_ta AS parent_category_name_ta,
                       d.name AS district_name, d.name_ta AS district_name_ta,
                       ci.name AS city_name, ci.name_ta AS city_name_ta,
                       a.name AS area_name, a.name_ta AS area_name_ta
                FROM services s
                LEFT JOIN service_categories c ON c.id = s.category_id
                LEFT JOIN service_categories pc ON pc.id = c.parent_id
                LEFT JOIN districts d ON d.id = s.district_id
                LEFT JOIN cities ci ON ci.id = s.city_id
                LEFT JOIN areas a ON a.id = s.area_id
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
        $plans = $this->plansFor($ids);
        foreach ($rows as &$row) {
            $row['_images'] = $images[$row['id']] ?? [];
            $row['_features'] = $features[$row['id']] ?? [];
            $row['_plans'] = $plans[$row['id']] ?? [];
        }

        return $rows;
    }

    public function findBySlugWithRelations(string $slug): ?array
    {
        $stmt = $this->db()->prepare(
            'SELECT s.*, c.name AS category_name, pc.name AS parent_category_name,
                    c.name_ta AS category_name_ta, pc.name_ta AS parent_category_name_ta,
                    d.name AS district_name, d.name_ta AS district_name_ta,
                    ci.name AS city_name, ci.name_ta AS city_name_ta,
                    a.name AS area_name, a.name_ta AS area_name_ta
             FROM services s
             LEFT JOIN service_categories c ON c.id = s.category_id
             LEFT JOIN service_categories pc ON pc.id = c.parent_id
             LEFT JOIN districts d ON d.id = s.district_id
             LEFT JOIN cities ci ON ci.id = s.city_id
             LEFT JOIN areas a ON a.id = s.area_id
             WHERE s.slug = :slug AND s.deleted_at IS NULL'
        );
        $stmt->execute(['slug' => $slug]);
        $row = $stmt->fetch();
        if (!$row) {
            return null;
        }
        $row['_images'] = $this->imagesFor([$row['id']])[$row['id']] ?? [];
        $row['_features'] = $this->featuresFor([$row['id']])[$row['id']] ?? [];
        $row['_plans'] = $this->plansFor([$row['id']])[$row['id']] ?? [];
        return $row;
    }

    private function imagesFor(array $ids): array
    {
        if (!$ids) {
            return [];
        }
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $stmt = $this->db()->prepare("SELECT service_id, path FROM service_images WHERE service_id IN ($placeholders) ORDER BY sort_order, id");
        $stmt->execute($ids);
        $out = [];
        foreach ($stmt->fetchAll() as $row) {
            $out[$row['service_id']][] = $row['path'];
        }
        return $out;
    }

    private function featuresFor(array $ids): array
    {
        if (!$ids) {
            return [];
        }
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $stmt = $this->db()->prepare("SELECT service_id, `key`, `value` FROM service_features WHERE service_id IN ($placeholders) ORDER BY sort_order, id");
        $stmt->execute($ids);
        $out = [];
        foreach ($stmt->fetchAll() as $row) {
            $out[$row['service_id']][] = ['key' => $row['key'], 'value' => $row['value']];
        }
        return $out;
    }

    private function plansFor(array $ids): array
    {
        if (!$ids) {
            return [];
        }
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $stmt = $this->db()->prepare("SELECT * FROM pricing_plans WHERE service_id IN ($placeholders) ORDER BY sort_order, id");
        $stmt->execute($ids);
        $out = [];
        foreach ($stmt->fetchAll() as $row) {
            $out[$row['service_id']][] = [
                'id' => (int) $row['id'],
                'name' => $row['name'],
                'price' => (int) $row['price'],
                'validityDays' => $row['validity_days'] !== null ? (int) $row['validity_days'] : null,
                'inclusions' => $row['inclusions'],
            ];
        }
        return $out;
    }

    public function attachImages(int $serviceId, array $paths): void
    {
        $stmt = $this->db()->prepare('INSERT INTO service_images (service_id, path, is_primary, sort_order) VALUES (:s, :path, :primary, :sort)');
        foreach (array_values($paths) as $i => $path) {
            $stmt->execute(['s' => $serviceId, 'path' => $path, 'primary' => $i === 0 ? 1 : 0, 'sort' => $i]);
        }
    }

    public function clearImages(int $serviceId): void
    {
        $stmt = $this->db()->prepare('DELETE FROM service_images WHERE service_id = :s');
        $stmt->execute(['s' => $serviceId]);
    }

    public function replaceFeatures(int $serviceId, array $features): void
    {
        $del = $this->db()->prepare('DELETE FROM service_features WHERE service_id = :s');
        $del->execute(['s' => $serviceId]);
        $stmt = $this->db()->prepare('INSERT INTO service_features (service_id, `key`, `value`, sort_order) VALUES (:s, :k, :v, :o)');
        foreach (array_values($features) as $i => $f) {
            if (empty($f['key'])) {
                continue;
            }
            $stmt->execute(['s' => $serviceId, 'k' => $f['key'], 'v' => $f['value'] ?? '', 'o' => $i]);
        }
    }

    public function replacePlans(int $serviceId, array $plans): void
    {
        $del = $this->db()->prepare('DELETE FROM pricing_plans WHERE service_id = :s');
        $del->execute(['s' => $serviceId]);
        $stmt = $this->db()->prepare(
            'INSERT INTO pricing_plans (service_id, name, price, validity_days, inclusions, sort_order) VALUES (:s, :n, :p, :v, :i, :o)'
        );
        foreach (array_values($plans) as $i => $plan) {
            if (empty($plan['name'])) {
                continue;
            }
            $stmt->execute([
                's' => $serviceId,
                'n' => $plan['name'],
                'p' => $plan['price'] ?? 0,
                'v' => $plan['validityDays'] ?? null,
                'i' => $plan['inclusions'] ?? null,
                'o' => $i,
            ]);
        }
    }
}
