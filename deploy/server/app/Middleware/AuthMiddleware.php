<?php

namespace App\Middleware;

use App\Core\ApiException;
use App\Core\Request;
use App\Helpers\Jwt;

class AuthMiddleware
{
    /** Require a valid access token; throws 401 otherwise. */
    public static function required(): callable
    {
        return function (Request $request): void {
            $token = $request->bearerToken();
            if (!$token) {
                throw new ApiException('Authentication required', 401);
            }
            $payload = Jwt::decode($token);
            if (!$payload || ($payload['type'] ?? '') !== 'access') {
                throw new ApiException('Invalid or expired token', 401);
            }
            $request->userId = (int) $payload['sub'];
            $request->userRole = (string) ($payload['role'] ?? 'user');
        };
    }

    /** Attach user info if a valid token is present, but don't fail otherwise. */
    public static function optional(): callable
    {
        return function (Request $request): void {
            $token = $request->bearerToken();
            if (!$token) {
                return;
            }
            $payload = Jwt::decode($token);
            if ($payload && ($payload['type'] ?? '') === 'access') {
                $request->userId = (int) $payload['sub'];
                $request->userRole = (string) ($payload['role'] ?? 'user');
            }
        };
    }

    /** Require one of the given roles (call after required()). */
    public static function role(string ...$roles): callable
    {
        return function (Request $request) use ($roles): void {
            if (!in_array($request->userRole, $roles, true)) {
                throw new ApiException('Forbidden', 403);
            }
        };
    }
}
