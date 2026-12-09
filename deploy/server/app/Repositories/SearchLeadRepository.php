<?php

namespace App\Repositories;

class SearchLeadRepository extends BaseRepository
{
    protected string $table = 'search_leads';

    /** Recent leads (admin view). */
    public function recent(int $limit = 100): array
    {
        $stmt = $this->db()->prepare(
            "SELECT * FROM search_leads ORDER BY id DESC LIMIT :limit"
        );
        $stmt->bindValue('limit', $limit, \PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll();
    }

    /**
     * Channel partners with at least one ACTIVE property listing in the
     * searched area. Match precedence: locality > city > district — the
     * narrowest signal wins, so a "Achettipalli, Hosur" search only pings
     * agents who actually list in Achettipalli (or in Hosur if no locality
     * match) rather than every Krishnagiri-district agent.
     *
     * "Active" = property.status='active' AND not soft-deleted AND not
     * expired. Agent must also be non-suspended with a usable phone.
     */
    public function agentsServingLocality(?string $city, ?string $district, ?string $locality = null): array
    {
        $locality = $locality !== null ? trim($locality) : '';
        $city     = $city     !== null ? trim($city)     : '';
        $district = $district !== null ? trim($district) : '';
        if ($locality === '' && $city === '' && $district === '') return [];

        // Try locality first — narrowest match. Fall through to city, then
        // district, so a broad search still reaches the right agents.
        foreach (['locality', 'city', 'district'] as $tier) {
            $value = $$tier;
            if ($value === '') continue;
            $rows = $this->agentsWithActiveListingsIn($tier, $value);
            if ($rows) return $rows;
        }
        return [];
    }

    /**
     * What each search tab matches: [listing table, extra condition on it].
     * Sale properties include the legacy commercial / plot types. A Wanted
     * post with no wanted_for (older rows) matches both Wanted searches.
     */
    private const LISTING_FILTERS = [
        'sell'              => ['properties', "l.listing_type IN ('buy','commercial','plot')"],
        'rent'              => ['properties', "l.listing_type = 'rent'"],
        'wanted_buy'        => ['properties', "l.listing_type = 'wanted' AND (l.wanted_for IS NULL OR l.wanted_for = 'buy')"],
        'wanted_rent_lease' => ['properties', "l.listing_type = 'wanted' AND (l.wanted_for IS NULL OR l.wanted_for = 'rent_lease')"],
        'wanted'            => ['properties', "l.listing_type = 'wanted'"],
        'jv'                => ['properties', "l.listing_type = 'jv'"],
        'pg'                => ['properties', "l.listing_type = 'pg'"],
        'project'           => ['projects', null],
        'service'           => ['services', null],
        'product'           => ['products', null],
    ];

    /**
     * Channel partners who have posted an active listing matching one of
     * $kinds (keys of LISTING_FILTERS) in the searched place, and only those:
     * a town search matches listings in that town, a district-only search
     * listings anywhere in the district (a locality search matches through
     * its town). Service areas play no part: the lead goes to whoever
     * already lists that kind of listing there.
     *
     * Matches on ids from resolveLocation(), never on names: area and city
     * names repeat across Tamil Nadu (12 "Anna Nagar"s, 6 "Arani"s), so a
     * name match sent a Madurai lead to Chennai partners.
     *
     * Each row carries the partner's latest matching property / project in
     * the place (sample_listing_id / sample_project_id) so the lead can be
     * filed on their Enquiries page; null when none matched.
     *
     * @param array{district_id:?int,city_id:?int,area_id:?int} $loc
     * @param array<int, string> $kinds
     */
    public function nearbyAgents(array $loc, array $kinds, int $limit = 200): array
    {
        $cityId = (int) ($loc['city_id'] ?? 0);
        $districtId = (int) ($loc['district_id'] ?? 0);
        if ($cityId <= 0 && $districtId <= 0) return [];
        [$col, $val] = $cityId > 0 ? ['city_id', $cityId] : ['district_id', $districtId];

        // The extra conditions of the searched kinds, per listing table.
        // wanted_for arrived with a later migration; without it, Wanted
        // searches match every Wanted post.
        $hasWantedFor = (bool) $this->db()->query("SHOW COLUMNS FROM properties LIKE 'wanted_for'")->fetch();
        $byTable = [];
        foreach ($kinds as $kind) {
            if (!isset(self::LISTING_FILTERS[$kind])) continue;
            if (!$hasWantedFor && str_starts_with($kind, 'wanted')) $kind = 'wanted';
            [$table, $cond] = self::LISTING_FILTERS[$kind];
            $byTable[$table][] = $cond ?? '1 = 1';
        }
        if (!$byTable) return [];

        $live = "l.deleted_at IS NULL AND l.status = 'active'
                 AND (l.expires_at IS NULL OR l.expires_at > NOW())";
        $match = static fn (array $conds): string => '((' . implode(') OR (', array_unique($conds)) . '))';

        $params = [];
        $posted = [];
        foreach ($byTable as $table => $conds) {
            $posted[] = "SELECT l.agent_id FROM $table l
                          WHERE l.agent_id IS NOT NULL AND l.$col = :loc_$table AND $live AND " . $match($conds);
            $params["loc_$table"] = $val;
        }
        // Latest matching property / project of the partner in this place.
        $sample = function (string $table, string $alias) use ($byTable, $col, $val, $live, $match, &$params): string {
            if (!isset($byTable[$table])) return "NULL AS $alias";
            $params["s_$table"] = $val;
            return "(SELECT MAX(l.id) FROM $table l
                      WHERE l.agent_id = a.id AND l.$col = :s_$table AND $live AND " . $match($byTable[$table]) . ") AS $alias";
        };
        $sampleProperty = $sample('properties', 'sample_listing_id');
        $sampleProject = $sample('projects', 'sample_project_id');

        $sql = "
            SELECT a.id      AS agent_id,
                   a.agency_name,
                   u.id      AS user_id,
                   u.name    AS agent_name,
                   u.phone   AS phone,
                   a.district_id,
                   a.city_id,
                   $sampleProperty,
                   $sampleProject
              FROM agents a
              JOIN users  u ON u.id = a.user_id
                           AND u.deleted_at IS NULL
                           AND u.status = 'active'
                           AND u.phone IS NOT NULL AND u.phone <> ''
             WHERE a.deleted_at IS NULL
               AND a.suspended = 0
               AND a.id IN (" . implode(' UNION ', $posted) . ")
          ORDER BY a.id
             LIMIT " . max(1, $limit);

        $stmt = $this->db()->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll();
    }

    /**
     * Pin a search to master-table ids. Ids the client sent win; a missing
     * one is looked up by name *inside its parent* (city within the district,
     * area within the city), so a repeated name never resolves to another
     * district's row. A name with no resolved parent stays null.
     *
     * @return array{district_id:?int,city_id:?int,area_id:?int}
     */
    public function resolveLocation(array $ids, array $names): array
    {
        $db = $this->db();
        $lookup = function (string $sql, array $params) use ($db): ?int {
            $stmt = $db->prepare($sql);
            $stmt->execute($params);
            $id = $stmt->fetchColumn();
            return $id !== false ? (int) $id : null;
        };
        $id = static fn($v): ?int => (int) $v > 0 ? (int) $v : null;
        $name = static fn($v): string => $v !== null ? trim((string) $v) : '';

        $districtId = $id($ids['district_id'] ?? null);
        if ($districtId === null && $name($names['district'] ?? null) !== '') {
            $n = $name($names['district']);
            $districtId = $lookup(
                "SELECT id FROM districts WHERE deleted_at IS NULL AND (name = :n OR slug = :s) LIMIT 1",
                ['n' => $n, 's' => $n]
            );
        }

        $cityId = $id($ids['city_id'] ?? null);
        if ($cityId === null && $districtId !== null && $name($names['city'] ?? null) !== '') {
            $n = $name($names['city']);
            $cityId = $lookup(
                "SELECT id FROM cities WHERE deleted_at IS NULL AND district_id = :d AND (name = :n OR slug = :s) LIMIT 1",
                ['d' => $districtId, 'n' => $n, 's' => $n]
            );
        }

        $areaId = $id($ids['area_id'] ?? null);
        if ($areaId === null && $cityId !== null && $name($names['locality'] ?? null) !== '') {
            $n = $name($names['locality']);
            $areaId = $lookup(
                "SELECT id FROM areas WHERE deleted_at IS NULL AND city_id = :c AND (name = :n OR slug = :s) LIMIT 1",
                ['c' => $cityId, 'n' => $n, 's' => $n]
            );
        }

        return ['district_id' => $districtId, 'city_id' => $cityId, 'area_id' => $areaId];
    }

    /**
     * @param 'locality'|'city'|'district' $tier
     * Groups on agent_id, picks the most recent active listing in the tier
     * as `sample_listing_id` so the caller can attach an enquiry row to it
     * (the enquiries table requires a listing_id FK — there is no free-form
     * "lead without a listing" row).
     */
    private function agentsWithActiveListingsIn(string $tier, string $value): array
    {
        $join = match ($tier) {
            'locality' => 'JOIN areas     x ON x.id = p.area_id     AND x.deleted_at IS NULL',
            'city'     => 'JOIN cities    x ON x.id = p.city_id     AND x.deleted_at IS NULL',
            'district' => 'JOIN districts x ON x.id = p.district_id AND x.deleted_at IS NULL',
        };

        $sql = "
            SELECT a.id                 AS agent_id,
                   a.agency_name,
                   u.id                 AS user_id,
                   u.name               AS agent_name,
                   u.phone              AS phone,
                   a.district_id,
                   a.city_id,
                   MAX(p.id)            AS sample_listing_id
              FROM properties p
              JOIN agents a       ON a.id = p.agent_id
                                  AND a.deleted_at IS NULL
                                  AND a.suspended = 0
              JOIN users  u       ON u.id = a.user_id
                                  AND u.deleted_at IS NULL
                                  AND u.status = 'active'
                                  AND u.phone IS NOT NULL AND u.phone <> ''
              $join
             WHERE p.deleted_at IS NULL
               AND p.status = 'active'
               AND (p.expires_at IS NULL OR p.expires_at > NOW())
               AND (x.name = :name OR x.slug = :slug)
          GROUP BY a.id, a.agency_name, u.id, u.name, u.phone, a.district_id, a.city_id
        ";

        $stmt = $this->db()->prepare($sql);
        $stmt->execute(['name' => $value, 'slug' => $value]);
        return $stmt->fetchAll();
    }
}
