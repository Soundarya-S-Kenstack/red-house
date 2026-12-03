<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Request;
use App\Repositories\AdvertisementRepository;
use App\Validators\Validator;

/**
 * Advertisements (hero popup + below-search banner).
 * GET    /api/advertisements                — public: active ads (?placement=)
 * GET    /api/admin/advertisements          — admin: full list
 * POST   /api/admin/advertisements          — admin: create
 * PUT    /api/admin/advertisements/{id}     — admin: update
 * DELETE /api/admin/advertisements/{id}     — admin: delete
 */
class AdvertisementController
{
    private AdvertisementRepository $repo;

    public function __construct()
    {
        $this->repo = new AdvertisementRepository();
    }

    public function index(Request $request): array
    {
        $placement = $request->allQuery()['placement'] ?? null;

        if (
            $placement !== null &&
            !in_array($placement, ['hero_popup', 'below_search'], true)
        ) {
            throw new ApiException('Invalid placement', 422);
        }

        if ($placement) {
            return ['data' => $this->repo->activeForPlacement($placement)];
        }

        return [
            'data' => array_merge(
                $this->repo->activeForPlacement('hero_popup'),
                $this->repo->activeForPlacement('below_search')
            ),
        ];
    }

    public function adminIndex(Request $request): array
    {
        return ['data' => $this->repo->allNewestFirst()];
    }

    public function store(Request $request): array
    {
        $data = $this->validated($request, true);

        $data['created_by'] = $request->userId
            ? (int) $request->userId
            : null;

        $id = $this->repo->insert($data);

        return ['data' => $this->repo->find($id)];
    }

    public function update(Request $request): array
    {
        $id = (int) $request->param('id');

        if (!$this->repo->find($id)) {
            throw new ApiException('Advertisement not found', 404);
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
            throw new ApiException('Advertisement not found', 404);
        }

        $this->repo->delete($id);

        return ['deleted' => true];
    }

    private function validated(Request $request, bool $isCreate): array
    {
        $rules = [
            'placement' => ($isCreate ? 'required|' : '') . 'in:hero_popup,below_search',
            'title' => 'max:200',
            'image_url' => 'max:500',
            'content' => 'max:5000',
        ];

        $all = $request->all();

        $input = (new Validator())->validate($all, $rules);

        $data = [];

        foreach (['placement', 'title', 'image_url', 'content'] as $field) {
            $camel = lcfirst(
                str_replace(' ', '', ucwords(str_replace('_', ' ', $field)))
            );

            $value = $input[$field] ?? $all[$camel] ?? null;

            if ($value !== null) {
                $data[$field] = $value === '' ? null : $value;
            }
        }

        if (
            array_key_exists('is_active', $all) ||
            array_key_exists('isActive', $all)
        ) {
            $data['is_active'] = !empty(
                $all['is_active'] ?? $all['isActive']
            ) ? 1 : 0;
        }

        foreach (
            ['start_date' => 'startDate', 'end_date' => 'endDate']
            as $snake => $camel
        ) {
            if (
                array_key_exists($snake, $all) ||
                array_key_exists($camel, $all)
            ) {
                $raw = array_key_exists($snake, $all)
                    ? $all[$snake]
                    : $all[$camel];

                $data[$snake] = ($raw === '' || $raw === null)
                    ? null
                    : $raw;
            }
        }

        return $data;
    }
}
