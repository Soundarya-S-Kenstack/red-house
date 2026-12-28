<?php

namespace App\Services;

use App\Core\ApiException;
use App\Core\ListingVisibility;
use App\Core\Database;
use App\Helpers\Str;
use App\Repositories\AgentRepository;
use App\Repositories\MasterLocationRepository;
use App\Repositories\ServiceCategoryRepository;
use App\Repositories\ServiceRepository;
use App\Repositories\PublicIdRepository;
use App\Repositories\SocialPostRepository;

/**
 * Service Posting Flow: Category/Subcategory -> Business Details -> Location
 * -> Description -> Images -> Features -> Pricing Plans -> Review -> Publish
 * (status = active). Named ServiceListingService (not ServiceService) to
 * avoid confusion with a generic "app service" naming pattern.
 */
class ServiceListingService
{
    use BilingualMapper;

    private ServiceRepository $services;
    private ServiceCategoryRepository $categories;
    private AgentRepository $agents;
    private MasterLocationRepository $locations;
    private PublicIdRepository $publicIds;

    public function __construct()
    {
        $this->services = new ServiceRepository();
        $this->categories = new ServiceCategoryRepository();
        $this->agents = new AgentRepository();
        $this->locations = new MasterLocationRepository();
        $this->publicIds = new PublicIdRepository();
    }

    public function list(array $filters, int $page = 1, int $limit = 500): array
    {
        return array_map([$this, 'mapRow'], $this->services->search($filters, $page, $limit));
    }

    public function detail(string $slug, ?int $viewerId = null, ?string $viewerRole = null): array
    {
        $row = $this->services->findBySlugWithRelations($slug);
        // Unpublished listings: owner and Super Admin only (see ListingVisibility).
        if (!$row || !ListingVisibility::canView($row, $viewerId, $viewerRole)) {
            throw new ApiException('Service not found', 404);
        }
        $this->services->update((int) $row['id'], ['views_count' => (int) $row['views_count'] + 1]);
        return $this->mapRow($row);
    }

    public function create(int $userId, array $data): array
    {
        if (empty($data['businessName'])) {
            throw new ApiException('Business name is required', 422);
        }

        $categoryId = $this->resolveCategoryId($data);
        $agent = $this->agents->findByUserId($userId);

        $district = !empty($data['district']) ? $this->locations->findDistrictByName($data['district']) : null;
        $city = ($district && !empty($data['city'])) ? $this->locations->findCityByName((int) $district['id'], $data['city']) : null;
        $area = ($city && !empty($data['locality'])) ? $this->locations->findAreaByName((int) $city['id'], $data['locality']) : null;

        $slug = $this->uniqueSlug(Str::slugify($data['businessName']));

        // Listing, images, features, plans and the claimed public ID commit
        // together, so a failed post neither leaves a partial row nor burns an ID.
        Database::transaction(function () use ($userId, $data, $agent, $slug, $categoryId, $district, $city, $area) {
            $serviceId = $this->services->insert([
                'uuid' => Str::uuid4(),
                'public_id' => $this->publicIds->next(),
                'slug' => $slug,
                'user_id' => $userId,
                'agent_id' => $agent['id'] ?? null,
                'category_id' => $categoryId,
                'business_name' => $data['businessName'],
                'years_experience' => $data['yearsExperience'] ?? null,
                'contact_phone' => $data['contactPhone'] ?? null,
                'contact_email' => $data['contactEmail'] ?? null,
                'description' => $data['description'] ?? null,
                'district_id' => $district['id'] ?? null,
                'city_id' => $city['id'] ?? null,
                'area_id' => $area['id'] ?? null,
                'address' => $data['address'] ?? null,
                // Publishes immediately — no admin approval required (#4).
                'status' => 'active',
                'expires_at' => date('Y-m-d H:i:s', strtotime('+6 months')),
                'created_by' => $userId,
            ]);

            if (!empty($data['images'])) {
                $this->services->attachImages($serviceId, $data['images']);
            }
            if (!empty($data['features'])) {
                $this->services->replaceFeatures($serviceId, $data['features']);
            }
            if (!empty($data['pricingPlans'])) {
                $this->services->replacePlans($serviceId, $data['pricingPlans']);
            }
        });

        $mapped = $this->mapRow($this->services->findBySlugWithRelations($slug));

        // Share the published listing to the assigned channel partner's
        // WhatsApp, and to the number typed on the form when that differs.
        (new WhatsAppService())->notifyListingPublished(
            'service',
            $mapped,
            $data['agent']['phone'] ?? $data['contactPhone'] ?? null
        );

        return $mapped;
    }

    public function update(int $serviceId, array $data): array
    {
        $updates = [];
        foreach (['business_name' => 'businessName', 'description' => 'description', 'address' => 'address', 'contact_phone' => 'contactPhone', 'contact_email' => 'contactEmail', 'years_experience' => 'yearsExperience'] as $col => $key) {
            if (array_key_exists($key, $data)) {
                $updates[$col] = $data[$key];
            }
        }
        if (!empty($updates)) {
            // Edits no longer send a listing back for re-approval (#4).
            $this->services->update($serviceId, $updates);
        }
        if (array_key_exists('images', $data)) {
            $this->services->clearImages($serviceId);
            $this->services->attachImages($serviceId, $data['images']);
        }
        if (array_key_exists('features', $data)) {
            $this->services->replaceFeatures($serviceId, $data['features']);
        }
        if (array_key_exists('pricingPlans', $data)) {
            $this->services->replacePlans($serviceId, $data['pricingPlans']);
        }
        $row = $this->services->find($serviceId);
        SocialPostRepository::syncListing('service', $serviceId);
        return $this->mapRow($this->services->findBySlugWithRelations($row['slug']));
    }

    private function resolveCategoryId(array $data): ?int
    {
        $name = $data['subcategory'] ?? $data['category'] ?? null;
        if (!$name) {
            return null;
        }
        foreach ($this->categories->all() as $row) {
            if (strcasecmp($row['name'], $name) === 0) {
                return (int) $row['id'];
            }
        }
        return null;
    }

    private function uniqueSlug(string $base): string
    {
        $slug = $base;
        $i = 1;
        while ($this->services->existsAnyBy('slug', $slug)) {
            $slug = $base . '-' . (++$i);
        }
        return $slug;
    }

    public function mapRow(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'uuid' => $row['uuid'],
            'publicId' => $row['public_id'] ?? null,
            'slug' => $row['slug'],
            'businessName' => $row['business_name'],
            'yearsExperience' => $row['years_experience'] !== null ? (int) $row['years_experience'] : null,
            'contactPhone' => $row['contact_phone'],
            'contactEmail' => $row['contact_email'],
            'description' => $row['description'],
            'category' => $row['parent_category_name'] ?? $row['category_name'],
            'categoryTa' => $this->ta($row, $row['parent_category_name'] ? 'parent_category_name_ta' : 'category_name_ta'),
            'subcategory' => $row['parent_category_name'] ? $row['category_name'] : null,
            'subcategoryTa' => $row['parent_category_name'] ? $this->ta($row, 'category_name_ta') : null,
            'district' => $row['district_name'],
            'districtTa' => $this->ta($row, 'district_name_ta'),
            'city' => $row['city_name'],
            'cityTa' => $this->ta($row, 'city_name_ta'),
            'locality' => $row['area_name'],
            'localityTa' => $this->ta($row, 'area_name_ta'),
            'address' => $row['address'],
            'images' => $row['_images'] ?? [],
            'features' => $row['_features'] ?? [],
            'pricingPlans' => $row['_plans'] ?? [],
            'agentId' => $row['agent_id'] !== null ? (int) $row['agent_id'] : null,
            'userId' => (int) $row['user_id'],
            'status' => $row['status'],
            'expiresAt' => $row['expires_at'] ?? null,
            'createdAt' => $row['created_at'],
            'featured' => (bool) $row['featured'],
        ];
    }
}
