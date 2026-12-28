<?php

namespace App\Core;

/**
 * Amazon S3 storage for Shorts, served through a CDN (CloudFront).
 *
 * The browser uploads straight to INCOMING with a form signed here, so files
 * never pass through this server. ShortsService then checks the file and
 * copies it to its public folder. The CDN can't read INCOMING, and an upload
 * form can't write anywhere else, so a video can't be swapped after approval.
 *
 * Setup and the .env values: docs/shorts-storage.md. With no S3_BUCKET set,
 * shorts are kept in the local uploads folder instead.
 */
final class ObjectStorage
{
    public const INCOMING = 'incoming/';
    private const FORM_SECONDS = 3600;
    // Names are unique, so browsers keep files for a year. The CDN rechecks
    // daily, so a deleted short also disappears from there.
    private const CACHE = 'public, max-age=31536000, s-maxage=86400';

    public static function enabled(): bool
    {
        return self::env('S3_BUCKET') !== '';
    }

    /** Public CDN URL of a stored file. */
    public static function url(string $key): string
    {
        return self::env('CDN_URL') . '/' . $key;
    }

    /** A signed form that lets a browser upload one file to $key, of this type and size at most. */
    public static function uploadForm(string $key, string $mime, int $maxBytes): array
    {
        $now = time();
        $date = gmdate('Ymd\THis\Z', $now);
        $fields = [
            'key' => $key,
            'Content-Type' => $mime,
            'x-amz-algorithm' => 'AWS4-HMAC-SHA256',
            'x-amz-credential' => self::env('S3_KEY') . '/' . self::scope($date),
            'x-amz-date' => $date,
        ];
        $conditions = [['bucket' => self::env('S3_BUCKET')], ['content-length-range', 1, $maxBytes]];
        foreach ($fields as $name => $value) {
            $conditions[] = [$name => $value];
        }
        $policy = base64_encode(json_encode([
            'expiration' => gmdate('Y-m-d\TH:i:s\Z', $now + self::FORM_SECONDS),
            'conditions' => $conditions,
        ], JSON_UNESCAPED_SLASHES));

        [$base, $path] = self::endpoint();
        return [
            'url' => $base . $path . '/',
            'fields' => $fields + ['policy' => $policy, 'x-amz-signature' => self::sign($date, $policy)],
        ];
    }

    /** Size, real type and version of a file, or null when it isn't there. */
    public static function inspect(string $key): ?array
    {
        $r = self::request('GET', $key, ['range' => 'bytes=0-4095']);
        // Without permission to list the bucket, S3 answers 403 for a missing file.
        if (in_array($r['status'], [403, 404, 416], true)) {
            Logger::error("S3 file not readable ({$r['status']}): $key");
            return null;
        }
        self::expect($r, [200, 206], "read $key");
        $size = isset($r['headers']['content-range'])
            ? (int) substr(strrchr($r['headers']['content-range'], '/'), 1)
            : strlen($r['body']);
        return [
            'bytes' => $size,
            'mime' => (new \finfo(FILEINFO_MIME_TYPE))->buffer($r['body']),
            'etag' => $r['headers']['etag'] ?? '',
        ];
    }

    /** Copies a checked file; fails if it changed since inspect() returned $etag. */
    public static function copy(string $from, string $to, string $mime, string $etag): void
    {
        $r = self::request('PUT', $to, [
            'cache-control' => self::CACHE,
            'content-type' => $mime,
            'x-amz-copy-source' => '/' . self::env('S3_BUCKET') . '/' . $from,
            'x-amz-copy-source-if-match' => $etag,
            'x-amz-metadata-directive' => 'REPLACE',
        ]);
        self::expect($r, [200], "copy $from");
        // S3 can report a failed copy inside a 200 answer.
        if (!str_contains($r['body'], '<CopyObjectResult')) {
            self::fail("copy $from: {$r['body']}");
        }
    }

    /** Deletes a file. A failure is only logged: the caller has already finished. */
    public static function delete(string $key): void
    {
        try {
            self::expect(self::request('DELETE', $key), [200, 204, 404], "delete $key");
        } catch (ApiException) {
            // Logged by fail().
        }
    }

    // ---- Requests (AWS Signature Version 4) -----------------------------------

    private static function request(string $method, string $key, array $headers = []): array
    {
        [$base, $path] = self::endpoint();
        $uri = $path . '/' . implode('/', array_map('rawurlencode', explode('/', $key)));
        $date = gmdate('Ymd\THis\Z');
        $emptyHash = hash('sha256', '');
        $headers += [
            'host' => preg_replace('#^https?://#', '', $base),
            'x-amz-content-sha256' => $emptyHash,
            'x-amz-date' => $date,
        ];
        ksort($headers);
        $names = implode(';', array_keys($headers));
        $lines = '';
        foreach ($headers as $name => $value) {
            $lines .= "$name:" . trim($value) . "\n";
        }
        $canonical = "$method\n$uri\n\n$lines\n$names\n$emptyHash";
        $signature = self::sign($date, "AWS4-HMAC-SHA256\n$date\n" . self::scope($date) . "\n" . hash('sha256', $canonical));
        $headers['authorization'] = 'AWS4-HMAC-SHA256 Credential=' . self::env('S3_KEY') . '/' . self::scope($date)
            . ", SignedHeaders=$names, Signature=$signature";

        $received = [];
        $ch = curl_init($base . $uri);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_HTTPHEADER => array_map(fn ($n, $v) => "$n: $v", array_keys($headers), $headers),
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_HEADERFUNCTION => function ($ch, string $line) use (&$received): int {
                if (str_contains($line, ':')) {
                    [$name, $value] = explode(':', $line, 2);
                    $received[strtolower(trim($name))] = trim($value);
                }
                return strlen($line);
            },
        ] + ($method === 'PUT' ? [CURLOPT_POSTFIELDS => ''] : []));
        $body = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $error = curl_error($ch);
        curl_close($ch);
        if ($body === false) {
            self::fail("$method $key: $error");
        }
        return ['status' => $status, 'headers' => $received, 'body' => $body];
    }

    private static function expect(array $response, array $statuses, string $what): void
    {
        if (!in_array($response['status'], $statuses, true)) {
            self::fail("$what: {$response['status']} {$response['body']}");
        }
    }

    private static function fail(string $detail): never
    {
        Logger::error('S3 failed to ' . mb_substr($detail, 0, 1000));
        throw new ApiException('Video storage is unavailable right now. Please try again.', 503);
    }

    private static function scope(string $date): string
    {
        return substr($date, 0, 8) . '/' . self::env('S3_REGION') . '/s3/aws4_request';
    }

    private static function sign(string $date, string $text): string
    {
        $key = 'AWS4' . self::env('S3_SECRET');
        foreach (explode('/', self::scope($date)) as $part) {
            $key = hash_hmac('sha256', $part, $key, true);
        }
        return hash_hmac('sha256', $text, $key);
    }

    /** [origin, path prefix]. S3_ENDPOINT is for tests with a local stand-in. */
    private static function endpoint(): array
    {
        $custom = self::env('S3_ENDPOINT', false);
        return $custom !== ''
            ? [$custom, '/' . self::env('S3_BUCKET')]
            : ['https://' . self::env('S3_BUCKET') . '.s3.' . self::env('S3_REGION') . '.amazonaws.com', ''];
    }

    private static function env(string $name, bool $required = true): string
    {
        $value = rtrim(trim((string) Env::get($name, '')), '/');
        if ($value === '' && $required && $name !== 'S3_BUCKET') {
            self::fail("start: $name is not set in .env");
        }
        return $value;
    }
}
