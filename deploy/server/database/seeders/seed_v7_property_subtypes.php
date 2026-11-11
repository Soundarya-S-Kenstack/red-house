<?php

/**
 * Seeds sub-property types (children of the top-level property_types rows),
 * which back the "Sub-Property" dropdown in the hero search bar and the
 * "Sub-Category" section of the filter panel.
 *
 * The schema has always supported these (property_types.parent_id, a
 * self-referencing FK) and the API already serves them via
 * /master/property-types?parentId=N — but no child rows were ever seeded, so
 * the dropdown had nothing to show. The Super Admin can add/edit more from
 * the master data screen; this just provides a sensible starting set.
 *
 *   php database/seeders/seed_v7_property_subtypes.php
 *
 * Idempotent: skips any (category, name) pair that already exists, so it is
 * safe to re-run. Note uq_property_types is (category, name) — sub-type names
 * must therefore be unique within a category, not merely within a parent.
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/bootstrap.php';

use App\Core\Database;

$pdo = Database::connection();

echo "== Cholan Properties sub-property type seeder (v7) ==\n";

/** parent name => [child names], grouped by category. */
$tree = [
    'residential' => [
        'Apartment'         => ['Studio Apartment', 'Simplex Apartment', 'Duplex Apartment', 'Penthouse', 'Service Apartment'],
        'Independent House' => ['Independent Villa', 'Row House', 'Bungalow'],
        'Villa'             => ['Gated Community Villa', 'Standalone Villa', 'Twin Villa'],
        'Builder Floor'     => ['Ground Floor', 'Middle Floor', 'Top Floor'],
        'Farmhouse'         => ['Farm House with Land', 'Weekend Home'],
        'PG'                => ['PG for Men', 'PG for Women', 'Co-living Space'],
    ],
    'commercial' => [
        'Office'      => ['IT Park Office', 'Business Centre', 'Standalone Office', 'Co-working Desk'],
        'Retail Shop' => ['High Street Shop', 'Mall Shop', 'Standalone Shop'],
        'Warehouse'   => ['Cold Storage', 'Godown', 'Logistics Park'],
        'Showroom'    => ['Ground Floor Showroom', 'Multi-level Showroom'],
    ],
    'plot' => [
        'Residential Plot'  => ['DTCP Approved Plot', 'CMDA Approved Plot', 'Gated Community Plot'],
        'Commercial Plot'   => ['Highway Facing Plot', 'Corner Plot'],
        'Agricultural Land' => ['Wet Land', 'Dry Land', 'Farm Land'],
    ],
];

$findParent = $pdo->prepare('SELECT id FROM property_types WHERE category = :c AND name = :n AND parent_id IS NULL');
$exists     = $pdo->prepare('SELECT id FROM property_types WHERE category = :c AND name = :n');
$insert     = $pdo->prepare(
    'INSERT INTO property_types (parent_id, category, name, sort_order) VALUES (:p, :c, :n, :o)'
);

$added = $skipped = $missing = 0;

foreach ($tree as $category => $parents) {
    foreach ($parents as $parentName => $children) {
        $findParent->execute(['c' => $category, 'n' => $parentName]);
        $parentId = $findParent->fetchColumn();

        if (!$parentId) {
            echo "  ! no top-level '{$parentName}' in {$category} — skipping its sub-types\n";
            $missing++;
            continue;
        }

        foreach (array_values($children) as $i => $child) {
            $exists->execute(['c' => $category, 'n' => $child]);
            if ($exists->fetchColumn()) {
                $skipped++;
                continue;
            }
            $insert->execute(['p' => $parentId, 'c' => $category, 'n' => $child, 'o' => $i]);
            $added++;
        }

        echo "  + {$category} / {$parentName}: " . count($children) . " sub-types\n";
    }
}

echo "\nDone. added={$added} skipped(existing)={$skipped} missing-parents={$missing}\n";
