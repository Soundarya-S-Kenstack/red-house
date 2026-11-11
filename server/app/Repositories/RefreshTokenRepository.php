<?php

namespace App\Repositories;

class RefreshTokenRepository extends BaseRepository
{
    protected string $table = 'refresh_tokens';

    public function findValidByHash(string $hash): ?array
    {
        $stmt = $this->db()->prepare(
            "SELECT * FROM refresh_tokens WHERE token_hash = :h AND revoked = 0 AND expires_at > NOW()"
        );
        $stmt->execute(['h' => $hash]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function revoke(int $id): bool
    {
        return $this->update($id, ['revoked' => 1]);
    }

    public function revokeAllForUser(int $userId): bool
    {
        $stmt = $this->db()->prepare('UPDATE refresh_tokens SET revoked = 1 WHERE user_id = :u');
        return $stmt->execute(['u' => $userId]);
    }
}
