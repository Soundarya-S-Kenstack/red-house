<?php

namespace App\Core;

class Request
{
    public string $method;
    public string $path;
    private array $query;
    private array $body;
    private array $headers;
    private array $params = [];
    public ?int $userId = null;
    public ?string $userRole = null;

    public function __construct()
    {
        $this->method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
        $uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?? '/';
        $this->path = $this->normalizePath($uri);
        $this->query = $_GET ?? [];
        $this->headers = $this->collectHeaders();
        $this->body = $this->parseBody();
    }

    private function normalizePath(string $uri): string
    {
        // Strip the base path up to and including /public so routing works
        // whether the app sits at domain root or under /server/public.
        $uri = str_replace('\\', '/', $uri);
        $pos = strpos($uri, '/public/');
        if ($pos !== false) {
            $uri = substr($uri, $pos + strlen('/public'));
        } elseif (str_ends_with($uri, '/public')) {
            $uri = '/';
        }
        $uri = '/' . ltrim($uri, '/');
        $uri = rtrim($uri, '/');
        return $uri === '' ? '/' : $uri;
    }

    private function collectHeaders(): array
    {
        if (function_exists('getallheaders')) {
            $headers = getallheaders() ?: [];
        } else {
            $headers = [];
            foreach ($_SERVER as $key => $value) {
                if (str_starts_with($key, 'HTTP_')) {
                    $name = str_replace(' ', '-', ucwords(strtolower(str_replace('_', ' ', substr($key, 5)))));
                    $headers[$name] = $value;
                }
            }
        }
        $normalized = [];
        foreach ($headers as $k => $v) {
            $normalized[strtolower($k)] = $v;
        }

        // Under CGI/FastCGI (the XAMPP default) Apache drops the Authorization
        // header, so getallheaders() never reports it and every Bearer-token
        // request fails as "Authentication required". The .htaccess re-exposes
        // it via HTTP_AUTHORIZATION / REDIRECT_HTTP_AUTHORIZATION; fall back to
        // those here so auth also survives setups without mod_rewrite.
        if (empty($normalized['authorization'])) {
            $fallback = $_SERVER['HTTP_AUTHORIZATION']
                ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
                ?? null;
            if ($fallback) {
                $normalized['authorization'] = $fallback;
            }
        }

        return $normalized;
    }

    private function parseBody(): array
    {
        $contentType = $this->headers['content-type'] ?? '';
        if (str_contains($contentType, 'application/json')) {
            $raw = file_get_contents('php://input');
            $decoded = json_decode($raw ?: '[]', true);
            return is_array($decoded) ? $decoded : [];
        }
        if (in_array($this->method, ['POST'], true)) {
            return $_POST ?? [];
        }
        if (in_array($this->method, ['PUT', 'PATCH', 'DELETE'], true)) {
            $raw = file_get_contents('php://input');
            parse_str($raw ?: '', $parsed);
            return is_array($parsed) ? $parsed : [];
        }
        return [];
    }

    public function query(string $key, mixed $default = null): mixed
    {
        return $this->query[$key] ?? $default;
    }

    public function allQuery(): array
    {
        return $this->query;
    }

    public function input(string $key, mixed $default = null): mixed
    {
        return $this->body[$key] ?? $default;
    }

    public function all(): array
    {
        return $this->body;
    }

    public function header(string $key, mixed $default = null): mixed
    {
        return $this->headers[strtolower($key)] ?? $default;
    }

    public function bearerToken(): ?string
    {
        $auth = $this->header('authorization', '');
        if (preg_match('/Bearer\s+(\S+)/i', (string) $auth, $m)) {
            return $m[1];
        }
        return null;
    }

    public function cookie(string $key, mixed $default = null): mixed
    {
        return $_COOKIE[$key] ?? $default;
    }

    public function ip(): string
    {
        return $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
    }

    public function userAgent(): string
    {
        return substr($_SERVER['HTTP_USER_AGENT'] ?? '', 0, 255);
    }

    public function setParams(array $params): void
    {
        $this->params = $params;
    }

    public function param(string $key, mixed $default = null): mixed
    {
        return $this->params[$key] ?? $default;
    }

    public function files(): array
    {
        return $_FILES ?? [];
    }
}
