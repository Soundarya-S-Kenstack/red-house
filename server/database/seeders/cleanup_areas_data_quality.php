<?php

/**
 * One-time data-quality cleanup for the `areas` table after the Overpass
 * seeding pass (seed_areas_from_overpass.php).
 *
 * Fixes two problems found by inspection:
 *
 * 1. Duplicate localities: the original hand-entered seed rows used slugs
 *    like "adyar-3" (name + city id) to dodge collisions before Overpass
 *    existed. Overpass-sourced rows use the natural slug ("adyar"), so the
 *    upsert's slug-match fallback never caught these — both rows survived.
 *    Fix: for every (city_id, name) pair that exists in both a legacy row
 *    and an Overpass row, repoint any properties/projects referencing the
 *    legacy row's area_id to the Overpass row, then delete the legacy row.
 *
 * 2. Junk localities: Overpass returned "CMWSSB Division N" entries for
 *    Chennai — Chennai Metro Water Board administrative zones tagged
 *    place=neighbourhood by some OSM contributor, not real place names
 *    anyone searches by. Deleted outright (nothing references them).
 *
 * 3. Diacritic duplicates: a handful of OSM nodes exist twice for the same
 *    place — once with plain ASCII (e.g. "Karumbakkam") and once with a
 *    Tamil-transliteration diacritic ("Karumbākkam") — distinct osm_ids that
 *    MySQL's default accent-insensitive collation treats as equal. Keeps the
 *    plain-ASCII row (easier to type/search), deletes the diacritic twin.
 *
 * Usage: php database/seeders/cleanup_areas_data_quality.php [--dry-run]
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/bootstrap.php';

use App\Core\Database;

$pdo = Database::connection();
$pdo->exec("SET NAMES utf8mb4");

$dryRun = in_array('--dry-run', $argv, true);
echo $dryRun ? "== DRY RUN — no changes will be made ==\n\n" : "== Cleaning up areas table ==\n\n";

// ---------------------------------------------------------------------
// 1. Merge legacy-seed duplicates into their Overpass-sourced twin.
// ---------------------------------------------------------------------
$dupes = $pdo->query("
    SELECT s.id AS legacy_id, o.id AS canonical_id, s.name, s.city_id
      FROM areas s
      JOIN areas o ON o.city_id = s.city_id AND o.name = s.name AND o.source = 'overpass'
     WHERE s.source != 'overpass'
")->fetchAll();

echo "Found " . count($dupes) . " legacy rows duplicating an Overpass row.\n";

$repointStmtProps = $pdo->prepare("UPDATE properties SET area_id = :new WHERE area_id = :old");
$repointStmtProjects = $pdo->prepare("UPDATE projects SET area_id = :new WHERE area_id = :old");
$deleteStmt = $pdo->prepare("DELETE FROM areas WHERE id = :id");

$merged = 0;
foreach ($dupes as $d) {
    $legacyId = (int) $d['legacy_id'];
    $canonicalId = (int) $d['canonical_id'];

    if ($dryRun) {
        echo "  would merge #{$legacyId} ({$d['name']}, city {$d['city_id']}) -> #{$canonicalId}\n";
        continue;
    }

    $repointStmtProps->execute(['new' => $canonicalId, 'old' => $legacyId]);
    $propsMoved = $repointStmtProps->rowCount();
    $repointStmtProjects->execute(['new' => $canonicalId, 'old' => $legacyId]);
    $projectsMoved = $repointStmtProjects->rowCount();
    $deleteStmt->execute(['id' => $legacyId]);

    $merged++;
    if ($propsMoved || $projectsMoved) {
        echo "  merged #{$legacyId} -> #{$canonicalId} ({$d['name']}) — repointed {$propsMoved} properties, {$projectsMoved} projects\n";
    }
}
echo "Merged: {$merged}\n\n";

// ---------------------------------------------------------------------
// 2. Purge junk localities (utility-board zones, not real place names).
// ---------------------------------------------------------------------
$junkPatterns = ['CMWSSB%'];
$totalJunk = 0;
foreach ($junkPatterns as $pattern) {
    $count = (int) $pdo->query(
        "SELECT COUNT(*) FROM areas WHERE name LIKE " . $pdo->quote($pattern)
    )->fetchColumn();
    echo "Pattern '{$pattern}': {$count} rows" . ($dryRun ? " (dry run, not deleted)\n" : "\n");
    if (!$dryRun && $count > 0) {
        $pdo->exec("DELETE FROM areas WHERE name LIKE " . $pdo->quote($pattern));
    }
    $totalJunk += $count;
}
echo "Junk removed: " . ($dryRun ? 0 : $totalJunk) . "\n\n";

// ---------------------------------------------------------------------
// 3. Diacritic duplicates — same city + accent-insensitive-equal name,
//    two different osm_ids. Keep the plain-ASCII spelling.
// ---------------------------------------------------------------------
$diacriticPairs = $pdo->query("
    SELECT a.id AS ascii_id, a.name AS ascii_name, b.id AS accented_id, b.name AS accented_name
      FROM areas a
      JOIN areas b ON b.city_id = a.city_id
                  AND b.name = a.name COLLATE utf8mb4_general_ci
                  AND b.id != a.id
                  AND b.name REGEXP '[^\\\\x00-\\\\x7F]'
     WHERE a.name REGEXP '^[\\\\x00-\\\\x7F]+\$'
")->fetchAll();

echo "Found " . count($diacriticPairs) . " diacritic-duplicate pairs.\n";

$deleted = 0;
foreach ($diacriticPairs as $pair) {
    if ($dryRun) {
        echo "  would delete #{$pair['accented_id']} ({$pair['accented_name']}) — keeping #{$pair['ascii_id']} ({$pair['ascii_name']})\n";
        continue;
    }
    $deleteStmt->execute(['id' => (int) $pair['accented_id']]);
    $deleted++;
    echo "  deleted #{$pair['accented_id']} ({$pair['accented_name']}) — kept #{$pair['ascii_id']} ({$pair['ascii_name']})\n";
}
echo "Diacritic duplicates removed: " . ($dryRun ? 0 : $deleted) . "\n\n";

$remaining = (int) $pdo->query("SELECT COUNT(*) FROM areas")->fetchColumn();
echo "Areas remaining: {$remaining}\n";
