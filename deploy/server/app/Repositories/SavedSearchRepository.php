<?php

namespace App\Repositories;

class SavedSearchRepository extends BaseRepository
{
    protected string $table = 'saved_searches';

    public function forUser(int $userId): array
    {
        $stmt = $this->db()->prepare(
            'SELECT * FROM saved_searches WHERE user_id = :uid ORDER BY id DESC'
        );
        $stmt->execute(['uid' => $userId]);
        return $stmt->fetchAll();
    }

    /** Owner-scoped delete so a user can only remove their own saved searches. */
    public function deleteForUser(int $id, int $userId): bool
    {
        $stmt = $this->db()->prepare(
            'DELETE FROM saved_searches WHERE id = :id AND user_id = :uid'
        );
        $stmt->execute(['id' => $id, 'uid' => $userId]);
        return $stmt->rowCount() > 0;
    }
}
