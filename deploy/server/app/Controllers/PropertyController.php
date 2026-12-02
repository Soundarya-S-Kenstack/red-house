<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Request;
use App\Repositories\PropertyRepository;
use App\Services\PropertyService;
use App\Validators\Validator;

class PropertyController
{
    private PropertyService $service;
    private PropertyRepository $repo;

    public function __construct()
    {
        $this->service = new PropertyService();
        $this->repo = new PropertyRepository();
    }

    /**
     * GET /api/properties — accepts the same query params the frontend's
     * lib/filter.js#filtersToQuery() produces (q, district, city, locality,
     * type, bhk, minPrice, maxPrice, minArea, maxArea, amenities, possession,
     * furnishing, reraOnly, verifiedOnly, sort), comma-separated for arrays.
     * Defaults to a high limit so the whole active catalogue comes back in
     * one call, matching how the UI currently filters/sorts client-side.
     */
    public function index(Request $request): array
    {
        $q = $request->allQuery();
        $filters = [
            'listingType' => $q['listingType'] ?? null,
            'q' => $q['q'] ?? null,
            'district' => $this->csv($q['district'] ?? null),
            'city' => $this->csv($q['city'] ?? null),
            'locality' => $this->csv($q['locality'] ?? null),
            'type' => $this->csv($q['type'] ?? null),
            'bhk' => $this->csv($q['bhk'] ?? null),
            'minPrice' => $q['minPrice'] ?? null,
            'maxPrice' => $q['maxPrice'] ?? null,
            'minArea' => $q['minArea'] ?? null,
            'maxArea' => $q['maxArea'] ?? null,
            'amenities' => $this->csv($q['amenities'] ?? null),
            'possession' => $this->csv($q['possession'] ?? null),
            'furnishing' => $this->csv($q['furnishing'] ?? null),
            'reraOnly' => ($q['reraOnly'] ?? null) === '1',
            'verifiedOnly' => ($q['verifiedOnly'] ?? null) === '1',
            'sort' => $q['sort'] ?? 'relevance',
        ];
        if (($q['mine'] ?? null) === '1' && $request->userId) {
            $filters['userId'] = $request->userId;
        }

        $page = max(1, (int) ($q['page'] ?? 1));
        $limit = (int) ($q['limit'] ?? 500);

        return $this->service->list($filters, $page, $limit);
    }

    public function show(Request $request): array
    {
        return $this->service->detail(
            (string) $request->param('slug'),
            $request->userId ? (int) $request->userId : null,
            $request->userRole ?: null
        );
    }

    public function store(Request $request): array
    {
        $input = Validator::assertPhones($request->all());
        $data = (new Validator())->validate($input, [
            'listingType' => 'required|in:buy,rent,wanted,commercial,plot,pg,jv',
            'category' => 'in:residential,commercial,plot',
            'wantedFor' => 'in:buy,rent_lease',
            'title' => 'max:200',
            'district' => 'required',
            'city' => 'required',
        ]);
        $merged = array_merge($input, $data);
        return $this->service->create((int) $request->userId, $merged);
    }

    public function update(Request $request): array
    {
        $id = (int) $request->param('id');
        $row = $this->repo->find($id);
        if (!$row) {
            throw new ApiException('Property not found', 404);
        }
        $this->assertOwner($request, $row);
        return $this->service->update($id, Validator::assertPhones($request->all()));
    }

    public function destroy(Request $request): array
    {
        $id = (int) $request->param('id');
        $row = $this->repo->find($id);
        if (!$row) {
            throw new ApiException('Property not found', 404);
        }
        $this->assertOwner($request, $row);
        $this->repo->delete($id);
        return ['deleted' => true];
    }

    private function assertOwner(Request $request, array $row): void
    {
        if ((int) $row['user_id'] !== (int) $request->userId && $request->userRole !== 'super_admin') {
            throw new ApiException('You do not have permission to modify this listing', 403);
        }
    }

    private function csv(?string $value): array
    {
        if (!$value) {
            return [];
        }
        return array_values(array_filter(array_map('trim', explode(',', $value)), fn($v) => $v !== ''));
    }
}
