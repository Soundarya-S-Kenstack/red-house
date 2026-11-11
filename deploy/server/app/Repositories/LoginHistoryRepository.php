<?php

namespace App\Repositories;

class LoginHistoryRepository extends BaseRepository
{
    protected string $table = 'login_history';

    public function record(?int $userId, ?string $identifier, string $ip, string $userAgent, string $status): void
    {
        $this->insert([
            'user_id' => $userId,
            'identifier' => $identifier,
            'ip_address' => $ip,
            'user_agent' => $userAgent,
            'status' => $status,
        ]);
    }
}
