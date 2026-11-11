<?php

namespace App\Repositories;

class PasswordResetRepository extends BaseRepository
{
    protected string $table = 'password_resets';

    public function findValidByHash(string $hash): ?array
    {
        $stmt = $this->db()->prepare(
            'SELECT * FROM password_resets WHERE token_hash = :h AND used_at IS NULL AND expires_at > NOW()'
        );
        $stmt->execute(['h' => $hash]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function markUsed(int $id): void
    {
        $this->update($id, ['used_at' => date('Y-m-d H:i:s')]);
    }
}
