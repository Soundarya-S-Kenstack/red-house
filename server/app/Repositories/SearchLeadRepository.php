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
     * Every channel partner whose service areas cover a search — and only
     * those. A town search reaches partners who serve that town or the whole
     * district it sits in; a district-only search reaches every partner
     * serving anywhere in that district. Holding a listing in the area no
     * longer qualifies a partner: the lead goes to whoever chose to serve it.
     *
     * Matches on ids from resolveLocation(), never on names: area and city
     * names repeat across Tamil Nadu (12 "Anna Nagar"s, 6 "Arani"s), so a
     * name match sent a Madurai lead to Chennai partners. A locality search
     * matches through its city, since service areas stop at town level.
     *
     * @param array{district_id:?int,city_id:?int,area_id:?int} $loc
     */
    public function nearbyAgents(array $loc, int $limit = 200): array
    {
        $cityId = (int) ($loc['city_id'] ?? 0);
        $districtId = (int) ($loc['district_id'] ?? 0);
        if ($cityId > 0 && $districtId <= 0) {
            $stmt = $this->db()->prepare('SELECT district_id FROM cities WHERE id = :c');
            $stmt->execute(['c' => $cityId]);
            $districtId = (int) $stmt->fetchColumn();
        }
        if ($cityId <= 0 && $districtId <= 0) return [];

        return array_slice($this->agentsServingArea($cityId, $districtId), 0, $limit);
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
     * Partners serving this town (or, with no town, this district). Their
     * sample listing is their latest active property (or project) anywhere —
     * null when they have none — so the lead can still be filed under their
     * Leads page.
     */
    private function agentsServingArea(int $cityId, int $districtId): array
    {
        // Service areas (schema_v29): a town area covers that town, a
        // whole-district area (city_id NULL) covers every town in it.
        if ((new AgentServiceAreaRepository())->exists()) {
            if ($cityId > 0) {
                $areaMatch = "EXISTS (SELECT 1 FROM agent_service_areas s
                                       WHERE s.agent_id = a.id
                                         AND (s.city_id = :city
                                           OR (s.city_id IS NULL AND s.district_id = :district)))";
                $params = ['city' => $cityId, 'district' => $districtId];
            } else {
                $areaMatch = "EXISTS (SELECT 1 FROM agent_service_areas s
                                       WHERE s.agent_id = a.id AND s.district_id = :district)";
                $params = ['district' => $districtId];
            }
        } elseif ($cityId > 0) {
            // Before schema_v29: the partner's registered town, or their
            // district when they registered without a town.
            $areaMatch = "(a.city_id = :city OR (a.city_id IS NULL AND a.district_id = :district))";
            $params = ['city' => $cityId, 'district' => $districtId];
        } else {
            $areaMatch = "a.district_id = :district";
            $params = ['district' => $districtId];
        }

        $sql = "
            SELECT a.id                 AS agent_id,
                   a.agency_name,
                   u.id                 AS user_id,
                   u.name               AS agent_name,
                   u.phone              AS phone,
                   a.district_id,
                   a.city_id,
                   (SELECT MAX(p.id) FROM properties p
                     WHERE p.agent_id = a.id
                       AND p.deleted_at IS NULL
                       AND p.status = 'active'
                       AND (p.expires_at IS NULL OR p.expires_at > NOW())) AS sample_listing_id,
                   (SELECT MAX(pj.id) FROM projects pj
                     WHERE pj.agent_id = a.id
                       AND pj.deleted_at IS NULL
                       AND pj.status = 'active'
                       AND (pj.expires_at IS NULL OR pj.expires_at > NOW())) AS sample_project_id
              FROM agents a
              JOIN users  u       ON u.id = a.user_id
                                  AND u.deleted_at IS NULL
                                  AND u.status = 'active'
                                  AND u.phone IS NOT NULL AND u.phone <> ''
             WHERE a.deleted_at IS NULL
               AND a.suspended = 0
               AND $areaMatch
          ORDER BY a.id
        ";

        $stmt = $this->db()->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll();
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
