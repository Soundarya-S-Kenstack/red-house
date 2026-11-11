<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Request;
use App\Repositories\HeroImageRepository;
use App\Validators\Validator;

/**
 * Hero section background images (homepage slider).
 *  GET    /api/hero-images          — public: active images, in order
 *  GET    /api/admin/hero-images    — admin: full list
 *  POST   /api/admin/hero-images    — admin: create
 *  PUT    /api/admin/hero-images/{id}    — admin: update
 *  DELETE /api/admin/hero-images/{id}    — admin: delete
 */
class HeroImageController
{
    private HeroImageRepository $repo;

    public function __construct()
    {
        $this->repo = new HeroImageRepository();
    }

    public function index(): array
    {
        return ['data' => $this->repo->activeOrdered()];
    }

    public function adminIndex(): array
    {
        return ['data' => $this->repo->allOrdered()];
    }

    public function store(Request $request): array
    {
        $data = $this->validated($request, true);
        $data['sort_order'] ??= 0;
        $data['is_active'] ??= 1;
        $id = $this->repo->insert($data);
        return ['data' => $this->repo->find($id)];
    }

    public function update(Request $request): array
    {
        $id = (int) $request->param('id');
        if (!$this->repo->find($id)) {
            throw new ApiException('Hero image not found', 404);
        }
        $data = $this->validated($request, false);
        if ($data) {
            $this->repo->update($id, $data);
        }
        return ['data' => $this->repo->find($id)];
    }

    public function destroy(Request $request): array
    {
        $id = (int) $request->param('id');
        if (!$this->repo->find($id)) {
            throw new ApiException('Hero image not found', 404);
        }
        $this->repo->delete($id);
        return ['deleted' => true];
    }

    private function validated(Request $request, bool $isCreate): array
    {
        $rules = [
            'image_url' => ($isCreate ? 'required|' : '') . 'max:500',
            'sort_order' => 'numeric',
        ];

        // The client posts camelCase, so fold the camelCase spellings onto the
        // snake_case keys the rules are written against before validating —
        // otherwise "required" never sees the value the caller actually sent.
        $all = $request->all();
        foreach (['image_url' => 'imageUrl', 'sort_order' => 'sortOrder'] as $snake => $camel) {
            if (!array_key_exists($snake, $all) && array_key_exists($camel, $all)) {
                $all[$snake] = $all[$camel];
            }
        }

        $input = (new Validator())->validate($all, $rules, ['image_url' => 'Image']);

        $data = [];
        if (array_key_exists('image_url', $all)) {
            $data['image_url'] = $input['image_url'];
        }
        if (array_key_exists('sort_order', $all)) {
            $data['sort_order'] = (int) $all['sort_order'];
        }
        if (array_key_exists('is_active', $all) || array_key_exists('isActive', $all)) {
            $data['is_active'] = !empty($all['is_active'] ?? $all['isActive']) ? 1 : 0;
        }
        return $data;
    }
}
