<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Request;
use App\Repositories\WishlistRepository;
use App\Validators\Validator;

class WishlistController
{
    private WishlistRepository $wishlist;

    public function __construct()
    {
        $this->wishlist = new WishlistRepository();
    }

    public function index(Request $request): array
    {
        $entries = $this->wishlist->forUser((int) $request->userId);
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
        $this->wishlist->add((int) $request->userId, $data['listingType'], (int) $data['listingId']);
        return ['added' => true];
    }

    public function destroy(Request $request): array
    {
        $listingType = (string) $request->param('listingType');
        $listingId = (int) $request->param('listingId');
        if (!in_array($listingType, ['property', 'project'], true)) {
            throw new ApiException('Invalid listing type', 422);
        }
        $this->wishlist->remove((int) $request->userId, $listingType, $listingId);
        return ['removed' => true];
    }
}
