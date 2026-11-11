<?php

namespace App\Services;

use App\Core\ApiException;
use App\Core\Logger;

/**
 * Ping4SMS HTTP API client.
 * GET https://site.ping4sms.com/api/smsapi
 *   key, route, sender, number, sms (url-encoded), templateid
 *
 * Success response body: numeric Message ID (or "1701|<id>" on some accounts).
 * Failure response body: numeric error code 101..110 or "error: <text>".
 */
class Ping4SmsClient
{
    private const MAX_RETRIES = 3;
    private const CONNECT_TIMEOUT = 5;
    private const RESPONSE_TIMEOUT = 15;

    private const ERROR_MAP = [
        '101' => 'Invalid user (check API key)',
        '102' => 'Invalid sender ID',
        '103' => 'Invalid contact(s)',
        '104' => 'Invalid route',
        '105' => 'Invalid message',
        '106' => 'Spam blocked',
        '107' => 'Promotional block',
        '108' => 'Low credits in the specified route. Recharge Ping4SMS account.',
        '109' => 'Promotional route works only 9am-8:45pm',
        '110' => 'Invalid DLT Template ID',
    ];

    private string $baseUrl;
    private string $apiKey;
    private string $senderId;
    private string $route;
    private string $templateId;

    public function __construct(array $config)
    {
        $this->baseUrl    = (string) ($config['base_url']    ?? 'https://site.ping4sms.com/api/smsapi');
        $this->apiKey     = (string) ($config['api_key']     ?? '');
        $this->senderId   = (string) ($config['sender_id']   ?? '');
        $this->route      = (string) ($config['route']       ?? '4');
        $this->templateId = (string) ($config['template_id'] ?? '');

        foreach (['api_key' => $this->apiKey, 'sender_id' => $this->senderId, 'template_id' => $this->templateId] as $k => $v) {
            if ($v === '') {
                throw new ApiException("SMS gateway misconfigured: missing {$k}", 500);
            }
        }
    }

    /**
     * @return array{message_id:string, raw:string}
     * @throws ApiException on hard failure (all retries exhausted or gateway error).
     */
    public function sendSms(string $mobile, string $message): array
    {
        $params = [
            'key'        => $this->apiKey,
            'route'      => $this->route,
            'sender'     => $this->senderId,
            'number'     => $mobile,
            'sms'        => $message,
            'templateid' => $this->templateId,
        ];
        $url = $this->baseUrl . '?' . http_build_query($params, '', '&', PHP_QUERY_RFC3986);

        $safeLog = [
            'url'    => $this->baseUrl,
            'number' => $this->maskMobile($mobile),
            'route'  => $this->route,
            'sender' => $this->senderId,
            'tid'    => $this->templateId,
        ];
        Logger::api('Ping4SMS request ' . json_encode($safeLog));

        $lastError = null;
        for ($attempt = 1; $attempt <= self::MAX_RETRIES; $attempt++) {
            [$body, $httpCode, $curlErr] = $this->httpGet($url);

            if ($curlErr !== null) {
                $lastError = "network: {$curlErr}";
                Logger::api("Ping4SMS attempt {$attempt} network error: {$curlErr}");
                $this->backoff($attempt);
                continue;
            }

            if ($httpCode >= 500) {
                $lastError = "gateway HTTP {$httpCode}";
                Logger::api("Ping4SMS attempt {$attempt} HTTP {$httpCode}");
                $this->backoff($attempt);
                continue;
            }

            $body = trim((string) $body);
            Logger::api("Ping4SMS response HTTP {$httpCode} body=" . substr($body, 0, 200));

            if ($httpCode !== 200) {
                throw new ApiException("SMS gateway HTTP {$httpCode}", 502);
            }

            return $this->parseResponse($body);
        }

        throw new ApiException("SMS gateway unreachable after retries: {$lastError}", 502);
    }

    /**
     * @return array{0:?string,1:int,2:?string}
     */
    private function httpGet(string $url): array
    {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => self::CONNECT_TIMEOUT,
            CURLOPT_TIMEOUT        => self::RESPONSE_TIMEOUT,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_USERAGENT      => 'RedHouse/1.0',
        ]);
        $body = curl_exec($ch);
        $err  = curl_errno($ch) ? curl_error($ch) : null;
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        return [$body === false ? null : (string) $body, $code, $err];
    }

    private function backoff(int $attempt): void
    {
        if ($attempt >= self::MAX_RETRIES) {
            return;
        }
        // Exponential: 200ms, 400ms, 800ms with small jitter.
        $ms = (int) (200 * (2 ** ($attempt - 1))) + random_int(0, 100);
        usleep($ms * 1000);
    }

    /**
     * @return array{message_id:string, raw:string}
     */
    private function parseResponse(string $body): array
    {
        if ($body === '') {
            throw new ApiException('Empty response from SMS gateway', 502);
        }

        // Some accounts return "1701|<messageId>" on success.
        if (str_contains($body, '|')) {
            [$status, $tail] = array_map('trim', explode('|', $body, 2));
            if ($status === '1701' || strtolower($status) === 'ok') {
                return ['message_id' => $tail, 'raw' => $body];
            }
            if (isset(self::ERROR_MAP[$status])) {
                throw new ApiException(self::ERROR_MAP[$status], 502);
            }
            throw new ApiException("SMS gateway error: {$body}", 502);
        }

        if (isset(self::ERROR_MAP[$body])) {
            throw new ApiException(self::ERROR_MAP[$body], 502);
        }

        if (stripos($body, 'error') === 0) {
            throw new ApiException("SMS gateway error: {$body}", 502);
        }

        // Plain numeric or alphanumeric message id.
        if (preg_match('/^[A-Za-z0-9_\-]+$/', $body)) {
            return ['message_id' => $body, 'raw' => $body];
        }

        throw new ApiException("Unexpected SMS gateway response: {$body}", 502);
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
