<?php

namespace App\Services;

use App\Core\ApiException;
use App\Core\Logger;

/**
 * Client for the free OpenStreetMap Nominatim Search API.
 *
 * Nominatim's /search is a geocoder — a plain `q=City,District,State,Country`
 * only returns the city itself, so it cannot enumerate localities. To pull
 * suburbs/neighbourhoods/villages we run multiple viewbox-bounded queries
 * (one per place type) around the city's bounding box, then extract locality
 * names from addressdetails (suburb / neighbourhood / quarter / village /
 * hamlet / city_district), dedupe and sort them alphabetically.
 *
 * Nominatim usage policy: max 1 req/sec, meaningful User-Agent required.
 */
class NominatimClient
{
    private const BASE_URL          = 'https://nominatim.openstreetmap.org/search';
    private const CONNECT_TIMEOUT   = 5;
    private const RESPONSE_TIMEOUT  = 20;
    private const BBOX_HALF_DEGREES = 0.10; // ~11 km each side
    private const QUERY_TERMS       = ['suburb', 'neighbourhood', 'village', 'hamlet'];

    private const LOCALITY_KEYS = [
        'suburb',
        'neighbourhood',
        'quarter',
        'village',
        'hamlet',
        'city_district',
    ];

    /** @var array<string,float> host => last-call unix seconds */
    private static array $lastCallByHost = [];

    /**
     * Fetch localities for a city, using a viewbox around the city coordinates.
     * When lat/lng missing, falls back to the plain q=City,District,State,Country
     * form (per spec) which will return {} for most cities but is at least
     * consistent with the documented endpoint.
     *
     * @return array<int,string> Sorted unique locality names.
     */
    public function localities(
        string $city,
        string $district,
        string $state = 'Tamil Nadu',
        string $country = 'India',
        int $limit = 100,
        ?float $lat = null,
        ?float $lng = null,
    ): array {
        $city     = trim($city);
        $district = trim($district);
        if ($city === '') throw new ApiException('City required', 422);

        $names = [];

        if ($lat !== null && $lng !== null) {
            // Viewbox: left, top, right, bottom (west, north, east, south)
            $viewbox = implode(',', [
                $lng - self::BBOX_HALF_DEGREES,
                $lat + self::BBOX_HALF_DEGREES,
                $lng + self::BBOX_HALF_DEGREES,
                $lat - self::BBOX_HALF_DEGREES,
            ]);
            foreach (self::QUERY_TERMS as $term) {
                $params = [
                    'q'              => $term,
                    'viewbox'        => $viewbox,
                    'bounded'        => 1,
                    'format'         => 'jsonv2',
                    'addressdetails' => 1,
                    'limit'          => max(1, min(50, (int) ceil($limit / count(self::QUERY_TERMS)))),
                ];
                $this->collect($params, $names);
            }
        }

        if (empty($names)) {
            // Documented spec fallback — may still return the city row only.
            $q = implode(',', array_filter([$city, $district, $state, $country]));
            $params = [
                'q'              => $q,
                'format'         => 'jsonv2',
                'addressdetails' => 1,
                'limit'          => max(1, min(100, $limit)),
            ];
            $this->collect($params, $names);
        }

        $out = array_values($names);
        sort($out, SORT_NATURAL | SORT_FLAG_CASE);
        return array_slice($out, 0, $limit);
    }

    /**
     * Runs one Nominatim search and merges any locality-tagged address values
     * into $names (keyed by lowercased name so duplicates collapse).
     *
     * @param array<string,mixed>   $params
     * @param array<string,string>  &$names
     */
    private function collect(array $params, array &$names): void
    {
        $url = self::BASE_URL . '?' . http_build_query($params, '', '&', PHP_QUERY_RFC3986);
        $this->throttle();
        [$body, $code, $err] = $this->httpGet($url);

        if ($err !== null) {
            Logger::error("Nominatim network error: {$err}");
            return;
        }
        if ($code !== 200) {
            Logger::error("Nominatim HTTP {$code}");
            return;
        }

        $data = json_decode((string) $body, true);
        if (!is_array($data)) return;

        foreach ($data as $row) {
            $addr = $row['address'] ?? [];
            foreach (self::LOCALITY_KEYS as $key) {
                if (!empty($addr[$key]) && is_string($addr[$key])) {
                    $name = trim($addr[$key]);
                    if ($name !== '') {
                        $names[strtolower($name)] = $name;
                    }
                }
            }
            // Nominatim also returns node results whose top-level `name` is the
            // locality itself when `class=place` — capture that too.
            $class = $row['class']       ?? '';
            $type  = $row['type']        ?? '';
            if ($class === 'place' && in_array($type, self::LOCALITY_KEYS, true)) {
                $name = trim((string) ($row['name'] ?? ''));
                if ($name !== '') $names[strtolower($name)] = $name;
            }
        }
    }

    private function throttle(): void
    {
        $host = parse_url(self::BASE_URL, PHP_URL_HOST) ?: 'nominatim';
        $last = self::$lastCallByHost[$host] ?? 0.0;
        $delta = microtime(true) - $last;
        if ($last > 0 && $delta < 1.1) {
            usleep((int) ((1.1 - $delta) * 1_000_000));
        }
        self::$lastCallByHost[$host] = microtime(true);
    }

    /** @return array{0:?string,1:int,2:?string} */
    private function httpGet(string $url): array
    {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => self::CONNECT_TIMEOUT,
            CURLOPT_TIMEOUT        => self::RESPONSE_TIMEOUT,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_HTTPHEADER     => [
                'User-Agent: RedHouse/1.0 (locality-lookup)',
                'Accept-Language: en',
            ],
        ]);
        $body = curl_exec($ch);
        $err  = curl_errno($ch) ? curl_error($ch) : null;
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        return [$body === false ? null : (string) $body, $code, $err];
    }
}
