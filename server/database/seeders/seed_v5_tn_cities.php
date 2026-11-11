<?php

/**
 * Seeds TN cities from the countries-states-cities dataset and resolves each
 * city's district via Nominatim reverse geocoding.
 *
 * Steps:
 *   1. Read dataset JSON from storage/tmp/csc.json (download once, see README).
 *   2. Extract all 350 Tamil Nadu cities.
 *   3. For each city hit Nominatim reverse (1 req/sec per usage policy) and
 *      resolve the district (address.state_district / county / suburb).
 *   4. Upsert district (state_id = 1) + insert city under it with lat/lng.
 *
 * Idempotent: existing city rows (matched by city_id + name) are skipped.
 *
 * Usage:  php database/seeders/seed_v5_tn_cities.php
 * Long-running (~6 min). Use --limit=N to stop early during dev.
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/bootstrap.php';

use App\Core\Database;

$pdo = Database::connection();
$pdo->exec("SET NAMES utf8mb4");

$args = [];
foreach ($argv as $a) {
    if (str_starts_with($a, '--limit=')) $args['limit'] = (int) substr($a, 8);
}
$limit = $args['limit'] ?? 0;

$csvPath = dirname(__DIR__, 2) . '/storage/tmp/csc.json';
if (!is_file($csvPath)) {
    fwrite(STDERR, "Missing $csvPath. Download once:\n");
    fwrite(STDERR, "  curl -o storage/tmp/csc.json https://raw.githubusercontent.com/dr5hn/countries-states-cities-database/master/json/countries+states+cities.json\n");
    exit(1);
}

echo "== TN cities seeder ==\n";

$raw = json_decode(file_get_contents($csvPath), true);
if (!is_array($raw)) {
    fwrite(STDERR, "Failed to parse csc.json\n");
    exit(1);
}

$cities = [];
foreach ($raw as $c) {
    if (($c['iso2'] ?? '') !== 'IN') continue;
    foreach ($c['states'] as $s) {
        if (($s['iso2'] ?? '') !== 'TN' && ($s['name'] ?? '') !== 'Tamil Nadu') continue;
        $cities = $s['cities'] ?? [];
        break 2;
    }
}
echo "Loaded " . count($cities) . " TN cities from dataset\n";
unset($raw);

if ($limit > 0) $cities = array_slice($cities, 0, $limit);

$slugify = static function (string $s): string {
    $s = strtolower(trim($s));
    $s = preg_replace('/[^a-z0-9]+/', '-', $s);
    return trim($s, '-');
};

$districtStmt = $pdo->prepare(
    "INSERT INTO districts (state_id, name, slug) VALUES (1, :n, :sl)
     ON DUPLICATE KEY UPDATE name = VALUES(name)"
);
$findDistrictStmt = $pdo->prepare("SELECT id FROM districts WHERE state_id = 1 AND name = :n LIMIT 1");
$findCityStmt = $pdo->prepare("SELECT id FROM cities WHERE district_id = :d AND name = :n LIMIT 1");
$cityStmt = $pdo->prepare(
    "INSERT INTO cities (district_id, name, slug, latitude, longitude, source)
     VALUES (:d, :n, :sl, :lat, :lng, 'csc')"
);

$reverseCache = [];
$resolveDistrict = function (float $lat, float $lng) use (&$reverseCache): ?string {
    $key = round($lat, 3) . ',' . round($lng, 3);
    if (isset($reverseCache[$key])) return $reverseCache[$key];

    $url = "https://nominatim.openstreetmap.org/reverse?format=json&lat=$lat&lon=$lng&zoom=8&addressdetails=1";
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_HTTPHEADER => ['User-Agent: CholanProperties/1.0 (seeder)'],
    ]);
    $body = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    usleep(1_100_000); // 1.1s per Nominatim ToS

    if ($code !== 200 || !$body) return $reverseCache[$key] = null;
    $data = json_decode($body, true);
    $addr = $data['address'] ?? [];
    $d = $addr['state_district'] ?? $addr['county'] ?? $addr['district'] ?? null;
    if ($d) {
        $d = preg_replace('/\s+District$/i', '', $d);
    }
    return $reverseCache[$key] = $d;
};

$total = count($cities);
$done = 0; $inserted = 0; $skipped = 0; $unresolved = 0;

foreach ($cities as $city) {
    $done++;
    $name = trim($city['name']);
    $lat = (float) $city['latitude'];
    $lng = (float) $city['longitude'];

    $district = $resolveDistrict($lat, $lng);
    if (!$district) {
        $district = 'Unassigned';
        $unresolved++;
    }

    $districtStmt->execute(['n' => $district, 'sl' => $slugify($district)]);
    $findDistrictStmt->execute(['n' => $district]);
    $districtId = (int) ($findDistrictStmt->fetchColumn() ?: 0);
    if (!$districtId) continue;

    $findCityStmt->execute(['d' => $districtId, 'n' => $name]);
    if ($findCityStmt->fetchColumn()) { $skipped++; continue; }

    $cityStmt->execute([
        'd' => $districtId,
        'n' => $name,
        'sl' => $slugify($name),
        'lat' => $lat,
        'lng' => $lng,
    ]);
    $inserted++;

    if ($done % 25 === 0) {
        printf("[%d/%d] inserted=%d skipped=%d unresolved=%d\n",
            $done, $total, $inserted, $skipped, $unresolved);
    }
}

printf("\nDone. total=%d inserted=%d skipped=%d unresolved=%d\n",
    $total, $inserted, $skipped, $unresolved);
