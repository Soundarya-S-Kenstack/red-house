<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Request;
use App\Repositories\ProductRepository;
use App\Services\ProductService;
use App\Validators\Validator;

class ProductController
{
    private ProductService $service;
    private ProductRepository $repo;

    public function __construct()
    {
        $this->service = new ProductService();
        $this->repo = new ProductRepository();
    }

    public function index(Request $request): array
    {
        $q = $request->allQuery();
        $filters = [
            'q' => $q['q'] ?? null,
            'categoryId' => $q['categoryId'] ?? null,
            'condition' => $q['condition'] ?? null,
            'minPrice' => $q['minPrice'] ?? null,
            'maxPrice' => $q['maxPrice'] ?? null,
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
        $payload = $request->all();
        // See ServiceController::store — a whitespace-only title otherwise
        // failed as "required" with no indication of why.
        if (isset($payload['title']) && is_string($payload['title'])) {
            $payload['title'] = trim($payload['title']);
        }
        $data = (new Validator())->validate($payload, [
            'title' => 'required|max:200',
        ], [
            'title' => 'Product name',
        ]);
        $merged = array_merge($payload, $data);
        return $this->service->create((int) $request->userId, $merged);
    }

    public function update(Request $request): array
    {
        $id = (int) $request->param('id');
        $row = $this->repo->find($id);
        if (!$row) {
            throw new ApiException('Product not found', 404);
        }
        $this->assertOwner($request, $row);
        return $this->service->update($id, $request->all());
    }

    public function destroy(Request $request): array
    {
        $id = (int) $request->param('id');
        $row = $this->repo->find($id);
        if (!$row) {
            throw new ApiException('Product not found', 404);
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
