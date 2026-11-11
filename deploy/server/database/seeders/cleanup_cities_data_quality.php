<?php

/**
 * Merges duplicate `cities` rows created by seed_towns_from_overpass.php.
 *
 * Same root cause as cleanup_areas_data_quality.php: the original 38
 * district-headquarters rows use legacy slugs like "tiruchirappalli-29"
 * (name + district id, to dodge collisions before Overpass existed), while
 * the new Overpass-sourced row for that same town uses the natural slug
 * ("tiruchirappalli") — so upsertCitiesFromOverpass()'s slug-fallback match
 * never caught it, and both rows survived as separate cities.
 *
 * For every (district_id, name) pair present in both a legacy row and an
 * Overpass row: repoint every areas/properties/projects/products/services
 * row referencing the legacy city_id to the Overpass row, then delete the
 * legacy row.
 *
 * Run this AFTER seed_towns_from_overpass.php and BEFORE re-running
 * seed_areas_from_overpass.php (so localities attach to the correct,
 * surviving city row).
 *
 * Usage: php database/seeders/cleanup_cities_data_quality.php [--dry-run]
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/bootstrap.php';

use App\Core\Database;

$pdo = Database::connection();
$pdo->exec("SET NAMES utf8mb4");

$dryRun = in_array('--dry-run', $argv, true);
echo $dryRun ? "== DRY RUN — no changes will be made ==\n\n" : "== Cleaning up cities table ==\n\n";

$dupes = $pdo->query("
    SELECT s.id AS legacy_id, o.id AS canonical_id, s.name, s.district_id
      FROM cities s
      JOIN cities o ON o.district_id = s.district_id AND o.name = s.name AND o.source = 'overpass'
     WHERE s.source != 'overpass'
")->fetchAll();

echo "Found " . count($dupes) . " legacy city rows duplicating an Overpass row.\n";

$tables = ['areas', 'properties', 'projects', 'products', 'services'];
$repointStmts = [];
foreach ($tables as $t) {
    $repointStmts[$t] = $pdo->prepare("UPDATE {$t} SET city_id = :new WHERE city_id = :old");
}
$deleteStmt = $pdo->prepare("DELETE FROM cities WHERE id = :id");

$merged = 0;
foreach ($dupes as $d) {
    $legacyId = (int) $d['legacy_id'];
    $canonicalId = (int) $d['canonical_id'];

    if ($dryRun) {
        echo "  would merge #{$legacyId} ({$d['name']}, district {$d['district_id']}) -> #{$canonicalId}\n";
        continue;
    }

    $moved = [];
    foreach ($tables as $t) {
        $repointStmts[$t]->execute(['new' => $canonicalId, 'old' => $legacyId]);
        $count = $repointStmts[$t]->rowCount();
        if ($count > 0) $moved[] = "{$count} {$t}";
    }
    $deleteStmt->execute(['id' => $legacyId]);

    $merged++;
    $movedStr = $moved ? ' — repointed ' . implode(', ', $moved) : '';
    echo "  merged #{$legacyId} -> #{$canonicalId} ({$d['name']}){$movedStr}\n";
}
echo "Merged: {$merged}\n\n";

$remaining = (int) $pdo->query("SELECT COUNT(*) FROM cities")->fetchColumn();
echo "Cities remaining: {$remaining}\n";
