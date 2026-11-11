<?php

namespace App\Repositories;

/**
 * The towns and districts a channel partner serves (schema_v29). Each row is
 * a district, optionally narrowed to one town — city_id NULL covers the whole
 * district. The first area is also kept on agents.district_id / city_id.
 *
 * Every method is a no-op until schema_v29 has run, so registration and lead
 * matching keep working on a database that hasn't been migrated yet.
 */
class AgentServiceAreaRepository extends BaseRepository
{
    protected string $table = 'agent_service_areas';

    public const MAX_AREAS = 10;

    private static ?bool $exists = null;

    public function exists(): bool
    {
        if (self::$exists === null) {
            self::$exists = $this->db()->query("SHOW TABLES LIKE 'agent_service_areas'")->fetchColumn() !== false;
        }
        return self::$exists;
    }

    /**
     * Resolve requested areas to master ids. Accepts ids (districtId/cityId)
     * or, from older clients, names (district/city). A town must belong to
     * its district; unknown entries are dropped, duplicates collapsed, and a
     * whole-district area swallows that district's individual towns.
     *
     * @param array<int, mixed> $raw
     * @return array<int, array{district_id:int, city_id:?int}>
     */
    public function normalize(array $raw): array
    {
        $districtById = $this->db()->prepare('SELECT id FROM districts WHERE id = :id AND deleted_at IS NULL');
        $districtByName = $this->db()->prepare(
            'SELECT id FROM districts WHERE (name = :n OR slug = :s) AND deleted_at IS NULL LIMIT 1'
        );
        $cityById = $this->db()->prepare(
            'SELECT id FROM cities WHERE id = :id AND district_id = :d AND deleted_at IS NULL'
        );
        $cityByName = $this->db()->prepare(
            'SELECT id FROM cities WHERE district_id = :d AND (name = :n OR slug = :s) AND deleted_at IS NULL LIMIT 1'
        );
        $fetch = static function (\PDOStatement $stmt, array $params): ?int {
            $stmt->execute($params);
            $id = $stmt->fetchColumn();
            return $id !== false ? (int) $id : null;
        };

        $areas = [];
        foreach ($raw as $item) {
            if (!is_array($item)) continue;

            $districtId = null;
            if ((int) ($item['districtId'] ?? 0) > 0) {
                $districtId = $fetch($districtById, ['id' => (int) $item['districtId']]);
            } elseif (trim((string) ($item['district'] ?? '')) !== '') {
                $n = trim((string) $item['district']);
                $districtId = $fetch($districtByName, ['n' => $n, 's' => $n]);
            }
            if ($districtId === null) continue;

            $cityId = null;
            if ((int) ($item['cityId'] ?? 0) > 0) {
                $cityId = $fetch($cityById, ['id' => (int) $item['cityId'], 'd' => $districtId]);
                if ($cityId === null) continue;
            } elseif (trim((string) ($item['city'] ?? '')) !== '') {
                $n = trim((string) $item['city']);
                $cityId = $fetch($cityByName, ['d' => $districtId, 'n' => $n, 's' => $n]);
                if ($cityId === null) continue;
            }

            $areas["{$districtId}:" . ($cityId ?? '*')] = ['district_id' => $districtId, 'city_id' => $cityId];
        }

        $wholeDistricts = [];
        foreach ($areas as $a) {
            if ($a['city_id'] === null) $wholeDistricts[$a['district_id']] = true;
        }
        $areas = array_filter(
            $areas,
            static fn($a) => $a['city_id'] === null || !isset($wholeDistricts[$a['district_id']])
        );

        return array_slice(array_values($areas), 0, self::MAX_AREAS);
    }

    /** @param array<int, array{district_id:int, city_id:?int}> $areas */
    public function replaceForAgent(int $agentId, array $areas): void
    {
        if (!$this->exists()) return;

        $db = $this->db();
        $db->prepare('DELETE FROM agent_service_areas WHERE agent_id = :a')->execute(['a' => $agentId]);
        $insert = $db->prepare(
            'INSERT INTO agent_service_areas (agent_id, district_id, city_id) VALUES (:a, :d, :c)'
        );
        foreach ($areas as $area) {
            $insert->execute(['a' => $agentId, 'd' => $area['district_id'], 'c' => $area['city_id']]);
        }
    }

    /**
     * Areas with names, in the order picked (primary first).
     *
     * @return array<int, array{districtId:int, district:?string, cityId:?int, city:?string}>
     */
    public function listForAgent(int $agentId): array
    {
        if (!$this->exists()) return [];

        $stmt = $this->db()->prepare(
            'SELECT s.district_id, d.name AS district_name, d.name_ta AS district_name_ta,
                    s.city_id, c.name AS city_name, c.name_ta AS city_name_ta
               FROM agent_service_areas s
               JOIN districts d ON d.id = s.district_id
               LEFT JOIN cities c ON c.id = s.city_id
              WHERE s.agent_id = :a
              ORDER BY s.id'
        );
        $stmt->execute(['a' => $agentId]);

        return array_map(static fn($r) => [
            'districtId' => (int) $r['district_id'],
            'district'   => $r['district_name'],
            'districtTa' => $r['district_name_ta'],
            'cityId'     => $r['city_id'] !== null ? (int) $r['city_id'] : null,
            'city'       => $r['city_name'],
            'cityTa'     => $r['city_name_ta'],
        ], $stmt->fetchAll());
    }
}
