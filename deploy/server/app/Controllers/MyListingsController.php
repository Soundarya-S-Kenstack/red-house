<?php

namespace App\Controllers;

use App\Core\Request;
use App\Services\ProductService;
use App\Services\ProjectService;
use App\Services\PropertyService;
use App\Services\ServiceListingService;

/**
 * Aggregates all four listing types owned by the current user into one
 * feed for the "My Listings" dashboard screen (Add/Edit/Delete workflow).
 * Each row is tagged with `listingType` (property/project/product/service)
 * so the frontend can route Edit/Delete to the right endpoint.
 */
class MyListingsController
{
    public function index(Request $request): array
    {
        $userId = (int) $request->userId;

        $properties = array_map(
            fn($p) => $p + ['listingKind' => 'property'],
            (new PropertyService())->list(['userId' => $userId])
        );
        $projects = array_map(
            fn($p) => $p + ['listingKind' => 'project'],
            (new ProjectService())->list(['userId' => $userId])
        );
        $products = array_map(
            fn($p) => $p + ['listingKind' => 'product'],
            (new ProductService())->list(['userId' => $userId])
        );
        $services = array_map(
            fn($p) => $p + ['listingKind' => 'service'],
            (new ServiceListingService())->list(['userId' => $userId])
        );

        $all = [...$properties, ...$projects, ...$products, ...$services];
        usort($all, fn($a, $b) => strcmp($b['createdAt'] ?? '', $a['createdAt'] ?? ''));

        return $all;
    }
}
