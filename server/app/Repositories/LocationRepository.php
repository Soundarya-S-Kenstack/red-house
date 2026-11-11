<?php

namespace App\Repositories;

/**
 * Location repository used by LocationService — fuzzy search + paged reads
 * across State / District / City. Separate from MasterLocationRepository so
 * the two surfaces (unified search vs. admin master trees) can evolve
 * independently.
 */
class LocationRepository extends BaseRepository
{
    protected string $table = 'states';

    public function allStates(): array
    {
        return $this->db()
            ->query("SELECT id, name, slug, country FROM states ORDER BY name")
            ->fetchAll();
    }

    public function districtsByState(int $stateId): array
    {
        $stmt = $this->db()->prepare(
            "SELECT id, state_id, name, slug, latitude, longitude, is_visible
               FROM districts
              WHERE state_id = :s AND deleted_at IS NULL AND is_visible = 1
           ORDER BY name"
        );
        $stmt->execute(['s' => $stateId]);
        return $stmt->fetchAll();
    }

    public function citiesByDistrict(int $districtId, int $perPage = 100, int $offset = 0): array
    {
        $perPage = max(1, min(500, $perPage));
        $offset  = max(0, $offset);
        $stmt = $this->db()->prepare(
            "SELECT id, district_id, name, slug, latitude, longitude
               FROM cities
              WHERE district_id = :d AND deleted_at IS NULL
           ORDER BY name
              LIMIT $perPage OFFSET $offset"
        );
        $stmt->execute(['d' => $districtId]);
        return $stmt->fetchAll();
    }

    public function countCitiesByDistrict(int $districtId): int
    {
        $stmt = $this->db()->prepare(
            "SELECT COUNT(*) AS c FROM cities WHERE district_id = :d AND deleted_at IS NULL"
        );
        $stmt->execute(['d' => $districtId]);
        return (int) ($stmt->fetch()['c'] ?? 0);
    }

    /** Areas already seeded for a city — the fast path for locality lookup. */
    public function areasByCity(int $cityId, int $limit = 100): array
    {
        $limit = max(1, min(500, $limit));
        $stmt = $this->db()->prepare(
            "SELECT id, name, name_ta, latitude, longitude
               FROM areas
              WHERE city_id = :c AND deleted_at IS NULL
           ORDER BY name
              LIMIT $limit"
        );
        $stmt->execute(['c' => $cityId]);
        return $stmt->fetchAll();
    }

    public function countAreasByCity(int $cityId): int
    {
        $stmt = $this->db()->prepare(
            "SELECT COUNT(*) AS c FROM areas WHERE city_id = :c AND deleted_at IS NULL"
        );
        $stmt->execute(['c' => $cityId]);
        return (int) ($stmt->fetch()['c'] ?? 0);
    }

    public function findCity(int $cityId): ?array
    {
        $stmt = $this->db()->prepare(
            "SELECT c.id, c.name, c.slug, c.latitude, c.longitude,
                    d.id AS district_id, d.name AS district_name,
                    s.id AS state_id, s.name AS state_name, s.country
               FROM cities c
               JOIN districts d ON d.id = c.district_id
               JOIN states    s ON s.id = d.state_id
              WHERE c.id = :id AND c.deleted_at IS NULL
              LIMIT 1"
        );
        $stmt->execute(['id' => $cityId]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    /**
     * Unified fuzzy search across districts, cities and areas. Output shape
     * matches the frontend LocationAutocomplete contract:
     *   { type, name, label, district_id, district, city_id, city, locality_id }
     * so the row renderer can key + display + hydrate the selection without
     * per-type branching in JS.
     */
    public function search(string $q, int $limit = 20): array
    {
        $like  = '%' . $q . '%';
        $limit = max(1, min(50, $limit));

        $sql = "
            (SELECT 'district' AS type,
                    d.name  AS name,
                    d.name  AS label,
                    d.id    AS district_id,
                    d.name  AS district,
                    NULL    AS city_id,
                    NULL    AS city,
                    NULL    AS locality_id
               FROM districts d
              WHERE d.deleted_at IS NULL AND d.is_visible = 1 AND d.name LIKE :q1
              LIMIT $limit)
            UNION ALL
            (SELECT 'city' AS type,
                    c.name AS name,
                    CONCAT(c.name, ', ', d.name) AS label,
                    d.id   AS district_id,
                    d.name AS district,
                    c.id   AS city_id,
                    c.name AS city,
                    NULL   AS locality_id
               FROM cities c
               JOIN districts d ON d.id = c.district_id
              WHERE c.deleted_at IS NULL AND d.deleted_at IS NULL AND c.name LIKE :q2
              LIMIT $limit)
            UNION ALL
            (SELECT 'locality' AS type,
                    a.name AS name,
                    CONCAT(a.name, ', ', c.name) AS label,
                    d.id   AS district_id,
                    d.name AS district,
                    c.id   AS city_id,
                    c.name AS city,
                    a.id   AS locality_id
               FROM areas a
               JOIN cities c    ON c.id = a.city_id
               JOIN districts d ON d.id = c.district_id
              WHERE a.deleted_at IS NULL AND c.deleted_at IS NULL AND a.name LIKE :q3
              LIMIT $limit)
            LIMIT $limit
        ";
        $stmt = $this->db()->prepare($sql);
        $stmt->execute(['q1' => $like, 'q2' => $like, 'q3' => $like]);
        return $stmt->fetchAll();
    }
}
