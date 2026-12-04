<?php

namespace App\Repositories;

class AdvertisementRepository extends BaseRepository
{
    protected string $table = 'advertisements';

    /**
     * Active advertisements for a placement,
     * filtered by their validity dates.
     */
    public function activeForPlacement(string $placement): array
    {
        $sql = "
            SELECT
                id,
                placement,
                title,
                image_url,
                content
            FROM advertisements
            WHERE placement = :placement
              AND is_active = 1
              AND (start_date IS NULL OR start_date <= CURDATE())
              AND (end_date IS NULL OR end_date >= CURDATE())
            ORDER BY id DESC
        ";

        $stmt = $this->db()->prepare($sql);
        $stmt->execute([
            'placement' => $placement
        ]);

        return $stmt->fetchAll();
    }

    /**
     * Get all advertisements, newest first.
     */
    public function allNewestFirst(): array
    {
        return $this->db()
            ->query('SELECT * FROM advertisements ORDER BY id DESC')
            ->fetchAll();
    }
}
