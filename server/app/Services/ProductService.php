<?php

namespace App\Services;

use App\Core\ApiException;
use App\Core\ListingVisibility;
use App\Core\Database;
use App\Helpers\Str;
use App\Repositories\AgentRepository;
use App\Repositories\MasterLocationRepository;
use App\Repositories\ProductCategoryRepository;
use App\Repositories\ProductRepository;
use App\Repositories\PublicIdRepository;
use App\Repositories\SocialPostRepository;

/**
 * Product Posting Flow: Category/Subcategory -> Product Details (name,
 * brand, description, condition) -> Images -> Features (key/value) ->
 * Pricing (price, discount, unit) -> Items (name + price, any number) -> Review -> Publish (status=active).
 */
class ProductService
{
    use BilingualMapper;

    private ProductRepository $products;
    private ProductCategoryRepository $categories;
    private AgentRepository $agents;
    private MasterLocationRepository $locations;
    private PublicIdRepository $publicIds;

    public function __construct()
    {
        $this->products = new ProductRepository();
        $this->categories = new ProductCategoryRepository();
        $this->agents = new AgentRepository();
        $this->locations = new MasterLocationRepository();
        $this->publicIds = new PublicIdRepository();
    }

    public function list(array $filters, int $page = 1, int $limit = 500): array
    {
        return array_map([$this, 'mapRow'], $this->products->search($filters, $page, $limit));
    }

    public function detail(string $slug, ?int $viewerId = null, ?string $viewerRole = null): array
    {
        $row = $this->products->findBySlugWithRelations($slug);
        // Unpublished listings: owner and Super Admin only (see ListingVisibility).
        if (!$row || !ListingVisibility::canView($row, $viewerId, $viewerRole)) {
            throw new ApiException('Product not found', 404);
        }
        $this->products->update((int) $row['id'], ['views_count' => (int) $row['views_count'] + 1]);
        return $this->mapRow($row);
    }

    public function create(int $userId, array $data): array
    {
        if (empty($data['title'])) {
            throw new ApiException('Title is required', 422);
        }

        $categoryId = $this->resolveCategoryId($data);
        $agent = $this->agents->findByUserId($userId);

        $district = null;
        $city = null;
        $area = null;
        if (!empty($data['district'])) {
            $district = $this->locations->findDistrictByName($data['district']);
            if ($district && !empty($data['city'])) {
                $city = $this->locations->findCityByName((int) $district['id'], $data['city']);
            }
            if ($city && !empty($data['locality'])) {
                $area = $this->locations->findAreaByName((int) $city['id'], $data['locality']);
            }
        }

        $slug = $this->uniqueSlug(Str::slugify($data['title']));

        // Listing, images, features and the claimed public ID commit together,
        // so a failed post neither leaves a partial row nor burns an ID.
        Database::transaction(function () use ($userId, $data, $agent, $slug, $categoryId, $district, $city, $area) {
            $productId = $this->products->insert($this->contactColumn($data) + [
                'uuid' => Str::uuid4(),
                'public_id' => $this->publicIds->next(),
                'slug' => $slug,
                'user_id' => $userId,
                'agent_id' => $agent['id'] ?? null,
                'category_id' => $categoryId,
                'title' => $data['title'],
                'brand' => $data['brand'] ?? null,
                'description' => $data['description'] ?? null,
                'condition_type' => ($data['condition'] ?? 'New') === 'Used' ? 'Used' : 'New',
                'price' => $data['price'] ?? null,
                'discount_price' => $data['discountPrice'] ?? null,
                'unit' => $data['unit'] ?? 'per piece',
                'district_id' => $district['id'] ?? null,
                'city_id' => $city['id'] ?? null,
                'area_id' => $area['id'] ?? null,
                // Publishes immediately — no admin approval required (#4).
                'status' => 'active',
                'expires_at' => date('Y-m-d H:i:s', strtotime('+180 days')),
                'created_by' => $userId,
            ]);

            if (!empty($data['images'])) {
                $this->products->attachImages($productId, $data['images']);
            }
            if (!empty($data['features'])) {
                $this->products->replaceFeatures($productId, $data['features']);
            }
            if (!empty($data['items']) && is_array($data['items'])) {
                $this->products->replaceItems($productId, $data['items']);
            }
        });

        $mapped = $this->mapRow($this->products->findBySlugWithRelations($slug));

        // Share the published listing to the assigned channel partner's
        // WhatsApp, and to the number typed on the form when that differs.
        (new WhatsAppService())->notifyListingPublished(
            'product',
            $mapped,
            $data['agent']['phone'] ?? $data['contactPhone'] ?? null
        );

        return $mapped;
    }

    public function update(int $productId, array $data): array
    {
        $updates = [];
        foreach (['title', 'brand', 'description', 'unit'] as $field) {
            if (array_key_exists($field, $data)) {
                $updates[$field] = $data[$field];
            }
        }
        if (array_key_exists('condition', $data)) {
            $updates['condition_type'] = $data['condition'] === 'Used' ? 'Used' : 'New';
        }
        if (array_key_exists('price', $data)) {
            $updates['price'] = $data['price'];
        }
        if (array_key_exists('discountPrice', $data)) {
            $updates['discount_price'] = $data['discountPrice'];
        }
        if (array_key_exists('contactPhone', $data)) {
            $updates += $this->contactColumn($data);
        }
        if (!empty($updates)) {
            // Edits no longer send a listing back for re-approval (#4).
            $this->products->update($productId, $updates);
        }
        if (array_key_exists('images', $data)) {
            $this->products->clearImages($productId);
            $this->products->attachImages($productId, $data['images']);
        }
        if (array_key_exists('features', $data)) {
            $this->products->replaceFeatures($productId, $data['features']);
        }
        if (array_key_exists('items', $data) && is_array($data['items'])) {
            $this->products->replaceItems($productId, $data['items']);
        }
        $row = $this->products->find($productId);
        SocialPostRepository::syncListing('product', $productId);
        return $this->mapRow($this->products->findBySlugWithRelations($row['slug']));
    }

    /** The customer number typed on the admin form (schema_v38), when the DB has the column. */
    private function contactColumn(array $data): array
    {
        if (!$this->products->hasColumn('contact_phone')) {
            return [];
        }
        $digits = substr(preg_replace('/\D+/', '', (string) ($data['contactPhone'] ?? '')), -10);
        return ['contact_phone' => preg_match('/^[6-9]\d{9}$/', $digits) ? $digits : null];
    }

    private function resolveCategoryId(array $data): ?int
    {
        if (!empty($data['subcategory'])) {
            $row = $this->categories->findBy('slug', $data['subcategory']) ?? $this->findByName($data['subcategory']);
            return $row['id'] ?? null;
        }
        if (!empty($data['category'])) {
            $row = $this->findByName($data['category']);
            return $row['id'] ?? null;
        }
        return null;
    }

    private function findByName(string $name): ?array
    {
        $stmt = (new ProductCategoryRepository());
        foreach ($stmt->all() as $row) {
            if (strcasecmp($row['name'], $name) === 0) {
                return $row;
            }
        }
        return null;
    }

    private function uniqueSlug(string $base): string
    {
        $slug = $base;
        $i = 1;
        while ($this->products->existsAnyBy('slug', $slug)) {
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
            'title' => $row['title'],
            'brand' => $row['brand'],
            'description' => $row['description'],
            'condition' => $row['condition_type'],
            'price' => $row['price'] !== null ? (int) $row['price'] : null,
            'discountPrice' => $row['discount_price'] !== null ? (int) $row['discount_price'] : null,
            'unit' => $row['unit'],
            'unitTa' => $this->ta($row, 'unit_name_ta'),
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
            'images' => $row['_images'] ?? [],
            'features' => $row['_features'] ?? [],
            'items' => $row['_items'] ?? [],
            'contactPhone' => ($row['contact_phone'] ?? null) ?: null,
            'agentId' => $row['agent_id'] !== null ? (int) $row['agent_id'] : null,
            'userId' => (int) $row['user_id'],
            'status' => $row['status'],
            'expiresAt' => $row['expires_at'] ?? null,
            'createdAt' => $row['created_at'],
            'featured' => (bool) $row['featured'],
        ];
    }
}
