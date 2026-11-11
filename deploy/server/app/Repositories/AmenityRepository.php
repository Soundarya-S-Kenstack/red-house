<?php

namespace App\Repositories;

class AmenityRepository extends BaseRepository
{
    protected string $table = 'amenities';

    public function findByCode(string $code): ?array
    {
        return $this->findBy('code', $code);
    }

    /** All amenities, optionally filtered to a group. */
    public function allGrouped(?string $group = null): array
    {
        if ($group) {
            $stmt = $this->db()->prepare(
                'SELECT id, code, label, label_ta, icon, group_name FROM amenities
                 WHERE group_name = :g ORDER BY label'
            );
            $stmt->execute(['g' => $group]);
            return $stmt->fetchAll();
        }
        return $this->db()->query(
            'SELECT id, code, label, label_ta, icon, group_name FROM amenities ORDER BY group_name, label'
        )->fetchAll();
    }
}
