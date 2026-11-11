<?php

declare(strict_types=1);

require dirname(__DIR__, 2) . '/bootstrap.php';

use App\Core\Database;

$pdo = Database::connection();

echo "== Seeding Project Plots ==\n";

// 1. Ensure table exists
$sqlPath = dirname(__DIR__) . '/migrations/schema_v9.sql';
if (file_exists($sqlPath)) {
    $sql = file_get_contents($sqlPath);
    $pdo->exec($sql);
    echo "schema_v9.sql executed.\n";
}

// 2. Fetch all projects
$projects = $pdo->query('SELECT id, title FROM projects')->fetchAll();

if (empty($projects)) {
    echo "No projects found to attach plots to.\n";
    exit;
}

$insPlot = $pdo->prepare('INSERT IGNORE INTO project_plots (
    project_id, site_number, property_type, status, facing, rate, negotiable,
    area_cents, total_price, land_area_cents, builtup_sqft, height_ft, height_in, width_ft, width_in, bedrooms, notes, sort_order
) VALUES (
    :pid, :site, :type, :status, :facing, :rate, :neg,
    :area_cents, :total_price, :land_cents, :builtup_sqft, :h_ft, :h_in, :w_ft, :w_in, :bed, :notes, :sort
)');

$samplePlots = [
    [
        'site' => 'P-101', 'type' => 'land', 'status' => 'available', 'facing' => 'North', 'rate' => 1250000.00, 'neg' => 1,
        'area_cents' => 2.50, 'total_price' => 3125000.00, 'land_cents' => null, 'builtup_sqft' => null,
        'h_ft' => null, 'h_in' => null, 'w_ft' => null, 'w_in' => null, 'bed' => null, 'notes' => 'Corner plot, 40ft road facing', 'sort' => 1
    ],
    [
        'site' => 'P-102', 'type' => 'house', 'status' => 'available', 'facing' => 'East', 'rate' => 4500000.00, 'neg' => 0,
        'area_cents' => null, 'total_price' => null, 'land_cents' => 3.00, 'builtup_sqft' => 1850.00,
        'h_ft' => 30.00, 'h_in' => 0.00, 'w_ft' => 40.00, 'w_in' => 0.00, 'bed' => 3, 'notes' => 'G+1 Independent Villa with modular kitchen', 'sort' => 2
    ],
    [
        'site' => 'P-103', 'type' => 'land', 'status' => 'sold', 'facing' => 'South', 'rate' => 1100000.00, 'neg' => 0,
        'area_cents' => 4.00, 'total_price' => 4400000.00, 'land_cents' => null, 'builtup_sqft' => null,
        'h_ft' => null, 'h_in' => null, 'w_ft' => null, 'w_in' => null, 'bed' => null, 'notes' => 'Sold to Mr. Ramesh', 'sort' => 3
    ],
    [
        'site' => 'P-104', 'type' => 'house', 'status' => 'sold', 'facing' => 'North-East', 'rate' => 6200000.00, 'neg' => 1,
        'area_cents' => null, 'total_price' => null, 'land_cents' => 4.50, 'builtup_sqft' => 2400.00,
        'h_ft' => 35.00, 'h_in' => 6.00, 'w_ft' => 50.00, 'w_in' => 0.00, 'bed' => 4, 'notes' => 'Luxury duplex villa with garden', 'sort' => 4
    ],
    [
        'site' => 'P-105', 'type' => 'land', 'status' => 'available', 'facing' => 'West', 'rate' => 1350000.00, 'neg' => 1,
        'area_cents' => 3.20, 'total_price' => 4320000.00, 'land_cents' => null, 'builtup_sqft' => null,
        'h_ft' => null, 'h_in' => null, 'w_ft' => null, 'w_in' => null, 'bed' => null, 'notes' => 'Prime location near park', 'sort' => 5
    ],
    [
        'site' => 'P-106', 'type' => 'house', 'status' => 'available', 'facing' => 'North', 'rate' => 3800000.00, 'neg' => 1,
        'area_cents' => null, 'total_price' => null, 'land_cents' => 2.20, 'builtup_sqft' => 1400.00,
        'h_ft' => 25.00, 'h_in' => 0.00, 'w_ft' => 35.00, 'w_in' => 6.00, 'bed' => 2, 'notes' => 'Modern 2 BHK Villa', 'sort' => 6
    ],
    [
        'site' => 'P-107', 'type' => 'land', 'status' => 'available', 'facing' => 'South-East', 'rate' => 1400000.00, 'neg' => 0,
        'area_cents' => 5.00, 'total_price' => 7000000.00, 'land_cents' => null, 'builtup_sqft' => null,
        'h_ft' => null, 'h_in' => null, 'w_ft' => null, 'w_in' => null, 'bed' => null, 'notes' => 'Avenue facing plot', 'sort' => 7
    ],
    [
        'site' => 'P-108', 'type' => 'land', 'status' => 'sold', 'facing' => 'East', 'rate' => 1300000.00, 'neg' => 0,
        'area_cents' => 2.00, 'total_price' => 2600000.00, 'land_cents' => null, 'builtup_sqft' => null,
        'h_ft' => null, 'h_in' => null, 'w_ft' => null, 'w_in' => null, 'bed' => null, 'notes' => 'Reserved plot', 'sort' => 8
    ]
];

$insertedCount = 0;
foreach ($projects as $proj) {
    $pid = (int) $proj['id'];
    // Check if project already has plots
    $existing = $pdo->query("SELECT COUNT(*) FROM project_plots WHERE project_id = $pid")->fetchColumn();
    if ((int) $existing > 0) {
        continue;
    }
    foreach ($samplePlots as $sp) {
        $insPlot->execute([
            'pid' => $pid,
            'site' => $sp['site'],
            'type' => $sp['type'],
            'status' => $sp['status'],
            'facing' => $sp['facing'],
            'rate' => $sp['rate'],
            'neg' => $sp['neg'],
            'area_cents' => $sp['area_cents'],
            'total_price' => $sp['total_price'],
            'land_cents' => $sp['land_cents'],
            'builtup_sqft' => $sp['builtup_sqft'],
            'h_ft' => $sp['h_ft'],
            'h_in' => $sp['h_in'],
            'w_ft' => $sp['w_ft'],
            'w_in' => $sp['w_in'],
            'bed' => $sp['bed'],
            'notes' => $sp['notes'],
            'sort' => $sp['sort'],
        ]);
        $insertedCount++;
    }
}

echo "Successfully seeded $insertedCount sample plots across projects.\n";
