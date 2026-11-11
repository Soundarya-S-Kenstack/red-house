<?php

namespace App\Repositories;

use PDO;

class PlotRepository extends BaseRepository
{
    protected string $table = 'project_plots';
    protected bool $softDeletes = true;

    public function forProject(int $projectId): array
    {
        $stmt = $this->db()->prepare(
            'SELECT * FROM project_plots
             WHERE project_id = :pid AND deleted_at IS NULL
             ORDER BY sort_order, CAST(site_number AS UNSIGNED), site_number, id'
        );
        $stmt->execute(['pid' => $projectId]);
        return $stmt->fetchAll();
    }

    public function forProjects(array $projectIds): array
    {
        if (!$projectIds) {
            return [];
        }
        $placeholders = implode(',', array_fill(0, count($projectIds), '?'));
        $stmt = $this->db()->prepare(
            "SELECT * FROM project_plots
             WHERE project_id IN ($placeholders) AND deleted_at IS NULL
             ORDER BY project_id, sort_order, CAST(site_number AS UNSIGNED), site_number, id"
        );
        $stmt->execute($projectIds);
        $out = [];
        foreach ($stmt->fetchAll() as $row) {
            $out[(int) $row['project_id']][] = $row;
        }
        return $out;
    }

    /**
     * Min/max total_price across a project's active (non-sold) plots — used
     * to keep projects.price_min/price_max in sync with what was actually
     * entered per-site, since the project wizards have no standalone price
     * field of their own.
     *
     * @return array{min:?float,max:?float}
     */
    public function priceRangeForProject(int $projectId): array
    {
        $stmt = $this->db()->prepare(
            'SELECT MIN(total_price) AS min_price, MAX(total_price) AS max_price
               FROM project_plots
              WHERE project_id = :pid AND deleted_at IS NULL
                AND status != "sold" AND total_price IS NOT NULL AND total_price > 0'
        );
        $stmt->execute(['pid' => $projectId]);
        $row = $stmt->fetch();
        return [
            'min' => $row && $row['min_price'] !== null ? (float) $row['min_price'] : null,
            'max' => $row && $row['max_price'] !== null ? (float) $row['max_price'] : null,
        ];
    }

    public function siteExists(int $projectId, string $siteNumber, ?int $excludeId = null): bool
    {
        $sql = 'SELECT id FROM project_plots
                WHERE project_id = :pid AND site_number = :sn AND deleted_at IS NULL';
        $params = ['pid' => $projectId, 'sn' => $siteNumber];
        if ($excludeId !== null) {
            $sql .= ' AND id <> :xid';
            $params['xid'] = $excludeId;
        }
        $stmt = $this->db()->prepare($sql);
        $stmt->execute($params);
        return (bool) $stmt->fetch();
    }
}
