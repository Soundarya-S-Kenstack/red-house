<?php

/**
 * Seeds the `cities` table with every real town/city/municipality within
 * ~45km of each district's headquarters, using the free Overpass API.
 *
 * Why this exists: every district previously had exactly ONE row in
 * `cities` — its headquarters town, from the original hand-entered seed.
 * That meant a district like Tiruchirappalli only ever offered
 * "Tiruchirappalli" as a city choice, when the district actually contains
 * dozens of towns (Lalgudi, Musiri, Manapparai, ...) each of which should
 * have its own localities underneath. This is the root cause of "several
 * towns exist under a district but only one is listed."
 *
 * Requires district coordinates — run seed_v6_backfill_district_coords.php
 * first if districts.latitude is still empty.
 *
 * Idempotent: matches existing rows by (district_id, osm_id, osm_type)
 * first, falling back to (district_id, slug). The pre-existing
 * headquarters-town row is matched by slug and only has its coordinates/OSM
 * identity backfilled — its name is never touched, since it may already
 * have properties/projects/areas attached to it.
 *
 * Usage:
 *   php database/seeders/seed_towns_from_overpass.php             # all districts
 *   php database/seeders/seed_towns_from_overpass.php --district=29 # single, for testing
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/bootstrap.php';

use App\Core\Database;
use App\Repositories\MasterLocationRepository;
use App\Services\OverpassClient;

$pdo = Database::connection();
$pdo->exec("SET NAMES utf8mb4");

$opts = getopt('', ['district::']);
$onlyDistrictId = isset($opts['district']) ? (int) $opts['district'] : null;

$sql = "SELECT id, name, latitude, longitude FROM districts
         WHERE deleted_at IS NULL AND latitude IS NOT NULL AND longitude IS NOT NULL";
$params = [];
if ($onlyDistrictId) {
    $sql .= " AND id = :id";
    $params['id'] = $onlyDistrictId;
}
$sql .= " ORDER BY name";

$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$districts = $stmt->fetchAll();

if (!$districts) {
    echo "No districts with coordinates found. Run seed_v6_backfill_district_coords.php first.\n";
    exit(1);
}

echo "== Seeding towns for " . count($districts) . " districts ==\n";

$overpass = new OverpassClient();
$repo = new MasterLocationRepository();

$totalInserted = 0;
$totalUpdated = 0;
$totalSkipped = 0;
$failed = [];

foreach ($districts as $i => $d) {
    $n = $i + 1;
    printf("[%d/%d] %s ... ", $n, count($districts), $d['name']);
    flush();

    try {
        $towns = $overpass->fetchTowns((float) $d['latitude'], (float) $d['longitude']);
        $result = $repo->upsertCitiesFromOverpass((int) $d['id'], $towns);
        $totalInserted += $result['inserted'];
        $totalUpdated += $result['updated'];
        $totalSkipped += $result['skipped'];
        printf(
            "%d found (+%d new, %d matched-existing, %d skipped)\n",
            count($towns),
            $result['inserted'],
            $result['updated'],
            $result['skipped']
        );
    } catch (\Throwable $e) {
        $failed[] = $d['name'];
        echo "FAILED: " . $e->getMessage() . "\n";
    }

    // Same pacing discipline as seed_areas_from_overpass.php — a 45km radius
    // query is heavier than the 12km locality one, so give the free public
    // instance a bit more breathing room between requests.
    if ($n < count($districts)) {
        sleep(3);
    }
}

echo "\n== Done ==\n";
printf("New towns: %d, Existing matched/backfilled: %d, Skipped: %d\n", $totalInserted, $totalUpdated, $totalSkipped);
if ($failed) {
    echo "Failed districts (retry with --district=<id>, or re-run later):\n";
    foreach ($failed as $f) {
        echo "  - {$f}\n";
    }
}
echo "\nNext step: run seed_areas_from_overpass.php again — the new towns have\n";
echo "no localities seeded yet (only the original 38 headquarters towns do).\n";
