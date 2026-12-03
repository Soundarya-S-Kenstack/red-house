<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Request;
use App\Repositories\AdvertisementRepository;
use App\Repositories\AgentRepository;
use App\Validators\Validator;

class AdvertisementController
{
    private AdvertisementRepository $repo;
    private AgentRepository $agents;

    public function __construct()
    {
        $this->repo = new AdvertisementRepository();
        $this->agents = new AgentRepository();
    }

    /**
     * Public advertisements:
     * GET /api/advertisements?placement=hero_popup|below_search
     */
    public function index(Request $request): array
    {
        $placement = $request->allQuery()['placement'] ?? null;

        if ($placement !== null &&
            !in_array($placement, ['hero_popup', 'below_search'], true)) {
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

    /** Public: active advertisements for a Channel Partner profile. */
    public function publicForAgent(Request $request): array
    {
        $agentId = (int) $request->param('id');

        $agent = $this->agents->find($agentId);

        if (!$agent || !empty($agent['deleted_at']) || !empty($agent['suspended'])) {
            throw new ApiException('Agent not found', 404);
        }

        return [
            'data' => $this->repo->activeForAgent($agentId),
        ];
    }

    /** Agent: list only the logged-in agent's advertisements. */
    public function agentIndex(Request $request): array
    {
        $agent = $this->getCurrentAgent($request);

        return [
            'data' => $this->repo->allForAgent((int) $agent['id']),
        ];
    }

    /** Agent: create an advertisement. */
    public function agentStore(Request $request): array
    {
        $agent = $this->getCurrentAgent($request);
        $data = $this->validatedAgentAd($request, true);

        $data['agent_id'] = (int) $agent['id'];
        $data['placement'] = 'agent_profile';
        $data['created_by'] = (int) $request->userId;

        $id = $this->repo->insert($data);

        return [
            'data' => $this->repo->find($id),
        ];
    }

    /** Agent: update only their own advertisement. */
    public function agentUpdate(Request $request): array
    {
        $agent = $this->getCurrentAgent($request);
        $id = (int) $request->param('id');

        if (!$this->repo->findForAgent($id, (int) $agent['id'])) {
            throw new ApiException('Advertisement not found', 404);
        }

        $data = $this->validatedAgentAd($request, false);

        unset($data['agent_id'], $data['placement'], $data['created_by']);

        if ($data) {
            $this->repo->update($id, $data);
        }

        return [
            'data' => $this->repo->findForAgent($id, (int) $agent['id']),
        ];
    }

    /** Agent: delete only their own advertisement. */
    public function agentDestroy(Request $request): array
    {
        $agent = $this->getCurrentAgent($request);
        $id = (int) $request->param('id');

        if (!$this->repo->findForAgent($id, (int) $agent['id'])) {
            throw new ApiException('Advertisement not found', 404);
        }

        $this->repo->delete($id);

        return ['deleted' => true];
    }

    /** Existing Super Admin advertisement listing. */
    public function adminIndex(Request $request): array
    {
        return ['data' => $this->repo->allNewestFirst()];
    }

    /** Existing Super Admin advertisement creation. */
    public function store(Request $request): array
    {
        $data = $this->validated($request, true);
        $data['created_by'] = $request->userId
            ? (int) $request->userId
            : null;

        $id = $this->repo->insert($data);

        return ['data' => $this->repo->find($id)];
    }

    /** Existing Super Admin advertisement update. */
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

    /** Existing Super Admin advertisement deletion. */
    public function destroy(Request $request): array
    {
        $id = (int) $request->param('id');

        if (!$this->repo->find($id)) {
            throw new ApiException('Advertisement not found', 404);
        }

        $this->repo->delete($id);

        return ['deleted' => true];
    }

    /** Resolve the authenticated user's active agent profile. */
    private function getCurrentAgent(Request $request): array
    {
        $userId = (int) $request->userId;

        if ($userId <= 0) {
            throw new ApiException('Authentication required', 401);
        }

        $agent = $this->agents->findByUserId($userId);

        if (!$agent || !empty($agent['deleted_at']) || !empty($agent['suspended'])) {
            throw new ApiException('Active Channel Partner account required', 403);
        }

        return $agent;
    }

    /** Validate agent advertisement input. */
    private function validatedAgentAd(Request $request, bool $isCreate): array
{
    $all = $request->all();

    $rules = [
        'title' => 'required|max:200',
        'image_url' => 'required|max:500',
        'content' => 'max:5000',
    ];

    $input = (new Validator())->validate($all, $rules);

    $data = [
        'title' => trim((string) ($input['title'] ?? '')),
        'image_url' => trim((string) ($input['image_url'] ?? '')),
    ];

    // Destination URL removed. Only content is supported.
    $field = 'content';
    $value = $input[$field] ?? $all[$field] ?? null;

    if ($value !== null) {
        $data[$field] = $value === '' ? null : $value;
    } elseif ($isCreate) {
        $data[$field] = null;
    }

    if (
        array_key_exists('is_active', $all) ||
        array_key_exists('isActive', $all)
    ) {
        $value = $all['is_active'] ?? $all['isActive'];
        $data['is_active'] = filter_var($value, FILTER_VALIDATE_BOOLEAN) ? 1 : 0;
    } elseif ($isCreate) {
        $data['is_active'] = 1;
    }

    foreach (['start_date' => 'startDate', 'end_date' => 'endDate'] as $snake => $camel) {
        if (array_key_exists($snake, $all) || array_key_exists($camel, $all)) {
            $raw = array_key_exists($snake, $all)
                ? $all[$snake]
                : $all[$camel];

            $data[$snake] = ($raw === '' || $raw === null) ? null : $raw;
        } elseif ($isCreate) {
            $data[$snake] = null;
        }
    }

    $start = $data['start_date'] ?? null;
    $end = $data['end_date'] ?? null;

    foreach (['start_date' => $start, 'end_date' => $end] as $field => $date) {
        if ($date !== null) {
            $parsed = \DateTime::createFromFormat('!Y-m-d', (string) $date);

            if (!$parsed || $parsed->format('Y-m-d') !== $date) {
                throw new ApiException("Invalid {$field}; use YYYY-MM-DD", 422);
            }
        }
    }

    if ($start && $end && $end < $start) {
        throw new ApiException('End date cannot be earlier than start date', 422);
    }

    return $data;
}
    /** Existing Super Admin validation. */
private function validated(Request $request, bool $isCreate): array
{
    $all = $request->all();

    $rules = [
        'placement' => ($isCreate ? 'required|' : '') . 'in:hero_popup,below_search',
        'title' => 'max:200',
        'image_url' => 'max:500',
        'content' => 'max:5000',
    ];

    $input = (new Validator())->validate($all, $rules);

    $data = [];

    foreach (['placement', 'title', 'image_url', 'content'] as $field) {
        $camel = lcfirst(str_replace(' ', '', ucwords(str_replace('_', ' ', $field))));
        $value = $input[$field] ?? $all[$camel] ?? null;

        if ($value !== null) {
            $data[$field] = $value === '' ? null : $value;
        }
    }

    if (
        array_key_exists('is_active', $all) ||
        array_key_exists('isActive', $all)
    ) {
        $data['is_active'] = filter_var(
            $all['is_active'] ?? $all['isActive'],
            FILTER_VALIDATE_BOOLEAN
        ) ? 1 : 0;
    }

    foreach (['start_date' => 'startDate', 'end_date' => 'endDate'] as $snake => $camel) {
        if (array_key_exists($snake, $all) || array_key_exists($camel, $all)) {
            $raw = array_key_exists($snake, $all)
                ? $all[$snake]
                : $all[$camel];

            $data[$snake] = ($raw === '' || $raw === null) ? null : $raw;
        }
    }

    return $data;
}

}