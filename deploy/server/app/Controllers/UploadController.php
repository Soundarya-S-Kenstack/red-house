<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Logger;
use App\Core\ObjectStorage;
use App\Core\Request;
use App\Core\Uploads;
use App\Helpers\Str;
use App\Services\ShortsService;

/**
 * Handles Property/Project image and video uploads. Files are validated
 * (mime + size) and stored under the uploads folder (App\Core\Uploads) so
 * Apache/Nginx can serve them directly as static files. No GD/Imagick
 * extension is available in this environment, so compression/thumbnailing
 * is a documented follow-up rather than implemented here — see README
 * "Known follow-ups" (the frontend does a browser-side canvas resize/
 * compress before upload to keep image payloads reasonable in the meantime).
 */
class UploadController
{
    private const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB
    private const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp'];

    private const MAX_VIDEO_BYTES = 20 * 1024 * 1024; // 20MB
    private const ALLOWED_VIDEO_MIME = ['video/mp4', 'video/webm', 'video/quicktime'];

    public function propertyImage(Request $request): array
    {
        return ['url' => $this->handle($request, 'properties', self::ALLOWED_IMAGE_MIME, self::MAX_IMAGE_BYTES, [
            'image/png' => 'png', 'image/webp' => 'webp',
        ], 'jpg')];
    }

    public function projectImage(Request $request): array
    {
        return ['url' => $this->handle($request, 'projects', self::ALLOWED_IMAGE_MIME, self::MAX_IMAGE_BYTES, [
            'image/png' => 'png', 'image/webp' => 'webp',
        ], 'jpg')];
    }

    public function productImage(Request $request): array
    {
        return ['url' => $this->handle($request, 'products', self::ALLOWED_IMAGE_MIME, self::MAX_IMAGE_BYTES, [
            'image/png' => 'png', 'image/webp' => 'webp',
        ], 'jpg')];
    }

    public function serviceImage(Request $request): array
    {
        return ['url' => $this->handle($request, 'services', self::ALLOWED_IMAGE_MIME, self::MAX_IMAGE_BYTES, [
            'image/png' => 'png', 'image/webp' => 'webp',
        ], 'jpg')];
    }

    public function propertyVideo(Request $request): array
    {
        return ['url' => $this->handle($request, 'properties/videos', self::ALLOWED_VIDEO_MIME, self::MAX_VIDEO_BYTES, [
            'video/webm' => 'webm', 'video/quicktime' => 'mov',
        ], 'mp4', 'video')];
    }

    public function heroImage(Request $request): array
    {
        return ['url' => $this->handle($request, 'hero', self::ALLOWED_IMAGE_MIME, self::MAX_IMAGE_BYTES, [
            'image/png' => 'png', 'image/webp' => 'webp',
        ], 'jpg')];
    }

    public function advertisementImage(Request $request): array
{
    return ['url' => $this->handle(
        $request,
        'advertisements',
        self::ALLOWED_IMAGE_MIME,
        self::MAX_IMAGE_BYTES,
        [
            'image/png' => 'png',
            'image/webp' => 'webp',
        ],
        'jpg'
    )];
}

    /**
     * Where the browser should send a short's file: a signed S3 form, or
     * `form: null` to use the two routes below when S3 isn't set up.
     */
    public function shortForm(Request $request): array
    {
        $prefix = $this->uploaderPrefix($request);
        $mime = (string) $request->input('mime');
        $ext = ShortsService::FILE_TYPES[$mime] ?? throw new ApiException('Unsupported file type', 422);
        if (!ObjectStorage::enabled()) {
            return ['form' => null];
        }
        $key = ObjectStorage::INCOMING . $prefix . date('Ymd') . '-' . Str::randomToken(8) . '.' . $ext;
        return ['form' => ObjectStorage::uploadForm($key, $mime, ShortsService::maxBytes($mime)), 'key' => $key];
    }

    /** Shorts are compressed to MP4 in the browser first (client lib/compressVideo.js). */
    public function shortVideo(Request $request): array
    {
        return ['url' => $this->handle($request, 'shorts', ['video/mp4'], self::MAX_VIDEO_BYTES, [], 'mp4', 'video', $this->uploaderPrefix($request))];
    }

    public function shortThumbnail(Request $request): array
    {
        return ['url' => $this->handle($request, 'shorts/covers', ['image/jpeg', 'image/webp'], self::MAX_IMAGE_BYTES, [
            'image/webp' => 'webp',
        ], 'jpg', 'image', $this->uploaderPrefix($request))];
    }

    /** Names the file after its uploader; ShortsService::uploadedFile() checks it. */
    private function uploaderPrefix(Request $request): string
    {
        if ($request->userRole !== 'super_admin') {
            (new ShortsService())->requireAgent((int) $request->userId);
        }
        return 'u' . (int) $request->userId . '-';
    }

    private function handle(Request $request, string $folder, array $allowedMime, int $maxBytes, array $extMap, string $defaultExt, string $field = 'image', string $prefix = ''): string
    {
        $files = $request->files();
        if (empty($files[$field]) || ($files[$field]['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            throw new ApiException('No file uploaded', 422);
        }

        $file = $files[$field];
        if ($file['size'] > $maxBytes) {
            throw new ApiException('File exceeds the ' . round($maxBytes / 1024 / 1024) . 'MB limit', 422);
        }

        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $mime = $finfo->file($file['tmp_name']);
        if (!in_array($mime, $allowedMime, true)) {
            // Posters saw "Unsupported file type: text/plain", which tells a
            // non-technical user nothing. Name the formats that ARE accepted;
            // keep the sniffed MIME in the log for debugging.
            Logger::error("Upload rejected: sniffed MIME $mime for folder $folder");
            $accepted = implode(', ', array_map(
                fn ($m) => strtoupper($m === 'video/quicktime' ? 'mov' : substr($m, strpos($m, '/') + 1)),
                $allowedMime
            ));
            throw new ApiException("This file isn't a supported $field. Please upload $accepted.", 422);
        }

        $ext = $extMap[$mime] ?? $defaultExt;

        $dir = Uploads::dir($folder);
        // A missing folder is created on first use (public/uploads/services was
        // never committed, so a fresh server had no such directory). When the
        // web server user can't create or write it, say so in the log instead
        // of failing with a bare 500 the poster can't act on.
        if (!is_dir($dir) && !@mkdir($dir, 0775, true) && !is_dir($dir)) {
            Logger::error("Upload folder could not be created: $dir");
            throw new ApiException('Photo upload is unavailable right now. Please try again later.', 500);
        }
        if (!is_writable($dir)) {
            Logger::error("Upload folder is not writable: $dir");
            throw new ApiException('Photo upload is unavailable right now. Please try again later.', 500);
        }

        $filename = $prefix . date('Ymd') . '-' . Str::randomToken(8) . '.' . $ext;
        $destination = "$dir/$filename";

        if (!move_uploaded_file($file['tmp_name'], $destination)) {
            Logger::error("move_uploaded_file failed for $destination");
            throw new ApiException('Failed to store uploaded file', 500);
        }

        return Uploads::url($folder, $filename);
    }
}
