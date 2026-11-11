<?php

namespace App\Middleware;

use App\Core\ApiException;
use App\Core\Env;
use App\Core\Request;

/**
 * Simple filesystem-backed rate limiter (no Redis dependency required).
 * Buckets per IP + route path, sliding window via fixed buckets.
 */
class RateLimitMiddleware
{
    public function __invoke(Request $request): void
    {
        // The admin panel is authenticated and permission-gated, and its
        // dashboards fan out into many rapid calls; exempt it from throttling.
        if (str_starts_with($request->path, '/api/admin/')) {
            return;
        }

        $max = (int) Env::get('RATE_LIMIT_MAX', 120);
        $window = (int) Env::get('RATE_LIMIT_WINDOW', 60);

        $dir = dirname(__DIR__, 2) . '/storage/cache/ratelimit';
        if (!is_dir($dir)) {
            mkdir($dir, 0777, true);
        }

        $bucket = floor(time() / $window);
        $key = md5($request->ip() . '|' . $request->method . '|' . $request->path . '|' . $bucket);
        $file = $dir . '/' . $key . '.count';

        $count = 1;
        if (is_file($file)) {
            $count = (int) file_get_contents($file) + 1;
        }
        file_put_contents($file, (string) $count, LOCK_EX);

        if ($count > $max) {
            header('Retry-After: ' . $window);
            throw new ApiException('Too many requests. Please slow down.', 429);
        }
    }
}
