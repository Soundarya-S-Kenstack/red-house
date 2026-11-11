<?php

/**
 * Populates the Tamil name columns added by schema_v17 for the reference
 * (non-location) master data plus the 38 Tamil Nadu districts.
 *
 * Scope note: cities (731) and areas (5,958) are deliberately NOT covered.
 * Those are place names requiring transliteration rather than translation, and
 * machine-generating ~6,700 of them would bake in a large number of wrong or
 * awkward spellings that are harder to spot than a blank field. They stay NULL
 * until someone enters them, which the admin UI now supports.
 *
 * Matching is by exact English name, so a row someone has already renamed is
 * simply skipped rather than mis-translated. Rows that already carry a Tamil
 * value are never overwritten.
 *
 * Usage (dry run prints the plan and changes nothing):
 *   php server/database/migrations/seed_v17_tamil_master_data.php
 *   php server/database/migrations/seed_v17_tamil_master_data.php --apply
 */

require __DIR__ . '/../../bootstrap.php';

use App\Core\Database;

$apply = in_array('--apply', $argv, true);

/** Property types, keyed by category so the same word can differ per context. */
$propertyTypes = [
    'residential' => [
        'Apartment' => 'அபார்ட்மெண்ட்',
        'Builder Floor' => 'பில்டர் ஃப்ளோர்',
        'Bungalow' => 'பங்களா',
        'Co-living Space' => 'கூட்டு வசிப்பிடம்',
        'Duplex Apartment' => 'டூப்ளக்ஸ் அபார்ட்மெண்ட்',
        'Farm House with Land' => 'நிலத்துடன் கூடிய பண்ணை வீடு',
        'Farmhouse' => 'பண்ணை வீடு',
        'Gated Community Villa' => 'கேட்டட் கம்யூனிட்டி வில்லா',
        'Ground Floor' => 'தரை தளம்',
        'Independent House' => 'தனி வீடு',
        'Independent Villa' => 'தனி வில்லா',
        'Middle Floor' => 'நடுத் தளம்',
        'Penthouse' => 'பென்ட்ஹவுஸ்',
        'PG' => 'விடுதி (பி.ஜி.)',
        'PG for Men' => 'ஆண்கள் விடுதி',
        'PG for Women' => 'பெண்கள் விடுதி',
        'Row House' => 'வரிசை வீடு',
        'Service Apartment' => 'சர்வீஸ் அபார்ட்மெண்ட்',
        'Simplex Apartment' => 'சிம்ப்ளக்ஸ் அபார்ட்மெண்ட்',
        'Standalone Villa' => 'தனித்த வில்லா',
        'Studio' => 'ஸ்டூடியோ',
        'Studio Apartment' => 'ஸ்டூடியோ அபார்ட்மெண்ட்',
        'Top Floor' => 'மேல் தளம்',
        'Twin Villa' => 'இரட்டை வில்லா',
        'Villa' => 'வில்லா',
        'Weekend Home' => 'வார இறுதி வீடு',
    ],
    'commercial' => [
        'Business Centre' => 'வணிக மையம்',
        'Co-working' => 'கூட்டு பணியிடம்',
        'Co-working Desk' => 'கூட்டு பணி மேசை',
        'Cold Storage' => 'குளிர் பதனகிடங்கு',
        'Godown' => 'குடோன்',
        'Ground Floor Showroom' => 'தரைத் தள ஷோரூம்',
        'High Street Shop' => 'முக்கிய வீதிக் கடை',
        'Industrial' => 'தொழிற்சாலை',
        'IT Park Office' => 'ஐ.டி. பூங்கா அலுவலகம்',
        'Logistics Park' => 'சரக்கு போக்குவரத்து பூங்கா',
        'Mall Shop' => 'மால் கடை',
        'Multi-level Showroom' => 'பல தள ஷோரூம்',
        'Office' => 'அலுவலகம்',
        'Retail Shop' => 'சில்லறை கடை',
        'Showroom' => 'ஷோரூம்',
        'Standalone Office' => 'தனித்த அலுவலகம்',
        'Standalone Shop' => 'தனித்த கடை',
        'Warehouse' => 'கிடங்கு',
    ],
    'plot' => [
        'Agricultural Land' => 'விவசாய நிலம்',
        'CMDA Approved Plot' => 'சி.எம்.டி.ஏ. அங்கீகரிக்கப்பட்ட மனை',
        'Commercial Plot' => 'வணிக மனை',
        'Corner Plot' => 'மூலை மனை',
        'Dry Land' => 'புன்செய் நிலம்',
        'DTCP Approved Plot' => 'டி.டி.சி.பி. அங்கீகரிக்கப்பட்ட மனை',
        'Farm Land' => 'பண்ணை நிலம்',
        'Gated Community Plot' => 'கேட்டட் கம்யூனிட்டி மனை',
        'Highway Facing Plot' => 'நெடுஞ்சாலை முகப்பு மனை',
        'Industrial Plot' => 'தொழிற்சாலை மனை',
        'Residential Plot' => 'குடியிருப்பு மனை',
        'Wet Land' => 'நன்செய் நிலம்',
    ],
];

$productCategories = [
    'Furniture' => 'மரச்சாமான்கள்',
    'Sofa' => 'சோஃபா',
    'Bed' => 'கட்டில்',
    'Dining Table' => 'உணவு மேசை',
    'Wardrobe' => 'ஆடை அலமாரி',
    'Home Appliances' => 'வீட்டு உபகரணங்கள்',
    'Refrigerator' => 'குளிர்சாதனப் பெட்டி',
    'Washing Machine' => 'துணி துவைக்கும் இயந்திரம்',
    'Air Conditioner' => 'குளிரூட்டி',
    'Television' => 'தொலைக்காட்சி',
    'Building Materials' => 'கட்டுமானப் பொருட்கள்',
    'Cement' => 'சிமெண்ட்',
    'Bricks & Blocks' => 'செங்கல் மற்றும் கட்டைகள்',
    'Steel & TMT Bars' => 'இரும்பு மற்றும் டி.எம்.டி. கம்பிகள்',
    'Tiles & Sanitaryware' => 'ஓடுகள் மற்றும் கழிப்பறை பொருட்கள்',
    'Home Decor' => 'வீட்டு அலங்காரம்',
    'Curtains & Blinds' => 'திரைச்சீலைகள்',
    'Lighting' => 'விளக்குகள்',
    'Wall Art' => 'சுவர் ஓவியம்',
];

$serviceCategories = [
    'Interior Design' => 'உட்புற வடிவமைப்பு',
    'Home Interiors' => 'வீட்டு உட்புற வடிவமைப்பு',
    'Office Interiors' => 'அலுவலக உட்புற வடிவமைப்பு',
    'Home Cleaning' => 'வீடு சுத்தம் செய்தல்',
    'Deep Cleaning' => 'ஆழ்ந்த சுத்தம்',
    'Pest Control' => 'பூச்சி கட்டுப்பாடு',
    'Legal Services' => 'சட்ட சேவைகள்',
    'Property Registration' => 'சொத்து பதிவு',
    'Legal Documentation' => 'சட்ட ஆவணங்கள்',
    'Packers & Movers' => 'பொருள் கட்டுதல் மற்றும் இடமாற்றம்',
    'Local Shifting' => 'உள்ளூர் இடமாற்றம்',
    'Office Relocation' => 'அலுவலக இடமாற்றம்',
    'Home Renovation' => 'வீடு புதுப்பித்தல்',
    'Painting' => 'வண்ணம் பூசுதல்',
    'Plumbing' => 'குழாய் பணி',
    'Electrical' => 'மின் பணி',
];

$projectTypes = [
    'Apartment' => 'அபார்ட்மெண்ட்',
    'Layout' => 'மனைப் பிரிவு',
];

$propertyFacing = [
    'East' => 'கிழக்கு',
    'West' => 'மேற்கு',
    'North' => 'வடக்கு',
    'South' => 'தெற்கு',
    'North-East' => 'வடகிழக்கு',
    'North-West' => 'வடமேற்கு',
    'South-East' => 'தென்கிழக்கு',
    'South-West' => 'தென்மேற்கு',
];

$areaUnits = [
    'Square Feet' => 'சதுர அடி',
    'Square Meters' => 'சதுர மீட்டர்',
    'Cents' => 'சென்ட்',
    'Acres' => 'ஏக்கர்',
    'Ground' => 'கிரவுண்ட்',
];

$priceUnits = [
    'Total (Lump sum)' => 'மொத்தத் தொகை',
    'Per Sq. Ft.' => 'ஒரு சதுர அடிக்கு',
    'Per Sq. Meter' => 'ஒரு சதுர மீட்டருக்கு',
    'Per Cent' => 'ஒரு சென்டுக்கு',
    'Per Acre' => 'ஒரு ஏக்கருக்கு',
    'Per Ground' => 'ஒரு கிரவுண்டுக்கு',
    'Lakh' => 'லட்சம்',
    'Crore' => 'கோடி',
    'Per Month' => 'மாதம் ஒன்றுக்கு',
];

/** Amenity labels — the same label appears in more than one group, so all match. */
$amenities = [
    'Air Conditioner' => 'குளிரூட்டி',
    'Bed' => 'கட்டில்',
    'Curtains' => 'திரைச்சீலைகள்',
    'Dining Table' => 'உணவு மேசை',
    'Geyser' => 'வெந்நீர் சாதனம்',
    'Refrigerator' => 'குளிர்சாதனப் பெட்டி',
    'Sofa' => 'சோஃபா',
    'Television' => 'தொலைக்காட்சி',
    'Wardrobe' => 'ஆடை அலமாரி',
    'Washing Machine' => 'துணி துவைக்கும் இயந்திரம்',
    '24x7 Security' => '24x7 பாதுகாப்பு',
    'CCTV' => 'சி.சி.டி.வி.',
    'CCTV Surveillance' => 'சி.சி.டி.வி. கண்காணிப்பு',
    'Clubhouse' => 'கிளப் ஹவுஸ்',
    'Club House' => 'கிளப் ஹவுஸ்',
    'Garden' => 'தோட்டம்',
    'Park / Garden' => 'பூங்கா / தோட்டம்',
    'Gym' => 'உடற்பயிற்சி கூடம்',
    'Gymnasium' => 'உடற்பயிற்சி கூடம்',
    'Hospital Nearby' => 'அருகில் மருத்துவமனை',
    'Kids Play Area' => 'குழந்தைகள் விளையாட்டு இடம்',
    'Lift' => 'மின் தூக்கி',
    'Metro/Bus Access' => 'மெட்ரோ / பேருந்து வசதி',
    'Parking' => 'வாகன நிறுத்துமிடம்',
    'Piped Gas' => 'குழாய் எரிவாயு',
    'Power Backup' => 'மின் காப்பு',
    'Rainwater Harvesting' => 'மழைநீர் சேகரிப்பு',
    'School Nearby' => 'அருகில் பள்ளி',
    'Servant Quarter' => 'பணியாளர் அறை',
    'Solar' => 'சூரிய சக்தி',
    'Swimming Pool' => 'நீச்சல் குளம்',
    'Temple Nearby' => 'அருகில் கோயில்',
    'Vaastu Compliant' => 'வாஸ்து படி',
    'Wi-Fi' => 'வை-ஃபை',
];

/** The 38 Tamil Nadu districts — standard Tamil spellings. */
$districts = [
    'Ariyalur' => 'அரியலூர்',
    'Chengalpattu' => 'செங்கல்பட்டு',
    'Chennai' => 'சென்னை',
    'Coimbatore' => 'கோயம்புத்தூர்',
    'Cuddalore' => 'கடலூர்',
    'Dharmapuri' => 'தர்மபுரி',
    'Dindigul' => 'திண்டுக்கல்',
    'Erode' => 'ஈரோடு',
    'Kallakurichi' => 'கள்ளக்குறிச்சி',
    'Kanchipuram' => 'காஞ்சிபுரம்',
    'Kanyakumari' => 'கன்னியாகுமரி',
    'Karur' => 'கரூர்',
    'Krishnagiri' => 'கிருஷ்ணகிரி',
    'Madurai' => 'மதுரை',
    'Mayiladuthurai' => 'மயிலாடுதுறை',
    'Nagapattinam' => 'நாகப்பட்டினம்',
    'Namakkal' => 'நாமக்கல்',
    'Nilgiris' => 'நீலகிரி',
    'Perambalur' => 'பெரம்பலூர்',
    'Pudukkottai' => 'புதுக்கோட்டை',
    'Ramanathapuram' => 'ராமநாதபுரம்',
    'Ranipet' => 'ராணிப்பேட்டை',
    'Salem' => 'சேலம்',
    'Sivaganga' => 'சிவகங்கை',
    'Tenkasi' => 'தென்காசி',
    'Thanjavur' => 'தஞ்சாவூர்',
    'Theni' => 'தேனி',
    'Thoothukudi' => 'தூத்துக்குடி',
    'Tiruchirappalli' => 'திருச்சிராப்பள்ளி',
    'Tirunelveli' => 'திருநெல்வேலி',
    'Tirupattur' => 'திருப்பத்தூர்',
    'Tiruppur' => 'திருப்பூர்',
    'Tiruvallur' => 'திருவள்ளூர்',
    'Tiruvannamalai' => 'திருவண்ணாமலை',
    'Tiruvarur' => 'திருவாரூர்',
    'Vellore' => 'வேலூர்',
    'Viluppuram' => 'விழுப்புரம்',
    'Virudhunagar' => 'விருதுநகர்',
];

$db = Database::connection();
$db->exec('SET NAMES utf8mb4');

$updated = 0;
$missing = [];

/**
 * Apply a name => tamil map to one table. Only fills rows whose Tamil column
 * is still empty, so anything a human has already entered is left alone.
 */
function applyMap(\PDO $db, bool $apply, string $table, string $nameCol, string $taCol, array $map, ?string $extraWhere = null, array $extraParams = []): array
{
    $where = "{$nameCol} = :n AND ({$taCol} IS NULL OR {$taCol} = '')";
    if ($extraWhere) {
        $where .= " AND {$extraWhere}";
    }
    $stmt = $db->prepare("UPDATE {$table} SET {$taCol} = :t WHERE {$where}");

    $count = 0;
    foreach ($map as $en => $ta) {
        $stmt->execute(['t' => $ta, 'n' => $en] + $extraParams);
        $count += $apply ? $stmt->rowCount() : 0;
    }

    // Report English values still untranslated so gaps are visible, not silent.
    $unmatched = [];
    $sel = $db->prepare("SELECT DISTINCT {$nameCol} AS n FROM {$table} WHERE ({$taCol} IS NULL OR {$taCol} = '')"
        . ($extraWhere ? " AND {$extraWhere}" : ''));
    $sel->execute($extraParams);
    foreach ($sel->fetchAll() as $r) {
        if (!isset($map[$r['n']])) {
            $unmatched[] = $r['n'];
        }
    }
    return [$count, $unmatched];
}

if (!$apply) {
    // Dry run: PDO would still execute the UPDATEs, so wrap and roll back.
    $db->beginTransaction();
}

foreach ($propertyTypes as $category => $map) {
    [$n, $miss] = applyMap($db, true, 'property_types', 'name', 'name_ta', $map, 'category = :c', ['c' => $category]);
    $updated += $n;
    foreach ($miss as $m) $missing[] = "property_types/$category: $m";
}

foreach ([
    ['product_categories', 'name', 'name_ta', $productCategories, 'deleted_at IS NULL'],
    ['service_categories', 'name', 'name_ta', $serviceCategories, 'deleted_at IS NULL'],
    ['project_types', 'name', 'name_ta', $projectTypes, null],
    ['property_facing', 'name', 'name_ta', $propertyFacing, null],
    ['area_units', 'name', 'name_ta', $areaUnits, null],
    ['price_units', 'name', 'name_ta', $priceUnits, null],
    ['amenities', 'label', 'label_ta', $amenities, null],
    ['districts', 'name', 'name_ta', $districts, 'deleted_at IS NULL'],
] as [$table, $nameCol, $taCol, $map, $where]) {
    [$n, $miss] = applyMap($db, true, $table, $nameCol, $taCol, $map, $where);
    $updated += $n;
    foreach ($miss as $m) $missing[] = "$table: $m";
}

if (!$apply) {
    $db->rollBack();
    echo "DRY RUN — {$updated} row(s) would be updated. Nothing was written.\n";
} else {
    echo "Updated {$updated} row(s).\n";
}

if ($missing) {
    echo "\nStill untranslated (" . count($missing) . ") — no mapping matched:\n";
    foreach ($missing as $m) echo "  - $m\n";
} else {
    echo "\nEvery targeted row has a Tamil name.\n";
}

echo "\nNote: cities and areas are intentionally left untranslated.\n";
