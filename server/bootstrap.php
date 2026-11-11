<?php

declare(strict_types=1);

use App\Core\Env;

spl_autoload_register(function (string $class): void {
    $prefix = 'App\\';
    if (!str_starts_with($class, $prefix)) {
        return;
    }
    $relative = substr($class, strlen($prefix));
    $path = __DIR__ . '/app/' . str_replace('\\', '/', $relative) . '.php';
    if (is_file($path)) {
        require $path;
    }
});

Env::load(__DIR__ . '/.env');

date_default_timezone_set((string) Env::get('APP_TIMEZONE', 'UTC'));

error_reporting(E_ALL);
ini_set('display_errors', filter_var(Env::get('APP_DEBUG', 'false'), FILTER_VALIDATE_BOOLEAN) ? '1' : '0');
