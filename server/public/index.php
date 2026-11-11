<?php

declare(strict_types=1);

require dirname(__DIR__) . '/bootstrap.php';

use App\Core\ApiException;
use App\Core\Logger;
use App\Core\Request;
use App\Core\Response;
use App\Core\Router;
use App\Middleware\CorsMiddleware;
use App\Middleware\RateLimitMiddleware;

$router = new Router();
$router->middleware(new CorsMiddleware());
$router->middleware(new RateLimitMiddleware());

require dirname(__DIR__) . '/routes/api.php';

$request = new Request();
$start = microtime(true);

// Public master lists change only through the admin panel, so browsers may
// reuse them for a few minutes instead of re-requesting on every reload.
if ($request->method === 'GET'
    && preg_match('#^/api/(master/|hero-images$)#', $request->path)) {
    Response::cacheFor(300);
}

try {
    $router->dispatch($request);
} catch (ApiException $e) {
    Response::error($e->getMessage(), $e->statusCode(), $e->errors() ?: null);
} catch (\Throwable $e) {
    Logger::error($e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    $debug = filter_var(\App\Core\Env::get('APP_DEBUG', 'false'), FILTER_VALIDATE_BOOLEAN);
    Response::error(
        $debug ? $e->getMessage() : 'Internal server error',
        500,
        $debug ? ['trace' => explode("\n", $e->getTraceAsString())] : null
    );
} finally {
    $durationMs = (int) ((microtime(true) - $start) * 1000);
    Logger::api(sprintf('%s %s -> %dms', $request->method, $request->path, $durationMs));
}
