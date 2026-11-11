<?php

namespace App\Repositories;

class SmsGatewayConfigRepository extends BaseRepository
{
    protected string $table = 'sms_gateway_config';

    public function activeFor(string $provider): ?array
    {
        $stmt = $this->db()->prepare(
            'SELECT * FROM sms_gateway_config WHERE provider = :p AND is_active = 1 ORDER BY id DESC LIMIT 1'
        );
        $stmt->execute(['p' => $provider]);
        $row = $stmt->fetch();
        return $row ?: null;
    }
}
