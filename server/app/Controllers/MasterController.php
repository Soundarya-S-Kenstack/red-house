<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Database;
use App\Core\Request;
use App\Repositories\AmenityRepository;
use App\Repositories\MasterLocationRepository;
use App\Repositories\ProductCategoryRepository;
use App\Repositories\ProjectCategoryRepository;
use App\Repositories\PropertyTypeRepository;
use App\Repositories\ServiceCategoryRepository;

/**
 * Serves the Tamil Nadu Master Location hierarchy (District -> City -> Area)
 * plus other master/reference data (amenities, property types, project
 * types, facing, area units, price units). All of this is imported once by
 * the seeder and managed by the Super Admin from here on.
 */
class MasterController
{
    private MasterLocationRepository $locations;
    private AmenityRepository $amenities;
    private PropertyTypeRepository $propertyTypes;
    private ProductCategoryRepository $productCategories;
    private ServiceCategoryRepository $serviceCategories;
    private ProjectCategoryRepository $projectCategories;

    public function __construct()
    {
        $this->locations = new MasterLocationRepository();
        $this->amenities = new AmenityRepository();
        $this->propertyTypes = new PropertyTypeRepository();
        $this->productCategories = new ProductCategoryRepository();
        $this->serviceCategories = new ServiceCategoryRepository();
        $this->projectCategories = new ProjectCategoryRepository();
    }

    public function districts(Request $request): array
    {
        return $this->locations->districts();
    }

    public function cities(Request $request): array
    {
        $districtId = (int) $request->param('districtId');
        if (!$districtId) {
            throw new ApiException('districtId is required', 422);
        }
        return $this->locations->citiesByDistrict($districtId);
    }

    public function areas(Request $request): array
    {
        $cityId = (int) $request->param('cityId');
        if (!$cityId) {
            throw new ApiException('cityId is required', 422);
        }
        return $this->locations->areasByCity($cityId);
    }

    public function amenities(Request $request): array
    {
        $group = $request->query('group');
        return $this->amenities->allGrouped($group ?: null);
    }

    public function propertyTypes(Request $request): array
    {
        $parentId = $request->query('parentId');
        if ($parentId !== null && $parentId !== '') {
            return $this->propertyTypes->childrenOf((int) $parentId);
        }
        $category = $request->query('category');
        return $category ? $this->propertyTypes->byCategory($category) : $this->propertyTypes->grouped();
    }

    public function projectTypes(Request $request): array
    {
        return Database::connection()->query('SELECT id, name, name_ta FROM project_types ORDER BY name')->fetchAll();
    }

    public function projectCategories(Request $request): array
    {
        $parentId = $request->query('parentId');
        if ($parentId) {
            return $this->projectCategories->childrenOf((int) $parentId);
        }
        return $this->projectCategories->topLevel();
    }

    public function propertyFacing(Request $request): array
    {
        return Database::connection()->query('SELECT id, name, name_ta FROM property_facing ORDER BY name')->fetchAll();
    }

    public function areaUnits(Request $request): array
    {
        return Database::connection()->query('SELECT id, code, name, name_ta FROM area_units ORDER BY id')->fetchAll();
    }

    public function priceUnits(Request $request): array
    {
        return Database::connection()->query(
            'SELECT id, code, name, name_ta FROM price_units ORDER BY sort_order, name'
        )->fetchAll();
    }

    public function productUnits(Request $request): array
    {
        return Database::connection()->query(
            'SELECT id, code, name, name_ta FROM product_units ORDER BY sort_order, name'
        )->fetchAll();
    }

    public function productCategories(Request $request): array
    {
        $parentId = $request->query('parentId');
        if ($parentId) {
            return $this->productCategories->childrenOf((int) $parentId);
        }
        return $this->productCategories->topLevel();
    }

    public function serviceCategories(Request $request): array
    {
        $parentId = $request->query('parentId');
        if ($parentId) {
            return $this->serviceCategories->childrenOf((int) $parentId);
        }
        return $this->serviceCategories->topLevel();
    }
}
