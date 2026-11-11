<?php

namespace App\Services;

use App\Core\ApiException;
use App\Core\Env;
use App\Core\Logger;
use App\Repositories\OtpCodeRepository;
use App\Repositories\SmsGatewayConfigRepository;

/**
 * Mobile OTP service backed by Ping4SMS.
 *
 * SOLID: this class orchestrates OTP lifecycle (generate, persist, throttle,
 * verify). The gateway call is delegated to Ping4SmsClient (DI-friendly via
 * constructor). Config is resolved from the DB (sms_gateway_config), falling
 * back to environment variables so local dev works without a seed row.
 */
class OtpService
{
    private OtpCodeRepository $otp;
    private SmsGatewayConfigRepository $gatewayRepo;
    private ?Ping4SmsClient $client;

    private const TTL_SECONDS       = 300;   // 5 minutes
    private const REQ_WINDOW_SEC    = 900;   // 15 minutes
    private const MAX_REQ_PER_WIN   = 3;
    private const MAX_ATTEMPTS      = 5;
    private const MSG_TEMPLATE      = 'Dear Customer,{OTP} is your verification code -PNGOTP';

    public function __construct(
        ?OtpCodeRepository $otp = null,
        ?SmsGatewayConfigRepository $gatewayRepo = null,
        ?Ping4SmsClient $client = null
    ) {
        $this->otp         = $otp ?? new OtpCodeRepository();
        $this->gatewayRepo = $gatewayRepo ?? new SmsGatewayConfigRepository();
        $this->client      = $client;
    }

    /**
     * Generate + persist + send a 6-digit OTP to a mobile number.
     *
     * @return array{sent:bool, expires_in:int, message_id:?string, debug_code:?string}
     */
    public function request(string $mobile, string $purpose = 'login', string $channel = 'sms'): array
    {
        $mobile = $this->normalizeMobile($mobile);

        if ($this->otp->countRecentByMobile($mobile, self::REQ_WINDOW_SEC) >= self::MAX_REQ_PER_WIN) {
            throw new ApiException('Too many OTP requests. Please try again after 15 minutes.', 429);
        }

        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $codeHash = password_hash($code, PASSWORD_BCRYPT);

        $otpId = $this->otp->insert([
            'identifier' => $mobile,
            'mobile'     => $mobile,
            'channel'    => $channel,
            'provider'   => 'ping4sms',
            'purpose'    => $purpose,
            'code_hash'  => $codeHash,
            'expires_at' => date('Y-m-d H:i:s', time() + self::TTL_SECONDS),
        ]);

        Logger::auth("OTP requested mobile=" . $this->maskMobile($mobile) . " purpose={$purpose} id={$otpId}");

        $message = str_replace('{OTP}', $code, self::MSG_TEMPLATE);
        $messageId = null;

        try {
            $client = $this->resolveClient();
            $result = $client->sendSms($mobile, $message);
            $messageId = $result['message_id'];
            $this->otp->setMessageId((int) $otpId, $messageId);
        } catch (ApiException $e) {
            $this->otp->setLastError((int) $otpId, $e->getMessage());
            Logger::error("OTP send failed mobile=" . $this->maskMobile($mobile) . " reason=" . $e->getMessage());
            throw $e;
        }

        return [
            'sent'       => true,
            'expires_in' => self::TTL_SECONDS,
            'message_id' => $messageId,
        ];
    }

    public function verify(string $mobile, string $code, string $purpose = 'login'): bool
    {
        $mobile = $this->normalizeMobile($mobile);

        $record = $this->otp->latestForMobile($mobile, $purpose)
            ?? $this->otp->latestFor($mobile, $purpose); // legacy rows written before v4

        if (!$record) {
            throw new ApiException('No pending OTP for this mobile number', 400);
        }
        if (!empty($record['consumed_at'])) {
            throw new ApiException('OTP already used. Please request a new one.', 400);
        }
        if (strtotime($record['expires_at']) < time()) {
            throw new ApiException('OTP has expired. Please request a new one.', 400);
        }
        if ((int) $record['attempts'] >= self::MAX_ATTEMPTS) {
            throw new ApiException('Too many incorrect attempts. Please request a new OTP.', 429);
        }
        if (!password_verify($code, $record['code_hash'])) {
            $this->otp->incrementAttempts((int) $record['id']);
            Logger::auth("OTP verify failed mobile=" . $this->maskMobile($mobile) . " id={$record['id']}");
            throw new ApiException('Incorrect OTP', 401);
        }

        $this->otp->markConsumed((int) $record['id']);
        Logger::auth("OTP verified mobile=" . $this->maskMobile($mobile) . " id={$record['id']}");
        return true;
    }

    private function resolveClient(): Ping4SmsClient
    {
        if ($this->client !== null) {
            return $this->client;
        }
        $config = $this->loadGatewayConfig();
        $this->client = new Ping4SmsClient($config);
        return $this->client;
    }

    /**
     * DB row wins; .env fills gaps so dev can bootstrap without a seed row.
     */
    private function loadGatewayConfig(): array
    {
        $row = $this->gatewayRepo->activeFor('ping4sms') ?? [];
        return [
            'base_url'    => $row['base_url']    ?? (string) Env::get('PING4SMS_BASE_URL', 'https://site.ping4sms.com/api/smsapi'),
            'api_key'     => $row['api_key']     ?? (string) Env::get('PING4SMS_API_KEY', ''),
            'sender_id'   => $row['sender_id']   ?? (string) Env::get('PING4SMS_SENDER_ID', ''),
            'route'       => $row['route']       ?? (string) Env::get('PING4SMS_ROUTE', '4'),
            'template_id' => $row['template_id'] ?? (string) Env::get('PING4SMS_TEMPLATE_ID', ''),
        ];
    }

    private function normalizeMobile(string $mobile): string
    {
        $digits = preg_replace('/\D+/', '', $mobile) ?? '';
        // Strip India country code prefix if present.
        if (strlen($digits) === 12 && str_starts_with($digits, '91')) {
            $digits = substr($digits, 2);
        }
        if (!preg_match('/^[6-9]\d{9}$/', $digits)) {
            throw new ApiException('Invalid mobile number. Provide a 10-digit Indian mobile.', 422);
        }
        return $digits;
    }

    private function maskMobile(string $mobile): string
    {
        $len = strlen($mobile);
        if ($len <= 4) {
            return str_repeat('*', $len);
        }
        return str_repeat('*', $len - 4) . substr($mobile, -4);
    }
}
