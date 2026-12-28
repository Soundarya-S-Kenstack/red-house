<?php

namespace App\Services;

use App\Core\ApiException;
use App\Core\ListingVisibility;
use App\Core\Database;
use App\Helpers\Str;
use App\Repositories\AgentRepository;
use App\Repositories\AmenityRepository;
use App\Repositories\MasterLocationRepository;
use App\Repositories\PlotRepository;
use App\Repositories\ProjectRepository;
use App\Repositories\PublicIdRepository;
use App\Repositories\SocialPostRepository;

class ProjectService
{
    use BilingualMapper;

    private const POSSESSION_STATUSES = ['Ready to Move', 'Under Construction', 'Upcoming'];

    private ProjectRepository $projects;
    private MasterLocationRepository $locations;
    private AmenityRepository $amenities;
    private AgentRepository $agents;
    private PlotRepository $plots;
    private PlotService $plotService;
    private PublicIdRepository $publicIds;

    public function __construct()
    {
        $this->projects = new ProjectRepository();
        $this->locations = new MasterLocationRepository();
        $this->amenities = new AmenityRepository();
        $this->agents = new AgentRepository();
        $this->plots = new PlotRepository();
        $this->plotService = new PlotService();
        $this->publicIds = new PublicIdRepository();
    }

    public function list(array $filters, int $page = 1, int $limit = 500): array
    {
        $rows = $this->projects->search($filters, $page, $limit);
        if (!$rows) {
            return [];
        }
        $ids = array_map(fn($r) => (int) $r['id'], $rows);
        $plotsByProject = $this->plots->forProjects($ids);
        foreach ($rows as &$row) {
            $row['_plots'] = $plotsByProject[(int) $row['id']] ?? [];
        }
        unset($row);
        return array_map([$this, 'mapRow'], $rows);
    }

    public function detail(string $slug, ?int $viewerId = null, ?string $viewerRole = null): array
    {
        $row = $this->projects->findBySlugWithRelations($slug);
        // Unpublished listings: owner and Super Admin only (see ListingVisibility).
        if (!$row || !ListingVisibility::canView($row, $viewerId, $viewerRole)) {
            throw new ApiException('Project not found', 404);
        }
        $this->projects->update((int) $row['id'], ['views_count' => (int) $row['views_count'] + 1]);
        $row['_plots'] = $this->plots->forProject((int) $row['id']);
        return $this->mapRow($row);
    }

    public function create(int $userId, array $data): array
    {
        $district = $this->requireDistrict($data['district'] ?? null);
        $city = $this->requireCity((int) $district['id'], $data['city'] ?? null);
        $area = !empty($data['locality']) ? $this->findOrNullArea((int) $city['id'], $data['locality']) : null;

        $projectTypeId = !empty($data['type']) ? $this->projects->findProjectTypeIdByName($data['type']) : null;

        $bhk = array_values(array_unique(array_map('intval', $data['bhk'] ?? [])));
        sort($bhk);

        // Apartment tower breakdown — when given, it is the source of truth
        // for the project's bhk / price / area / unit figures.
        $towers = isset($data['towers']) ? $this->normalizeTowers($data['towers']) : null;
        if ($towers) {
            $summary = $this->summarizeTowers($towers);
            $bhk = $summary['bhk'];
            foreach (['priceMin', 'priceMax', 'areaMin', 'areaMax', 'totalUnits', 'availableUnits'] as $k) {
                $data[$k] = $summary[$k];
            }
        }

        $agent = $this->agents->findByUserId($userId);
        $slug = $this->uniqueSlug(Str::slugify(($data['title'] ?? 'project') . '-' . ($data['locality'] ?? $city['name'])));

        // Listing, amenities, images, per-site plots and the claimed public ID
        // commit together — a bad plot row (e.g. a duplicate site number) used
        // to leave a half-created project behind and burn its ID.
        Database::transaction(function () use ($userId, $data, $agent, $slug, $projectTypeId, $bhk, $district, $city, $area, $towers) {
            $insert = [
                'uuid' => Str::uuid4(),
                'public_id' => $this->publicIds->next(),
                'slug' => $slug,
                'user_id' => $userId,
                'agent_id' => $agent['id'] ?? null,
                'title' => $data['title'] ?? 'New Project',
                'builder_name' => $data['builder'] ?? null,
                'project_type_id' => $projectTypeId,
                'layout_type' => $data['layoutType'] ?? null,
                'description' => $data['description'] ?? null,
                'bhk_min' => $bhk[0] ?? null,
                'bhk_max' => $bhk[count($bhk) - 1] ?? null,
                'price_min' => $data['priceMin'] ?? null,
                'price_max' => $data['priceMax'] ?? null,
                'price_per_sqft' => $data['pricePerSqft'] ?? null,
                'payment_plan' => $data['paymentPlan'] ?? null,
                'area_min' => $data['areaMin'] ?? null,
                'area_max' => $data['areaMax'] ?? null,
                'area_unit' => $data['areaUnit'] ?? 'sqft',
                'total_land_area' => $data['totalLandArea'] ?? null,
                'total_units' => $data['totalUnits'] ?? null,
                'available_units' => $data['availableUnits'] ?? null,
                'rera_number' => $data['rera'] ?? null,
                'possession_date' => $data['possession'] ?? null,
                'possession_status' => $this->normalizePossessionStatus($data['possessionStatus'] ?? null),
                'district_id' => $district['id'],
                'city_id' => $city['id'],
                'area_id' => $area['id'] ?? null,
                'address' => $data['address'] ?? null,
                'contact_phone' => $data['contactPhone'] ?? null,
                'whatsapp_phone' => $data['whatsappPhone'] ?? null,
                'about_us' => $data['aboutUs'] ?? null,
                'lat' => $data['lat'] ?? null,
                'lng' => $data['lng'] ?? null,
                'map_lat' => $data['mapLat'] ?? null,
                'map_lng' => $data['mapLng'] ?? null,
                'nearby_areas' => !empty($data['nearbyAreas']) && is_array($data['nearbyAreas'])
                    ? implode(',', array_map('trim', $data['nearbyAreas']))
                    : ($data['nearbyAreas'] ?? null),
                'loan_available' => !empty($data['loanAvailable']) ? 1 : 0,
                'video_url' => $data['videoUrl'] ?? null,
                'launch_date' => $this->normalizeDate($data['launchDate'] ?? null, 'Launch date'),
                // Publishes immediately — no admin approval required (#4).
                'status' => 'active',
                'expires_at' => date('Y-m-d H:i:s', strtotime('+90 days')),
                'created_by' => $userId,
            ];
            // Single unit price ("₹ 1.5 L per Cent"). Only written when given,
            // so posting still works on a DB that hasn't had schema_v26 yet.
            [$unitPrice, $priceUnit] = $this->normalizeUnitPrice($data['unitPrice'] ?? null, $data['priceUnit'] ?? null);
            if ($unitPrice !== null) {
                $insert['unit_price'] = $unitPrice;
                $insert['price_unit'] = $priceUnit;
            }
            // Only written when given, so other project posts keep working on
            // a DB that hasn't had schema_v30 yet.
            if ($towers) {
                $insert['towers_json'] = json_encode($towers, JSON_UNESCAPED_UNICODE);
            }
            $projectId = $this->projects->insert($insert);

            if (!empty($data['amenities'])) {
                $ids = [];
                foreach ($data['amenities'] as $code) {
                    $a = $this->amenities->findByCode($code);
                    if ($a) {
                        $ids[] = (int) $a['id'];
                    }
                }
                $this->projects->attachAmenities($projectId, $ids);
            }
            if (!empty($data['images'])) {
                $this->projects->attachImages($projectId, $data['images']);
            }
            // Per-site rows (site number / cents / facing / status) entered in the
            // project form feed the interactive plot map.
            if (!empty($data['plots']) && is_array($data['plots'])) {
                $plotSvc = new PlotService();
                foreach ($data['plots'] as $plot) {
                    if (empty($plot['siteNumber'])) {
                        continue;
                    }
                    $plotSvc->create($projectId, $userId, $plot);
                }
            }
            if ($agent) {
                $this->agents->incrementListingsCount((int) $agent['id'], 1);
            }

            // Neither project wizard has a standalone price field — buyers only
            // ever enter a rate/total price per site — so derive the project's
            // displayed price range from whatever plots were just saved, unless
            // the caller explicitly set one (e.g. a direct admin edit).
            if (!$towers && !isset($data['priceMin']) && !isset($data['priceMax'])) {
                (new PlotService())->syncProjectPriceRange($projectId);
            }
        });

        $row = $this->projects->findBySlugWithRelations($slug);
        $mapped = $this->mapRow($row);

        // Share the published listing to the assigned channel partner's
        // WhatsApp, and to the number typed on the form when that differs.
        (new WhatsAppService())->notifyListingPublished(
            'project',
            $mapped,
            $data['agent']['phone'] ?? $data['contactPhone'] ?? null
        );

        return $mapped;
    }

    public function update(int $projectId, array $data): array
    {
        $existing = $this->projects->find($projectId);
        if (!$existing) {
            throw new ApiException('Project not found', 404);
        }

        $updates = [];
        if (array_key_exists('towers', $data)) {
            $towers = $this->normalizeTowers($data['towers']);
            $updates['towers_json'] = $towers ? json_encode($towers, JSON_UNESCAPED_UNICODE) : null;
            if ($towers) {
                $summary = $this->summarizeTowers($towers);
                $updates['bhk_min'] = $summary['bhk'][0] ?? null;
                $updates['bhk_max'] = $summary['bhk'] ? $summary['bhk'][count($summary['bhk']) - 1] : null;
                foreach (['priceMin', 'priceMax', 'areaMin', 'areaMax', 'totalUnits', 'availableUnits'] as $k) {
                    $data[$k] = $summary[$k];
                }
            }
        }
        $simpleFields = [
            'title' => 'title', 'builder' => 'builder_name', 'description' => 'description',
            'priceMin' => 'price_min', 'priceMax' => 'price_max', 'pricePerSqft' => 'price_per_sqft',
            'paymentPlan' => 'payment_plan', 'areaMin' => 'area_min', 'areaMax' => 'area_max', 'areaUnit' => 'area_unit',
            'totalLandArea' => 'total_land_area', 'totalUnits' => 'total_units', 'availableUnits' => 'available_units',
            'rera' => 'rera_number', 'possession' => 'possession_date',
            'address' => 'address',
            'contactPhone' => 'contact_phone', 'whatsappPhone' => 'whatsapp_phone',
            'aboutUs' => 'about_us', 'videoUrl' => 'video_url',
            'mapLat' => 'map_lat', 'mapLng' => 'map_lng',
        ];
        if (array_key_exists('loanAvailable', $data)) {
            $updates['loan_available'] = !empty($data['loanAvailable']) ? 1 : 0;
        }
        if (array_key_exists('nearbyAreas', $data)) {
            $updates['nearby_areas'] = is_array($data['nearbyAreas'])
                ? implode(',', array_map('trim', $data['nearbyAreas']))
                : $data['nearbyAreas'];
        }
        foreach ($simpleFields as $key => $column) {
            if (array_key_exists($key, $data)) {
                $updates[$column] = $data[$key];
            }
        }
        if (array_key_exists('possessionStatus', $data)) {
            $updates['possession_status'] = $this->normalizePossessionStatus($data['possessionStatus']);
        }
        if (array_key_exists('launchDate', $data)) {
            $updates['launch_date'] = $this->normalizeDate($data['launchDate'], 'Launch date');
        }
        if (array_key_exists('unitPrice', $data) || array_key_exists('priceUnit', $data)) {
            [$updates['unit_price'], $updates['price_unit']] = $this->normalizeUnitPrice(
                $data['unitPrice'] ?? null,
                $data['priceUnit'] ?? null
            );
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

        if (!empty($updates)) {
            // Edits no longer send a listing back for re-approval (#4).
            $this->projects->update($projectId, $updates);
        }

        if (array_key_exists('amenities', $data)) {
            $this->projects->clearAmenities($projectId);
            $ids = [];
            foreach ($data['amenities'] as $code) {
                $a = $this->amenities->findByCode($code);
                if ($a) {
                    $ids[] = (int) $a['id'];
                }
            }
            $this->projects->attachAmenities($projectId, $ids);
        }
        if (array_key_exists('images', $data)) {
            $this->projects->clearImages($projectId);
            $this->projects->attachImages($projectId, $data['images']);
        }
        SocialPostRepository::syncListing('project', $projectId);

        return $this->mapRow($this->projects->findBySlugWithRelations($existing['slug']));
    }

    /**
     * Unit price + its master price_units code. No amount clears both; an
     * amount without a unit is rejected so the page never shows a bare rate.
     *
     * @return array{0: ?float, 1: ?string}
     */
    private function normalizeUnitPrice(mixed $amount, mixed $unit): array
    {
        if ($amount === null || $amount === '') {
            return [null, null];
        }
        if (!is_numeric($amount) || (float) $amount <= 0) {
            throw new ApiException('Unit price must be a positive amount', 422);
        }
        $unit = trim((string) $unit);
        if (!preg_match('/^[a-z_]{1,30}$/', $unit)) {
            throw new ApiException('Choose a unit for the unit price', 422);
        }
        return [(float) $amount, $unit];
    }

    /** Unit types an apartment tower can list, in display order. */
    private const UNIT_TYPES = ['1bhk' => 1, '2bhk' => 2, '3bhk' => 3, '4bhk' => 4, 'penthouse' => null];
    /** Sizes one tower may list for a single unit type — matches MAX_VARIANTS in ApartmentWizard. */
    private const MAX_UNIT_VARIANTS = 10;

    /**
     * Cleans the apartment tower breakdown posted by the apartment form:
     *   [{ name, totalFloors, units: [{ type, available, sold, carpetArea,
     *      builtUpArea, price, negotiable, furniture[], amenities[], loanAssistance,
     *      possessionStatus, availableFrom }] }]
     * Unknown keys are dropped; unit types outside UNIT_TYPES are rejected.
     * A type may repeat within a tower once per distinct size (carpet + built-up
     * area); sizes of one type keep the order they were posted in.
     */
    private function normalizeTowers(mixed $towers): array
    {
        if ($towers === null || $towers === '' || $towers === []) {
            return [];
        }
        if (!is_array($towers)) {
            throw new ApiException('Towers must be a list', 422);
        }
        $int = static fn($v) => ($v === null || $v === '') ? null : max(0, (int) $v);
        $out = [];
        foreach (array_values($towers) as $i => $t) {
            if (!is_array($t)) {
                continue;
            }
            $label = 'Tower ' . ($i + 1);
            $name = trim((string) ($t['name'] ?? ''));
            if ($name === '') {
                throw new ApiException("$label: tower name is required", 422);
            }
            $units = [];
            $seen = [];
            $sizes = [];
            foreach ((array) ($t['units'] ?? []) as $u) {
                if (!is_array($u)) {
                    continue;
                }
                $type = (string) ($u['type'] ?? '');
                if (!array_key_exists($type, self::UNIT_TYPES)) {
                    throw new ApiException("$name: unknown unit type '$type'", 422);
                }
                // A type may be listed once per size (e.g. a 550 and a 650 sq.ft 1 BHK).
                $seen[$type] = ($seen[$type] ?? 0) + 1;
                if ($seen[$type] > self::MAX_UNIT_VARIANTS) {
                    throw new ApiException("$name: at most " . self::MAX_UNIT_VARIANTS . " sizes per unit type", 422);
                }
                $sizeKey = $type . '|' . $int($u['carpetArea'] ?? null) . '|' . $int($u['builtUpArea'] ?? null);
                if (isset($sizes[$sizeKey])) {
                    throw new ApiException("$name: unit type $type is listed twice with the same area", 422);
                }
                $sizes[$sizeKey] = true;
                $codes = static fn($list) => array_values(array_unique(array_filter(array_map(
                    fn($c) => preg_match('/^[a-z0-9_\-]{1,60}$/', (string) $c) ? (string) $c : null,
                    (array) $list
                ))));
                $furniture = $codes($u['furniture'] ?? []);
                $units[] = [
                    'type' => $type,
                    'available' => $int($u['available'] ?? null),
                    'sold' => $int($u['sold'] ?? null),
                    'carpetArea' => $int($u['carpetArea'] ?? null),
                    'builtUpArea' => $int($u['builtUpArea'] ?? null),
                    'price' => $int($u['price'] ?? null),
                    'negotiable' => !empty($u['negotiable']),
                    'furniture' => $furniture,
                    'amenities' => $codes($u['amenities'] ?? []),
                    'loanAssistance' => !empty($u['loanAssistance']),
                    'possessionStatus' => $this->normalizePossessionStatus($u['possessionStatus'] ?? null),
                    'availableFrom' => $this->normalizeDate($u['availableFrom'] ?? null, "$name $type available-from date"),
                ];
            }
            $order = array_flip(array_keys(self::UNIT_TYPES));
            usort($units, fn($a, $b) => $order[$a['type']] <=> $order[$b['type']]);
            $out[] = [
                'name' => mb_substr($name, 0, 80),
                'totalFloors' => $int($t['totalFloors'] ?? null),
                'units' => $units,
            ];
        }
        return $out;
    }

    /** Project-level bhk / price / area / unit figures derived from towers. */
    private function summarizeTowers(array $towers): array
    {
        $bhk = $prices = $areas = [];
        $total = $available = 0;
        foreach ($towers as $t) {
            foreach ($t['units'] as $u) {
                if (self::UNIT_TYPES[$u['type']] !== null) {
                    $bhk[] = self::UNIT_TYPES[$u['type']];
                }
                if ($u['price']) {
                    $prices[] = $u['price'];
                }
                $area = $u['builtUpArea'] ?: $u['carpetArea'];
                if ($area) {
                    $areas[] = $area;
                }
                $available += (int) $u['available'];
                $total += (int) $u['available'] + (int) $u['sold'];
            }
        }
        $bhk = array_values(array_unique($bhk));
        sort($bhk);
        return [
            'bhk' => $bhk,
            'priceMin' => $prices ? min($prices) : null,
            'priceMax' => $prices ? max($prices) : null,
            'areaMin' => $areas ? min($areas) : null,
            'areaMax' => $areas ? max($areas) : null,
            'totalUnits' => $total ?: null,
            'availableUnits' => $total ? $available : null,
        ];
    }

    /** A project / layout is Ready to Move, Under Construction or Upcoming. */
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

    /** A YYYY-MM-DD date, or null when blank. */
    private function normalizeDate(mixed $value, string $label): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }
        $d = \DateTime::createFromFormat('!Y-m-d', (string) $value);
        if (!$d || $d->format('Y-m-d') !== (string) $value) {
            throw new ApiException("$label must be a valid date", 422);
        }
        return (string) $value;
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

    private function uniqueSlug(string $base): string
    {
        $slug = $base;
        $i = 1;
        while ($this->projects->existsAnyBy('slug', $slug)) {
            $slug = $base . '-' . (++$i);
        }
        return $slug;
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
            'builder' => $row['builder_name'],
            'listingType' => 'project',
            'type' => $row['project_type_name'],
            'typeTa' => $this->ta($row, 'project_type_name_ta'),
            'configs' => $bhk,
            'bhk' => $bhk,
            'priceMin' => $row['price_min'] !== null ? (int) $row['price_min'] : null,
            'priceMax' => $row['price_max'] !== null ? (int) $row['price_max'] : null,
            'pricePerSqft' => $row['price_per_sqft'] !== null ? (int) $row['price_per_sqft'] : null,
            'unitPrice' => isset($row['unit_price']) && $row['unit_price'] !== null ? (float) $row['unit_price'] : null,
            'priceUnit' => $row['price_unit'] ?? null,
            'areaMin' => $row['area_min'] !== null ? (int) $row['area_min'] : null,
            'areaMax' => $row['area_max'] !== null ? (int) $row['area_max'] : null,
            'areaUnit' => $row['area_unit'],
            'totalLandArea' => $row['total_land_area'] !== null ? (int) $row['total_land_area'] : null,
            'totalUnits' => $row['total_units'] !== null ? (int) $row['total_units'] : null,
            'availableUnits' => $row['available_units'] !== null ? (int) $row['available_units'] : null,
            'towers' => !empty($row['towers_json']) ? (json_decode((string) $row['towers_json'], true) ?: []) : [],
            'possessionStatus' => $row['possession_status'],
            'possession' => $row['possession_date'],
            'rera' => $row['rera_number'],
            'verified' => (bool) $row['verified'],
            'district' => $row['district_name'],
            'districtTa' => $this->ta($row, 'district_name_ta'),
            'city' => $row['city_name'],
            'cityTa' => $this->ta($row, 'city_name_ta'),
            'locality' => $row['area_name'],
            'localityTa' => $this->ta($row, 'area_name_ta'),
            'address' => $row['address'],
            'contactPhone' => $row['contact_phone'] ?? null,
            'whatsappPhone' => $row['whatsapp_phone'] ?? null,
            'aboutUs' => $row['about_us'] ?? null,
            'lat' => $row['lat'] !== null ? (float) $row['lat'] : null,
            'lng' => $row['lng'] !== null ? (float) $row['lng'] : null,
            'mapLat' => isset($row['map_lat']) && $row['map_lat'] !== null ? (float) $row['map_lat'] : null,
            'mapLng' => isset($row['map_lng']) && $row['map_lng'] !== null ? (float) $row['map_lng'] : null,
            'nearbyAreas' => !empty($row['nearby_areas'])
                ? array_values(array_filter(array_map('trim', explode(',', (string) $row['nearby_areas']))))
                : [],
            'loanAvailable' => !empty($row['loan_available']),
            'videoUrl' => $row['video_url'] ?? null,
            'ownerPhone' => $row['owner_phone'] ?? null,
            'expiresAt' => $row['expires_at'] ?? null,
            'amenities' => $row['_amenities'] ?? [],
            'images' => $row['_images'] ?? [],
            'description' => $row['description'],
            'agentId' => $row['agent_id'] !== null ? (int) $row['agent_id'] : null,
            'status' => $row['status'],
            'launchDate' => $row['launch_date'],
            'createdAt' => $row['created_at'],
            'featured' => (bool) $row['featured'],
            'viewsCount' => isset($row['views_count']) ? (int) $row['views_count'] : 0,
            'userId' => isset($row['user_id']) ? (int) $row['user_id'] : null,
            'plots' => array_map(
                fn($p) => $this->plotService->mapRow($p),
                $row['_plots'] ?? []
            ),
        ];
    }
}
