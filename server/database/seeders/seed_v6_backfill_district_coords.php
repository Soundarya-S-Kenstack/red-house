<?php

/**
 * Backfill latitude/longitude on districts (never populated — only cities
 * got coordinates in v5). Needed as the centroid for seed_towns_from_overpass.php,
 * which finds every town/city within ~40km of each district's headquarters.
 *
 * Uses Nominatim search (1.1s throttle), same pattern as
 * seed_v5_backfill_city_coords.php. Idempotent — skips rows already populated.
 *
 * Usage:  php database/seeders/seed_v6_backfill_district_coords.php
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/bootstrap.php';

use App\Core\Database;

$pdo = Database::connection();
$pdo->exec("SET NAMES utf8mb4");

$stmt = $pdo->query(
    "SELECT id, name FROM districts WHERE latitude IS NULL AND deleted_at IS NULL"
);
$rows = $stmt->fetchAll();
echo "== Backfilling " . count($rows) . " districts ==\n";

$upd = $pdo->prepare(
    "UPDATE districts SET latitude = :lat, longitude = :lng WHERE id = :id"
);

$done = 0; $updated = 0; $missed = 0;
foreach ($rows as $r) {
    $done++;
    $q = urlencode("{$r['name']} District, Tamil Nadu, India");
    $url = "https://nominatim.openstreetmap.org/search?format=json&limit=1&q={$q}";

    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_HTTPHEADER => ['User-Agent: CholanProperties/1.0 (backfill)'],
    ]);
    $body = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    usleep(1_100_000);

    $data = ($code === 200 && $body) ? json_decode($body, true) : [];
    $hit = $data[0] ?? null;
    if (!$hit) { $missed++; echo "  miss: {$r['name']}\n"; continue; }

    $upd->execute([
        'lat' => (float) $hit['lat'],
        'lng' => (float) $hit['lon'],
        'id'  => (int) $r['id'],
    ]);
    $updated++;
    if ($done % 10 === 0) printf("[%d/%d] updated=%d missed=%d\n", $done, count($rows), $updated, $missed);
}

printf("Done. updated=%d missed=%d\n", $updated, $missed);
