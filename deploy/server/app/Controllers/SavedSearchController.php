<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Request;
use App\Repositories\SavedSearchRepository;
use App\Validators\Validator;

/**
 * Saved searches (all routes require auth). A saved search is a named set of
 * filter params (the same object the frontend's filters store produces) that
 * a user can re-apply later.
 *  GET    /api/saved-searches      — list mine
 *  POST   /api/saved-searches      — save {name, filters}
 *  DELETE /api/saved-searches/{id} — remove mine
 */
class SavedSearchController
{
    private SavedSearchRepository $repo;

    public function __construct()
    {
        $this->repo = new SavedSearchRepository();
    }

    public function index(Request $request): array
    {
        return array_map([$this, 'present'], $this->repo->forUser((int) $request->userId));
    }

    public function store(Request $request): array
    {
        $data = (new Validator())->validate($request->all(), [
            'name' => 'max:100',
        ]);
        $filters = $request->input('filters');
        if (!is_array($filters) || $filters === []) {
            throw new ApiException('filters must be a non-empty object', 422);
        }

        $id = $this->repo->insert([
            'user_id' => (int) $request->userId,
            'name' => $data['name'] ?? null,
            'filters' => json_encode($filters),
        ]);
        return ['id' => $id];
    }

    public function destroy(Request $request): array
    {
        $ok = $this->repo->deleteForUser((int) $request->param('id'), (int) $request->userId);
        if (!$ok) {
            throw new ApiException('Saved search not found', 404);
        }
        return ['deleted' => true];
    }

    private function present(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'name' => $row['name'],
            'filters' => $row['filters'] ? json_decode($row['filters'], true) : [],
            'createdAt' => $row['created_at'],
        ];
    }
}
