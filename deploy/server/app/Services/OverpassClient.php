<?php

namespace App\Services;

use App\Core\ApiException;
use App\Core\Logger;

/**
 * Thin client for the free OpenStreetMap Overpass API.
 *
 * Fetches suburbs/neighbourhoods/villages/residential areas within a bounding
 * radius around a given lat/lng. Returns deduped list of localities.
 */
class OverpassClient
{
    private const ENDPOINTS = [
        'https://overpass-api.de/api/interpreter',
        'https://overpass.kumi.systems/api/interpreter',
        'https://z.overpass-api.de/api/interpreter',
    ];
    private const RADIUS_METERS = 12000;
    private const DISTRICT_RADIUS_METERS = 45000;
    // Overpass query timeout must stay comfortably under the curl timeout,
    // or a server that's about to respond gets killed client-side first.
    private const QUERY_TIMEOUT_SECONDS = 45;
    private const CURL_TIMEOUT = 60;

    /**
     * @return array<int,array{name:string,name_ta:?string,lat:?float,lng:?float,osm_id:int,osm_type:string,place:string}>
     */
    public function fetchLocalities(float $lat, float $lng, int $radiusMeters = self::RADIUS_METERS): array
    {
        // nwr (node+way+relation) with "out center" is required — most named
        // suburbs/neighbourhoods in OSM are mapped as ways/relations (area
        // outlines) rather than a single node, so a node-only query silently
        // drops the majority of real localities. place=locality is included
        // too since that's the tag OSM contributors use for small informal
        // named areas (exactly the "Kajamalai"-style names we want).
        return $this->query(
            'nwr["place"~"^(suburb|neighbourhood|quarter|locality|village|hamlet|town)$"](around:{RADIUS},{LAT},{LNG});',
            $lat,
            $lng,
            $radiusMeters
        );
    }

    /**
     * Towns/cities/municipalities within a district — used to discover the
     * real settlements a district contains beyond just its headquarters
     * town (the only "city" a district previously had a row for).
     *
     * @return array<int,array{name:string,name_ta:?string,lat:?float,lng:?float,osm_id:int,osm_type:string,place:string}>
     */
    public function fetchTowns(float $lat, float $lng, int $radiusMeters = self::DISTRICT_RADIUS_METERS): array
    {
        return $this->query(
            'nwr["place"~"^(city|town|municipality)$"](around:{RADIUS},{LAT},{LNG});',
            $lat,
            $lng,
            $radiusMeters
        );
    }

    /** @return array<int,array{name:string,name_ta:?string,lat:?float,lng:?float,osm_id:int,osm_type:string,place:string}> */
    private function query(string $filterTemplate, float $lat, float $lng, int $radiusMeters): array
    {
        $qt = self::QUERY_TIMEOUT_SECONDS;
        $filter = strtr($filterTemplate, ['{RADIUS}' => (string) $radiusMeters, '{LAT}' => (string) $lat, '{LNG}' => (string) $lng]);
        $query = <<<QUERY
[out:json][timeout:{$qt}];
(
  {$filter}
);
out center tags;
QUERY;

        $lastError = null;
        foreach (self::ENDPOINTS as $endpoint) {
            for ($attempt = 1; $attempt <= 2; $attempt++) {
                try {
                    $body = $this->post($endpoint, $query);
                    $data = json_decode($body, true);
                    if (!is_array($data) || !isset($data['elements'])) {
                        throw new \RuntimeException('Malformed Overpass response');
                    }
                    return $this->normalize($data['elements']);
                } catch (\Throwable $e) {
                    $lastError = $e;
                    Logger::api("Overpass endpoint failed {$endpoint} (attempt {$attempt}): " . $e->getMessage());
                    // A busy/rate-limited server (HTTP 429/504) is often fine a
                    // couple seconds later — a fast retry beats jumping straight
                    // to a different mirror with a cold cache.
                    if ($attempt === 1) usleep(800_000);
                }
            }
        }

        Logger::error('Overpass API unreachable after retries: ' . ($lastError?->getMessage() ?? 'unknown error'));
        throw new ApiException('Overpass API unreachable. Please retry later.', 502);
    }

    private function post(string $url, string $query): string
    {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_POSTFIELDS     => http_build_query(['data' => $query]),
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT        => self::CURL_TIMEOUT,
            CURLOPT_HTTPHEADER     => ['User-Agent: RedHouse/1.0'],
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_ENCODING       => '', // ask for gzip/deflate — these responses can be several MB uncompressed
        ]);
        $body = curl_exec($ch);
        $err  = curl_errno($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($err || $body === false) {
            throw new \RuntimeException("curl error {$err}");
        }
        if ($code !== 200) {
            throw new \RuntimeException("HTTP {$code}");
        }
        return (string) $body;
    }

    /** @return array<int,array{name:string,name_ta:?string,lat:?float,lng:?float,osm_id:int,osm_type:string,place:string}> */
    private function normalize(array $elements): array
    {
        $seen = [];
        $out = [];
        foreach ($elements as $el) {
            $tags = $el['tags'] ?? [];
            $name = $tags['name:en'] ?? $tags['name'] ?? null;
            if (!$name) continue;
            $name = trim($name);
            if ($name === '') continue;

            // OSM carries the Tamil name under `name:ta` for most Tamil Nadu
            // places. It was previously discarded, which is why every seeded
            // area row has a NULL name_ta and localities render English-only.
            $nameTa = isset($tags['name:ta']) ? trim((string) $tags['name:ta']) : '';
            // `name` is the local-language name in OSM, so when the English
            // name came from `name:en` a non-ASCII `name` is the Tamil one.
            if ($nameTa === '' && isset($tags['name:en'], $tags['name'])) {
                $local = trim((string) $tags['name']);
                if ($local !== '' && preg_match('/\p{Tamil}/u', $local)) {
                    $nameTa = $local;
                }
            }

            $key = strtolower($name);
            if (isset($seen[$key])) continue;
            $seen[$key] = true;

            // Nodes carry lat/lon directly; ways/relations only get a
            // computed centroid when the query used "out center", under
            // $el['center']['lat']/['lon'] instead.
            $lat = $el['lat'] ?? $el['center']['lat'] ?? null;
            $lng = $el['lon'] ?? $el['center']['lon'] ?? null;

            $out[] = [
                'name'     => $name,
                'name_ta'  => $nameTa !== '' ? $nameTa : null,
                'lat'      => $lat !== null ? (float) $lat : null,
                'lng'      => $lng !== null ? (float) $lng : null,
                'osm_id'   => (int) ($el['id'] ?? 0),
                'osm_type' => (string) ($el['type'] ?? 'node'),
                'place'    => $tags['place'] ?? 'unknown',
            ];
        }
        usort($out, static fn(array $a, array $b) => strcasecmp($a['name'], $b['name']));
        return $out;
    }
}
