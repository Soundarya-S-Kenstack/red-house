<?php

namespace App\Services;

use App\Core\ApiException;
use App\Core\Logger;

/**
 * Fan a captured search lead out to every matched channel partner via SMS.
 *
 * SMS delivery is best-effort: gateway/template errors are logged but never
 * fail the caller — the lead was still captured and can be worked manually.
 * Returns per-agent delivery status so the caller can persist a summary.
 */
class AgentLeadBroadcaster
{
    private ?Ping4SmsClient $sms;

    /**
     * DLT-approved template. Keep this in sync with the template registered
     * with Ping4SMS; the {#var#} placeholders are substituted in order.
     */
    private const MSG_TEMPLATE =
        'New buyer lead in {LOCALITY}. Contact: {PHONE}. Login to view - Red House';

    public function __construct(?Ping4SmsClient $sms = null)
    {
        $this->sms = $sms;
    }

    /**
     * @param array<int,array{agent_id:int,phone:string,agent_name?:string}> $agents
     * @param array{phone:string,locality:?string,city:?string,district:?string,search_query:?string} $lead
     * @return array{notified:int, attempts:array<int,array{agent_id:int,phone:string,ok:bool,error:?string}>}
     */
    public function broadcast(array $agents, array $lead): array
    {
        if (!$agents) {
            return ['notified' => 0, 'attempts' => []];
        }

        $locality = $lead['locality'] ?? $lead['city'] ?? $lead['district'] ?? 'your area';
        $buyerPhone = (string) ($lead['phone'] ?? '');
        $message = str_replace(
            ['{LOCALITY}', '{PHONE}'],
            [$locality, $buyerPhone],
            self::MSG_TEMPLATE
        );

        $client = $this->resolveClient();
        $attempts = [];
        $notified = 0;

        foreach ($agents as $agent) {
            $phone = (string) ($agent['phone'] ?? '');
            if ($phone === '') continue;

            $result = ['agent_id' => (int) ($agent['agent_id'] ?? 0), 'phone' => $phone, 'ok' => false, 'error' => null];

            if ($client === null) {
                $result['error'] = 'sms gateway unavailable';
                Logger::api("SearchLead broadcast (dry-run) to agent={$result['agent_id']} phone={$phone} msg={$message}");
            } else {
                try {
                    $client->sendSms($phone, $message);
                    $result['ok'] = true;
                    $notified++;
                } catch (ApiException $e) {
                    $result['error'] = $e->getMessage();
                    Logger::error("SearchLead SMS failed agent={$result['agent_id']}: " . $e->getMessage());
                }
            }

            $attempts[] = $result;
        }

        return ['notified' => $notified, 'attempts' => $attempts];
    }

    /**
     * Lazily build a Ping4SmsClient from DB/.env config. Returns null instead
     * of throwing when misconfigured — the caller still records the lead.
     */
    private function resolveClient(): ?Ping4SmsClient
    {
        if ($this->sms !== null) return $this->sms;
        try {
            $config = $this->loadGatewayConfig();
            $this->sms = new Ping4SmsClient($config);
            return $this->sms;
        } catch (ApiException $e) {
            Logger::error('SearchLead broadcaster disabled: ' . $e->getMessage());
            return null;
        }
    }

    private function loadGatewayConfig(): array
    {
        $row = (new \App\Repositories\SmsGatewayConfigRepository())->activeFor('ping4sms') ?? [];
        return [
            'base_url'    => $row['base_url']    ?? (string) \App\Core\Env::get('PING4SMS_BASE_URL', 'https://site.ping4sms.com/api/smsapi'),
            'api_key'     => $row['api_key']     ?? (string) \App\Core\Env::get('PING4SMS_API_KEY', ''),
            'sender_id'   => $row['sender_id']   ?? (string) \App\Core\Env::get('PING4SMS_SENDER_ID', ''),
            'route'       => $row['route']       ?? (string) \App\Core\Env::get('PING4SMS_ROUTE', '4'),
            // A dedicated DLT template for lead broadcasts, falling back to the
            // OTP template id when a broadcast-specific one has not been set.
            'template_id' => $row['broadcast_template_id']
                ?? (string) \App\Core\Env::get('PING4SMS_LEAD_TEMPLATE_ID', (string) \App\Core\Env::get('PING4SMS_TEMPLATE_ID', '')),
        ];
    }
}
