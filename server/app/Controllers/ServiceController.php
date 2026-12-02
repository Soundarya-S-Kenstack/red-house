<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Request;
use App\Repositories\ServiceRepository;
use App\Services\ServiceListingService;
use App\Validators\Validator;

class ServiceController
{
    private ServiceListingService $service;
    private ServiceRepository $repo;

    public function __construct()
    {
        $this->service = new ServiceListingService();
        $this->repo = new ServiceRepository();
    }

    public function index(Request $request): array
    {
        $q = $request->allQuery();
        $filters = [
            'q' => $q['q'] ?? null,
            'categoryId' => $q['categoryId'] ?? null,
            'district' => $q['district'] ?? null,
            'city' => $q['city'] ?? null,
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
        $payload = Validator::assertPhones($request->all());
        // Trim first: a whitespace-only name passed the client-side check and
        // then failed here as "required", which read as a mystery to the poster.
        if (isset($payload['businessName']) && is_string($payload['businessName'])) {
            $payload['businessName'] = trim($payload['businessName']);
        }
        $data = (new Validator())->validate($payload, [
            'businessName' => 'required|max:150',
        ], [
            'businessName' => 'Business name',
        ]);
        $merged = array_merge($payload, $data);
        return $this->service->create((int) $request->userId, $merged);
    }

    public function update(Request $request): array
    {
        $id = (int) $request->param('id');
        $row = $this->repo->find($id);
        if (!$row) {
            throw new ApiException('Service not found', 404);
        }
        $this->assertOwner($request, $row);
        return $this->service->update($id, Validator::assertPhones($request->all()));
    }

    public function destroy(Request $request): array
    {
        $id = (int) $request->param('id');
        $row = $this->repo->find($id);
        if (!$row) {
            throw new ApiException('Service not found', 404);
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
}
