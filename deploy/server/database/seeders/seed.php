<?php

/**
 * One-time data import: Tamil Nadu master locations, amenities, property
 * types, and the demo agents/properties/projects that used to live in the
 * frontend's static JSON files (client/src/data/*.json). Run once against
 * an empty schema:
 *
 *   php database/seeders/seed.php
 *
 * Safe to re-run: districts/cities/areas/amenities/types use INSERT IGNORE
 * or lookup-before-insert; properties/projects/agents are only inserted if
 * the table is currently empty (so re-running won't create duplicates).
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/bootstrap.php';

use App\Core\Database;
use App\Helpers\Str;

$pdo = Database::connection();
$clientData = dirname(__DIR__, 3) . '/client/src/data';

function readJson(string $path): array
{
    $raw = file_get_contents($path);
    if ($raw === false) {
        throw new RuntimeException("Cannot read $path");
    }
    return json_decode($raw, true, flags: JSON_THROW_ON_ERROR);
}

echo "== Cholan Properties seeder ==\n";

// ---------------------------------------------------------------------
// Roles
// ---------------------------------------------------------------------
$pdo->exec("INSERT IGNORE INTO roles (id, slug, name) VALUES
    (1, 'super_admin', 'Super Admin'),
    (2, 'agent', 'Agent'),
    (3, 'user', 'Buyer / Tenant')");
echo "Roles seeded.\n";

// ---------------------------------------------------------------------
// Super admin + system user (owns seeded projects that have no agent)
// ---------------------------------------------------------------------
$adminId = $pdo->query("SELECT id FROM users WHERE email = 'admin@cholanproperties.in'")->fetchColumn();
if (!$adminId) {
    $stmt = $pdo->prepare(
        'INSERT INTO users (uuid, role_id, name, email, phone, password_hash, status, email_verified_at)
         VALUES (:uuid, 1, :name, :email, :phone, :hash, :status, NOW())'
    );
    $stmt->execute([
        'uuid' => Str::uuid4(),
        'name' => 'Cholan Super Admin',
        'email' => 'admin@cholanproperties.in',
        'phone' => '9000000000',
        'hash' => password_hash('ChangeMe@123', PASSWORD_BCRYPT),
        'status' => 'active',
    ]);
    $adminId = (int) $pdo->lastInsertId();
    echo "Super admin created (admin@cholanproperties.in / ChangeMe@123).\n";
} else {
    echo "Super admin already exists.\n";
}

// ---------------------------------------------------------------------
// Districts (all 38) + a headquarters City per district
// ---------------------------------------------------------------------
$districts = readJson("$clientData/districts.json");
$districtIds = [];
$cityIds = []; // districtName => cityId (headquarters city, same name as district)

$insDistrict = $pdo->prepare('INSERT IGNORE INTO districts (name, slug) VALUES (:n, :s)');
$selDistrict = $pdo->prepare('SELECT id FROM districts WHERE name = :n');
$insCity = $pdo->prepare('INSERT IGNORE INTO cities (district_id, name, slug) VALUES (:d, :n, :s)');
$selCity = $pdo->prepare('SELECT id FROM cities WHERE district_id = :d AND name = :n');

foreach ($districts as $name) {
    $insDistrict->execute(['n' => $name, 's' => Str::slugify($name)]);
    $selDistrict->execute(['n' => $name]);
    $districtId = (int) $selDistrict->fetchColumn();
    $districtIds[$name] = $districtId;

    $insCity->execute(['d' => $districtId, 'n' => $name, 's' => Str::slugify($name) . '-' . $districtId]);
    $selCity->execute(['d' => $districtId, 'n' => $name]);
    $cityIds[$name] = (int) $selCity->fetchColumn();
}
echo count($districts) . " districts + headquarters cities seeded.\n";

// ---------------------------------------------------------------------
// Areas/Localities (from localities.json, keyed by city/district name)
// ---------------------------------------------------------------------
$localities = readJson("$clientData/localities.json");
$insArea = $pdo->prepare('INSERT IGNORE INTO areas (city_id, name, slug) VALUES (:c, :n, :s)');
$areaCount = 0;
foreach ($localities as $cityName => $areaNames) {
    if (!isset($cityIds[$cityName])) {
        continue;
    }
    $cityId = $cityIds[$cityName];
    foreach ($areaNames as $areaName) {
        $insArea->execute(['c' => $cityId, 'n' => $areaName, 's' => Str::slugify($areaName) . '-' . $cityId]);
        $areaCount++;
    }
}
echo "$areaCount localities seeded.\n";

// ---------------------------------------------------------------------
// Amenities
// ---------------------------------------------------------------------
$amenities = readJson("$clientData/amenities.json");
$insAmenity = $pdo->prepare('INSERT IGNORE INTO amenities (code, label, icon) VALUES (:c, :l, :i)');
foreach ($amenities as $a) {
    $insAmenity->execute(['c' => $a['id'], 'l' => $a['label'], 'i' => $a['icon'] ?? null]);
}
echo count($amenities) . " amenities seeded.\n";

// ---------------------------------------------------------------------
// Property Types (residential / commercial / plot)
// ---------------------------------------------------------------------
$propertyTypes = readJson("$clientData/propertyTypes.json");
$insPType = $pdo->prepare('INSERT IGNORE INTO property_types (category, name, sort_order) VALUES (:c, :n, :o)');
$ptCount = 0;
foreach ($propertyTypes as $category => $names) {
    foreach ($names as $i => $name) {
        $insPType->execute(['c' => $category, 'n' => $name, 'o' => $i]);
        $ptCount++;
    }
}
echo "$ptCount property types seeded.\n";

// ---------------------------------------------------------------------
// Property Facing + Area Units
// ---------------------------------------------------------------------
$facings = ['North', 'South', 'East', 'West', 'North-East', 'North-West', 'South-East', 'South-West'];
$insFacing = $pdo->prepare('INSERT IGNORE INTO property_facing (name) VALUES (:n)');
foreach ($facings as $f) {
    $insFacing->execute(['n' => $f]);
}

$areaUnits = [['sqft', 'Square Feet'], ['sqm', 'Square Meters'], ['cents', 'Cents'], ['acres', 'Acres'], ['ground', 'Ground']];
$insUnit = $pdo->prepare('INSERT IGNORE INTO area_units (code, name) VALUES (:c, :n)');
foreach ($areaUnits as [$code, $name]) {
    $insUnit->execute(['c' => $code, 'n' => $name]);
}
echo "Property facing + area units seeded.\n";

// ---------------------------------------------------------------------
// Project Types (derived from distinct "type" values in projects.json)
// ---------------------------------------------------------------------
$projects = readJson("$clientData/projects.json");
$projectTypeNames = array_values(array_unique(array_column($projects, 'type')));
$insProjType = $pdo->prepare('INSERT IGNORE INTO project_types (name) VALUES (:n)');
foreach ($projectTypeNames as $name) {
    $insProjType->execute(['n' => $name]);
}
echo count($projectTypeNames) . " project types seeded.\n";

// ---------------------------------------------------------------------
// Agents (creates a user + agents row per entry in agents.json)
// ---------------------------------------------------------------------
$agentCountRow = $pdo->query('SELECT COUNT(*) FROM agents')->fetchColumn();
$agentUserIdByLegacyId = []; // "a_001" => users.id
$agentIdByLegacyId = [];     // "a_001" => agents.id

if ((int) $agentCountRow === 0) {
    $agents = readJson("$clientData/agents.json");
    $insUser = $pdo->prepare(
        'INSERT INTO users (uuid, role_id, name, email, phone, password_hash, avatar, status, email_verified_at, phone_verified_at)
         VALUES (:uuid, 2, :name, :email, :phone, :hash, :avatar, :status, NOW(), NOW())'
    );
    $insAgent = $pdo->prepare(
        'INSERT INTO agents (user_id, agency_name, specialization, bio, district_id, city_id, rating, listings_count, verified)
         VALUES (:uid, :agency, :spec, :bio, :did, :cid, :rating, 0, 1)'
    );

    foreach ($agents as $a) {
        $phone = preg_replace('/\D/', '', $a['phone']);
        $phone = substr($phone, -10); // strip leading country code (91)

        $insUser->execute([
            'uuid' => Str::uuid4(),
            'name' => $a['name'],
            'email' => $a['email'],
            'phone' => $phone,
            'hash' => password_hash('Agent@123', PASSWORD_BCRYPT),
            'avatar' => $a['avatar'] ?? null,
            'status' => 'active',
        ]);
        $userId = (int) $pdo->lastInsertId();
        $agentUserIdByLegacyId[$a['id']] = $userId;

        $districtId = $districtIds[$a['district']] ?? null;
        $cityId = $cityIds[$a['city']] ?? null;

        $insAgent->execute([
            'uid' => $userId,
            'agency' => $a['agency'] ?? null,
            'spec' => $a['specialization'] ?? null,
            'bio' => $a['bio'] ?? null,
            'did' => $districtId,
            'cid' => $cityId,
            'rating' => $a['rating'] ?? 0,
        ]);
        $agentIdByLegacyId[$a['id']] = (int) $pdo->lastInsertId();
    }
    echo count($agents) . " agents seeded.\n";
} else {
    echo "Agents already seeded, skipping (re-fetching id maps).\n";
    $rows = $pdo->query('SELECT a.id AS agent_id, u.id AS user_id, u.email FROM agents a JOIN users u ON u.id = a.user_id')->fetchAll();
    $agents = readJson("$clientData/agents.json");
    $byEmail = [];
    foreach ($rows as $r) {
        $byEmail[$r['email']] = $r;
    }
    foreach ($agents as $a) {
        if (isset($byEmail[$a['email']])) {
            $agentUserIdByLegacyId[$a['id']] = (int) $byEmail[$a['email']]['user_id'];
            $agentIdByLegacyId[$a['id']] = (int) $byEmail[$a['email']]['agent_id'];
        }
    }
}

// ---------------------------------------------------------------------
// Amenity code -> id map, Property type (category,name) -> id map
// ---------------------------------------------------------------------
$amenityIdByCode = [];
foreach ($pdo->query('SELECT id, code FROM amenities')->fetchAll() as $row) {
    $amenityIdByCode[$row['code']] = (int) $row['id'];
}
$propertyTypeIdByCategoryName = [];
foreach ($pdo->query('SELECT id, category, name FROM property_types')->fetchAll() as $row) {
    $propertyTypeIdByCategoryName[$row['category'] . '|' . $row['name']] = (int) $row['id'];
}
$projectTypeIdByName = [];
foreach ($pdo->query('SELECT id, name FROM project_types')->fetchAll() as $row) {
    $projectTypeIdByName[$row['name']] = (int) $row['id'];
}
$areaIdByCityAndName = [];
foreach ($pdo->query('SELECT id, city_id, name FROM areas')->fetchAll() as $row) {
    $areaIdByCityAndName[$row['city_id'] . '|' . $row['name']] = (int) $row['id'];
}

function resolveCategory(string $listingType): string
{
    return match ($listingType) {
        'commercial' => 'commercial',
        'plot' => 'plot',
        default => 'residential',
    };
}

// ---------------------------------------------------------------------
// Properties
// ---------------------------------------------------------------------
$propertyCountRow = $pdo->query('SELECT COUNT(*) FROM properties')->fetchColumn();
if ((int) $propertyCountRow === 0) {
    $properties = readJson("$clientData/properties.json");

    $insProperty = $pdo->prepare(
        'INSERT INTO properties (
            uuid, slug, user_id, agent_id, listing_type, category, property_type_id, title, description,
            price_min, price_max, price_per_sqft, bhk_min, bhk_max, bathrooms, parking,
            area_min, area_max, area_unit, furnishing, facing, floor, age_years,
            possession_date, possession_status, rera_number, verified,
            district_id, city_id, area_id, address, lat, lng, status, featured, created_at
        ) VALUES (
            :uuid, :slug, :user_id, :agent_id, :listing_type, :category, :property_type_id, :title, :description,
            :price_min, :price_max, :price_per_sqft, :bhk_min, :bhk_max, :bathrooms, :parking,
            :area_min, :area_max, :area_unit, :furnishing, :facing, :floor, :age_years,
            :possession_date, :possession_status, :rera_number, :verified,
            :district_id, :city_id, :area_id, :address, :lat, :lng, :status, :featured, :created_at
        )'
    );
    $insImage = $pdo->prepare('INSERT INTO property_images (property_id, path, is_primary, sort_order) VALUES (:p, :path, :primary, :sort)');
    $insPropAmenity = $pdo->prepare('INSERT IGNORE INTO property_amenities (property_id, amenity_id) VALUES (:p, :a)');

    $created = 0;
    foreach ($properties as $p) {
        $districtId = $districtIds[$p['district']] ?? null;
        $cityId = $cityIds[$p['city']] ?? null;
        if (!$districtId || !$cityId) {
            continue; // skip rows referencing districts/cities outside the seeded set
        }
        $areaId = $areaIdByCityAndName[$cityId . '|' . ($p['locality'] ?? '')] ?? null;
        $category = resolveCategory($p['listingType']);
        $propertyTypeId = $propertyTypeIdByCategoryName[$category . '|' . ($p['type'] ?? '')] ?? null;
        $agentId = $agentIdByLegacyId[$p['agentId'] ?? ''] ?? null;
        $userId = $agentUserIdByLegacyId[$p['agentId'] ?? ''] ?? $adminId;

        $bhk = $p['bhk'] ?? [];
        sort($bhk);

        $insProperty->execute([
            'uuid' => Str::uuid4(),
            'slug' => $p['slug'],
            'user_id' => $userId,
            'agent_id' => $agentId,
            'listing_type' => $p['listingType'],
            'category' => $category,
            'property_type_id' => $propertyTypeId,
            'title' => $p['title'],
            'description' => $p['description'] ?? null,
            'price_min' => $p['priceMin'] ?? null,
            'price_max' => $p['priceMax'] ?? null,
            'price_per_sqft' => $p['pricePerSqft'] ?? null,
            'bhk_min' => $bhk[0] ?? null,
            'bhk_max' => $bhk[count($bhk) - 1] ?? null,
            'bathrooms' => $p['bathrooms'] ?? null,
            'parking' => $p['parking'] ?? null,
            'area_min' => $p['areaMin'] ?? null,
            'area_max' => $p['areaMax'] ?? null,
            'area_unit' => $p['areaUnit'] ?? 'sqft',
            'furnishing' => $p['furnishing'] ?? null,
            'facing' => $p['facing'] ?? null,
            'floor' => $p['floor'] ?? null,
            'age_years' => $p['ageYears'] ?? null,
            'possession_date' => $p['possession'] ?? null,
            'possession_status' => $p['possessionStatus'] ?? null,
            'rera_number' => $p['rera'] ?? null,
            'verified' => !empty($p['verified']) ? 1 : 0,
            'district_id' => $districtId,
            'city_id' => $cityId,
            'area_id' => $areaId,
            'address' => $p['address'] ?? null,
            'lat' => $p['lat'] ?? null,
            'lng' => $p['lng'] ?? null,
            'status' => 'active',
            'featured' => !empty($p['featured']) ? 1 : 0,
            'created_at' => $p['createdAt'] ?? date('Y-m-d H:i:s'),
        ]);
        $propertyId = (int) $pdo->lastInsertId();

        foreach (array_values($p['images'] ?? []) as $i => $url) {
            $insImage->execute(['p' => $propertyId, 'path' => $url, 'primary' => $i === 0 ? 1 : 0, 'sort' => $i]);
        }
        foreach ($p['amenities'] ?? [] as $code) {
            if (isset($amenityIdByCode[$code])) {
                $insPropAmenity->execute(['p' => $propertyId, 'a' => $amenityIdByCode[$code]]);
            }
        }
        $created++;
    }
    echo "$created properties seeded.\n";

    // Refresh each agent's listings_count from what actually got attached to them
    $pdo->exec(
        'UPDATE agents a SET listings_count = (
            SELECT COUNT(*) FROM properties p WHERE p.agent_id = a.id AND p.deleted_at IS NULL
        )'
    );
} else {
    echo "Properties already seeded, skipping.\n";
}

// ---------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------
$projectCountRow = $pdo->query('SELECT COUNT(*) FROM projects')->fetchColumn();
if ((int) $projectCountRow === 0) {
    $insProject = $pdo->prepare(
        'INSERT INTO projects (
            uuid, slug, user_id, agent_id, title, builder_name, project_type_id, description,
            bhk_min, bhk_max, price_min, price_max, price_per_sqft,
            area_min, area_max, area_unit, rera_number, possession_date, possession_status, verified,
            district_id, city_id, area_id, address, lat, lng, launch_date, status, featured, created_at
        ) VALUES (
            :uuid, :slug, :user_id, :agent_id, :title, :builder, :project_type_id, :description,
            :bhk_min, :bhk_max, :price_min, :price_max, :price_per_sqft,
            :area_min, :area_max, :area_unit, :rera_number, :possession_date, :possession_status, :verified,
            :district_id, :city_id, :area_id, :address, :lat, :lng, :launch_date, :status, :featured, :created_at
        )'
    );
    $insImage = $pdo->prepare('INSERT INTO project_images (project_id, path, is_primary, sort_order) VALUES (:p, :path, :primary, :sort)');
    $insProjAmenity = $pdo->prepare('INSERT IGNORE INTO project_amenities (project_id, amenity_id) VALUES (:p, :a)');

    $created = 0;
    foreach ($projects as $p) {
        $districtId = $districtIds[$p['district']] ?? null;
        $cityId = $cityIds[$p['city']] ?? null;
        if (!$districtId || !$cityId) {
            continue;
        }
        $areaId = $areaIdByCityAndName[$cityId . '|' . ($p['locality'] ?? '')] ?? null;
        $projectTypeId = $projectTypeIdByName[$p['type'] ?? ''] ?? null;
        $bhk = $p['bhk'] ?? [];
        sort($bhk);

        $insProject->execute([
            'uuid' => Str::uuid4(),
            'slug' => $p['slug'],
            'user_id' => $adminId,
            'agent_id' => null,
            'title' => $p['title'],
            'builder' => $p['builder'] ?? null,
            'project_type_id' => $projectTypeId,
            'description' => $p['description'] ?? null,
            'bhk_min' => $bhk[0] ?? null,
            'bhk_max' => $bhk[count($bhk) - 1] ?? null,
            'price_min' => $p['priceMin'] ?? null,
            'price_max' => $p['priceMax'] ?? null,
            'price_per_sqft' => $p['pricePerSqft'] ?? null,
            'area_min' => $p['areaMin'] ?? null,
            'area_max' => $p['areaMax'] ?? null,
            'area_unit' => $p['areaUnit'] ?? 'sqft',
            'rera_number' => $p['rera'] ?? null,
            'possession_date' => $p['possession'] ?? null,
            'possession_status' => $p['possessionStatus'] ?? null,
            'verified' => !empty($p['verified']) ? 1 : 0,
            'district_id' => $districtId,
            'city_id' => $cityId,
            'area_id' => $areaId,
            'address' => $p['address'] ?? null,
            'lat' => $p['lat'] ?? null,
            'lng' => $p['lng'] ?? null,
            'launch_date' => $p['launchDate'] ?? null,
            'status' => 'active',
            'featured' => !empty($p['featured']) ? 1 : 0,
            'created_at' => date('Y-m-d H:i:s'),
        ]);
        $projectId = (int) $pdo->lastInsertId();

        foreach (array_values($p['images'] ?? []) as $i => $url) {
            $insImage->execute(['p' => $projectId, 'path' => $url, 'primary' => $i === 0 ? 1 : 0, 'sort' => $i]);
        }
        foreach ($p['amenities'] ?? [] as $code) {
            if (isset($amenityIdByCode[$code])) {
                $insProjAmenity->execute(['p' => $projectId, 'a' => $amenityIdByCode[$code]]);
            }
        }
        $created++;
    }
    echo "$created projects seeded.\n";
} else {
    echo "Projects already seeded, skipping.\n";
}

echo "== Done ==\n";
