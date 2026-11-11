<?php

namespace App\Controllers;

use App\Core\Request;
use App\Core\Response;
use App\Services\LocationService;

class LocationController
{
    private LocationService $svc;

    public function __construct(?LocationService $svc = null)
    {
        $this->svc = $svc ?? new LocationService();
    }

    /** GET /api/states */
    public function states(Request $r): void
    {
        Response::success($this->svc->states(), 'OK');
    }

    /** GET /api/location-search?q=... */
    public function search(Request $r): void
    {
        $q = (string) $r->query('q', '');
        $limit = (int) $r->query('limit', 15);
        Response::success($this->svc->search($q, $limit), 'OK');
    }

    /** GET /api/districts/{stateId} */
    public function districts(Request $r): void
    {
        $stateId = (int) $r->param('stateId');
        Response::success($this->svc->districts($stateId), 'OK');
    }

    /** GET /api/cities/{districtId}?page=1&per_page=100 */
    public function cities(Request $r): void
    {
        $districtId = (int) $r->param('districtId');
        $page = (int) ($r->query('page', 1));
        $perPage = (int) ($r->query('per_page', 100));

        $res = $this->svc->cities($districtId, $page, $perPage);
        Response::success($res['data'], 'OK', 200, [
            'total'    => $res['total'],
            'page'     => $res['page'],
            'per_page' => $res['per_page'],
        ]);
    }

    /** GET /api/localities/{cityId}?limit=100 */
    public function localities(Request $r): void
    {
        $cityId = (int) $r->param('cityId');
        $limit = (int) ($r->query('limit', 100));

        $res = $this->svc->localities($cityId, $limit);
        Response::success($res['data'], 'OK', 200, [
            'total'  => $res['total'],
            'source' => $res['source'],
            'cached' => $res['cached'],
        ]);
    }
}
