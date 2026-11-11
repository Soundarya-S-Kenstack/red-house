<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Database;
use App\Core\Request;
use App\Repositories\AmenityRepository;
use App\Repositories\MasterLocationRepository;
use App\Repositories\ProductCategoryRepository;
use App\Repositories\ProjectCategoryRepository;
use App\Repositories\PropertyTypeRepository;
use App\Repositories\ServiceCategoryRepository;
use App\Validators\Validator;

/**
 * Super Admin CRUD over the master/reference data surfaced by MasterController
 * (locations, amenities, property types, categories, lookups). Every route
 * here is gated by the "master.manage" permission (see routes/api.php).
 */
class MasterAdminController
{
    /** Lookup tables managed through the generic {table}/{id} routes. */
    private const LOOKUP_TABLES = [
        'area_units' => ['code', 'name'],
        'price_units' => ['code', 'name'],
        'product_units' => ['code', 'name'],
        'property_facing' => ['name'],
        'project_types' => ['name'],
    ];

    private const CATEGORY_REPOS = [
        'product' => ProductCategoryRepository::class,
        'service' => ServiceCategoryRepository::class,
        'project' => ProjectCategoryRepository::class,
    ];

    private const CATEGORY_TABLES = [
        'product' => 'product_categories',
        'service' => 'service_categories',
        'project' => 'project_categories',
    ];

    private MasterLocationRepository $locations;
    private AmenityRepository $amenities;
    private PropertyTypeRepository $propertyTypes;

    public function __construct()
    {
        $this->locations = new MasterLocationRepository();
        $this->amenities = new AmenityRepository();
        $this->propertyTypes = new PropertyTypeRepository();
    }

    // ---- Locations ---------------------------------------------------

    public function districts(Request $request): array
    {
        return $this->locations->districtsAll();
    }

    public function toggleDistrictVisibility(Request $request): array
    {
        $id = (int) $request->param('id');
        $isVisible = $request->input('isVisible');
        $db = Database::connection();
        $stmt = $db->prepare('UPDATE districts SET is_visible = :v WHERE id = :id AND deleted_at IS NULL');
        $stmt->execute(['v' => $isVisible ? 1 : 0, 'id' => $id]);
        if ($stmt->rowCount() === 0) {
            throw new ApiException('District not found', 404);
        }
        return $this->findRow('districts', $id);
    }

    public function createDistrict(Request $request): array
    {
        $name = trim((string) $request->input('name'));
        $nameTa = $this->nameTa($request);
        if ($name === '') {
            throw new ApiException('name is required', 422);
        }
        // Duplicate district names are allowed on purpose — Tamil Nadu has
        // repeated place names and the admin decides what is legitimate. Rows
        // are identified by id everywhere, so the slug only needs to be a
        // stable lookup hint, not unique (see schema_v17).
        $db = Database::connection();
        $stmt = $db->prepare(
            'INSERT INTO districts (state_id, name, name_ta, slug, is_visible, created_at)
             VALUES (1, :name, :name_ta, :slug, 1, NOW())'
        );
        $stmt->execute(['name' => $name, 'name_ta' => $nameTa, 'slug' => $this->slugify($name)]);
        return $this->findRow('districts', (int) $db->lastInsertId());
    }

    public function updateDistrict(Request $request): array
    {
        $id = (int) $request->param('id');
        return $this->renameLocation('districts', $id, $request);
    }

    public function createCity(Request $request): array
    {
        $districtId = (int) $request->input('districtId');
        $name = trim((string) $request->input('name'));
        if (!$districtId || $name === '') {
            throw new ApiException('districtId and name are required', 422);
        }
        // Direct insert for the same reason as createArea() below: the
        // insertCity() helper de-duplicates by slug for auto-provisioning.
        $db = Database::connection();
        $stmt = $db->prepare(
            "INSERT INTO cities (district_id, name, name_ta, slug, source, created_at)
             VALUES (:d, :name, :name_ta, :slug, 'admin', NOW())"
        );
        $stmt->execute([
            'd' => $districtId,
            'name' => $name,
            'name_ta' => $this->nameTa($request),
            'slug' => $this->slugify($name),
        ]);
        return $this->findRow('cities', (int) $db->lastInsertId());
    }

    public function createArea(Request $request): array
    {
        $cityId = (int) $request->input('cityId');
        $name = trim((string) $request->input('name'));
        if (!$cityId || $name === '') {
            throw new ApiException('cityId and name are required', 422);
        }
        // Direct insert, not insertArea(): that helper de-duplicates by slug
        // for the posting wizard's auto-provisioning path, which would make an
        // admin's deliberate duplicate silently return the existing row.
        $db = Database::connection();
        $stmt = $db->prepare(
            "INSERT INTO areas (city_id, name, name_ta, slug, source, created_at)
             VALUES (:c, :name, :name_ta, :slug, 'admin', NOW())"
        );
        $stmt->execute([
            'c' => $cityId,
            'name' => $name,
            'name_ta' => $this->nameTa($request),
            'slug' => $this->slugify($name),
        ]);
        return $this->findRow('areas', (int) $db->lastInsertId());
    }

    public function updateLocation(Request $request): array
    {
        $table = (string) $request->param('table');
        if (!in_array($table, ['districts', 'cities', 'areas'], true)) {
            throw new ApiException('Invalid location table', 422);
        }
        return $this->renameLocation($table, (int) $request->param('id'), $request);
    }

    /** Shared rename/translate for districts, cities and areas. */
    private function renameLocation(string $table, int $id, Request $request): array
    {
        $name = $request->input('name');
        $set = [];
        $params = ['id' => $id];
        if ($name !== null && trim((string) $name) !== '') {
            $name = trim((string) $name);
            $set[] = 'name = :name';
            $set[] = 'slug = :slug';
            $params['name'] = $name;
            $params['slug'] = $this->slugify($name);
        }
        if ($request->input('nameTa') !== null) {
            $set[] = 'name_ta = :name_ta';
            $params['name_ta'] = $this->nameTa($request);
        }
        if ($set) {
            $stmt = Database::connection()->prepare(
                "UPDATE {$table} SET " . implode(', ', $set) . ' WHERE id = :id AND deleted_at IS NULL'
            );
            $stmt->execute($params);
        }
        return $this->findRow($table, $id);
    }

    public function deleteLocation(Request $request): array
    {
        $table = (string) $request->param('table');
        $id = (int) $request->param('id');
        if (!in_array($table, ['districts', 'cities', 'areas'], true)) {
            throw new ApiException('Invalid location table', 422);
        }
        $db = Database::connection();
        $stmt = $db->prepare("UPDATE {$table} SET deleted_at = NOW() WHERE id = :id");
        $stmt->execute(['id' => $id]);
        if ($stmt->rowCount() === 0) {
            throw new ApiException(ucfirst(rtrim($table, 's')) . ' not found', 404);
        }
        return ['deleted' => true];
    }

    // ---- Amenities -----------------------------------------------------

    public function createAmenity(Request $request): array
    {
        $data = $this->validatedAmenity($request, true);
        $db = Database::connection();
        $stmt = $db->prepare(
            'INSERT INTO amenities (code, label, label_ta, icon, group_name)
             VALUES (:code, :label, :label_ta, :icon, :group_name)'
        );
        $stmt->execute($data);
        return $this->findRow('amenities', (int) $db->lastInsertId());
    }

    public function updateAmenity(Request $request): array
    {
        $id = (int) $request->param('id');
        if (!$this->amenities->find($id)) {
            throw new ApiException('Amenity not found', 404);
        }
        $data = $this->validatedAmenity($request, false);
        if ($data) {
            $this->amenities->update($id, $data);
        }
        return $this->findRow('amenities', $id);
    }

    public function deleteAmenity(Request $request): array
    {
        $id = (int) $request->param('id');
        if (!$this->amenities->find($id)) {
            throw new ApiException('Amenity not found', 404);
        }
        Database::connection()->prepare('DELETE FROM amenities WHERE id = :id')->execute(['id' => $id]);
        return ['deleted' => true];
    }

    private function validatedAmenity(Request $request, bool $isCreate): array
    {
        $rules = [
            'code' => ($isCreate ? 'required|' : '') . 'max:60',
            'label' => ($isCreate ? 'required|' : '') . 'max:100',
            'labelTa' => 'max:150',
            'icon' => 'max:60',
            'groupName' => 'max:40',
        ];
        $input = (new Validator())->validate($request->all(), $rules);

        $data = [];
        if (array_key_exists('code', $input) && $input['code'] !== null) {
            $data['code'] = $this->slugify((string) $input['code'], '_');
        }
        foreach (['label' => 'label', 'icon' => 'icon'] as $field => $key) {
            if (array_key_exists($key, $input) && $input[$key] !== null) {
                $data[$field] = $input[$key];
            }
        }
        // Tamil label is optional; an empty string clears it back to NULL.
        if (array_key_exists('labelTa', $input) && $input['labelTa'] !== null) {
            $data['label_ta'] = trim((string) $input['labelTa']) ?: null;
        } elseif ($isCreate) {
            $data['label_ta'] = null;
        }
        if (array_key_exists('groupName', $input) && $input['groupName'] !== null) {
            $data['group_name'] = $input['groupName'] ?: 'general';
        } elseif ($isCreate) {
            $data['group_name'] = 'general';
        }
        return $data;
    }

    // ---- Property types (with parent_id subcategories) -----------------

    public function createPropertyType(Request $request): array
    {
        $category = (string) $request->input('category');
        $name = trim((string) $request->input('name'));
        $parentId = $request->input('parentId');
        if (!in_array($category, ['residential', 'commercial', 'plot'], true) || $name === '') {
            throw new ApiException('category and name are required', 422);
        }
        $db = Database::connection();
        $stmt = $db->prepare(
            'INSERT INTO property_types (category, name, name_ta, parent_id, sort_order)
             VALUES (:c, :n, :t, :p, 0)'
        );
        $stmt->execute([
            'c' => $category,
            'n' => $name,
            't' => $this->nameTa($request),
            'p' => $parentId ? (int) $parentId : null,
        ]);
        return $this->findRow('property_types', (int) $db->lastInsertId());
    }

    public function updatePropertyType(Request $request): array
    {
        $id = (int) $request->param('id');
        if (!$this->propertyTypes->find($id)) {
            throw new ApiException('Property type not found', 404);
        }
        $name = $request->input('name');
        $set = [];
        $params = ['id' => $id];
        if ($name !== null && trim((string) $name) !== '') {
            $set[] = 'name = :n';
            $params['n'] = trim((string) $name);
        }
        if ($request->input('nameTa') !== null) {
            $set[] = 'name_ta = :t';
            $params['t'] = $this->nameTa($request);
        }
        if ($set) {
            Database::connection()
                ->prepare('UPDATE property_types SET ' . implode(', ', $set) . ' WHERE id = :id')
                ->execute($params);
        }
        return $this->findRow('property_types', $id);
    }

    /**
     * Hard delete — property_types has no deleted_at column. The FK on
     * parent_id is ON DELETE CASCADE, so removing a type also removes its
     * sub-categories.
     */
    public function deletePropertyType(Request $request): array
    {
        $id = (int) $request->param('id');
        $stmt = Database::connection()->prepare('DELETE FROM property_types WHERE id = :id');
        $stmt->execute(['id' => $id]);
        if ($stmt->rowCount() === 0) {
            throw new ApiException('Property type not found', 404);
        }
        return ['deleted' => true];
    }

    // ---- Generic lookups (area_units, price_units, property_facing, project_types) --

    public function createLookup(Request $request): array
    {
        $table = (string) $request->param('table');
        $columns = self::LOOKUP_TABLES[$table] ?? null;
        if (!$columns) {
            throw new ApiException('Invalid lookup table', 422);
        }
        $name = trim((string) $request->input('name'));
        if ($name === '') {
            throw new ApiException('name is required', 422);
        }
        $data = ['name' => $name, 'name_ta' => $this->nameTa($request)];
        $cols = ['name', 'name_ta'];
        $placeholders = [':name', ':name_ta'];
        if (in_array('code', $columns, true)) {
            $code = trim((string) $request->input('code')) ?: $this->slugify($name, '_');
            $data['code'] = $code;
            $cols[] = 'code';
            $placeholders[] = ':code';
        }
        $db = Database::connection();
        $stmt = $db->prepare(
            "INSERT INTO {$table} (" . implode(', ', $cols) . ') VALUES (' . implode(', ', $placeholders) . ')'
        );
        $stmt->execute($data);
        return $this->findRow($table, (int) $db->lastInsertId());
    }

    public function deleteLookup(Request $request): array
    {
        $table = (string) $request->param('table');
        if (!isset(self::LOOKUP_TABLES[$table])) {
            throw new ApiException('Invalid lookup table', 422);
        }
        $id = (int) $request->param('id');
        $stmt = Database::connection()->prepare("DELETE FROM {$table} WHERE id = :id");
        $stmt->execute(['id' => $id]);
        if ($stmt->rowCount() === 0) {
            throw new ApiException('Not found', 404);
        }
        return ['deleted' => true];
    }

    /** Rename / translate any row in the generic lookup tables. */
    public function updateLookup(Request $request): array
    {
        $table = (string) $request->param('table');
        if (!isset(self::LOOKUP_TABLES[$table])) {
            throw new ApiException('Invalid lookup table', 422);
        }
        $id = (int) $request->param('id');
        $name = $request->input('name');
        $set = [];
        $params = ['id' => $id];
        if ($name !== null && trim((string) $name) !== '') {
            $set[] = 'name = :name';
            $params['name'] = trim((string) $name);
        }
        if ($request->input('nameTa') !== null) {
            $set[] = 'name_ta = :name_ta';
            $params['name_ta'] = $this->nameTa($request);
        }
        if ($set) {
            Database::connection()
                ->prepare("UPDATE {$table} SET " . implode(', ', $set) . ' WHERE id = :id')
                ->execute($params);
        }
        return $this->findRow($table, $id);
    }

    public function updatePriceUnit(Request $request): array
    {
        $id = (int) $request->param('id');
        $name = $request->input('name');
        $code = $request->input('code');
        $set = [];
        $params = ['id' => $id];
        if ($name !== null && trim((string) $name) !== '') {
            $set[] = 'name = :name';
            $params['name'] = trim((string) $name);
        }
        if ($code !== null && trim((string) $code) !== '') {
            $set[] = 'code = :code';
            $params['code'] = trim((string) $code);
        }
        if ($set) {
            $db = Database::connection();
            $stmt = $db->prepare('UPDATE price_units SET ' . implode(', ', $set) . ' WHERE id = :id');
            $stmt->execute($params);
            if ($stmt->rowCount() === 0 && !$this->findRow('price_units', $id)) {
                throw new ApiException('Price unit not found', 404);
            }
        }
        return $this->findRow('price_units', $id);
    }

    // ---- Categories (product / service / project) ----------------------

    public function createCategory(Request $request): array
    {
        $type = (string) $request->param('type');
        $table = self::CATEGORY_TABLES[$type] ?? null;
        if (!$table) {
            throw new ApiException('Invalid category type', 422);
        }
        $name = trim((string) $request->input('name'));
        if ($name === '') {
            throw new ApiException('name is required', 422);
        }
        $parentId = $request->input('parentId');
        $slug = $this->slugify($name);
        $db = Database::connection();
        $stmt = $db->prepare(
            "INSERT INTO {$table} (parent_id, name, name_ta, slug, sort_order) VALUES (:p, :n, :t, :s, 0)"
        );
        $stmt->execute([
            'p' => $parentId ? (int) $parentId : null,
            'n' => $name,
            't' => $this->nameTa($request),
            's' => $slug,
        ]);
        return $this->findRow($table, (int) $db->lastInsertId());
    }

    public function updateCategory(Request $request): array
    {
        $type = (string) $request->param('type');
        $table = self::CATEGORY_TABLES[$type] ?? null;
        if (!$table) {
            throw new ApiException('Invalid category type', 422);
        }
        $id = (int) $request->param('id');
        $repoClass = self::CATEGORY_REPOS[$type];
        if (!(new $repoClass())->find($id)) {
            throw new ApiException('Category not found', 404);
        }
        $name = $request->input('name');
        $set = [];
        $params = ['id' => $id];
        if ($name !== null && trim((string) $name) !== '') {
            $name = trim((string) $name);
            $set[] = 'name = :n';
            $set[] = 'slug = :s';
            $params['n'] = $name;
            $params['s'] = $this->slugify($name);
        }
        if ($request->input('nameTa') !== null) {
            $set[] = 'name_ta = :t';
            $params['t'] = $this->nameTa($request);
        }
        if ($set) {
            Database::connection()
                ->prepare("UPDATE {$table} SET " . implode(', ', $set) . ' WHERE id = :id')
                ->execute($params);
        }
        return $this->findRow($table, $id);
    }

    public function deleteCategory(Request $request): array
    {
        $type = (string) $request->param('type');
        $table = self::CATEGORY_TABLES[$type] ?? null;
        if (!$table) {
            throw new ApiException('Invalid category type', 422);
        }
        $id = (int) $request->param('id');
        $stmt = Database::connection()->prepare("UPDATE {$table} SET deleted_at = NOW() WHERE id = :id AND deleted_at IS NULL");
        $stmt->execute(['id' => $id]);
        if ($stmt->rowCount() === 0) {
            throw new ApiException('Category not found', 404);
        }
        return ['deleted' => true];
    }

    // ---- Helpers ---------------------------------------------------------

    private function findRow(string $table, int $id): array
    {
        $stmt = Database::connection()->prepare("SELECT * FROM {$table} WHERE id = :id");
        $stmt->execute(['id' => $id]);
        $row = $stmt->fetch();
        if (!$row) {
            throw new ApiException('Not found', 404);
        }
        return $row;
    }

    /**
     * Optional Tamil name from the request. Returns null when absent or blank
     * so the column stays NULL rather than storing an empty string.
     */
    private function nameTa(Request $request): ?string
    {
        $v = $request->input('nameTa');
        if ($v === null) {
            return null;
        }
        return trim((string) $v) ?: null;
    }

    private function slugify(string $s, string $sep = '-'): string
    {
        $s = strtolower(trim($s));
        $s = preg_replace('/[^a-z0-9]+/', $sep, $s);
        return trim($s, $sep);
    }
}
