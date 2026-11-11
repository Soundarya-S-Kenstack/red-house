<?php

namespace App\Repositories;

class PropertyTypeRepository extends BaseRepository
{
    protected string $table = 'property_types';

    /** Top-level types for a category (parent_id IS NULL). */
    public function byCategory(string $category): array
    {
        $stmt = $this->db()->prepare(
            'SELECT id, category, name, name_ta FROM property_types
             WHERE category = :c AND parent_id IS NULL ORDER BY sort_order, name'
        );
        $stmt->execute(['c' => $category]);
        return $stmt->fetchAll();
    }

    /** Subcategories (children) of a given property_type id. */
    public function childrenOf(int $parentId): array
    {
        $stmt = $this->db()->prepare(
            'SELECT id, parent_id, category, name, name_ta FROM property_types
             WHERE parent_id = :p ORDER BY sort_order, name'
        );
        $stmt->execute(['p' => $parentId]);
        return $stmt->fetchAll();
    }

    public function findByName(string $category, string $name, ?int $parentId = null): ?array
    {
        $sql = 'SELECT * FROM property_types WHERE category = :c AND name = :n';
        $params = ['c' => $category, 'n' => $name];
        if ($parentId === null) {
            $sql .= ' AND parent_id IS NULL';
        } else {
            $sql .= ' AND parent_id = :p';
            $params['p'] = $parentId;
        }
        $stmt = $this->db()->prepare($sql);
        $stmt->execute($params);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    /** Group all top-level types by category (residential/commercial). */
    public function grouped(): array
    {
        $all = $this->db()->query(
            'SELECT id, category, name, name_ta FROM property_types
             WHERE parent_id IS NULL ORDER BY sort_order, name'
        )->fetchAll();
        $out = ['residential' => [], 'commercial' => [], 'plot' => []];
        foreach ($all as $row) {
            $out[$row['category']][] = $row;
        }
        return $out;
    }
}
