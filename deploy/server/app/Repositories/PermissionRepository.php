<?php

namespace App\Repositories;

class PermissionRepository extends BaseRepository
{
    protected string $table = 'permissions';

    /** @var array<int, string[]> per-request cache of role_id -> permission slugs */
    private static array $roleCache = [];

    /** All permission slugs granted to a role (cached for the request). */
    public function slugsForRole(int $roleId): array
    {
        if (isset(self::$roleCache[$roleId])) {
            return self::$roleCache[$roleId];
        }
        $stmt = $this->db()->prepare(
            'SELECT p.slug
             FROM role_permissions rp
             JOIN permissions p ON p.id = rp.permission_id
             WHERE rp.role_id = :role'
        );
        $stmt->execute(['role' => $roleId]);
        return self::$roleCache[$roleId] = array_column($stmt->fetchAll(), 'slug');
    }

    /** All permissions grouped for the admin UI. */
    public function grouped(): array
    {
        $rows = $this->db()->query(
            'SELECT id, slug, name, `group` FROM permissions ORDER BY `group`, name'
        )->fetchAll();
        $out = [];
        foreach ($rows as $r) {
            $out[$r['group'] ?? 'Other'][] = $r;
        }
        return $out;
    }

    /** Replace the permission set granted to a role (roles.manage). */
    public function syncRole(int $roleId, array $permissionIds): void
    {
        $db = $this->db();
        $db->beginTransaction();
        try {
            $db->prepare('DELETE FROM role_permissions WHERE role_id = :r')->execute(['r' => $roleId]);
            $ins = $db->prepare('INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (:r, :p)');
            foreach ($permissionIds as $pid) {
                $ins->execute(['r' => $roleId, 'p' => (int) $pid]);
            }
            $db->commit();
        } catch (\Throwable $e) {
            $db->rollBack();
            throw $e;
        }
        unset(self::$roleCache[$roleId]);
    }
}
