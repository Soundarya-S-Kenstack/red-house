<?php

namespace App\Services;

use App\Core\ApiException;
use App\Core\Database;
use App\Helpers\Str;
use App\Repositories\AgentRepository;
use App\Repositories\AmenityRepository;
use App\Repositories\MasterLocationRepository;
use App\Repositories\PropertyRepository;
use App\Repositories\PropertyTypeRepository;
use App\Repositories\PublicIdRepository;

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

    public function detail(string $slug): array
    {
        $row = $this->properties->findBySlugWithRelations($slug);
        if (!$row) {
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
        Database::transaction(function () use ($userId, $data, $agent, $slug, $listingType, $category, $propertyType, $subcategoryTypeId, $bhk, $district, $city, $area, $status) {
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
                'title' => $data['title'] ?? ($data['type'] ?? 'Property') . ' in ' . $city['name'],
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

        if (!empty($data['district'])) {
            $district = $this->requireDistrict($data['district']);
            $updates['district_id'] = $district['id'];
            if (!empty($data['city'])) {
                $city = $this->requireCity((int) $district['id'], $data['city']);
                $updates['city_id'] = $city['id'];
                if (!empty($data['locality'])) {
                    $area = $this->findOrNullArea((int) $city['id'], $data['locality']);
                    $updates['area_id'] = $area['id'] ?? null;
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

        return $this->mapRow($this->properties->findBySlugWithRelations($existing['slug']));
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

        return [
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
            'priceMin' => $row['price_min'] !== null ? (int) $row['price_min'] : null,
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
        ];
    }
}
