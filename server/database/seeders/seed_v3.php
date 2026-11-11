<?php

/**
 * Seeds the RBAC catalogue: the master list of permissions and which role
 * gets which. Run after schema_v3.sql (and after seed.php has created roles):
 *
 *   php database/seeders/seed_v3.php
 *
 * Idempotent: permissions upsert by slug, role_permissions use INSERT IGNORE.
 *
 * Permission model:
 *   - super_admin  -> every permission
 *   - agent        -> manage their own listings + leads
 *   - user         -> none of the admin-scoped permissions (route auth alone
 *                     already lets any logged-in user post/wishlist/etc.)
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/bootstrap.php';

use App\Core\Database;

$pdo = Database::connection();

echo "== Cholan Properties RBAC seeder (v3) ==\n";

// ---------------------------------------------------------------------
// Permission catalogue — grouped for the admin UI's grouping/rendering.
// ---------------------------------------------------------------------
$permissions = [
    // Listings moderation
    ['listings.view', 'View all listings', 'Listings'],
    ['listings.approve', 'Approve / reject listings', 'Listings'],
    ['listings.delete', 'Delete any listing', 'Listings'],
    ['listings.feature', 'Feature / unfeature listings', 'Listings'],
    // Users & agents
    ['users.view', 'View users', 'Users'],
    ['users.manage', 'Create / update / suspend users', 'Users'],
    ['agents.view', 'View agents', 'Agents'],
    ['agents.manage', 'Verify / suspend agents', 'Agents'],
    // Master data
    ['master.view', 'View master data', 'Master Data'],
    ['master.manage', 'Manage master data (locations, categories, amenities…)', 'Master Data'],
    // Roles & permissions
    ['roles.manage', 'Manage roles and permissions', 'Roles'],
    // Analytics / settings
    ['analytics.view', 'View analytics dashboard', 'Analytics'],
    ['settings.manage', 'Manage platform settings', 'Settings'],
    ['audit.view', 'View audit logs', 'Audit'],
    // Agent-scoped (own resources)
    ['own.listings.manage', 'Manage own listings', 'Agent'],
    ['own.leads.view', 'View own leads / enquiries', 'Agent'],
];

$upsert = $pdo->prepare(
    'INSERT INTO permissions (slug, name, `group`) VALUES (:slug, :name, :grp)
     ON DUPLICATE KEY UPDATE name = VALUES(name), `group` = VALUES(`group`)'
);
foreach ($permissions as [$slug, $name, $group]) {
    $upsert->execute(['slug' => $slug, 'name' => $name, 'grp' => $group]);
}
echo count($permissions) . " permissions upserted.\n";

$permIds = [];
foreach ($pdo->query('SELECT id, slug FROM permissions')->fetchAll() as $row) {
    $permIds[$row['slug']] = (int) $row['id'];
}

// ---------------------------------------------------------------------
// Role -> permission grants
// ---------------------------------------------------------------------
$grants = [
    1 => array_keys($permIds), // super_admin: everything
    2 => ['own.listings.manage', 'own.leads.view'], // agent
    3 => [], // user
];

$grant = $pdo->prepare('INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (:r, :p)');
$total = 0;
foreach ($grants as $roleId => $slugs) {
    foreach ($slugs as $slug) {
        if (isset($permIds[$slug])) {
            $grant->execute(['r' => $roleId, 'p' => $permIds[$slug]]);
            $total++;
        }
    }
}
echo "$total role-permission grants applied.\n";
echo "Done.\n";
