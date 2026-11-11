<?php

namespace App\Repositories;

class AuditLogRepository extends BaseRepository
{
    protected string $table = 'audit_logs';

    /**
     * Record a moderation / admin mutation with before/after snapshots.
     */
    public function record(
        ?int $actorId,
        string $action,
        string $entityType,
        ?int $entityId = null,
        ?array $oldValues = null,
        ?array $newValues = null,
        ?string $ip = null
    ): void {
        $this->insert([
            'actor_id' => $actorId,
            'action' => $action,
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'old_values' => $oldValues ? json_encode($oldValues) : null,
            'new_values' => $newValues ? json_encode($newValues) : null,
            'ip_address' => $ip,
        ]);
    }

    /** Paginated audit trail for the admin panel, newest first. */
    public function paginate(int $limit, int $offset, ?string $entityType = null): array
    {
        $where = '1=1';
        $params = [];
        if ($entityType) {
            $where = 'entity_type = :et';
            $params['et'] = $entityType;
        }
        $sql = "SELECT al.*, u.name AS actor_name
                FROM audit_logs al
                LEFT JOIN users u ON u.id = al.actor_id
                WHERE {$where}
                ORDER BY al.id DESC
                LIMIT :limit OFFSET :offset";
        $stmt = $this->db()->prepare($sql);
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue('limit', $limit, \PDO::PARAM_INT);
        $stmt->bindValue('offset', $offset, \PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll();
    }
}
