<?php

namespace App\Core;

class Response
{
    private static int $cacheSeconds = 0;

    /**
     * Let browsers reuse this request's successful response for $seconds.
     * Errors are always sent no-store, so a transient 500 is never cached.
     */
    public static function cacheFor(int $seconds): void
    {
        self::$cacheSeconds = $seconds;
    }

    public static function json(mixed $data, int $status = 200, array $headers = []): void
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header(self::$cacheSeconds > 0 && $status < 400
            ? 'Cache-Control: public, max-age=' . self::$cacheSeconds
            : 'Cache-Control: no-store');
        foreach ($headers as $name => $value) {
            header("$name: $value");
        }
        echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        exit;
    }

    public static function success(mixed $data = null, string $message = 'OK', int $status = 200, array $meta = []): void
    {
        $payload = ['success' => true, 'message' => $message, 'data' => $data];
        if (!empty($meta)) {
            $payload['meta'] = $meta;
        }
        self::json($payload, $status);
    }

    public static function error(string $message, int $status = 400, mixed $errors = null): void
    {
        $payload = ['success' => false, 'message' => $message];
        if ($errors !== null) {
            $payload['errors'] = $errors;
        }
        self::json($payload, $status);
    }
}
