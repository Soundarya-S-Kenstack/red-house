<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Database;
use App\Core\Request;
use App\Repositories\ProductRepository;
use App\Repositories\ProjectRepository;
use App\Repositories\PropertyRepository;
use App\Repositories\ServiceRepository;
use App\Repositories\UserRepository;
use App\Services\BulkyWatzupClient;
use App\Services\ProductService;
use App\Services\ProjectService;
use App\Services\PropertyService;
use App\Services\ServiceListingService;
use App\Services\WhatsAppService;

/**
 * "Share on WhatsApp" from a computer.
 *
 * WhatsApp Desktop keeps the photos but drops the text when photos are shared
 * from the browser, so the listing is instead sent through the WhatsApp API
 * to the signed-in user's OWN number: the photos with the full details as the
 * caption. They forward it from that chat to clients, and forwarding keeps
 * each photo and its caption together.
 *
 *  POST /api/share/whatsapp/me  {kind, slug}  — signed-in users only
 *
 * The recipient is always the account's own verified phone, never a number
 * from the request, so this can't be used to message anyone else.
 */
class ShareController
{
    /** Shares per user per hour. */
    private const HOURLY_LIMIT = 30;
    /** Seconds before the same listing is sent to the same user again (double clicks). */
    private const RESEND_SECONDS = 60;
    private const PURPOSE = 'listing_share_self';

    public function whatsappMe(Request $request): array
    {
        $kind = (string) $request->input('kind', 'property');
        $slug = trim((string) $request->input('slug', ''));
        if ($slug === '') {
            throw new ApiException('Listing is required', 422);
        }

        $user = (new UserRepository())->find((int) $request->userId);
        $digits = substr(preg_replace('/\D+/', '', (string) ($user['phone'] ?? '')) ?? '', -10);
        if (!preg_match('/^[6-9]\d{9}$/', $digits)) {
            throw new ApiException('Add a valid mobile number to your account to share on WhatsApp', 422);
        }

        $listing = $this->findListing($kind, $slug);
        if (!$listing) {
            throw new ApiException('Listing not found', 404);
        }
        if (!(new BulkyWatzupClient())->isConfigured()) {
            throw new ApiException('WhatsApp sending is not available right now', 503);
        }

        $this->throttle((int) $request->userId, $digits, $kind, (int) $listing['id']);

        $result = (new WhatsAppService())->sendListingPost($digits, $listing, [
            'purpose' => self::PURPOSE,
            'listingKind' => $kind,
            'listingId' => $listing['id'],
        ]);
        if (!$result['sent']) {
            throw new ApiException("Couldn't send on WhatsApp. Please try again in a few minutes.", 502);
        }

        return [
            'sent' => true,
            'photos' => $result['photos'] ?? 0,
            // Masked, for the "Sent to your WhatsApp" message.
            'phone' => '+91 ' . substr($digits, 0, 2) . 'xxxxxx' . substr($digits, -2),
        ];
    }

    private function findListing(string $kind, string $slug): ?array
    {
        [$repo, $service] = match ($kind) {
            'property' => [new PropertyRepository(), new PropertyService()],
            'project' => [new ProjectRepository(), new ProjectService()],
            'product' => [new ProductRepository(), new ProductService()],
            'service' => [new ServiceRepository(), new ServiceListingService()],
            default => throw new ApiException('Unknown listing type', 422),
        };
        // Same lookup as the public detail page, so anything a visitor can
        // open can be shared.
        $row = $repo->findBySlugWithRelations($slug);
        return $row ? $service->mapRow($row) : null;
    }

    private function throttle(int $userId, string $phone, string $kind, int $listingId): void
    {
        // Per-user hourly cap: a filesystem bucket, like RateLimitMiddleware.
        $dir = dirname(__DIR__, 2) . '/storage/cache/ratelimit';
        if (!is_dir($dir)) {
            @mkdir($dir, 0777, true);
        }
        $file = $dir . '/share-' . md5($userId . '|' . floor(time() / 3600)) . '.count';
        $count = is_file($file) ? (int) file_get_contents($file) : 0;
        if ($count >= self::HOURLY_LIMIT) {
            throw new ApiException('You have shared a lot in the last hour. Please try again later.', 429);
        }

        // A double click must not send the photos twice.
        try {
            $stmt = Database::connection()->prepare(
                'SELECT COUNT(*) FROM whatsapp_messages
                 WHERE purpose = :p AND recipient = :r AND listing_kind = :k AND listing_id = :id
                   AND status = "sent" AND created_at > (NOW() - INTERVAL ' . self::RESEND_SECONDS . ' SECOND)'
            );
            $stmt->execute(['p' => self::PURPOSE, 'r' => '+91' . $phone, 'k' => $kind, 'id' => $listingId]);
            if ((int) $stmt->fetchColumn() > 0) {
                throw new ApiException('Already sent to your WhatsApp. Check your chat with Red House.', 429);
            }
        } catch (ApiException $e) {
            throw $e;
        } catch (\Throwable $e) {
            // The duplicate check is a courtesy; never block a share on it.
        }

        file_put_contents($file, (string) ($count + 1), LOCK_EX);
    }
}
