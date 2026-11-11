<?php

namespace App\Core;

class Router
{
    private array $routes = [];
    /** @var callable[] */
    private array $globalMiddleware = [];

    public function middleware(callable $middleware): void
    {
        $this->globalMiddleware[] = $middleware;
    }

    public function add(string $method, string $pattern, callable $handler, array $middleware = []): void
    {
        $this->routes[] = [
            'method' => strtoupper($method),
            'pattern' => $pattern,
            'handler' => $handler,
            'middleware' => $middleware,
            'regex' => $this->toRegex($pattern),
        ];
    }

    public function get(string $pattern, callable $handler, array $middleware = []): void
    {
        $this->add('GET', $pattern, $handler, $middleware);
    }

    public function post(string $pattern, callable $handler, array $middleware = []): void
    {
        $this->add('POST', $pattern, $handler, $middleware);
    }

    public function put(string $pattern, callable $handler, array $middleware = []): void
    {
        $this->add('PUT', $pattern, $handler, $middleware);
    }

    public function delete(string $pattern, callable $handler, array $middleware = []): void
    {
        $this->add('DELETE', $pattern, $handler, $middleware);
    }

    private function toRegex(string $pattern): string
    {
        $escaped = preg_replace('#\{([a-zA-Z_][a-zA-Z0-9_]*)\}#', '(?P<$1>[^/]+)', $pattern);
        return '#^' . $escaped . '$#';
    }

    public function dispatch(Request $request): void
    {
        foreach ($this->globalMiddleware as $mw) {
            $mw($request);
        }

        $method = $request->method === 'HEAD' ? 'GET' : $request->method;
        $path = $request->path;

        $matchedPattern = false;
        foreach ($this->routes as $route) {
            if (!preg_match($route['regex'], $path, $matches)) {
                continue;
            }
            $matchedPattern = true;
            if ($route['method'] !== $method) {
                continue;
            }

            $params = array_filter($matches, fn($k) => !is_int($k), ARRAY_FILTER_USE_KEY);
            $request->setParams($params);

            foreach ($route['middleware'] as $mw) {
                $mw($request);
            }

            $result = call_user_func($route['handler'], $request);
            if ($result !== null) {
                Response::success($result);
            }
            return;
        }

        if ($matchedPattern) {
            Response::error('Method not allowed', 405);
        }

        Response::error('Not found: ' . $path, 404);
    }
}
