<?php

/**
 * Seeds the `areas` table (localities/neighbourhoods) for every city that has
 * coordinates, using the free OpenStreetMap Overpass API.
 *
 * Why this exists: the public site's locality autocomplete previously called
 * Overpass/Nominatim live on every city selection — slow (10-25s per city
 * under Overpass's shared public load) and it silently missed real localities
 * because the query only looked at OSM nodes, not ways/relations (see
 * OverpassClient::fetchLocalities()). Seeding once here means normal user
 * traffic just does an indexed `areas` lookup — instant, no external call.
 *
 * Idempotent: matches existing rows by (city_id, osm_id, osm_type) first,
 * falling back to (city_id, slug), so re-running later refreshes coordinates
 * / picks up new OSM data without creating duplicates.
 *
 * Usage:
 *   php database/seeders/seed_areas_from_overpass.php            # all cities with coords
 *   php database/seeders/seed_areas_from_overpass.php --city=17   # single city id, for testing
 *   php database/seeders/seed_areas_from_overpass.php --force     # re-seed cities that already have areas
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/bootstrap.php';

use App\Core\Database;
use App\Repositories\MasterLocationRepository;
use App\Services\OverpassClient;

$pdo = Database::connection();
$pdo->exec("SET NAMES utf8mb4");

$opts = getopt('', ['city::', 'force']);
$onlyCityId = isset($opts['city']) ? (int) $opts['city'] : null;
$force = isset($opts['force']);

$sql = "SELECT c.id, c.name, c.latitude, c.longitude, d.name AS district
          FROM cities c
          JOIN districts d ON d.id = c.district_id
         WHERE c.deleted_at IS NULL
           AND c.latitude IS NOT NULL
           AND c.longitude IS NOT NULL";
$params = [];
if ($onlyCityId) {
    $sql .= " AND c.id = :id";
    $params['id'] = $onlyCityId;
}
$sql .= " ORDER BY c.name";

$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$cities = $stmt->fetchAll();

if (!$cities) {
    echo "No cities with coordinates found" . ($onlyCityId ? " for city id {$onlyCityId}" : '') . ".\n";
    echo "Run seed_v5_backfill_city_coords.php first if this is a fresh database.\n";
    exit(1);
}

if (!$force) {
    $seededIds = $pdo->query("SELECT DISTINCT city_id FROM areas WHERE source = 'overpass'")
        ->fetchAll(\PDO::FETCH_COLUMN);
    $seededIds = array_flip($seededIds);
    $before = count($cities);
    $cities = array_values(array_filter($cities, fn($c) => !isset($seededIds[(int) $c['id']])));
    $skipped = $before - count($cities);
    if ($skipped > 0) {
        echo "Skipping {$skipped} already-seeded cities (use --force to re-seed).\n";
    }
}

echo "== Seeding localities for " . count($cities) . " cities ==\n";

$overpass = new OverpassClient();
$repo = new MasterLocationRepository();

$totalInserted = 0;
$totalUpdated = 0;
$totalSkipped = 0;
$failed = [];

foreach ($cities as $i => $city) {
    $n = $i + 1;
    $label = "{$city['name']} ({$city['district']})";
    printf("[%d/%d] %s ... ", $n, count($cities), $label);
    flush();

    try {
        $localities = $overpass->fetchLocalities((float) $city['latitude'], (float) $city['longitude']);
        $result = $repo->upsertAreasFromOverpass((int) $city['id'], $localities);
        $totalInserted += $result['inserted'];
        $totalUpdated += $result['updated'];
        $totalSkipped += $result['skipped'];
        printf(
            "%d found (+%d new, %d updated, %d skipped)\n",
            count($localities),
            $result['inserted'],
            $result['updated'],
            $result['skipped']
        );
    } catch (\Throwable $e) {
        $failed[] = $label;
        echo "FAILED: " . $e->getMessage() . "\n";
    }

    // Be a good citizen of the free public Overpass instance — a burst of
    // 38+ back-to-back 12km queries without pacing is exactly the kind of
    // load pattern that gets an IP throttled.
    if ($n < count($cities)) {
        sleep(2);
    }
}

echo "\n== Done ==\n";
printf("Inserted: %d, Updated: %d, Skipped: %d\n", $totalInserted, $totalUpdated, $totalSkipped);
if ($failed) {
    echo "Failed cities (retry with --city=<id>, or re-run the whole script later):\n";
    foreach ($failed as $f) {
        echo "  - {$f}\n";
    }
}
