<?php

namespace App\Helpers;

use App\Core\Env;

/**
 * Minimal hand-rolled HS256 JWT encoder/decoder (no external dependency,
 * per the "Core PHP" constraint). Access tokens are short-lived and passed
 * as a Bearer token; refresh tokens are opaque random strings stored
 * (hashed) in the refresh_tokens table and set as an HttpOnly cookie.
 */
class Jwt
{
    public static function encode(array $payload): string
    {
        $header = self::base64UrlEncode(json_encode(['typ' => 'JWT', 'alg' => 'HS256']));
        $body = self::base64UrlEncode(json_encode($payload));
        $signature = self::sign("$header.$body");
        return "$header.$body.$signature";
    }

    /**
     * Returns the payload array or null if invalid/expired.
     */
    public static function decode(string $token): ?array
    {
        $parts = explode('.', $token);
        if (count($parts) !== 3) {
            return null;
        }
        [$header, $body, $signature] = $parts;

        $expected = self::sign("$header.$body");
        if (!hash_equals($expected, $signature)) {
            return null;
        }

        $payload = json_decode(self::base64UrlDecode($body), true);
        if (!is_array($payload)) {
            return null;
        }

        if (isset($payload['exp']) && time() >= (int) $payload['exp']) {
            return null;
        }

        return $payload;
    }

    private static function sign(string $data): string
    {
        $secret = (string) Env::get('JWT_SECRET', 'insecure-default-secret-change-me');
        $hash = hash_hmac('sha256', $data, $secret, true);
        return self::base64UrlEncode($hash);
    }

    private static function base64UrlEncode(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }

    private static function base64UrlDecode(string $data): string
    {
        $padded = str_pad(strtr($data, '-_', '+/'), strlen($data) % 4 === 0 ? strlen($data) : strlen($data) + 4 - (strlen($data) % 4), '=');
        return base64_decode($padded) ?: '';
    }
}
