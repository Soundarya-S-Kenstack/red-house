<?php

namespace App\Services;

use App\Core\ApiException;
use App\Repositories\PlotRepository;
use App\Repositories\ProjectRepository;

class PlotService
{
    private PlotRepository $plots;
    private ProjectRepository $projects;

    public function __construct()
    {
        $this->plots = new PlotRepository();
        $this->projects = new ProjectRepository();
    }

    public function listForProject(int $projectId): array
    {
        return array_map([$this, 'mapRow'], $this->plots->forProject($projectId));
    }

    public function listForProjectSlug(string $slug): array
    {
        $project = $this->projects->findBy('slug', $slug);
        if (!$project) {
            throw new ApiException('Project not found', 404);
        }
        return $this->listForProject((int) $project['id']);
    }

    public function create(int $projectId, int $userId, array $data): array
    {
        $payload = $this->buildPayload($projectId, $data, false);
        if ($this->plots->siteExists($projectId, $payload['site_number'])) {
            throw new ApiException("Site number '{$payload['site_number']}' already exists in this project", 422);
        }
        $payload['project_id'] = $projectId;
        $payload['created_by'] = $userId;
        $payload['updated_by'] = $userId;
        $id = $this->plots->insert($payload);
        $this->syncProjectPriceRange($projectId);
        return $this->mapRow($this->plots->find($id));
    }

    public function update(int $plotId, int $userId, array $data): array
    {
        $row = $this->plots->find($plotId);
        if (!$row) {
            throw new ApiException('Plot not found', 404);
        }
        $projectId = (int) $row['project_id'];
        $payload = $this->buildPayload($projectId, $data, true, $row);
        if (
            !empty($payload['site_number'])
            && $payload['site_number'] !== $row['site_number']
            && $this->plots->siteExists($projectId, $payload['site_number'], $plotId)
        ) {
            throw new ApiException("Site number '{$payload['site_number']}' already exists in this project", 422);
        }
        $payload['updated_by'] = $userId;
        $this->plots->update($plotId, $payload);
        $this->syncProjectPriceRange($projectId);
        return $this->mapRow($this->plots->find($plotId));
    }

    public function setStatus(int $plotId, int $userId, string $status): array
    {
        if (!in_array($status, ['available', 'sold'], true)) {
            throw new ApiException('Status must be available or sold', 422);
        }
        $row = $this->plots->find($plotId);
        if (!$row) {
            throw new ApiException('Plot not found', 404);
        }
        $this->plots->update($plotId, ['status' => $status, 'updated_by' => $userId]);
        // A plot marked sold drops out of the displayed price range — it's
        // no longer something a buyer can actually purchase at that price.
        $this->syncProjectPriceRange((int) $row['project_id']);
        return $this->mapRow($this->plots->find($plotId));
    }

    public function delete(int $plotId): void
    {
        $row = $this->plots->find($plotId);
        if (!$row) {
            throw new ApiException('Plot not found', 404);
        }
        $this->plots->delete($plotId);
        $this->syncProjectPriceRange((int) $row['project_id']);
    }

    /**
     * Keep projects.price_min/price_max in sync with its plots' total_price.
     * Neither project wizard has a standalone price field — buyers only ever
     * enter a rate/total price per site — so the project-level range is
     * always derived, never entered directly. Called after every plot
     * mutation (create/update/status/delete) so the "Best price" shown on
     * the project detail page never goes stale.
     */
    public function syncProjectPriceRange(int $projectId): void
    {
        $range = $this->plots->priceRangeForProject($projectId);
        $this->projects->update($projectId, [
            'price_min' => $range['min'],
            'price_max' => $range['max'],
        ]);
    }

    public function findProjectForPlot(int $plotId): ?array
    {
        $plot = $this->plots->find($plotId);
        if (!$plot) {
            return null;
        }
        return $this->projects->find((int) $plot['project_id']);
    }

    private function buildPayload(int $projectId, array $data, bool $isUpdate, ?array $existing = null): array
    {
        $out = [];

        if (array_key_exists('siteNumber', $data) || !$isUpdate) {
            $site = trim((string) ($data['siteNumber'] ?? ''));
            if ($site === '' && !$isUpdate) {
                throw new ApiException('Site number is required', 422);
            }
            if ($site !== '') {
                $out['site_number'] = $site;
            }
        }

        if (array_key_exists('propertyType', $data) || !$isUpdate) {
            $type = strtolower((string) ($data['propertyType'] ?? 'land'));
            if (!in_array($type, ['land', 'house'], true)) {
                throw new ApiException('Property type must be land or house', 422);
            }
            $out['property_type'] = $type;
        }

        if (array_key_exists('status', $data)) {
            $status = strtolower((string) $data['status']);
            if (!in_array($status, ['available', 'sold'], true)) {
                throw new ApiException('Status must be available or sold', 422);
            }
            $out['status'] = $status;
        } elseif (!$isUpdate) {
            $out['status'] = 'available';
        }

        $effectiveType = $out['property_type'] ?? ($existing['property_type'] ?? 'land');

        // Length × Width (ft + in) applies to Land and House sites alike.
        // Length is stored in the height_* columns — the form used to call it
        // "Height" — and the old heightFt/heightIn keys are still accepted.
        foreach (['lengthFt' => 'heightFt', 'lengthIn' => 'heightIn'] as $new => $old) {
            if (!array_key_exists($new, $data) && array_key_exists($old, $data)) {
                $data[$new] = $data[$old];
            }
        }
        $mapShared = [
            'facing'       => 'facing',
            'rate'         => 'rate',
            'negotiable'   => 'negotiable',
            'notes'        => 'notes',
            'sortOrder'    => 'sort_order',
            'lengthFt'     => 'height_ft',
            'lengthIn'     => 'height_in',
            'widthFt'      => 'width_ft',
            'widthIn'      => 'width_in',
        ];
        foreach ($mapShared as $key => $col) {
            if (array_key_exists($key, $data)) {
                $out[$col] = $this->coerce($col, $data[$key]);
            }
        }

        // Per-site furniture: a list of master amenity codes, stored
        // comma-separated. Only codes that look like codes survive, so a
        // stray label can't end up in the column.
        if (array_key_exists('amenities', $data)) {
            $codes = is_array($data['amenities'])
                ? $data['amenities']
                : explode(',', (string) $data['amenities']);
            $codes = array_values(array_unique(array_filter(
                array_map(static fn ($c) => trim((string) $c), $codes),
                static fn ($c) => (bool) preg_match('/^[a-z0-9_]{1,60}$/', $c)
            )));
            $out['amenities'] = $codes ? implode(',', $codes) : null;
        }

        $landMap = [
            'areaCents'  => 'area_cents',
            'totalPrice' => 'total_price',
        ];
        $houseMap = [
            'landAreaCents' => 'land_area_cents',
            'builtupSqft'   => 'builtup_sqft',
            'bedrooms'      => 'bedrooms',
        ];

        foreach ($landMap as $key => $col) {
            if (array_key_exists($key, $data)) {
                $out[$col] = $this->coerce($col, $data[$key]);
            }
        }
        foreach ($houseMap as $key => $col) {
            if (array_key_exists($key, $data)) {
                $out[$col] = $this->coerce($col, $data[$key]);
            }
        }

        // When switching type, null out the fields that don't apply.
        if ($effectiveType === 'land') {
            foreach (array_values($houseMap) as $col) {
                if (!array_key_exists($col, $out)) {
                    $out[$col] = null;
                }
            }
        } else {
            foreach (array_values($landMap) as $col) {
                if (!array_key_exists($col, $out)) {
                    $out[$col] = null;
                }
            }
        }

        return $out;
    }

    private function coerce(string $column, mixed $value): mixed
    {
        if ($value === '' || $value === null) {
            return null;
        }
        if ($column === 'negotiable') {
            return ((int) (bool) $value) ? 1 : 0;
        }
        if (in_array($column, ['sort_order', 'bedrooms'], true)) {
            return (int) $value;
        }
        if (in_array($column, ['facing', 'notes'], true)) {
            return (string) $value;
        }
        return $value;
    }

    public function mapRow(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'projectId' => (int) $row['project_id'],
            'siteNumber' => (string) $row['site_number'],
            'propertyType' => $row['property_type'],
            'status' => $row['status'],
            'facing' => $row['facing'],
            'rate' => $row['rate'] !== null ? (float) $row['rate'] : null,
            'negotiable' => (bool) $row['negotiable'],
            'areaCents' => $row['area_cents'] !== null ? (float) $row['area_cents'] : null,
            'totalPrice' => $row['total_price'] !== null ? (float) $row['total_price'] : null,
            'landAreaCents' => $row['land_area_cents'] !== null ? (float) $row['land_area_cents'] : null,
            'builtupSqft' => $row['builtup_sqft'] !== null ? (float) $row['builtup_sqft'] : null,
            'lengthFt' => $row['height_ft'] !== null ? (float) $row['height_ft'] : null,
            'lengthIn' => $row['height_in'] !== null ? (float) $row['height_in'] : null,
            'widthFt' => $row['width_ft'] !== null ? (float) $row['width_ft'] : null,
            'widthIn' => $row['width_in'] !== null ? (float) $row['width_in'] : null,
            'bedrooms' => $row['bedrooms'] !== null ? (int) $row['bedrooms'] : null,
            // empty() also covers a DB that hasn't had schema_v25 yet.
            'amenities' => !empty($row['amenities'])
                ? array_values(array_filter(array_map('trim', explode(',', (string) $row['amenities']))))
                : [],
            'notes' => $row['notes'],
            'sortOrder' => (int) $row['sort_order'],
            'createdAt' => $row['created_at'],
            'updatedAt' => $row['updated_at'],
        ];
    }
}
