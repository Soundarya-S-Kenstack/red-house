<?php

namespace App\Services;

use App\Core\Database;
use App\Core\Env;
use App\Core\Logger;
use PDO;

/**
 * Bulky Watzup WhatsApp gateway client (https://bulky.watzup.in).
 *
 * POSTs multipart/form-data to /api/send/whatsapp with:
 *   secret, account, recipient, type=text, message, priority
 * or, for photos, type=media with media_url + media_type=image (message is
 * then the caption).
 *
 * Credentials come from the `whatsapp_api_config` table (managed in the admin
 * panel) and fall back to WHATSAPP_* env vars, mirroring how Ping4SmsClient
 * resolves its SMS gateway settings.
 */
class BulkyWatzupClient
{
    private const DEFAULT_URL = 'https://bulky.watzup.in/api/send/whatsapp';
    private const TIMEOUT = 20;

    private ?array $config = null;

    /** Resolve the active gateway config, or null when unconfigured. */
    public function config(): ?array
    {
        if ($this->config !== null) {
            return $this->config ?: null;
        }

        $row = null;
        try {
            $stmt = Database::connection()->query(
                'SELECT * FROM whatsapp_api_config WHERE is_active = 1 ORDER BY id DESC LIMIT 1'
            );
            $row = $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
        } catch (\Throwable $e) {
            Logger::error('WhatsApp config lookup failed: ' . $e->getMessage());
        }

        if (!$row) {
            $secret = (string) Env::get('WHATSAPP_API_SECRET', '');
            $account = (string) Env::get('WHATSAPP_ACCOUNT_ID', '');
            if ($secret === '' || $account === '') {
                $this->config = [];
                return null;
            }
            $row = [
                'base_url' => (string) Env::get('WHATSAPP_BASE_URL', self::DEFAULT_URL),
                'api_secret' => $secret,
                'account_id' => $account,
                'priority' => (int) Env::get('WHATSAPP_PRIORITY', '2'),
            ];
        }

        $this->config = $row;
        return $row;
    }

    public function isConfigured(): bool
    {
        return $this->config() !== null;
    }

    /**
     * Normalise an Indian mobile to the E.164 form the gateway expects.
     * Returns null when the number cannot be a valid 10-digit mobile.
     */
    public function normalisePhone(string $phone): ?string
    {
        $digits = preg_replace('/\D+/', '', $phone) ?? '';
        // Locally-formatted numbers carry a trunk '0' (e.g. 09677295222).
        if (strlen($digits) === 11 && str_starts_with($digits, '0')) {
            $digits = substr($digits, 1);
        }
        if (strlen($digits) === 10) {
            $digits = '91' . $digits;
        }
        if (strlen($digits) === 12 && str_starts_with($digits, '91')) {
            return '+' . $digits;
        }
        return null;
    }

    /**
     * Send a plain-text WhatsApp message. Never throws: notification failures
     * must not break the listing-creation request that triggered them.
     *
     * @return array{sent:bool, reason?:string, httpCode?:int, response?:string}
     */
    public function sendText(string $phone, string $message, array $meta = []): array
    {
        return $this->send($phone, $message, ['type' => 'text'], $meta);
    }

    /**
     * Send an image by URL with `$caption` as its caption. The gateway fetches
     * the file itself, so `$imageUrl` must be publicly reachable — a localhost
     * upload URL is rejected by the gateway and reported as a failed send.
     *
     * @return array{sent:bool, reason?:string, httpCode?:int, response?:string}
     */
    public function sendImage(string $phone, string $caption, string $imageUrl, array $meta = []): array
    {
        return $this->send($phone, $caption, [
            'type' => 'media',
            'media_url' => $imageUrl,
            'media_type' => 'image',
        ], $meta);
    }

    /** @return array{sent:bool, reason?:string, httpCode?:int, response?:string} */
    private function send(string $phone, string $message, array $fields, array $meta): array
    {
        $cfg = $this->config();
        if (!$cfg) {
            return ['sent' => false, 'reason' => 'not_configured'];
        }

        $recipient = $this->normalisePhone($phone);
        if ($recipient === null) {
            return ['sent' => false, 'reason' => 'invalid_recipient'];
        }

        $payload = [
            'secret' => $cfg['api_secret'],
            'account' => $cfg['account_id'],
            'recipient' => $recipient,
            'message' => $message,
            'priority' => (int) ($cfg['priority'] ?? 2),
        ] + $fields;

        $url = $cfg['base_url'] ?: self::DEFAULT_URL;
        $ch = curl_init();
        curl_setopt($ch, CURLOPT_URL, $url);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $payload);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, self::TIMEOUT);
        $response = curl_exec($ch);
        $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlError = curl_error($ch);
        curl_close($ch);

        // A 200 only means the gateway accepted the HTTP request — it still
        // returns its own {"status": <code>, "message": "..."} body, and a
        // rejection (bad secret, disconnected device, no balance) comes back
        // as HTTP 200 with an error payload. Checking the transport status
        // alone previously logged every rejected send as "sent".
        $body = $response !== false ? json_decode((string) $response, true) : null;
        $gatewayStatus = is_array($body) ? ($body['status'] ?? null) : null;
        $ok = $httpCode === 200 && $response !== false && ($gatewayStatus === null || (int) $gatewayStatus === 200);

        if (!$ok) {
            Logger::error(sprintf(
                'WhatsApp send failed (HTTP %d, gateway status %s): %s',
                $httpCode,
                $gatewayStatus ?? 'n/a',
                $curlError !== '' ? $curlError : (string) $response
            ));
        }

        $logged = isset($fields['media_url']) ? "[image] {$fields['media_url']}
{$message}" : $message;
        $this->log($recipient, $logged, $ok, $httpCode, (string) $response, $meta);

        return $ok
            ? ['sent' => true, 'httpCode' => $httpCode, 'response' => (string) $response]
            : [
                'sent' => false,
                'reason' => $gatewayStatus !== null ? 'gateway_rejected' : 'http_error',
                'httpCode' => $httpCode,
                'response' => (string) $response,
            ];
    }

    /** Record the attempt; logging must never surface as a request failure. */
    private function log(string $recipient, string $message, bool $ok, int $httpCode, string $response, array $meta): void
    {
        try {
            $stmt = Database::connection()->prepare(
                'INSERT INTO whatsapp_messages
                    (recipient, message, purpose, listing_kind, listing_id, status, http_code, response)
                 VALUES (:r, :m, :p, :lk, :li, :s, :h, :resp)'
            );
            $stmt->execute([
                'r' => $recipient,
                'm' => $message,
                'p' => $meta['purpose'] ?? 'general',
                'lk' => $meta['listingKind'] ?? null,
                'li' => $meta['listingId'] ?? null,
                's' => $ok ? 'sent' : 'failed',
                'h' => $httpCode ?: null,
                'resp' => mb_substr($response, 0, 2000),
            ]);
        } catch (\Throwable $e) {
            Logger::error('WhatsApp log insert failed: ' . $e->getMessage());
        }
    }
}
