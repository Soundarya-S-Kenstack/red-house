<?php

namespace App\Services;

use App\Core\ApiException;
use App\Core\ListingVisibility;
use App\Core\Database;
use App\Helpers\Str;
use App\Repositories\AgentRepository;
use App\Repositories\AmenityRepository;
use App\Repositories\MasterLocationRepository;
use App\Repositories\PropertyRepository;
use App\Repositories\PropertyTypeRepository;
use App\Repositories\PublicIdRepository;
use App\Repositories\SocialPostRepository;

class PropertyService
{
    use BilingualMapper;

    private const POSSESSION_STATUSES = ['Ready to Move', 'Under Construction'];
    // Age-of-property ranges in years; the client shows them as "1 - 3 year".
    private const PROPERTY_AGES = ['0-1', '1-3', '3-5', '5-10', '10+'];

    private PropertyRepository $properties;
    private MasterLocationRepository $locations;
    private AmenityRepository $amenities;
    private PropertyTypeRepository $propertyTypes;
    private AgentRepository $agents;
    private PublicIdRepository $publicIds;

    public function __construct()
    {
        $this->properties = new PropertyRepository();
        $this->locations = new MasterLocationRepository();
        $this->amenities = new AmenityRepository();
        $this->propertyTypes = new PropertyTypeRepository();
        $this->agents = new AgentRepository();
        $this->publicIds = new PublicIdRepository();
    }

    public function list(array $filters, int $page = 1, int $limit = 500): array
    {
        $rows = $this->properties->search($filters, $page, $limit);
        return array_map([$this, 'mapRow'], $rows);
    }

    public function detail(string $slug, ?int $viewerId = null, ?string $viewerRole = null): array
    {
        $row = $this->properties->findBySlugWithRelations($slug);
        // Unpublished listings: owner and Super Admin only (see ListingVisibility).
        if (!$row || !ListingVisibility::canView($row, $viewerId, $viewerRole)) {
            throw new ApiException('Property not found', 404);
        }
        $this->properties->update((int) $row['id'], ['views_count' => (int) $row['views_count'] + 1]);
        return $this->mapRow($row);
    }

    /**
     * Creates a property from the Post-Property wizard. $data uses the
     * frontend's field names (listingType, type, district, city, locality,
     * title, bhk[], area, price, ...). Status is always "active" — listings
     * publish immediately and there is no Super Admin approval step.
     */
    public function create(int $userId, array $data): array
    {
        $listingType = $data['listingType'] ?? 'buy';
        // "Residential / Commercial" classification is its own step in the
        // documented flow (independent of Sell/Rent/Wanted), so the frontend
        // sends it explicitly now. Fall back to the old inference from
        // listingType for any older/direct API callers.
        $category = $data['category'] ?? match ($listingType) {
            'commercial' => 'commercial',
            'plot' => 'plot',
            default => 'residential',
        };

        // PG / Hostel: its own listing type. The PG details are the source of
        // truth for the listing's headline rent / deposit (the cheapest
        // sharing option), so cards and sorting work like any rent listing.
        $pg = null;
        if ($listingType === 'pg') {
            $category = 'residential';
            $pg = $this->normalizePg($data['pg'] ?? null);
            $data['type'] = $data['type'] ?? 'PG';
            $data['subcategory'] = $data['subcategory'] ?? match ($pg['pgFor']) {
                ['girls'] => 'PG for Women',
                ['boys'] => 'PG for Men',
                default => null,
            };
            $rents = array_filter(array_column($pg['sharing'], 'rent'));
            $deposits = array_filter(array_column($pg['sharing'], 'deposit'));
            $data['monthlyRent'] = $rents ? min($rents) : null;
            $data['securityDeposit'] = $deposits ? min($deposits) : null;
            $data['rentOrLease'] = 'rent';
            unset($data['price'], $data['priceMin'], $data['priceMax'], $data['bedrooms'], $data['bhk']);
        }

        // Joint Venture: land offered for joint development. No asking price —
        // the JV terms (built-up / profit share) are the headline. The land
        // area is copied to the area columns so cards and filters work.
        $jv = null;
        if ($listingType === 'jv') {
            $jv = $this->normalizeJv($data['jv'] ?? null);
            $category = self::JV_LAND_CATEGORY[$jv['landType']];
            $data['area'] = (int) round($jv['landArea']);
            $data['areaUnit'] = $jv['landAreaUnit'];
            unset(
                $data['price'], $data['priceMin'], $data['priceMax'], $data['areaMax'], $data['bedrooms'], $data['bhk'],
                $data['monthlyRent'], $data['securityDeposit'], $data['rentOrLease'], $data['type'], $data['subcategory']
            );
        }

        $district = $this->requireDistrict($data['district'] ?? null);
        $city = $this->requireCity((int) $district['id'], $data['city'] ?? null);
        $area = !empty($data['locality']) ? $this->findOrNullArea((int) $city['id'], $data['locality']) : null;

        $propertyType = null;
        if (!empty($data['type'])) {
            $propertyType = $this->propertyTypes->findByName($category, $data['type']);
        }
        $subcategoryTypeId = null;
        if (!empty($data['subcategory']) && $propertyType) {
            $sub = $this->propertyTypes->findByName($category, (string) $data['subcategory'], (int) $propertyType['id']);
            $subcategoryTypeId = $sub['id'] ?? null;
        }

        // Property Details step collects a single Bedrooms count (a specific
        // unit has one bedroom count, not a range); bhk[] is kept for
        // backward compatibility with older callers.
        if (isset($data['bedrooms']) && $data['bedrooms'] !== '') {
            $bhk = [(int) $data['bedrooms']];
        } else {
            $bhk = array_values(array_unique(array_map('intval', $data['bhk'] ?? [])));
        }
        sort($bhk);

        $agent = $this->agents->findByUserId($userId);

        $slugBase = Str::slugify(($data['title'] ?? 'property') . '-' . ($data['locality'] ?? $city['name']));
        $slug = $this->uniqueSlug($slugBase);

        // Listings publish immediately — admin approval is not required
        // (website_updates_feature_requirements.md #4). Moderators can still
        // reject/unpublish afterwards via the admin listing actions.
        $status = 'active';

        // One transaction for the listing, its amenities/images and the public
        // ID it claims: a failure anywhere rolls all of it back, so a broken
        // post neither leaves a half-saved row nor burns an ID.
        Database::transaction(function () use ($userId, $data, $agent, $slug, $listingType, $category, $propertyType, $subcategoryTypeId, $bhk, $district, $city, $area, $status, $pg, $jv) {
            $insert = [
                'uuid' => Str::uuid4(),
                'public_id' => $this->publicIds->next(),
                'slug' => $slug,
                'user_id' => $userId,
                'agent_id' => $agent['id'] ?? null,
                'listing_type' => $listingType,
                'wanted_for' => $data['wantedFor'] ?? null,
                'category' => $category,
                'property_type_id' => $propertyType['id'] ?? null,
                'subcategory_id' => $subcategoryTypeId,
                'price_unit' => $data['priceUnit'] ?? null,
                'title' => $data['title'] ?? ($listingType === 'jv' ? 'Land for Joint Venture' : ($data['type'] ?? 'Property')) . ' in ' . $city['name'],
                'description' => $data['description'] ?? null,
                'price_min' => $data['price'] ?? $data['priceMin'] ?? null,
                'price_max' => $data['priceMax'] ?? $data['price'] ?? null,
                'price_per_sqft' => $data['pricePerSqft'] ?? null,
                'negotiable' => !empty($data['negotiable']) ? 1 : 0,
                'rent_or_lease' => $data['rentOrLease'] ?? null,
                'monthly_rent' => $data['monthlyRent'] ?? null,
                'security_deposit' => $data['securityDeposit'] ?? null,
                'lease_deposit' => $data['leaseDeposit'] ?? null,
                'tenant_type' => $data['tenantType'] ?? null,
                'maintenance_included' => isset($data['maintenanceIncluded']) ? (int) (bool) $data['maintenanceIncluded'] : null,
                'maintenance_amount' => $data['maintenanceAmount'] ?? null,
                'budget_min' => $data['budgetMin'] ?? null,
                'budget_max' => $data['budgetMax'] ?? null,
                'bhk_min' => $bhk[0] ?? null,
                'bhk_max' => $bhk[count($bhk) - 1] ?? null,
                'bathrooms' => $data['bathrooms'] ?? null,
                'parking' => $data['parking'] ?? null,
                'area_min' => $data['area'] ?? $data['areaMin'] ?? null,
                'area_max' => $data['areaMax'] ?? $data['area'] ?? null,
                'area_unit' => $data['areaUnit'] ?? 'sqft',
                'plot_length' => $this->positiveOrNull($data['plotLength'] ?? null),
                'plot_width' => $this->positiveOrNull($data['plotWidth'] ?? null),
                'furnishing' => $data['furnishing'] ?? null,
                'facing' => $this->normalizeFacing($data['facing'] ?? null),
                'floor' => $data['floor'] ?? null,
                'age_years' => $data['ageYears'] ?? null,
                'possession_date' => $data['possession'] ?? null,
                'possession_status' => $this->normalizePossessionStatus($data['possessionStatus'] ?? null),
                'rera_number' => $data['rera'] ?? null,
                'district_id' => $district['id'],
                'city_id' => $city['id'],
                'area_id' => $area['id'] ?? null,
                'address' => $data['address'] ?? null,
                'pincode' => $data['pincode'] ?? null,
                'lat' => $data['lat'] ?? null,
                'lng' => $data['lng'] ?? null,
                'map_lat' => $data['mapLat'] ?? null,
                'map_lng' => $data['mapLng'] ?? null,
                'nearby_areas' => !empty($data['nearbyAreas']) && is_array($data['nearbyAreas'])
                    ? implode(',', array_map('trim', $data['nearbyAreas']))
                    : ($data['nearbyAreas'] ?? null),
                'video_url' => $data['videoUrl'] ?? null,
                'status' => $status,
                'expires_at' => date('Y-m-d H:i:s', strtotime('+60 days')),
                'created_by' => $userId,
            ];
            // Only written when the form sends several localities (Wanted
            // posts), so every other post keeps working on a DB that hasn't
            // had schema_v26 yet.
            $localities = $this->normalizeLocalities($data['localities'] ?? null, $data['locality'] ?? null);
            if ($localities !== null) {
                $insert['localities'] = $localities;
            }
            // Age range ("1-3" years) — same rule, so posting keeps working on
            // a DB that hasn't had schema_v28 yet.
            $propertyAge = $this->normalizePropertyAge($data['propertyAge'] ?? null);
            if ($propertyAge !== null) {
                $insert['property_age'] = $propertyAge;
            }
            // Same rule for Wanted posts spanning several cities (schema_v27).
            $preferred = $this->normalizePreferredLocations($data['preferredLocations'] ?? null);
            if ($preferred !== null) {
                $insert['preferred_locations'] = $preferred;
            }
            // PG details (schema_v31) — only written for PG posts.
            if ($pg !== null) {
                $insert['pg_details_json'] = json_encode($pg, JSON_UNESCAPED_UNICODE);
            }
            // JV details (schema_v32) — only written for JV posts.
            if ($jv !== null) {
                $insert['jv_details_json'] = json_encode($jv, JSON_UNESCAPED_UNICODE);
            }
            // The contact typed on the form (schema_v33). Buyers reach the
            // listing on it, so an admin posting for a seller doesn't leave the
            // admin's own (often empty) account phone as the only number.
            foreach ($this->contactColumns($data) as $col => $val) {
                if ($val !== null) {
                    $insert[$col] = $val;
                }
            }
            $propertyId = $this->properties->insert($insert);

            if (!empty($data['amenities'])) {
                $ids = $this->resolveAmenityIds($data['amenities']);
                $this->properties->attachAmenities($propertyId, $ids);
            }
            if (!empty($data['images'])) {
                $this->properties->attachImages($propertyId, $data['images']);
            }
            if ($agent) {
                $this->agents->incrementListingsCount((int) $agent['id'], 1);
            }
        });

        $row = $this->properties->findBySlugWithRelations($slug);
        $mapped = $this->mapRow($row);

        // WhatsApp the poster their post, and alert the office numbers and the
        // channel partners serving this location (WhatsAppService).
        $this->sendShareLink($mapped, $data, 'property');

        return $mapped;
    }

    /**
     * contact_name / contact_phone from the form's `agent` block (or flat
     * contactName / contactPhone), limited to the columns this DB has. A blank
     * or malformed value maps to null, which callers skip.
     *
     * @return array<string, ?string>
     */
    private function contactColumns(array $data): array
    {
        $name = trim((string) ($data['agent']['name'] ?? $data['contactName'] ?? ''));
        $digits = preg_replace('/\D+/', '', (string) ($data['agent']['phone'] ?? $data['contactPhone'] ?? ''));
        $digits = strlen($digits) > 10 ? substr($digits, -10) : $digits;
        $out = [];
        if ($this->properties->hasColumn('contact_name')) {
            $out['contact_name'] = $name !== '' ? mb_substr($name, 0, 120) : null;
        }
        if ($this->properties->hasColumn('contact_phone')) {
            $out['contact_phone'] = preg_match('/^[6-9]\d{9}$/', $digits) ? $digits : null;
        }
        return $out;
    }

    /**
     * Deliver the shareable listing link to the channel partner the listing was
     * assigned to, and to the number typed on the form when that differs.
     * Fire-and-forget: a gateway outage must never fail the create request.
     */
    private function sendShareLink(array $mapped, array $data, string $kind): void
    {
        (new WhatsAppService())->notifyListingPublished(
            $kind,
            $mapped,
            $data['agent']['phone'] ?? $data['contactPhone'] ?? null
        );
    }

    /**
     * Partial update for the owner's "Edit Listing" action. Only fields
     * present in $data are touched; the listing stays "active" — there is no
     * approval flow to send it back to.
     */
    public function update(int $propertyId, array $data): array
    {
        $existing = $this->properties->find($propertyId);
        if (!$existing) {
            throw new ApiException('Property not found', 404);
        }

        $updates = [];
        $simpleFields = [
            'title' => 'title', 'description' => 'description', 'address' => 'address', 'pincode' => 'pincode',
            'price' => 'price_min', 'priceMax' => 'price_max', 'pricePerSqft' => 'price_per_sqft',
            'negotiable' => 'negotiable', 'monthlyRent' => 'monthly_rent', 'securityDeposit' => 'security_deposit',
            'leaseDeposit' => 'lease_deposit', 'tenantType' => 'tenant_type', 'maintenanceIncluded' => 'maintenance_included',
            'maintenanceAmount' => 'maintenance_amount', 'budgetMin' => 'budget_min', 'budgetMax' => 'budget_max',
            'bathrooms' => 'bathrooms', 'parking' => 'parking', 'areaUnit' => 'area_unit', 'furnishing' => 'furnishing',
            'floor' => 'floor', 'ageYears' => 'age_years', 'videoUrl' => 'video_url',
            'priceUnit' => 'price_unit',
        ];
        foreach ($simpleFields as $key => $column) {
            if (array_key_exists($key, $data)) {
                $updates[$column] = $data[$key];
            }
        }
        if (array_key_exists('area', $data)) {
            $updates['area_min'] = $data['area'];
            $updates['area_max'] = $data['areaMax'] ?? $data['area'];
        }
        if (array_key_exists('facing', $data)) {
            $updates['facing'] = $this->normalizeFacing($data['facing']);
        }
        if (array_key_exists('possessionStatus', $data)) {
            $updates['possession_status'] = $this->normalizePossessionStatus($data['possessionStatus']);
        }
        // The admin form always sends propertyAge (null to clear), so only
        // touch the column once schema_v28 has added it — otherwise every
        // edit would 500 on an unmigrated DB.
        if (array_key_exists('propertyAge', $data) && array_key_exists('property_age', $existing)) {
            $updates['property_age'] = $this->normalizePropertyAge($data['propertyAge']);
        }
        foreach (['plotLength' => 'plot_length', 'plotWidth' => 'plot_width'] as $key => $column) {
            if (array_key_exists($key, $data)) {
                $updates[$column] = $this->positiveOrNull($data[$key]);
            }
        }
        if (array_key_exists('bedrooms', $data)) {
            $updates['bhk_min'] = $data['bedrooms'];
            $updates['bhk_max'] = $data['bedrooms'];
        }

        // Fields the posting form sets that an edit must be able to change
        // too (the full partner edit form sends them; older quick edits don't).
        foreach (['mapLat' => 'map_lat', 'mapLng' => 'map_lng'] as $key => $column) {
            if (array_key_exists($key, $data)) {
                $updates[$column] = is_numeric($data[$key]) ? (float) $data[$key] : null;
            }
        }
        if (array_key_exists('nearbyAreas', $data)) {
            $updates['nearby_areas'] = is_array($data['nearbyAreas'])
                ? (implode(',', array_filter(array_map('trim', $data['nearbyAreas']))) ?: null)
                : ($data['nearbyAreas'] ?: null);
        }
        if (array_key_exists('rentOrLease', $data) && $existing['listing_type'] === 'rent') {
            $updates['rent_or_lease'] = in_array($data['rentOrLease'], ['rent', 'lease'], true) ? $data['rentOrLease'] : 'rent';
        }
        if (array_key_exists('wantedFor', $data) && $existing['listing_type'] === 'wanted') {
            $updates['wanted_for'] = $data['wantedFor'] ?: null;
        }
        // Category / type / sub-category: resolved exactly as on create. PG and
        // JV keep theirs — PG is always residential "PG", JV's category comes
        // from its land type below and it has no property type.
        if (array_key_exists('type', $data) && !in_array($existing['listing_type'], ['pg', 'jv'], true)) {
            $category = $data['category'] ?? $existing['category'];
            $propertyType = !empty($data['type']) ? $this->propertyTypes->findByName($category, (string) $data['type']) : null;
            $subId = null;
            if (!empty($data['subcategory']) && $propertyType) {
                $sub = $this->propertyTypes->findByName($category, (string) $data['subcategory'], (int) $propertyType['id']);
                $subId = $sub['id'] ?? null;
            }
            $updates['category'] = $category;
            $updates['property_type_id'] = $propertyType['id'] ?? null;
            $updates['subcategory_id'] = $subId;
        }

        if (!empty($data['district'])) {
            $district = $this->requireDistrict($data['district']);
            $updates['district_id'] = $district['id'];
            if (!empty($data['city'])) {
                $city = $this->requireCity((int) $district['id'], $data['city']);
                $updates['city_id'] = $city['id'];
                if (!empty($data['locality'])) {
                    $area = $this->findOrNullArea((int) $city['id'], $data['locality']);
                    $updates['area_id'] = $area['id'] ?? null;
                } elseif (array_key_exists('locality', $data)) {
                    // Locality sent empty = the poster cleared it.
                    $updates['area_id'] = null;
                }
            }
        }

        if (array_key_exists('localities', $data)) {
            $updates['localities'] = $this->normalizeLocalities($data['localities'], $data['locality'] ?? null);
        }
        if (array_key_exists('preferredLocations', $data)) {
            $preferred = $this->normalizePreferredLocations($data['preferredLocations']);
            // Writing NULL over a NULL/absent column changes nothing, and
            // skipping it keeps single-location edits working on a DB that
            // hasn't had schema_v27 yet.
            if ($preferred !== null || !empty($existing['preferred_locations'])) {
                $updates['preferred_locations'] = $preferred;
            }
        }

        if (array_key_exists('pg', $data) && $existing['listing_type'] === 'pg') {
            $pg = $this->normalizePg($data['pg']);
            $updates['pg_details_json'] = json_encode($pg, JSON_UNESCAPED_UNICODE);
            $rents = array_filter(array_column($pg['sharing'], 'rent'));
            $deposits = array_filter(array_column($pg['sharing'], 'deposit'));
            $updates['monthly_rent'] = $rents ? min($rents) : null;
            $updates['security_deposit'] = $deposits ? min($deposits) : null;
        }

        if (array_key_exists('jv', $data) && $existing['listing_type'] === 'jv') {
            $jv = $this->normalizeJv($data['jv']);
            $updates['jv_details_json'] = json_encode($jv, JSON_UNESCAPED_UNICODE);
            $updates['category'] = self::JV_LAND_CATEGORY[$jv['landType']];
            $updates['area_min'] = (int) round($jv['landArea']);
            $updates['area_max'] = $updates['area_min'];
            $updates['area_unit'] = $jv['landAreaUnit'];
        }

        if (array_key_exists('agent', $data) || array_key_exists('contactPhone', $data) || array_key_exists('contactName', $data)) {
            foreach ($this->contactColumns($data) as $col => $val) {
                if ($val !== null) {
                    $updates[$col] = $val;
                }
            }
        }

        if (!empty($updates)) {
            // Edits no longer send a listing back for re-approval (#4).
            $this->properties->update($propertyId, $updates);
        }

        if (array_key_exists('amenities', $data)) {
            $this->properties->clearAmenities($propertyId);
            $this->properties->attachAmenities($propertyId, $this->resolveAmenityIds($data['amenities']));
        }
        if (array_key_exists('images', $data)) {
            $this->properties->clearImages($propertyId);
            $this->properties->attachImages($propertyId, $data['images']);
        }
        SocialPostRepository::syncListing('property', $propertyId);

        return $this->mapRow($this->properties->findBySlugWithRelations($existing['slug']));
    }

    /** PG option vocabularies — keys must match client/src/lib/pg.js. */
    private const PG_FOR = ['girls', 'boys'];
    private const PG_SUITED_FOR = ['students', 'professionals'];
    private const PG_MEALS = ['breakfast', 'lunch', 'dinner'];
    private const PG_COMMON_AREAS = ['living_room', 'study_room', 'library', 'kitchen', 'dining_hall'];
    private const PG_SHARING = ['private', 'double', 'triple', 'three_plus'];

    /**
     * Cleans the PG details posted by the PG / Hostel form:
     *   { pgFor[], suitedFor[], food{available, meals[]}, commonAreas[],
     *     totalBeds, availableBeds, sharing[{type, rent, deposit, amenities[]}] }
     * Unknown option values are dropped; unknown/duplicate sharing types and a
     * PG without any sharing option are rejected.
     */
    private function normalizePg(mixed $pg): array
    {
        if (!is_array($pg)) {
            throw new ApiException('PG details are required', 422);
        }
        $pick = static fn($list, array $allowed) => array_values(array_intersect($allowed, array_map('strval', (array) $list)));
        $int = static fn($v) => ($v === null || $v === '') ? null : max(0, (int) $v);

        $pgFor = $pick($pg['pgFor'] ?? [], self::PG_FOR);
        if (!$pgFor) {
            throw new ApiException('Choose who the PG is for (Girls / Boys)', 422);
        }
        $food = (array) ($pg['food'] ?? []);
        $foodAvailable = !empty($food['available']);
        $meals = $foodAvailable ? $pick($food['meals'] ?? [], self::PG_MEALS) : [];

        $totalBeds = $int($pg['totalBeds'] ?? null);
        $availableBeds = $int($pg['availableBeds'] ?? null);
        if ($totalBeds !== null && $availableBeds !== null && $availableBeds > $totalBeds) {
            throw new ApiException("Available beds can't exceed total beds", 422);
        }

        $sharing = [];
        $seen = [];
        foreach ((array) ($pg['sharing'] ?? []) as $s) {
            if (!is_array($s)) {
                continue;
            }
            $type = (string) ($s['type'] ?? '');
            if (!in_array($type, self::PG_SHARING, true)) {
                throw new ApiException("Unknown sharing type '$type'", 422);
            }
            if (isset($seen[$type])) {
                throw new ApiException("Sharing type '$type' is listed twice", 422);
            }
            $seen[$type] = true;
            $rent = $int($s['rent'] ?? null);
            if (!$rent) {
                throw new ApiException('Enter the monthly rent for every sharing option', 422);
            }
            $sharing[] = [
                'type' => $type,
                'rent' => $rent,
                'deposit' => $int($s['deposit'] ?? null),
                'amenities' => array_values(array_unique(array_filter(array_map(
                    fn($c) => preg_match('/^[a-z0-9_\-]{1,60}$/', (string) $c) ? (string) $c : null,
                    (array) ($s['amenities'] ?? [])
                )))),
            ];
        }
        if (!$sharing) {
            throw new ApiException('Add at least one sharing option with its rent', 422);
        }
        $order = array_flip(self::PG_SHARING);
        usort($sharing, fn($a, $b) => $order[$a['type']] <=> $order[$b['type']]);

        return [
            'pgFor' => $pgFor,
            'suitedFor' => $pick($pg['suitedFor'] ?? [], self::PG_SUITED_FOR),
            'food' => ['available' => $foodAvailable, 'meals' => $meals],
            'commonAreas' => $pick($pg['commonAreas'] ?? [], self::PG_COMMON_AREAS),
            'totalBeds' => $totalBeds,
            'availableBeds' => $availableBeds,
            'sharing' => $sharing,
        ];
    }

    /** JV option vocabularies — keys must match client/src/lib/jv.js. */
    private const JV_PROJECT_TYPES = ['apartment', 'layout', 'commercial', 'villa', 'others'];
    private const JV_LAND_TYPES = ['agriculture', 'residential', 'commercial', 'industrial', 'others'];
    private const JV_TERMS = ['builtup_share', 'profit_share', 'negotiable'];
    private const JV_AREA_UNITS = ['acres', 'cents', 'sqft'];
    private const JV_ROAD_UNITS = ['ft', 'm'];
    /** properties.category is a 3-value enum; the land type maps onto it for filters. */
    private const JV_LAND_CATEGORY = [
        'agriculture' => 'plot', 'residential' => 'residential', 'commercial' => 'commercial',
        'industrial' => 'commercial', 'others' => 'plot',
    ];

    /**
     * Cleans the JV details posted by the Joint Venture form:
     *   { landmark, projectTypes[], landType, landArea, landAreaUnit, terms[],
     *     ownerBuiltupShare, ownerProfitShare, roadWidth, roadWidthUnit,
     *     contactPhone, whatsappPhone }
     * Shares are the landowner's percentage (the developer gets the rest) and
     * are only kept for the term they belong to.
     */
    private function normalizeJv(mixed $jv): array
    {
        if (!is_array($jv)) {
            throw new ApiException('Joint venture details are required', 422);
        }
        $pick = static fn($list, array $allowed) => array_values(array_intersect($allowed, array_map('strval', (array) $list)));
        $positive = static fn($v) => is_numeric($v) && (float) $v > 0 ? round((float) $v, 2) : null;
        $percent = static function ($v, string $label) {
            if ($v === null || $v === '') {
                return null;
            }
            if (!is_numeric($v) || (float) $v <= 0 || (float) $v >= 100) {
                throw new ApiException("$label must be between 1 and 99 %", 422);
            }
            return round((float) $v, 2);
        };
        $phone = static function ($v, string $label) {
            $d = substr(preg_replace('/\D+/', '', (string) $v), -10);
            if ($d === '') {
                return null;
            }
            if (!preg_match('/^[6-9]\d{9}$/', $d)) {
                throw new ApiException("Enter a valid 10-digit $label number", 422);
            }
            return $d;
        };

        $projectTypes = $pick($jv['projectTypes'] ?? [], self::JV_PROJECT_TYPES);
        if (!$projectTypes) {
            throw new ApiException('Choose at least one project type for the JV', 422);
        }
        $landType = (string) ($jv['landType'] ?? '');
        if (!in_array($landType, self::JV_LAND_TYPES, true)) {
            throw new ApiException('Choose the property type (Agriculture / Residential / Commercial / Industrial / Others)', 422);
        }
        $landArea = $positive($jv['landArea'] ?? null);
        if ($landArea === null) {
            throw new ApiException('Enter the land area', 422);
        }
        $landAreaUnit = (string) ($jv['landAreaUnit'] ?? '');
        if (!in_array($landAreaUnit, self::JV_AREA_UNITS, true)) {
            throw new ApiException('Land area unit must be one of: ' . implode(', ', self::JV_AREA_UNITS), 422);
        }
        $terms = $pick($jv['terms'] ?? [], self::JV_TERMS);
        if (!$terms) {
            throw new ApiException('Choose the JV terms (Built-up area share / Profit share / Negotiable)', 422);
        }
        $roadWidth = $positive($jv['roadWidth'] ?? null);
        $roadWidthUnit = (string) ($jv['roadWidthUnit'] ?? 'ft');
        if (!in_array($roadWidthUnit, self::JV_ROAD_UNITS, true)) {
            $roadWidthUnit = 'ft';
        }
        $contactPhone = $phone($jv['contactPhone'] ?? null, 'contact');
        if ($contactPhone === null) {
            throw new ApiException('Contact number is required', 422);
        }

        return [
            'landmark' => mb_substr(trim((string) ($jv['landmark'] ?? '')), 0, 150) ?: null,
            'projectTypes' => $projectTypes,
            'landType' => $landType,
            'landArea' => $landArea,
            'landAreaUnit' => $landAreaUnit,
            'terms' => $terms,
            'ownerBuiltupShare' => in_array('builtup_share', $terms, true)
                ? $percent($jv['ownerBuiltupShare'] ?? null, 'Landowner built-up share') : null,
            'ownerProfitShare' => in_array('profit_share', $terms, true)
                ? $percent($jv['ownerProfitShare'] ?? null, 'Landowner profit share') : null,
            'roadWidth' => $roadWidth,
            'roadWidthUnit' => $roadWidth !== null ? $roadWidthUnit : null,
            'contactPhone' => $contactPhone,
            'whatsappPhone' => $phone($jv['whatsappPhone'] ?? null, 'WhatsApp') ?? $contactPhone,
        ];
    }

    private function resolveAmenityIds(array $codes): array
    {
        $ids = [];
        foreach ($codes as $code) {
            $a = $this->amenities->findByCode($code);
            if ($a) {
                $ids[] = (int) $a['id'];
            }
        }
        return $ids;
    }

    private function requireDistrict(?string $name): array
    {
        if (!$name) {
            throw new ApiException('District is required', 422);
        }
        $district = $this->locations->findDistrictByName($name);
        if (!$district) {
            throw new ApiException("Unknown district: $name", 422);
        }
        return $district;
    }

    private function requireCity(int $districtId, ?string $name): array
    {
        if (!$name) {
            throw new ApiException('City is required', 422);
        }
        $city = $this->locations->findCityByName($districtId, $name);
        if ($city) {
            return $city;
        }
        // Auto-provision a city under the district so agents can list
        // localities the master data hasn't caught up with yet; Super Admin
        // can curate/merge these later from the master-data screen.
        $id = $this->locations->insertCity($districtId, $name);
        return ['id' => $id, 'district_id' => $districtId, 'name' => $name];
    }

    private function findOrNullArea(int $cityId, string $name): ?array
    {
        $area = $this->locations->findAreaByName($cityId, $name);
        if ($area) {
            return $area;
        }
        $id = $this->locations->insertArea($cityId, $name);
        return ['id' => $id, 'city_id' => $cityId, 'name' => $name];
    }

    /**
     * Facing is one direction for a Sell/Rent listing, or several for a Wanted
     * post ("North, East"). Accepts an array or a comma-separated string and
     * stores a de-duplicated, comma-separated string (column is VARCHAR(120)).
     */
    /**
     * A sell/rent property is Ready to Move or Under Construction. "Upcoming"
     * is a project-only status (ProjectService).
     */
    private function normalizePossessionStatus(mixed $status): ?string
    {
        if ($status === null || $status === '') {
            return null;
        }
        if (!in_array($status, self::POSSESSION_STATUSES, true)) {
            throw new ApiException('Possession status must be one of: ' . implode(', ', self::POSSESSION_STATUSES), 422);
        }
        return $status;
    }

    /** Age range code from PROPERTY_AGES, or null when not given. */
    private function normalizePropertyAge(mixed $age): ?string
    {
        if ($age === null || $age === '') {
            return null;
        }
        if (!in_array($age, self::PROPERTY_AGES, true)) {
            throw new ApiException('Age of property must be one of: ' . implode(', ', self::PROPERTY_AGES), 422);
        }
        return $age;
    }

    private function normalizeFacing(mixed $value): ?string
    {
        $parts = is_array($value) ? $value : explode(',', (string) $value);
        $parts = array_values(array_unique(array_filter(array_map(fn($v) => trim((string) $v), $parts), 'strlen')));
        if (!$parts) {
            return null;
        }
        $joined = implode(', ', $parts);
        if (mb_strlen($joined) > 120) {
            throw new ApiException('Too many facing directions selected', 422);
        }
        return $joined;
    }

    /** Land dimensions: a blank or non-positive entry is stored as "not given". */
    private function positiveOrNull(mixed $value): ?float
    {
        return is_numeric($value) && (float) $value > 0 ? round((float) $value, 2) : null;
    }

    private function uniqueSlug(string $base): string
    {
        $slug = $base;
        $i = 1;
        while ($this->properties->existsAnyBy('slug', $slug)) {
            $slug = $base . '-' . (++$i);
        }
        return $slug;
    }

    /**
     * Every preferred locality of a Wanted post as "A,B,C", primary first.
     * The primary pick also resolves the listing's own area_id; this column
     * keeps the rest. Null when there's nothing beyond a single locality.
     */
    private function normalizeLocalities(mixed $list, ?string $primary): ?string
    {
        $names = is_array($list) ? $list : explode(',', (string) $list);
        if ($primary !== null && trim($primary) !== '') {
            array_unshift($names, $primary);
        }
        $clean = [];
        foreach ($names as $name) {
            // Commas separate entries, so one can't live inside a name.
            $name = trim(str_replace(',', ' ', (string) $name));
            if ($name !== '' && !in_array(mb_strtolower($name), array_map('mb_strtolower', $clean), true)) {
                $clean[] = mb_substr($name, 0, 120);
            }
        }
        $clean = array_slice($clean, 0, 10);
        return count($clean) > 1 ? implode(',', $clean) : null;
    }

    /**
     * Preferred locations of a Wanted post, as JSON for the
     * `preferred_locations` column: [{district, city, locality}], primary
     * first. District and city must exist in the master data and are stored
     * by their canonical names; locality is free text (it may come from the
     * Nominatim-backed list, which has no master row). Returns null for zero
     * or one location — the listing's own district/city/locality covers that.
     */
    private function normalizePreferredLocations(mixed $list): ?string
    {
        if (!is_array($list)) {
            return null;
        }
        $clean = [];
        $seen = [];
        foreach ($list as $loc) {
            if (!is_array($loc) || empty($loc['district']) || empty($loc['city'])) {
                continue;
            }
            $district = $this->requireDistrict((string) $loc['district']);
            $city = $this->locations->findCityByName((int) $district['id'], (string) $loc['city']);
            if (!$city) {
                throw new ApiException("Unknown city: {$loc['city']} in {$district['name']}", 422);
            }
            $locality = mb_substr(trim((string) ($loc['locality'] ?? '')), 0, 120);
            $key = mb_strtolower("{$district['id']}|{$city['id']}|$locality");
            if (isset($seen[$key])) {
                continue;
            }
            $seen[$key] = true;
            $clean[] = [
                'district' => $district['name'],
                'city' => $city['name'],
                'locality' => $locality !== '' ? $locality : null,
            ];
        }
        $clean = array_slice($clean, 0, 10);
        return count($clean) > 1 ? json_encode($clean, JSON_UNESCAPED_UNICODE) : null;
    }

    public function mapRow(array $row): array
    {
        $bhkMin = $row['bhk_min'] !== null ? (int) $row['bhk_min'] : null;
        $bhkMax = $row['bhk_max'] !== null ? (int) $row['bhk_max'] : null;
        $bhk = [];
        if ($bhkMin !== null) {
            $bhk = $bhkMin === $bhkMax || $bhkMax === null ? [$bhkMin] : [$bhkMin, $bhkMax];
        }

        // JV details; null for every other listing type (and on a DB that
        // hasn't had schema_v32 yet, where the column is absent).
        $jv = !empty($row['jv_details_json'])
            ? (json_decode((string) $row['jv_details_json'], true) ?: null)
            : null;

        $mapped = [
            'id' => (int) $row['id'],
            'uuid' => $row['uuid'],
            'publicId' => $row['public_id'] ?? null,
            'slug' => $row['slug'],
            'title' => $row['title'],
            'type' => $row['property_type_name'],
            'typeTa' => $this->ta($row, 'property_type_name_ta'),
            // Sub-property (child of `type`). It was stored on create but
            // never returned, so the Sub-Property search filter and the
            // filter panel's Sub-Category section could never match anything.
            'subcategory' => $row['subcategory_name'] ?? null,
            'subcategoryTa' => $this->ta($row, 'subcategory_name_ta'),
            'category' => $row['category'],
            'listingType' => $row['listing_type'],
            'wantedFor' => $row['wanted_for'] ?? null,
            'budgetMin' => $row['budget_min'] !== null ? (int) $row['budget_min'] : null,
            'budgetMax' => $row['budget_max'] !== null ? (int) $row['budget_max'] : null,
            'pincode' => $row['pincode'] ?? null,
            'videoUrl' => $row['video_url'] ?? null,
            'ownerPhone' => $row['owner_phone'] ?? null,
            // Contact typed on the post form (schema_v33) — Call / WhatsApp
            // prefer it over ownerPhone (lib/format.js contactNumbers).
            'contactName' => ($row['contact_name'] ?? null) ?: null,
            'contactPhone' => ($row['contact_phone'] ?? null) ?: null,
            'priceMin' => $row['price_min'] !== null ? (int) $row['price_min'] : null,
            'priceUnit' => $row['price_unit'] ?? null,
            'priceMax' => $row['price_max'] !== null ? (int) $row['price_max'] : null,
            'pricePerSqft' => $row['price_per_sqft'] !== null ? (int) $row['price_per_sqft'] : null,
            'negotiable' => (bool) $row['negotiable'],
            'rentOrLease' => $row['rent_or_lease'],
            'monthlyRent' => $row['monthly_rent'] !== null ? (int) $row['monthly_rent'] : null,
            'securityDeposit' => $row['security_deposit'] !== null ? (int) $row['security_deposit'] : null,
            'leaseDeposit' => $row['lease_deposit'] !== null ? (int) $row['lease_deposit'] : null,
            'tenantType' => $row['tenant_type'],
            'maintenanceIncluded' => $row['maintenance_included'] !== null ? (bool) $row['maintenance_included'] : null,
            'maintenanceAmount' => $row['maintenance_amount'] !== null ? (int) $row['maintenance_amount'] : null,
            'bhk' => $bhk,
            'areaMin' => $row['area_min'] !== null ? (int) $row['area_min'] : null,
            'areaMax' => $row['area_max'] !== null ? (int) $row['area_max'] : null,
            'areaUnit' => $row['area_unit'],
            'plotLength' => isset($row['plot_length']) ? (float) $row['plot_length'] : null,
            'plotWidth' => isset($row['plot_width']) ? (float) $row['plot_width'] : null,
            'bathrooms' => $row['bathrooms'] !== null ? (int) $row['bathrooms'] : null,
            'parking' => $row['parking'] !== null ? (int) $row['parking'] : null,
            'furnishing' => $row['furnishing'],
            'facing' => $row['facing'],
            'floor' => $row['floor'],
            'ageYears' => $row['age_years'] !== null ? (int) $row['age_years'] : null,
            'possession' => $row['possession_date'],
            'possessionStatus' => $row['possession_status'],
            'propertyAge' => $row['property_age'] ?? null,
            'rera' => $row['rera_number'],
            'verified' => (bool) $row['verified'],
            'postedBy' => $row['agent_id'] ? 'Agent' : 'Owner',
            'district' => $row['district_name'],
            'districtTa' => $this->ta($row, 'district_name_ta'),
            'city' => $row['city_name'],
            'cityTa' => $this->ta($row, 'city_name_ta'),
            'locality' => $row['area_name'],
            'localityTa' => $this->ta($row, 'area_name_ta'),
            'address' => $row['address'],
            'lat' => $row['lat'] !== null ? (float) $row['lat'] : null,
            'lng' => $row['lng'] !== null ? (float) $row['lng'] : null,
            'mapLat' => isset($row['map_lat']) && $row['map_lat'] !== null ? (float) $row['map_lat'] : null,
            'mapLng' => isset($row['map_lng']) && $row['map_lng'] !== null ? (float) $row['map_lng'] : null,
            // All preferred localities of a Wanted post (primary first); [] for
            // a listing with just the one locality in `locality`.
            'localities' => !empty($row['localities'])
                ? array_values(array_filter(array_map('trim', explode(',', (string) $row['localities']))))
                : [],
            // Wanted post spanning several cities/districts (primary first);
            // [] when it has a single location. empty() also covers a DB that
            // hasn't had schema_v27 yet, where the column is absent.
            'preferredLocations' => !empty($row['preferred_locations'])
                ? (json_decode((string) $row['preferred_locations'], true) ?: [])
                : [],
            // PG / Hostel details; null for every other listing type (and on
            // a DB that hasn't had schema_v31 yet, where the column is absent).
            'pg' => !empty($row['pg_details_json'])
                ? (json_decode((string) $row['pg_details_json'], true) ?: null)
                : null,
            'nearbyAreas' => !empty($row['nearby_areas'])
                ? array_values(array_filter(array_map('trim', explode(',', (string) $row['nearby_areas']))))
                : [],
            'expiresAt' => $row['expires_at'] ?? null,
            'amenities' => $row['_amenities'] ?? [],
            'images' => $row['_images'] ?? [],
            'description' => $row['description'],
            'agentId' => $row['agent_id'] !== null ? (int) $row['agent_id'] : null,
            'status' => $row['status'],
            'createdAt' => $row['created_at'],
            'featured' => (bool) $row['featured'],
            'jv' => $jv,
        ];

        if ($jv !== null) {
            // area_min is an INT column; the JSON keeps the exact figure
            // ("2.5 acres").
            if (!empty($jv['landArea'])) {
                $mapped['areaMin'] = $mapped['areaMax'] = (float) $jv['landArea'];
                $mapped['areaUnit'] = $jv['landAreaUnit'] ?? $mapped['areaUnit'];
            }
            // The numbers the landowner gave on the form: Call / WhatsApp on
            // the site and the WhatsApp post use these over the account phone.
            $mapped['contactPhone'] = $jv['contactPhone'] ?? $mapped['contactPhone'];
            $mapped['whatsappPhone'] = $jv['whatsappPhone'] ?? null;
        }
        return $mapped;
    }
}
