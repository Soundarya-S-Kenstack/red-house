<?php

namespace App\Middleware;

use App\Core\ApiException;
use App\Core\Request;
use App\Repositories\PermissionRepository;

/**
 * Permission-based access control. Runs AFTER AuthMiddleware::required() (which
 * populates $request->userRole from the JWT). Resolves the role's granted
 * permissions and 403s if the required capability is missing.
 *
 * The JWT stores the role slug; roles are seeded with fixed ids
 * (1 super_admin, 2 agent, 3 user) matching AuthService::roleSlug().
 */
class PermissionMiddleware
{
    private const ROLE_IDS = [
        'super_admin' => 1,
        'agent' => 2,
        'user' => 3,
    ];

    /** Require ALL of the given permission slugs. */
    public static function can(string ...$permissions): callable
    {
        return function (Request $request) use ($permissions): void {
            $granted = self::grantedFor($request->userRole);
            foreach ($permissions as $needed) {
                if (!in_array($needed, $granted, true)) {
                    throw new ApiException('Forbidden: missing permission "' . $needed . '"', 403);
                }
            }
        };
    }

    /** Require ANY ONE of the given permission slugs. */
    public static function canAny(string ...$permissions): callable
    {
        return function (Request $request) use ($permissions): void {
            $granted = self::grantedFor($request->userRole);
            foreach ($permissions as $needed) {
                if (in_array($needed, $granted, true)) {
                    return;
                }
            }
            throw new ApiException('Forbidden', 403);
        };
    }

    /** Programmatic check usable inside a service/controller. */
    public static function check(?string $role, string $permission): bool
    {
        return in_array($permission, self::grantedFor($role), true);
    }

    private static function grantedFor(?string $role): array
    {
        $roleId = self::ROLE_IDS[$role ?? ''] ?? null;
        if ($roleId === null) {
            return [];
        }
        return (new PermissionRepository())->slugsForRole($roleId);
    }
}
