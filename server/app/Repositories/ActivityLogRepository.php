<?php

namespace App\Repositories;

class ActivityLogRepository extends BaseRepository
{
    protected string $table = 'activity_logs';

    public function log(?int $userId, string $action, ?string $entityType = null, ?int $entityId = null, array $meta = [], ?string $ip = null): void
    {
        $this->insert([
            'user_id' => $userId,
            'action' => $action,
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'meta' => $meta ? json_encode($meta) : null,
            'ip_address' => $ip,
        ]);
    }
}
