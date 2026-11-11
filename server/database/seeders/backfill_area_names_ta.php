<?php
/**
 * Backfills `areas.name_ta` from OpenStreetMap.
 *
 * Every area row was imported by seed_areas_from_overpass.php, which read only
 * `name:en`/`name` and discarded `name:ta` — so all 6,043 localities have a
 * NULL Tamil name and render English-only in the bilingual UI. OverpassClient
 * now captures the tag for future fetches; this script fills in the rows that
 * were already imported.
 *
 * Rows are matched by their stored `osm_id`/`osm_type`, so a name is only ever
 * written to the exact OSM object it came from — no fuzzy name matching.
 *
 * Idempotent and resumable: only rows whose name_ta IS NULL are queried, so
 * re-running picks up where an interrupted run stopped. Overpass is asked in
 * batches with a pause between them to stay well inside its fair-use limits.
 *
 * Usage:  php server/database/seeders/backfill_area_names_ta.php [--limit=N] [--dry-run]
 */

require __DIR__ . '/../../bootstrap.php';

use App\Core\Database;

const BATCH_SIZE = 250;      // OSM ids per Overpass request
const SLEEP_SECONDS = 2;     // courtesy pause between requests

$args = $argv ?? [];
$dryRun = in_array('--dry-run', $args, true);
$limit = 0;
foreach ($args as $a) {
    if (preg_match('/^--limit=(\d+)$/', $a, $m)) $limit = (int) $m[1];
}

$db = Database::connection();

$sql = "SELECT id, osm_id, osm_type, name
          FROM areas
         WHERE deleted_at IS NULL
           AND (name_ta IS NULL OR name_ta = '')
           AND osm_id IS NOT NULL
      ORDER BY id";
if ($limit > 0) $sql .= " LIMIT $limit";
$rows = $db->query($sql)->fetchAll();

$total = count($rows);
echo "Areas needing a Tamil name: $total\n";
if (!$total) { echo "Nothing to do.\n"; exit(0); }

$update = $db->prepare("UPDATE areas SET name_ta = :ta, updated_at = NOW() WHERE id = :id");

$batches = array_chunk($rows, BATCH_SIZE);
$filled = 0;
$noTamil = 0;

foreach ($batches as $i => $batch) {
    // Overpass lets us ask for many objects at once by id, grouped by type.
    $byType = [];
    foreach ($batch as $r) {
        $byType[$r['osm_type'] ?: 'node'][] = (int) $r['osm_id'];
    }
    $parts = [];
    foreach ($byType as $type => $ids) {
        $parts[] = sprintf('%s(id:%s);', $type, implode(',', $ids));
    }
    $query = "[out:json][timeout:120];(" . implode('', $parts) . ");out tags;";

    $json = overpassPost($query);
    if ($json === null) {
        fwrite(STDERR, sprintf("  batch %d/%d: request failed, skipping\n", $i + 1, count($batches)));
        continue;
    }

    // OSM id+type -> Tamil name, for the rows in this batch.
    $tamil = [];
    foreach (($json['elements'] ?? []) as $el) {
        $tags = $el['tags'] ?? [];
        $ta = isset($tags['name:ta']) ? trim((string) $tags['name:ta']) : '';
        // Fall back to `name` when it is written in Tamil script — OSM stores
        // the local-language name there and the English one in `name:en`.
        if ($ta === '' && isset($tags['name:en'], $tags['name'])) {
            $local = trim((string) $tags['name']);
            if ($local !== '' && preg_match('/\p{Tamil}/u', $local)) $ta = $local;
        }
        if ($ta !== '') {
            $tamil[($el['type'] ?? 'node') . ':' . ($el['id'] ?? 0)] = $ta;
        }
    }

    foreach ($batch as $r) {
        $key = ($r['osm_type'] ?: 'node') . ':' . (int) $r['osm_id'];
        $ta = $tamil[$key] ?? null;
        if ($ta === null) { $noTamil++; continue; }
        if ($dryRun) {
            echo sprintf("  %-30s -> %s\n", $r['name'], $ta);
        } else {
            $update->execute(['ta' => $ta, 'id' => (int) $r['id']]);
        }
        $filled++;
    }

    echo sprintf("  batch %d/%d done (filled so far: %d)\n", $i + 1, count($batches), $filled);
    if ($i < count($batches) - 1) sleep(SLEEP_SECONDS);
}

echo "\n";
echo "Filled : $filled\n";
echo "No Tamil in OSM: $noTamil\n";
if ($dryRun) echo "(dry run — nothing was written)\n";

/** POST an Overpass QL query, returning the decoded JSON or null. */
function overpassPost(string $query): ?array
{
    $ch = curl_init('https://overpass-api.de/api/interpreter');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => http_build_query(['data' => $query]),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 180,
        CURLOPT_USERAGENT => 'CholanProperties/1.0 (area name_ta backfill)',
    ]);
    $body = curl_exec($ch);
    $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($body === false || $status !== 200) return null;
    $decoded = json_decode($body, true);
    return is_array($decoded) ? $decoded : null;
}
