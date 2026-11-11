<?php

/**
 * Seeds Product & Service categories plus a handful of demo listings, so
 * the new homepage sections (Product Listing / Service Listing) and the
 * Product/Service posting flows have real category master data and some
 * starter content to browse. Run once:
 *
 *   php database/seeders/seed_v2.php
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/bootstrap.php';

use App\Core\Database;
use App\Helpers\Str;

$pdo = Database::connection();

echo "== Cholan Properties seeder v2 (Products/Services) ==\n";

$adminId = (int) $pdo->query("SELECT id FROM users WHERE email = 'admin@cholanproperties.in'")->fetchColumn();
if (!$adminId) {
    throw new RuntimeException('Run database/seeders/seed.php first (super admin not found).');
}

// ---------------------------------------------------------------------
// Product categories (self-referencing: top-level + subcategories)
// ---------------------------------------------------------------------
$productTree = [
    'Furniture' => ['Sofa', 'Bed', 'Dining Table', 'Wardrobe'],
    'Home Appliances' => ['Refrigerator', 'Washing Machine', 'Air Conditioner', 'Television'],
    'Building Materials' => ['Cement', 'Bricks & Blocks', 'Steel & TMT Bars', 'Tiles & Sanitaryware'],
    'Home Decor' => ['Curtains & Blinds', 'Lighting', 'Wall Art'],
];

$insCat = $pdo->prepare('INSERT IGNORE INTO product_categories (parent_id, name, slug, sort_order) VALUES (:p, :n, :s, :o)');
$selCat = $pdo->prepare('SELECT id FROM product_categories WHERE name = :n AND parent_id <=> :p');
$productCategoryIds = [];

$i = 0;
foreach ($productTree as $topName => $children) {
    $insCat->execute(['p' => null, 'n' => $topName, 's' => Str::slugify($topName), 'o' => $i++]);
    $selCat->execute(['n' => $topName, 'p' => null]);
    $topId = (int) $selCat->fetchColumn();
    $productCategoryIds[$topName] = $topId;

    $j = 0;
    foreach ($children as $childName) {
        $insCat->execute(['p' => $topId, 'n' => $childName, 's' => Str::slugify($childName) . '-' . $topId, 'o' => $j++]);
        $selCat->execute(['n' => $childName, 'p' => $topId]);
        $productCategoryIds[$topName . '|' . $childName] = (int) $selCat->fetchColumn();
    }
}
echo count($productTree) . ' product categories + subcategories seeded.' . "\n";

// ---------------------------------------------------------------------
// Service categories
// ---------------------------------------------------------------------
$serviceTree = [
    'Interior Design' => ['Home Interiors', 'Office Interiors'],
    'Home Cleaning' => ['Deep Cleaning', 'Pest Control'],
    'Legal Services' => ['Property Registration', 'Legal Documentation'],
    'Packers & Movers' => ['Local Shifting', 'Office Relocation'],
    'Home Renovation' => ['Painting', 'Plumbing', 'Electrical'],
];

$insSvcCat = $pdo->prepare('INSERT IGNORE INTO service_categories (parent_id, name, slug, sort_order) VALUES (:p, :n, :s, :o)');
$selSvcCat = $pdo->prepare('SELECT id FROM service_categories WHERE name = :n AND parent_id <=> :p');
$serviceCategoryIds = [];

$i = 0;
foreach ($serviceTree as $topName => $children) {
    $insSvcCat->execute(['p' => null, 'n' => $topName, 's' => Str::slugify($topName), 'o' => $i++]);
    $selSvcCat->execute(['n' => $topName, 'p' => null]);
    $topId = (int) $selSvcCat->fetchColumn();
    $serviceCategoryIds[$topName] = $topId;

    $j = 0;
    foreach ($children as $childName) {
        $insSvcCat->execute(['p' => $topId, 'n' => $childName, 's' => Str::slugify($childName) . '-' . $topId, 'o' => $j++]);
        $selSvcCat->execute(['n' => $childName, 'p' => $topId]);
        $serviceCategoryIds[$topName . '|' . $childName] = (int) $selSvcCat->fetchColumn();
    }
}
echo count($serviceTree) . ' service categories + subcategories seeded.' . "\n";

// ---------------------------------------------------------------------
// Demo products
// ---------------------------------------------------------------------
$productCountRow = (int) $pdo->query('SELECT COUNT(*) FROM products')->fetchColumn();
if ($productCountRow === 0) {
    $demoProducts = [
        ['title' => 'Premium 3-Seater Fabric Sofa', 'brand' => 'UrbanCraft', 'cat' => 'Furniture|Sofa', 'price' => 28999, 'discount' => 24999, 'unit' => 'per piece', 'img' => 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=800&q=70', 'desc' => 'Premium fabric 3-seater sofa with solid wood frame. Perfect for new apartments.'],
        ['title' => 'Double Door Refrigerator 265L', 'brand' => 'CoolTech', 'cat' => 'Home Appliances|Refrigerator', 'price' => 24999, 'discount' => null, 'unit' => 'per piece', 'img' => 'https://images.unsplash.com/photo-1571175443880-49e1d25b2bc5?auto=format&fit=crop&w=800&q=70', 'desc' => 'Energy efficient double-door refrigerator, ideal for a family of 4.'],
        ['title' => 'UltraTech Cement (OPC 53 Grade)', 'brand' => 'UltraTech', 'cat' => 'Building Materials|Cement', 'price' => 420, 'discount' => null, 'unit' => 'per bag', 'img' => 'https://images.unsplash.com/photo-1590274853856-f22d5ee3d228?auto=format&fit=crop&w=800&q=70', 'desc' => 'High-strength OPC 53 grade cement, bulk orders available for construction sites.'],
        ['title' => 'Vitrified Floor Tiles 2x2 ft', 'brand' => 'Kajaria', 'cat' => 'Building Materials|Tiles & Sanitaryware', 'price' => 65, 'discount' => 55, 'unit' => 'per sqft', 'img' => 'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=800&q=70', 'desc' => 'Glossy vitrified floor tiles, scratch resistant, ideal for living rooms.'],
        ['title' => 'Queen Size Wooden Bed with Storage', 'brand' => 'WoodenStreet', 'cat' => 'Furniture|Bed', 'price' => 32999, 'discount' => 27999, 'unit' => 'per piece', 'img' => 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=800&q=70', 'desc' => 'Sheesham wood queen bed with hydraulic storage. Free delivery in Tamil Nadu.'],
        ['title' => '1.5 Ton Split Air Conditioner', 'brand' => 'Voltas', 'cat' => 'Home Appliances|Air Conditioner', 'price' => 34999, 'discount' => 31999, 'unit' => 'per piece', 'img' => 'https://images.unsplash.com/photo-1631545806609-27db989e948c?auto=format&fit=crop&w=800&q=70', 'desc' => '5-star rated inverter split AC, ideal for bedrooms up to 150 sqft.'],
    ];

    $insProduct = $pdo->prepare(
        'INSERT INTO products (uuid, slug, user_id, category_id, title, brand, description, condition_type, price, discount_price, unit, status, created_at)
         VALUES (:uuid, :slug, :uid, :cat, :title, :brand, :desc, :cond, :price, :discount, :unit, :status, :created)'
    );
    $insImage = $pdo->prepare('INSERT INTO product_images (product_id, path, is_primary, sort_order) VALUES (:p, :path, 1, 0)');

    foreach ($demoProducts as $idx => $p) {
        $slug = Str::slugify($p['title']);
        $insProduct->execute([
            'uuid' => Str::uuid4(),
            'slug' => $slug,
            'uid' => $adminId,
            'cat' => $productCategoryIds[$p['cat']] ?? null,
            'title' => $p['title'],
            'brand' => $p['brand'],
            'desc' => $p['desc'],
            'cond' => 'New',
            'price' => $p['price'],
            'discount' => $p['discount'],
            'unit' => $p['unit'],
            'status' => 'active',
            'created' => date('Y-m-d H:i:s', strtotime("-$idx days")),
        ]);
        $productId = (int) $pdo->lastInsertId();
        $insImage->execute(['p' => $productId, 'path' => $p['img']]);
    }
    echo count($demoProducts) . " demo products seeded.\n";
} else {
    echo "Products already seeded, skipping.\n";
}

// ---------------------------------------------------------------------
// Demo services
// ---------------------------------------------------------------------
$serviceCountRow = (int) $pdo->query('SELECT COUNT(*) FROM services')->fetchColumn();
if ($serviceCountRow === 0) {
    $chennaiDistrict = (int) $pdo->query("SELECT id FROM districts WHERE name = 'Chennai'")->fetchColumn();
    $chennaiCity = (int) $pdo->query("SELECT id FROM cities WHERE name = 'Chennai' AND district_id = $chennaiDistrict")->fetchColumn();
    $coimbatoreDistrict = (int) $pdo->query("SELECT id FROM districts WHERE name = 'Coimbatore'")->fetchColumn();
    $coimbatoreCity = (int) $pdo->query("SELECT id FROM cities WHERE name = 'Coimbatore' AND district_id = $coimbatoreDistrict")->fetchColumn();

    $demoServices = [
        ['name' => 'Cholan Interiors & Decor', 'cat' => 'Interior Design|Home Interiors', 'exp' => 8, 'phone' => '9840099001', 'district' => $chennaiDistrict, 'city' => $chennaiCity, 'desc' => 'Full home interior design and execution — modular kitchens, wardrobes, false ceiling.', 'img' => 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=800&q=70', 'plans' => [['name' => 'Basic', 'price' => 45000, 'validity' => 30, 'inclusions' => 'Modular kitchen + 1 wardrobe design'], ['name' => 'Premium', 'price' => 120000, 'validity' => 45, 'inclusions' => 'Full home interior, false ceiling, furniture']]],
        ['name' => 'SparkleHome Deep Cleaning', 'cat' => 'Home Cleaning|Deep Cleaning', 'exp' => 4, 'phone' => '9840099002', 'district' => $chennaiDistrict, 'city' => $chennaiCity, 'desc' => 'Professional deep cleaning for apartments and villas — kitchen, bathroom, sofa shampoo.', 'img' => 'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=800&q=70', 'plans' => [['name' => '1BHK', 'price' => 1999, 'validity' => 1, 'inclusions' => 'Full apartment deep clean'], ['name' => '3BHK', 'price' => 3999, 'validity' => 1, 'inclusions' => 'Full apartment deep clean + sofa shampoo']]],
        ['name' => 'TN Property Legal Associates', 'cat' => 'Legal Services|Property Registration', 'exp' => 15, 'phone' => '9840099003', 'district' => $chennaiDistrict, 'city' => $chennaiCity, 'desc' => 'Property registration, sale deed drafting, and legal due diligence across Tamil Nadu.', 'img' => 'https://images.unsplash.com/photo-1589391886645-d51941baf7fb?auto=format&fit=crop&w=800&q=70', 'plans' => [['name' => 'Document Verification', 'price' => 5000, 'validity' => 7, 'inclusions' => 'Title verification + EC report']]],
        ['name' => 'Kovai Packers & Movers', 'cat' => 'Packers & Movers|Local Shifting', 'exp' => 6, 'phone' => '9840099004', 'district' => $coimbatoreDistrict, 'city' => $coimbatoreCity, 'desc' => 'Safe and affordable home shifting across Coimbatore and nearby districts.', 'img' => 'https://images.unsplash.com/photo-1600518464441-9154a4dea21b?auto=format&fit=crop&w=800&q=70', 'plans' => [['name' => '1BHK Shift', 'price' => 3500, 'validity' => 1, 'inclusions' => 'Packing + local transport + unpacking']]],
    ];

    $insService = $pdo->prepare(
        'INSERT INTO services (uuid, slug, user_id, category_id, business_name, years_experience, contact_phone, description, district_id, city_id, status, created_at)
         VALUES (:uuid, :slug, :uid, :cat, :name, :exp, :phone, :desc, :did, :cid, :status, :created)'
    );
    $insImage = $pdo->prepare('INSERT INTO service_images (service_id, path, is_primary, sort_order) VALUES (:s, :path, 1, 0)');
    $insPlan = $pdo->prepare('INSERT INTO pricing_plans (service_id, name, price, validity_days, inclusions, sort_order) VALUES (:s, :n, :p, :v, :i, :o)');

    foreach ($demoServices as $idx => $s) {
        $slug = Str::slugify($s['name']);
        $insService->execute([
            'uuid' => Str::uuid4(),
            'slug' => $slug,
            'uid' => $adminId,
            'cat' => $serviceCategoryIds[$s['cat']] ?? null,
            'name' => $s['name'],
            'exp' => $s['exp'],
            'phone' => $s['phone'],
            'desc' => $s['desc'],
            'did' => $s['district'] ?: null,
            'cid' => $s['city'] ?: null,
            'status' => 'active',
            'created' => date('Y-m-d H:i:s', strtotime("-$idx days")),
        ]);
        $serviceId = (int) $pdo->lastInsertId();
        $insImage->execute(['s' => $serviceId, 'path' => $s['img']]);
        foreach ($s['plans'] as $i => $plan) {
            $insPlan->execute(['s' => $serviceId, 'n' => $plan['name'], 'p' => $plan['price'], 'v' => $plan['validity'], 'i' => $plan['inclusions'], 'o' => $i]);
        }
    }
    echo count($demoServices) . " demo services seeded.\n";
} else {
    echo "Services already seeded, skipping.\n";
}

echo "== Done ==\n";
