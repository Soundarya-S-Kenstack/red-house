<?php

namespace App\Services;

use App\Core\ApiException;
use App\Core\Logger;
use App\Repositories\LocationRepository;
use App\Repositories\MasterLocationRepository;

/**
 * Location aggregation service — reads State → District → City tree from
 * MySQL. Localities are served from the `areas` table (seeded once via
 * database/seeders/seed_areas_from_overpass.php) so normal traffic never
 * waits on an external API. A city that has no seeded areas yet ("cold")
 * falls back to a live Overpass fetch, which is persisted immediately so the
 * next request for that city is warm.
 */
class LocationService
{
    /** @var array<string,array{ts:int,data:array<int,string>}> */
    private static array $localityCache = [];
    private const CACHE_TTL_SECONDS = 300;

    public function __construct(
        private ?LocationRepository $repo = null,
        private ?NominatimClient $nominatim = null,
        private ?OverpassClient $overpass = null,
        private ?MasterLocationRepository $masterRepo = null,
    ) {
        $this->repo = $repo ?? new LocationRepository();
        $this->nominatim = $nominatim ?? new NominatimClient();
        $this->overpass = $overpass ?? new OverpassClient();
        $this->masterRepo = $masterRepo ?? new MasterLocationRepository();
    }

    public function states(): array
    {
        return $this->repo->allStates();
    }

    /**
     * Unified search across districts, cities and localities.
     * Empty query returns [] to avoid dumping the full table.
     */
    public function search(string $q, int $limit = 20): array
    {
        $q = trim($q);
        if (strlen($q) < 1) return [];
        $limit = max(1, min(50, $limit));
        return $this->repo->search($q, $limit);
    }

    public function districts(int $stateId): array
    {
        if ($stateId <= 0) throw new ApiException('Invalid state id', 422);
        return $this->repo->districtsByState($stateId);
    }

    /**
     * @return array{data:array,total:int,page:int,per_page:int}
     */
    public function cities(int $districtId, int $page, int $perPage): array
    {
        if ($districtId <= 0) throw new ApiException('Invalid district id', 422);
        $page = max(1, $page);
        $perPage = max(1, min(200, $perPage));
        $offset = ($page - 1) * $perPage;

        return [
            'data'     => $this->repo->citiesByDistrict($districtId, $perPage, $offset),
            'total'    => $this->repo->countCitiesByDistrict($districtId),
            'page'     => $page,
            'per_page' => $perPage,
        ];
    }

    /**
     * Fetch localities for a city. Fast path: read pre-seeded rows from the
     * `areas` table (populated by seed_areas_from_overpass.php). Cold path:
     * a city with zero seeded areas triggers a live Overpass fetch, persists
     * the result immediately so subsequent requests hit the fast path, and
     * falls back to Nominatim only if Overpass itself is unreachable.
     *
     * @return array{data:array<int,array{name:string}>,total:int,source:string,cached:bool}
     */
    public function localities(int $cityId, int $limit = 100): array
    {
        if ($cityId <= 0) throw new ApiException('Invalid city id', 422);

        $city = $this->repo->findCity($cityId);
        if (!$city) throw new ApiException('City not found', 404);

        $seeded = $this->repo->areasByCity($cityId, $limit);
        if ($seeded) {
            return [
                // id and name_ta are carried through: the hero-search locality
                // dropdown stores the area id and renders the Tamil name
                // alongside the English one. latitude/longitude let the map
                // pin recentre on the locality the poster picks — they are
                // NULL for the handful of areas seeded without coordinates,
                // and the client falls back to the city in that case.
                'data'   => array_map(static fn(array $a) => [
                    'id'        => $a['id'] ?? null,
                    'name'      => $a['name'],
                    'name_ta'   => $a['name_ta'] ?? null,
                    'latitude'  => isset($a['latitude']) ? (float) $a['latitude'] : null,
                    'longitude' => isset($a['longitude']) ? (float) $a['longitude'] : null,
                ], $seeded),
                'total'  => $this->repo->countAreasByCity($cityId),
                'source' => 'areas',
                'cached' => false,
            ];
        }

        // Cold city — nothing seeded yet. Serve live, but only hit the
        // external API once per TTL window even if several requests race in
        // (e.g. multiple dropdowns on the same page mounting at once).
        $key = $cityId . '|' . $limit;
        $now = time();
        $hit = self::$localityCache[$key] ?? null;
        if ($hit && ($now - $hit['ts']) < self::CACHE_TTL_SECONDS) {
            return [
                'data'   => array_map(static fn(string $n) => ['name' => $n], $hit['data']),
                'total'  => count($hit['data']),
                'source' => $hit['source'],
                'cached' => true,
            ];
        }

        [$names, $source] = $this->fetchLiveLocalities($city, $limit);
        self::$localityCache[$key] = ['ts' => $now, 'data' => $names, 'source' => $source];

        return [
            'data'   => array_map(static fn(string $n) => ['name' => $n], $names),
            'total'  => count($names),
            'source' => $source,
            'cached' => false,
        ];
    }

    /** @return array{0:array<int,string>,1:string} [names, source] */
    private function fetchLiveLocalities(array $city, int $limit): array
    {
        $lat = isset($city['latitude']) ? (float) $city['latitude'] : null;
        $lng = isset($city['longitude']) ? (float) $city['longitude'] : null;

        if ($lat !== null && $lng !== null) {
            try {
                $localities = $this->overpass->fetchLocalities($lat, $lng);
                $names = array_slice(array_map(static fn(array $l) => $l['name'], $localities), 0, $limit);

                // Persist so the next request for this city is a DB hit —
                // this is what actually eliminates the slow-per-click problem
                // for every city after the first person to search it.
                try {
                    $this->masterRepo->upsertAreasFromOverpass((int) $city['id'], $localities);
                } catch (\Throwable $e) {
                    Logger::error('Failed to persist cold-city Overpass results: ' . $e->getMessage());
                }

                return [$names, 'overpass'];
            } catch (\Throwable $e) {
                Logger::api('Overpass cold-city fetch failed, falling back to Nominatim: ' . $e->getMessage());
            }
        }

        $names = $this->nominatim->localities(
            (string) $city['name'],
            (string) ($city['district_name'] ?? ''),
            (string) ($city['state_name']    ?? 'Tamil Nadu'),
            (string) ($city['country']       ?? 'India'),
            $limit,
            $lat,
            $lng,
        );
        return [$names, 'nominatim'];
    }
}
