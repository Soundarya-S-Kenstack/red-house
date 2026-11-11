<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Request;
use App\Repositories\CompareRepository;
use App\Validators\Validator;

class CompareController
{
    private CompareRepository $compare;

    public function __construct()
    {
        $this->compare = new CompareRepository();
    }

    public function index(Request $request): array
    {
        $entries = $this->compare->forUser((int) $request->userId);
        $out = [];
        foreach ($entries as $entry) {
            $out[] = ['listingType' => $entry['listing_type'], 'listingId' => (int) $entry['listing_id']];
        }
        return $out;
    }

    public function store(Request $request): array
    {
        $data = (new Validator())->validate($request->all(), [
            'listingType' => 'required|in:property,project',
            'listingId' => 'required|numeric',
        ]);
        $this->compare->add((int) $request->userId, $data['listingType'], (int) $data['listingId']);
        return ['added' => true];
    }

    public function destroy(Request $request): array
    {
        $listingType = (string) $request->param('listingType');
        $listingId = (int) $request->param('listingId');
        if (!in_array($listingType, ['property', 'project'], true)) {
            throw new ApiException('Invalid listing type', 422);
        }
        $this->compare->remove((int) $request->userId, $listingType, $listingId);
        return ['removed' => true];
    }
}
