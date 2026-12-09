<?php

namespace App\Core;

/**
 * Where uploaded files are stored and the public URL they are served from.
 *
 *   UPLOAD_DIR  folder on disk; a relative path is taken from the server
 *               folder (the one holding app/ and public/).
 *               Default: public/uploads (inside the API's public folder).
 *   UPLOAD_URL  public URL of that folder. Default: APP_URL/uploads.
 *
 * Live keeps uploads at the site root (public_html/uploads), outside the
 * deployed server code:
 *   UPLOAD_DIR=../uploads
 *   UPLOAD_URL=https://redhouse.co.in/uploads
 */
final class Uploads
{
    /** Absolute folder for $folder (e.g. "properties", "agents/kyc"); not created here. */
    public static function dir(string $folder): string
    {
        $root = trim((string) Env::get('UPLOAD_DIR', ''));
        if ($root === '') {
            $root = 'public/uploads';
        }
        // Absolute: /home/... or C:\... / C:/...
        if (!preg_match('#^(/|[A-Za-z]:[\\\\/])#', $root)) {
            $root = dirname(__DIR__, 2) . '/' . $root;
        }
        return rtrim($root, '/\\') . '/' . trim($folder, '/');
    }

    /** Public URL of an uploaded file. */
    public static function url(string $folder, string $filename): string
    {
        $base = rtrim(trim((string) Env::get('UPLOAD_URL', '')), '/');
        if ($base === '') {
            $base = rtrim((string) Env::get('APP_URL', ''), '/') . '/uploads';
        }
        return $base . '/' . trim($folder, '/') . '/' . $filename;
    }
}
