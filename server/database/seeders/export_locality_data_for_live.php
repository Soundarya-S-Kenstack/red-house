<?php

/**
 * Generates an ID-agnostic SQL import for the live database, capturing what
 * seed_v6_backfill_district_coords.php + seed_towns_from_overpass.php +
 * cleanup_cities_data_quality.php + seed_areas_from_overpass.php produced in
 * this local dev database.
 *
 * Every statement resolves district_id/city_id via a subquery matched on
 * NAME (district name, or city name + district name) rather than embedding
 * this dev database's raw auto-increment IDs — the live DB's IDs for the
 * same districts/cities are almost certainly different, since it has its
 * own history of properties/projects created against them. Matching by name
 * plus ON DUPLICATE KEY UPDATE makes the generated file safe to import even
 * if the live DB's row set has already diverged, and safe to re-run.
 *
 * Appends to the header already written in
 * database/migrations/schema_v14_live_locality_data.sql — run this script,
 * don't hand-edit the generated sections.
 *
 * Usage: php database/seeders/export_locality_data_for_live.php
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/bootstrap.php';

use App\Core\Database;

$pdo = Database::connection();
$pdo->exec("SET NAMES utf8mb4");

$outPath = dirname(__DIR__) . '/migrations/schema_v14_live_locality_data.sql';
$header = file_get_contents($outPath);
// Keep only the header comment block written by hand; regenerate everything after it.
$headerEnd = strpos($header, "USE cholan_properties;");
$header = substr($header, 0, $headerEnd) . "USE cholan_properties;\n\n";

$sql = fopen('php://temp', 'w+');

function esc(PDO $pdo, ?string $v): string
{
    return $v === null ? 'NULL' : $pdo->quote($v);
}
function numOrNull($v): string
{
    return $v === null ? 'NULL' : (string) $v;
}

// ----------------------------------------------------------------------------
// 1. District coordinates
// ----------------------------------------------------------------------------
fwrite($sql, "-- ----------------------------------------------------------------------------\n");
fwrite($sql, "-- 1. District coordinates\n");
fwrite($sql, "-- ----------------------------------------------------------------------------\n");
$districts = $pdo->query("SELECT name, latitude, longitude FROM districts WHERE latitude IS NOT NULL ORDER BY name")->fetchAll();
foreach ($districts as $d) {
    fwrite($sql, sprintf(
        "UPDATE districts SET latitude = %s, longitude = %s WHERE name = %s;\n",
        numOrNull($d['latitude']), numOrNull($d['longitude']), esc($pdo, $d['name'])
    ));
}
fwrite($sql, "\n");

// ----------------------------------------------------------------------------
// 2. Cities — matched to their district by district NAME
// ----------------------------------------------------------------------------
fwrite($sql, "-- ----------------------------------------------------------------------------\n");
fwrite($sql, "-- 2. Cities (district resolved by name — not this dev DB's district_id)\n");
fwrite($sql, "-- ----------------------------------------------------------------------------\n");
$cities = $pdo->query("
    SELECT c.name, c.slug, c.latitude, c.longitude, c.source, c.osm_id, c.osm_type, d.name AS district_name
      FROM cities c
      JOIN districts d ON d.id = c.district_id
     WHERE c.deleted_at IS NULL
     ORDER BY d.name, c.name
")->fetchAll();

foreach ($cities as $c) {
    fwrite($sql, sprintf(
        "INSERT INTO cities (district_id, name, slug, latitude, longitude, source, osm_id, osm_type, created_at)\n" .
        "SELECT id, %s, %s, %s, %s, %s, %s, %s, NOW() FROM districts WHERE name = %s\n" .
        "ON DUPLICATE KEY UPDATE latitude = VALUES(latitude), longitude = VALUES(longitude), " .
        "osm_id = VALUES(osm_id), osm_type = VALUES(osm_type), updated_at = NOW();\n",
        esc($pdo, $c['name']),
        esc($pdo, $c['slug']),
        numOrNull($c['latitude']),
        numOrNull($c['longitude']),
        esc($pdo, $c['source']),
        numOrNull($c['osm_id']),
        esc($pdo, $c['osm_type']),
        esc($pdo, $c['district_name'])
    ));
}
fwrite($sql, "\n");
echo "Cities: " . count($cities) . " rows\n";

// ----------------------------------------------------------------------------
// 3. Areas — matched to their city by (city NAME + district NAME), since
//    city names alone aren't unique across districts (e.g. two "Alangayam"s).
// ----------------------------------------------------------------------------
fwrite($sql, "-- ----------------------------------------------------------------------------\n");
fwrite($sql, "-- 3. Areas / localities (city resolved by name + district name)\n");
fwrite($sql, "-- ----------------------------------------------------------------------------\n");
$areas = $pdo->query("
    SELECT a.name, a.slug, a.latitude, a.longitude, a.source, a.osm_id, a.osm_type,
           c.name AS city_name, d.name AS district_name
      FROM areas a
      JOIN cities c ON c.id = a.city_id
      JOIN districts d ON d.id = c.district_id
     WHERE a.deleted_at IS NULL
     ORDER BY d.name, c.name, a.name
")->fetchAll();

foreach ($areas as $a) {
    fwrite($sql, sprintf(
        "INSERT INTO areas (city_id, name, slug, latitude, longitude, source, osm_id, osm_type, created_at)\n" .
        "SELECT c.id, %s, %s, %s, %s, %s, %s, %s, NOW() FROM cities c JOIN districts d ON d.id = c.district_id\n" .
        " WHERE c.name = %s AND d.name = %s\n" .
        "ON DUPLICATE KEY UPDATE latitude = VALUES(latitude), longitude = VALUES(longitude), " .
        "osm_id = VALUES(osm_id), osm_type = VALUES(osm_type), updated_at = NOW();\n",
        esc($pdo, $a['name']),
        esc($pdo, $a['slug']),
        numOrNull($a['latitude']),
        numOrNull($a['longitude']),
        esc($pdo, $a['source']),
        numOrNull($a['osm_id']),
        esc($pdo, $a['osm_type']),
        esc($pdo, $a['city_name']),
        esc($pdo, $a['district_name'])
    ));
}
fwrite($sql, "\n");
echo "Areas: " . count($areas) . " rows\n";

// ----------------------------------------------------------------------------
// Write out
// ----------------------------------------------------------------------------
rewind($sql);
$body = stream_get_contents($sql);
fclose($sql);

file_put_contents($outPath, $header . $body);
$bytes = filesize($outPath);
printf("\nWrote %s (%.1f KB)\n", $outPath, $bytes / 1024);
