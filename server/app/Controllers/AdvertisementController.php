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
    /** Public: active advertisements for a Channel Partner profile. */
public function publicForAgent(Request $request): array
{
    $agentId = (int) $request->param('id');

    $agent = $this->agents->find($agentId);

    if (!$agent || !empty($agent['deleted_at']) || !empty($agent['suspended'])) {
        throw new ApiException('Agent not found', 404);
    }

    $advertisements = $this->repo->activeForAgent($agentId);

    error_log(
        'PUBLIC AGENT ADS: ' . json_encode($advertisements)
    );

    return [
        'data' => $advertisements,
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

    
/** Agent: create an advertisement with multiple banner images. */
public function agentStore(Request $request): array
{
    $agent = $this->getCurrentAgent($request);

    $data = $this->validatedAgentAd($request, true);

    // Extract multiple image URLs before inserting advertisement data.
    $imageUrls = $data['image_urls'] ?? [];

    // Remove image_urls because it is stored in a separate table.
    unset($data['image_urls']);

    // Keep the first image in the existing image_url column
    // for backward compatibility.
    if (!empty($imageUrls)) {
        $data['image_url'] = $imageUrls[0];
    }

    $data['agent_id'] = (int) $agent['id'];
    $data['placement'] = 'agent_profile';
    $data['created_by'] = (int) $request->userId;

    // Insert the advertisement.
    $id = $this->repo->insert($data);

    // Save all banner images in advertisement_images.
    if (!empty($imageUrls)) {
        $this->repo->syncImages($id, $imageUrls);
    }

    // Return advertisement with its images.
    return [
        'data' => $this->repo->findForAgent(
            $id,
            (int) $agent['id']
        ),
    ];
}

/** Agent: update only their own advertisement and banner images. */
public function agentUpdate(Request $request): array
{
    $agent = $this->getCurrentAgent($request);
    $agentId = (int) $agent['id'];
    $id = (int) $request->param('id');

    // Verify advertisement ownership.
    if (!$this->repo->findForAgent($id, $agentId)) {
        throw new ApiException('Advertisement not found', 404);
    }

    $data = $this->validatedAgentAd($request, false);

    // Extract image URLs before updating advertisement data.
    // Null means the request did not include image changes.
    $imageUrls = $data['image_urls'] ?? null;

    // Do not send image_urls to the advertisements table.
    unset($data['image_urls']);

    // Protect ownership and system-managed fields.
    unset(
        $data['agent_id'],
        $data['placement'],
        $data['created_by']
    );

    // Update advertisement details.
    if (!empty($data)) {
        $this->repo->update($id, $data);
    }

    // Replace banner images only when image_urls was supplied.
    // This preserves existing images when editing other fields.
    if ($imageUrls !== null) {
        $this->repo->syncImages($id, $imageUrls);
    }

    // Return updated advertisement with all banner images.
    return [
        'data' => $this->repo->findForAgent($id, $agentId),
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

    // Validate advertisement text fields.
    // Image fields are validated separately to support multiple images.
    $rules = [
        'title' => 'required|max:200',
        'content' => 'max:5000',
    ];

    $input = (new Validator())->validate($all, $rules);

    $data = [
        'title' => trim((string) ($input['title'] ?? '')),
    ];

    /*
     * Handle advertisement images.
     *
     * Supports:
     * 1. image_urls: multiple image URLs.
     * 2. image_url: legacy single image URL.
     *
     * When image_urls is supplied, it takes priority over image_url.
     */

    $imageUrlsProvided = array_key_exists('image_urls', $all);
    $singleImageProvided = array_key_exists('image_url', $all);

    if ($imageUrlsProvided) {
        // Multiple image URLs must be supplied as an array.
        if (!is_array($all['image_urls'])) {
            throw new ApiException(
                'Advertisement images must be provided as an array.',
                422
            );
        }

        $imageUrls = [];

        foreach ($all['image_urls'] as $imageUrl) {
            if (!is_string($imageUrl)) {
                throw new ApiException(
                    'Invalid advertisement image URL.',
                    422
                );
            }

            $imageUrl = trim($imageUrl);

            if ($imageUrl === '') {
                throw new ApiException(
                    'Advertisement image URL cannot be empty.',
                    422
                );
            }

            if (strlen($imageUrl) > 500) {
                throw new ApiException(
                    'Advertisement image URL cannot exceed 500 characters.',
                    422
                );
            }

            $imageUrls[] = $imageUrl;
        }

        if (empty($imageUrls)) {
            throw new ApiException(
                'Please upload at least one advertisement image.',
                422
            );
        }

        $data['image_urls'] = array_values($imageUrls);
        $data['image_url'] = $imageUrls[0];

    } elseif ($singleImageProvided) {
        // Backward compatibility with the existing single-image frontend.
        $imageUrl = trim((string) $all['image_url']);

        if ($imageUrl === '') {
            throw new ApiException(
                'Please upload at least one advertisement image.',
                422
            );
        }

        if (strlen($imageUrl) > 500) {
            throw new ApiException(
                'Advertisement image URL cannot exceed 500 characters.',
                422
            );
        }

        // Convert the single image into the multiple-image format.
        $data['image_urls'] = [$imageUrl];
        $data['image_url'] = $imageUrl;

    } elseif ($isCreate) {
        // Creating an advertisement requires at least one image.
        throw new ApiException(
            'Please upload at least one advertisement image.',
            422
        );
    }

    /*
     * Handle advertisement content.
     */

    $field = 'content';
    $value = $input[$field] ?? $all[$field] ?? null;

    if ($value !== null) {
        $data[$field] = $value === '' ? null : $value;
    } elseif ($isCreate) {
        $data[$field] = null;
    }

    /*
     * Handle active/inactive status.
     */

    if (
        array_key_exists('is_active', $all) ||
        array_key_exists('isActive', $all)
    ) {
        $value = $all['is_active'] ?? $all['isActive'];

        $data['is_active'] = filter_var(
            $value,
            FILTER_VALIDATE_BOOLEAN
        ) ? 1 : 0;

    } elseif ($isCreate) {
        $data['is_active'] = 1;
    }

    /*
     * Handle advertisement validity dates.
     */

    foreach (
        [
            'start_date' => 'startDate',
            'end_date' => 'endDate',
        ] as $snake => $camel
    ) {
        if (
            array_key_exists($snake, $all) ||
            array_key_exists($camel, $all)
        ) {
            $raw = array_key_exists($snake, $all)
                ? $all[$snake]
                : $all[$camel];

            $data[$snake] = (
                $raw === '' || $raw === null
            ) ? null : $raw;

        } elseif ($isCreate) {
            $data[$snake] = null;
        }
    }

    /*
     * Validate date formats.
     */

    $start = $data['start_date'] ?? null;
    $end = $data['end_date'] ?? null;

    foreach (
        [
            'start_date' => $start,
            'end_date' => $end,
        ] as $field => $date
    ) {
        if ($date !== null) {
            $parsed = \DateTime::createFromFormat(
                '!Y-m-d',
                (string) $date
            );

            if (
                !$parsed ||
                $parsed->format('Y-m-d') !== $date
            ) {
                throw new ApiException(
                    "Invalid {$field}; use YYYY-MM-DD",
                    422
                );
            }
        }
    }

    // End date cannot be earlier than start date.
    if ($start && $end && $end < $start) {
        throw new ApiException(
            'End date cannot be earlier than start date',
            422
        );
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