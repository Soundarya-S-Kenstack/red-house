<?php

namespace App\Repositories;

class ServiceCategoryRepository extends BaseRepository
{
    protected string $table = 'service_categories';
    protected bool $softDeletes = true;

    public function topLevel(): array
    {
        $stmt = $this->db()->prepare('SELECT id, name, name_ta, slug FROM service_categories WHERE parent_id IS NULL AND deleted_at IS NULL ORDER BY sort_order, name');
        $stmt->execute();
        return $stmt->fetchAll();
    }

    public function childrenOf(int $parentId): array
    {
        $stmt = $this->db()->prepare('SELECT id, parent_id, name, name_ta, slug FROM service_categories WHERE parent_id = :p AND deleted_at IS NULL ORDER BY sort_order, name');
        $stmt->execute(['p' => $parentId]);
        return $stmt->fetchAll();
    }
}
