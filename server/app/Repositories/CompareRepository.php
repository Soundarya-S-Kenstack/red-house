<?php

namespace App\Repositories;

class CompareRepository extends BaseRepository
{
    protected string $table = 'compare_list';

    public function forUser(int $userId): array
    {
        $stmt = $this->db()->prepare('SELECT listing_type, listing_id FROM compare_list WHERE user_id = :u ORDER BY created_at DESC');
        $stmt->execute(['u' => $userId]);
        return $stmt->fetchAll();
    }

    public function add(int $userId, string $listingType, int $listingId): void
    {
        $stmt = $this->db()->prepare(
            'INSERT IGNORE INTO compare_list (user_id, listing_type, listing_id) VALUES (:u, :t, :i)'
        );
        $stmt->execute(['u' => $userId, 't' => $listingType, 'i' => $listingId]);
    }

    public function remove(int $userId, string $listingType, int $listingId): void
    {
        $stmt = $this->db()->prepare(
            'DELETE FROM compare_list WHERE user_id = :u AND listing_type = :t AND listing_id = :i'
        );
        $stmt->execute(['u' => $userId, 't' => $listingType, 'i' => $listingId]);
    }
}
