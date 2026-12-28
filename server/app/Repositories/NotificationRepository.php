<?php

namespace App\Repositories;

class NotificationRepository extends BaseRepository
{
    protected string $table = 'notifications';

    public function push(int $userId, string $type, string $title, ?string $body = null, ?array $data = null): int
    {
        return $this->insert([
            'user_id' => $userId,
            'type' => $type,
            'title' => $title,
            'body' => $body,
            'data' => $data ? json_encode($data) : null,
        ]);
    }

    public function pushToSuperAdmins(string $type, string $title, ?string $body = null, ?array $data = null): void
    {
        $ids = $this->db()->query("SELECT id FROM users WHERE role_id = 1 AND status = 'active' AND deleted_at IS NULL");
        foreach ($ids->fetchAll(\PDO::FETCH_COLUMN) as $id) {
            $this->push((int) $id, $type, $title, $body, $data);
        }
    }

    public function forUser(int $userId, int $limit, int $offset, bool $unreadOnly = false): array
    {
        $filter = $unreadOnly ? 'AND read_at IS NULL' : '';
        $sql = "SELECT * FROM notifications
                WHERE user_id = :uid {$filter}
                ORDER BY id DESC
                LIMIT :limit OFFSET :offset";
        $stmt = $this->db()->prepare($sql);
        $stmt->bindValue('uid', $userId, \PDO::PARAM_INT);
        $stmt->bindValue('limit', $limit, \PDO::PARAM_INT);
        $stmt->bindValue('offset', $offset, \PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll();
    }

    public function unreadCount(int $userId): int
    {
        $stmt = $this->db()->prepare(
            'SELECT COUNT(*) AS c FROM notifications WHERE user_id = :uid AND read_at IS NULL'
        );
        $stmt->execute(['uid' => $userId]);
        return (int) $stmt->fetch()['c'];
    }

    public function markRead(int $id, int $userId): bool
    {
        $stmt = $this->db()->prepare(
            'UPDATE notifications SET read_at = NOW()
             WHERE id = :id AND user_id = :uid AND read_at IS NULL'
        );
        $stmt->execute(['id' => $id, 'uid' => $userId]);
        return $stmt->rowCount() > 0;
    }

    public function markAllRead(int $userId): int
    {
        $stmt = $this->db()->prepare(
            'UPDATE notifications SET read_at = NOW() WHERE user_id = :uid AND read_at IS NULL'
        );
        $stmt->execute(['uid' => $userId]);
        return $stmt->rowCount();
    }

    /** Owner-scoped delete so users can only remove their own notifications. */
    public function deleteForUser(int $id, int $userId): bool
    {
        $stmt = $this->db()->prepare(
            'DELETE FROM notifications WHERE id = :id AND user_id = :uid'
        );
        $stmt->execute(['id' => $id, 'uid' => $userId]);
        return $stmt->rowCount() > 0;
    }
}
