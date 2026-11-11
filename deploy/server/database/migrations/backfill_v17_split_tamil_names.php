<?php

/**
 * One-off backfill for schema_v17.
 *
 * Before v17 there was nowhere to put a Tamil label, so admins typed both
 * languages into the single `name` column — "House வீடு", "Site சைட்",
 * "Rental House வாடகை வருமான வீடு". This splits those rows at the first Tamil
 * character: the Latin part stays in `name`, the Tamil part moves to `name_ta`.
 *
 * Rows that are purely English or purely Tamil are left untouched — there is
 * nothing to split, and guessing a translation would be worse than leaving the
 * field blank for the admin to fill in.
 *
 * Usage (dry run prints the plan and changes nothing):
 *   php server/database/migrations/backfill_v17_split_tamil_names.php
 *   php server/database/migrations/backfill_v17_split_tamil_names.php --apply
 */

require __DIR__ . '/../../bootstrap.php';

use App\Core\Database;

$apply = in_array('--apply', $argv, true);

/** Tables to scan: table => [name column, tamil column]. */
$targets = [
    'property_types'     => ['name', 'name_ta'],
    'product_categories' => ['name', 'name_ta'],
    'service_categories' => ['name', 'name_ta'],
    'project_categories' => ['name', 'name_ta'],
    'project_types'      => ['name', 'name_ta'],
    'property_facing'    => ['name', 'name_ta'],
    'area_units'         => ['name', 'name_ta'],
    'price_units'        => ['name', 'name_ta'],
    'districts'          => ['name', 'name_ta'],
    'cities'             => ['name', 'name_ta'],
    'areas'              => ['name', 'name_ta'],
    'amenities'          => ['label', 'label_ta'],
];

/**
 * Split "English தமிழ்" into ['English', 'தமிழ்'].
 * Returns null when the value is not a mixed Latin+Tamil string.
 */
function splitTamil(string $value): ?array
{
    // U+0B80..U+0BFF is the Tamil block.
    if (!preg_match('/[\x{0B80}-\x{0BFF}]/u', $value)) {
        return null; // no Tamil at all
    }
    if (!preg_match('/[A-Za-z]/', $value)) {
        return null; // Tamil only — nothing to separate
    }
    // Cut at the first Tamil character; everything from there on is the Tamil name.
    if (!preg_match('/[\x{0B80}-\x{0BFF}]/u', $value, $m, PREG_OFFSET_CAPTURE)) {
        return null;
    }
    $offset = $m[0][1];
    $english = trim(substr($value, 0, $offset));
    $tamil = trim(substr($value, $offset));
    if ($english === '' || $tamil === '') {
        return null;
    }
    return [$english, $tamil];
}

$db = Database::connection();
$db->exec("SET NAMES utf8mb4");
$total = 0;

foreach ($targets as $table => [$nameCol, $taCol]) {
    try {
        $rows = $db->query("SELECT id, {$nameCol} AS n, {$taCol} AS t FROM {$table}")->fetchAll();
    } catch (\PDOException $e) {
        echo "skip {$table}: {$e->getMessage()}\n";
        continue;
    }

    $update = $db->prepare("UPDATE {$table} SET {$nameCol} = :n, {$taCol} = :t WHERE id = :id");

    foreach ($rows as $row) {
        // Never clobber a Tamil value that has already been entered properly.
        if ($row['t'] !== null && trim((string) $row['t']) !== '') {
            continue;
        }
        $split = splitTamil((string) $row['n']);
        if (!$split) {
            continue;
        }
        [$english, $tamil] = $split;
        $total++;
        printf("%-20s #%-5s %-34s -> %-22s | %s\n", $table, $row['id'], $row['n'], $english, $tamil);
        if ($apply) {
            $update->execute(['n' => $english, 't' => $tamil, 'id' => $row['id']]);
        }
    }
}

echo $apply
    ? "\nUpdated {$total} row(s).\n"
    : "\n{$total} row(s) would change. Re-run with --apply to write them.\n";
