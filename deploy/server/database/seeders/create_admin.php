<?php

/**
 * Creates or resets the Super Admin login credentials.
 *
 *   php database/seeders/create_admin.php [email] [password]
 *
 * With no arguments it targets the default super admin
 * (admin@cholanproperties.in) and generates a strong random password,
 * printing it once. Pass an email and/or password to override.
 *
 * Idempotent: if the account exists its password (and role) are reset;
 * otherwise a new active super_admin account is created. The plaintext
 * password is printed to the console ONLY here — it is never stored.
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/bootstrap.php';

use App\Core\Database;
use App\Helpers\Str;

$pdo = Database::connection();

$email = $argv[1] ?? 'admin@cholanproperties.in';
// A readable-but-strong default: letters + digits + symbol, no ambiguous chars.
$password = $argv[2] ?? (Str::randomToken(9) . '@' . random_int(10, 99));

echo "== Cholan Properties — Super Admin credentials ==\n";

$hash = password_hash($password, PASSWORD_BCRYPT);

$existing = $pdo->prepare('SELECT id, name FROM users WHERE email = :email');
$existing->execute(['email' => $email]);
$row = $existing->fetch();

if ($row) {
    $upd = $pdo->prepare(
        'UPDATE users
            SET password_hash = :hash,
                role_id = 1,
                status = "active",
                email_verified_at = COALESCE(email_verified_at, NOW())
          WHERE id = :id'
    );
    $upd->execute(['hash' => $hash, 'id' => $row['id']]);
    echo "Reset password for existing super admin (#{$row['id']} {$row['name']}).\n";
    $adminId = (int) $row['id'];
} else {
    $ins = $pdo->prepare(
        'INSERT INTO users (uuid, role_id, name, email, phone, password_hash, status, email_verified_at)
         VALUES (:uuid, 1, :name, :email, NULL, :hash, "active", NOW())'
    );
    $ins->execute([
        'uuid'  => Str::uuid4(),
        'name'  => 'Cholan Super Admin',
        'email' => $email,
        'hash'  => $hash,
    ]);
    $adminId = (int) $pdo->lastInsertId();
    echo "Created new super admin (#{$adminId}).\n";
}

// Confirm the role has its permission grants (in case RBAC seeder ran before
// this account existed — grants are per-role, so nothing to do here beyond
// reporting how many permissions role 1 currently holds).
$grants = (int) $pdo->query('SELECT COUNT(*) FROM role_permissions WHERE role_id = 1')->fetchColumn();

echo "\n--------------------------------------------------\n";
echo "  Admin login\n";
echo "  Email    : {$email}\n";
echo "  Password : {$password}\n";
echo "  Role     : super_admin (role_id 1, {$grants} permissions)\n";
echo "--------------------------------------------------\n";
echo "Store this password securely — it is not shown again.\n";
