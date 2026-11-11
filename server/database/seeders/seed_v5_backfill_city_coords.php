<?php

/**
 * Backfill latitude/longitude on cities that were seeded before v5 (legacy
 * seed had 38 rows, 1 per district, all without coordinates).
 *
 * Uses Nominatim search (1.1s throttle). Idempotent — skips rows already
 * populated. Marks source='nominatim' to distinguish from CSC-imported rows.
 *
 * Usage:  php database/seeders/seed_v5_backfill_city_coords.php
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/bootstrap.php';

use App\Core\Database;

$pdo = Database::connection();
$pdo->exec("SET NAMES utf8mb4");

$stmt = $pdo->query(
    "SELECT c.id, c.name AS city, d.name AS district
     FROM cities c
     JOIN districts d ON d.id = c.district_id
     WHERE c.latitude IS NULL AND c.deleted_at IS NULL"
);
$rows = $stmt->fetchAll();
echo "== Backfilling " . count($rows) . " cities ==\n";

$upd = $pdo->prepare(
    "UPDATE cities SET latitude = :lat, longitude = :lng, source = 'nominatim' WHERE id = :id"
);

$done = 0; $updated = 0; $missed = 0;
foreach ($rows as $r) {
    $done++;
    $q = urlencode("{$r['city']}, {$r['district']}, Tamil Nadu, India");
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
    if (!$hit) { $missed++; echo "  miss: {$r['city']} ({$r['district']})\n"; continue; }

    $upd->execute([
        'lat' => (float) $hit['lat'],
        'lng' => (float) $hit['lon'],
        'id'  => (int) $r['id'],
    ]);
    $updated++;
    if ($done % 10 === 0) printf("[%d/%d] updated=%d missed=%d\n", $done, count($rows), $updated, $missed);
}

printf("Done. updated=%d missed=%d\n", $updated, $missed);
