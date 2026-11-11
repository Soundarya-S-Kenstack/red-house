<?php

namespace App\Middleware;

use App\Core\Env;
use App\Core\Request;

class CorsMiddleware
{
    public function __invoke(Request $request): void
    {
        $allowed = array_map('trim', explode(',', (string) Env::get('CORS_ALLOWED_ORIGINS', '')));
        $origin = $_SERVER['HTTP_ORIGIN'] ?? '';

        if ($origin !== '' && (in_array($origin, $allowed, true) || $this->isLocalDevOrigin($origin))) {
            header("Access-Control-Allow-Origin: $origin");
            header('Access-Control-Allow-Credentials: true');
            header('Vary: Origin');
        }

        header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
        header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
        header('Access-Control-Max-Age: 86400');

        if ($request->method === 'OPTIONS') {
            http_response_code(204);
            exit;
        }
    }

    /**
     * Outside production, also accept loopback and private-LAN origins on any
     * port. `vite --host` prints a Network URL (e.g. http://192.168.1.14:5173)
     * and browsers may resolve localhost to http://[::1]:5173 — neither was in
     * the fixed allowlist, so every API call was CORS-blocked and pages loaded
     * with no data at all.
     */
    private function isLocalDevOrigin(string $origin): bool
    {
        if (Env::get('APP_ENV', 'production') === 'production') {
            return false;
        }
        $host = trim((string) parse_url($origin, PHP_URL_HOST), '[]');
        if ($host === 'localhost' || $host === '::1') {
            return true;
        }
        return filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) !== false
            && (str_starts_with($host, '127.')
                || filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE) === false);
    }
}
