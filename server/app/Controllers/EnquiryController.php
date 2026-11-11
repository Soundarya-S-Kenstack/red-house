<?php

namespace App\Controllers;

use App\Core\Request;
use App\Services\EnquiryService;
use App\Validators\Validator;

/**
 * Enquiries / Leads.
 *  POST /api/enquiries              — public (optional auth): submit a lead
 *  GET  /api/enquiries/mine         — auth: leads against my listings
 *  PUT  /api/enquiries/{id}/status  — auth: advance a lead's status
 */
class EnquiryController
{
    private EnquiryService $service;

    public function __construct()
    {
        $this->service = new EnquiryService();
    }

    public function store(Request $request): array
    {
        $data = (new Validator())->validate($request->all(), [
            'listingType' => 'required|in:property,project',
            'listingId' => 'required|numeric',
            'name' => 'required|max:120',
            'phone' => 'required|phone',
            'email' => 'email',
            'message' => 'max:500',
        ]);
        $merged = array_merge($request->all(), $data);
        return $this->service->create($merged, $request->userId, $request->ip());
    }

    public function mine(Request $request): array
    {
        $q = $request->allQuery();
        $page = max(1, (int) ($q['page'] ?? 1));
        $limit = (int) ($q['limit'] ?? 20);
        $status = $q['status'] ?? null;
        return $this->service->forOwner((int) $request->userId, $page, $limit, $status);
    }

    public function updateStatus(Request $request): array
    {
        $data = (new Validator())->validate($request->all(), [
            'status' => 'required|in:new,contacted,closed',
        ]);
        return $this->service->updateStatus(
            (int) $request->param('id'),
            (int) $request->userId,
            $data['status']
        );
    }
}
