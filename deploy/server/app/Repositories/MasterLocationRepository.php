<?php

namespace App\Repositories;

/**
 * Read model for the District -> City -> Area hierarchy backing the postproperty
 * flows and admin master pages. Filters out soft-deleted rows and, for districts,
 * respects the is_visible flag toggled by the admin panel.
 */
class MasterLocationRepository extends BaseRepository
{
    protected string $table = 'districts';

    /** Visible, non-deleted districts (ordered by name). */
    public function districts(): array
    {
        return $this->db()
            ->query(
                "SELECT id, state_id, name, name_ta, slug, latitude, longitude, is_visible
                   FROM districts
                  WHERE deleted_at IS NULL
                    AND is_visible = 1
               ORDER BY name"
            )
            ->fetchAll();
    }

    /** All non-deleted districts including hidden — used by admin surfaces. */
    public function districtsAll(): array
    {
        return $this->db()
            ->query(
                "SELECT id, state_id, name, name_ta, slug, latitude, longitude, is_visible
                   FROM districts
                  WHERE deleted_at IS NULL
               ORDER BY name"
            )
            ->fetchAll();
    }

    public function citiesByDistrict(int $districtId): array
    {
        $stmt = $this->db()->prepare(
            "SELECT id, district_id, name, name_ta, slug, latitude, longitude
               FROM cities
              WHERE district_id = :d AND deleted_at IS NULL
           ORDER BY name"
        );
        $stmt->execute(['d' => $districtId]);
        return $stmt->fetchAll();
    }

    public function areasByCity(int $cityId): array
    {
        $stmt = $this->db()->prepare(
            "SELECT id, city_id, name, name_ta, slug, latitude, longitude
               FROM areas
              WHERE city_id = :c AND deleted_at IS NULL
           ORDER BY name"
        );
        $stmt->execute(['c' => $cityId]);
        return $stmt->fetchAll();
    }

    public function findDistrictByName(string $name): ?array
    {
        $stmt = $this->db()->prepare(
            "SELECT id, state_id, name, slug FROM districts
              WHERE (name = :name OR slug = :slug) AND deleted_at IS NULL
              LIMIT 1"
        );
        $n = trim($name);
        $stmt->execute(['name' => $n, 'slug' => $n]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function findCityByName(int $districtId, string $name): ?array
    {
        $stmt = $this->db()->prepare(
            "SELECT id, district_id, name, slug FROM cities
              WHERE district_id = :d AND (name = :name OR slug = :slug) AND deleted_at IS NULL
              LIMIT 1"
        );
        $n = trim($name);
        $stmt->execute(['d' => $districtId, 'name' => $n, 'slug' => $n]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function findAreaByName(int $cityId, string $name): ?array
    {
        $stmt = $this->db()->prepare(
            "SELECT id, city_id, name, slug FROM areas
              WHERE city_id = :c AND (name = :name OR slug = :slug) AND deleted_at IS NULL
              LIMIT 1"
        );
        $n = trim($name);
        $stmt->execute(['c' => $cityId, 'name' => $n, 'slug' => $n]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    /**
     * Auto-provision a city under a district when the name typed by the agent
     * doesn't match master data — PropertyService uses this so posting isn't
     * blocked while Super Admin catches up.
     */
    public function insertCity(int $districtId, string $name): int
    {
        $slug = $this->slugify($name);
        $existing = $this->findCityBySlug($districtId, $slug);
        if ($existing) return (int) $existing['id'];

        $stmt = $this->db()->prepare(
            "INSERT INTO cities (district_id, name, slug, source, created_at)
             VALUES (:d, :name, :slug, 'user', NOW())"
        );
        $stmt->execute(['d' => $districtId, 'name' => trim($name), 'slug' => $slug]);
        return (int) $this->db()->lastInsertId();
    }

    public function insertArea(int $cityId, string $name): int
    {
        $slug = $this->slugify($name);
        $existing = $this->findAreaBySlug($cityId, $slug);
        if ($existing) return (int) $existing['id'];

        $stmt = $this->db()->prepare(
            "INSERT INTO areas (city_id, name, slug, source, created_at)
             VALUES (:c, :name, :slug, 'user', NOW())"
        );
        $stmt->execute(['c' => $cityId, 'name' => trim($name), 'slug' => $slug]);
        return (int) $this->db()->lastInsertId();
    }

    /**
     * Bulk upsert for the district-towns Overpass seeder — same shape/logic
     * as upsertAreasFromOverpass() but for `cities` under a district. Fixes
     * districts that only ever had their headquarters town as a "city" row,
     * leaving every other real town in the district with nowhere to attach
     * localities to.
     *
     * @param array<int,array{name:string,lat:?float,lng:?float,osm_id:int,osm_type:string}> $towns
     * @return array{inserted:int,updated:int,skipped:int}
     */
    public function upsertCitiesFromOverpass(int $districtId, array $towns): array
    {
        $inserted = 0;
        $updated = 0;
        $skipped = 0;

        $findByOsm = $this->db()->prepare(
            "SELECT id FROM cities WHERE district_id = :d AND osm_id = :osm_id AND osm_type = :osm_type LIMIT 1"
        );
        $findBySlug = $this->db()->prepare(
            "SELECT id FROM cities WHERE district_id = :d AND slug = :slug LIMIT 1"
        );
        $update = $this->db()->prepare(
            "UPDATE cities SET latitude = COALESCE(latitude, :lat), longitude = COALESCE(longitude, :lng),
                    osm_id = :osm_id, osm_type = :osm_type, updated_at = NOW()
              WHERE id = :id"
        );
        $insert = $this->db()->prepare(
            "INSERT INTO cities (district_id, name, slug, latitude, longitude, osm_id, osm_type, source, created_at)
             VALUES (:d, :name, :slug, :lat, :lng, :osm_id, :osm_type, 'overpass', NOW())"
        );

        foreach ($towns as $t) {
            $name = trim((string) $t['name']);
            if ($name === '') { $skipped++; continue; }
            $slug = $this->slugify($name);
            if ($slug === '') { $skipped++; continue; }

            $osmId = (int) ($t['osm_id'] ?? 0);
            $osmType = (string) ($t['osm_type'] ?? 'node');

            $existingId = null;
            if ($osmId > 0) {
                $findByOsm->execute(['d' => $districtId, 'osm_id' => $osmId, 'osm_type' => $osmType]);
                $existingId = $findByOsm->fetch()['id'] ?? null;
            }
            if (!$existingId) {
                $findBySlug->execute(['d' => $districtId, 'slug' => $slug]);
                $existingId = $findBySlug->fetch()['id'] ?? null;
            }

            $params = [
                'lat' => $t['lat'] ?? null,
                'lng' => $t['lng'] ?? null,
                'osm_id' => $osmId ?: null,
                'osm_type' => $osmType,
            ];

            if ($existingId) {
                // Keep the pre-existing district-HQ row's own name/slug intact
                // (it may already have listings/localities attached) — only
                // backfill coordinates and OSM identity, never overwrite name.
                $update->execute($params + ['id' => $existingId]);
                $updated++;
            } else {
                try {
                    $insert->execute($params + ['d' => $districtId, 'name' => $name, 'slug' => $slug]);
                    $inserted++;
                } catch (\PDOException $e) {
                    $skipped++;
                }
            }
        }

        return ['inserted' => $inserted, 'updated' => $updated, 'skipped' => $skipped];
    }

    /**
     * Bulk upsert for the Overpass seeder — stores coordinates + OSM
     * provenance alongside the name so re-running the seeder later just
     * refreshes coordinates instead of creating duplicate rows. Matched by
     * (city_id, osm_id, osm_type) first since a locality can be renamed in
     * OSM without changing identity; falls back to (city_id, slug) for the
     * legacy 'user'/'seed' rows that predate OSM-sourced data.
     *
     * @param array<int,array{name:string,lat:?float,lng:?float,osm_id:int,osm_type:string}> $localities
     * @return array{inserted:int,updated:int,skipped:int}
     */
    public function upsertAreasFromOverpass(int $cityId, array $localities): array
    {
        $inserted = 0;
        $updated = 0;
        $skipped = 0;

        $findByOsm = $this->db()->prepare(
            "SELECT id FROM areas WHERE city_id = :c AND osm_id = :osm_id AND osm_type = :osm_type LIMIT 1"
        );
        $findBySlug = $this->db()->prepare(
            "SELECT id FROM areas WHERE city_id = :c AND slug = :slug LIMIT 1"
        );
        $update = $this->db()->prepare(
            // COALESCE keeps a Tamil name an admin typed in by hand when a
            // later Overpass refresh has none for that place.
            "UPDATE areas SET name = :name, name_ta = COALESCE(:name_ta, name_ta),
                    latitude = :lat, longitude = :lng,
                    osm_id = :osm_id, osm_type = :osm_type, source = 'overpass', updated_at = NOW()
              WHERE id = :id"
        );
        $insert = $this->db()->prepare(
            "INSERT INTO areas (city_id, name, name_ta, slug, latitude, longitude, osm_id, osm_type, source, created_at)
             VALUES (:c, :name, :name_ta, :slug, :lat, :lng, :osm_id, :osm_type, 'overpass', NOW())"
        );

        foreach ($localities as $loc) {
            $name = trim((string) $loc['name']);
            if ($name === '') { $skipped++; continue; }
            $slug = $this->slugify($name);
            if ($slug === '') { $skipped++; continue; }

            $osmId = (int) ($loc['osm_id'] ?? 0);
            $osmType = (string) ($loc['osm_type'] ?? 'node');

            $existingId = null;
            if ($osmId > 0) {
                $findByOsm->execute(['c' => $cityId, 'osm_id' => $osmId, 'osm_type' => $osmType]);
                $existingId = $findByOsm->fetch()['id'] ?? null;
            }
            if (!$existingId) {
                $findBySlug->execute(['c' => $cityId, 'slug' => $slug]);
                $existingId = $findBySlug->fetch()['id'] ?? null;
            }

            $nameTa = isset($loc['name_ta']) ? trim((string) $loc['name_ta']) : '';

            $params = [
                'name' => $name,
                'name_ta' => $nameTa !== '' ? $nameTa : null,
                'lat' => $loc['lat'] ?? null,
                'lng' => $loc['lng'] ?? null,
                'osm_id' => $osmId ?: null,
                'osm_type' => $osmType,
            ];

            if ($existingId) {
                $update->execute($params + ['id' => $existingId]);
                $updated++;
            } else {
                try {
                    $insert->execute($params + ['c' => $cityId, 'slug' => $slug]);
                    $inserted++;
                } catch (\PDOException $e) {
                    // Unique key race (uq_areas_city_slug / uq_areas_osm) if the
                    // same city is seeded concurrently — treat as already there.
                    $skipped++;
                }
            }
        }

        return ['inserted' => $inserted, 'updated' => $updated, 'skipped' => $skipped];
    }

    private function findCityBySlug(int $districtId, string $slug): ?array
    {
        $stmt = $this->db()->prepare(
            "SELECT id FROM cities WHERE district_id = :d AND slug = :slug LIMIT 1"
        );
        $stmt->execute(['d' => $districtId, 'slug' => $slug]);
        return $stmt->fetch() ?: null;
    }

    private function findAreaBySlug(int $cityId, string $slug): ?array
    {
        $stmt = $this->db()->prepare(
            "SELECT id FROM areas WHERE city_id = :c AND slug = :slug LIMIT 1"
        );
        $stmt->execute(['c' => $cityId, 'slug' => $slug]);
        return $stmt->fetch() ?: null;
    }

    private function slugify(string $s): string
    {
        $s = strtolower(trim($s));
        $s = preg_replace('/[^a-z0-9]+/', '-', $s);
        return trim($s, '-');
    }
}
