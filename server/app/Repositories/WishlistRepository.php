<?php

namespace App\Repositories;

class WishlistRepository extends BaseRepository
{
    protected string $table = 'wishlist';

    public function forUser(int $userId): array
    {
        $stmt = $this->db()->prepare('SELECT listing_type, listing_id FROM wishlist WHERE user_id = :u ORDER BY created_at DESC');
        $stmt->execute(['u' => $userId]);
        return $stmt->fetchAll();
    }

    public function add(int $userId, string $listingType, int $listingId): void
    {
        $stmt = $this->db()->prepare(
            'INSERT IGNORE INTO wishlist (user_id, listing_type, listing_id) VALUES (:u, :t, :i)'
        );
        $stmt->execute(['u' => $userId, 't' => $listingType, 'i' => $listingId]);
    }

    public function remove(int $userId, string $listingType, int $listingId): void
    {
        $stmt = $this->db()->prepare(
            'DELETE FROM wishlist WHERE user_id = :u AND listing_type = :t AND listing_id = :i'
        );
        $stmt->execute(['u' => $userId, 't' => $listingType, 'i' => $listingId]);
    }
}
