<?php

namespace App\Repositories;

class OtpCodeRepository extends BaseRepository
{
    protected string $table = 'otp_codes';

    public function latestFor(string $identifier, string $purpose): ?array
    {
        $stmt = $this->db()->prepare(
            'SELECT * FROM otp_codes WHERE identifier = :i AND purpose = :p AND consumed_at IS NULL
             ORDER BY id DESC LIMIT 1'
        );
        $stmt->execute(['i' => $identifier, 'p' => $purpose]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function latestForMobile(string $mobile, string $purpose): ?array
    {
        $stmt = $this->db()->prepare(
            'SELECT * FROM otp_codes WHERE mobile = :m AND purpose = :p AND consumed_at IS NULL
             ORDER BY id DESC LIMIT 1'
        );
        $stmt->execute(['m' => $mobile, 'p' => $purpose]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function markConsumed(int $id): void
    {
        $stmt = $this->db()->prepare(
            'UPDATE otp_codes SET consumed_at = :t, verified = 1 WHERE id = :id'
        );
        $stmt->execute(['t' => date('Y-m-d H:i:s'), 'id' => $id]);
    }

    public function incrementAttempts(int $id): void
    {
        $stmt = $this->db()->prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = :id');
        $stmt->execute(['id' => $id]);
    }

    public function countRecent(string $identifier, int $sinceSeconds): int
    {
        $cutoff = date('Y-m-d H:i:s', time() - $sinceSeconds);
        $stmt = $this->db()->prepare(
            'SELECT COUNT(*) AS c FROM otp_codes WHERE identifier = :i AND created_at >= :cutoff'
        );
        $stmt->execute(['i' => $identifier, 'cutoff' => $cutoff]);
        return (int) $stmt->fetch()['c'];
    }

    public function countRecentByMobile(string $mobile, int $sinceSeconds): int
    {
        $cutoff = date('Y-m-d H:i:s', time() - $sinceSeconds);
        $stmt = $this->db()->prepare(
            'SELECT COUNT(*) AS c FROM otp_codes WHERE mobile = :m AND created_at >= :cutoff'
        );
        $stmt->execute(['m' => $mobile, 'cutoff' => $cutoff]);
        return (int) $stmt->fetch()['c'];
    }

    public function setMessageId(int $id, string $messageId): void
    {
        $stmt = $this->db()->prepare('UPDATE otp_codes SET message_id = :mid WHERE id = :id');
        $stmt->execute(['mid' => $messageId, 'id' => $id]);
    }

    public function setLastError(int $id, string $error): void
    {
        $stmt = $this->db()->prepare('UPDATE otp_codes SET last_error = :e WHERE id = :id');
        $stmt->execute(['e' => substr($error, 0, 255), 'id' => $id]);
    }
}
