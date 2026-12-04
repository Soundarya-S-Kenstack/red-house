<?php

namespace App\Repositories;

class AdvertisementRepository extends BaseRepository
{
    protected string $table = 'advertisements';

    /**
     * Active ads for a placement, filtered by date window.
     */
    public function activeForPlacement(string $placement): array
    {
        $sql = "
            SELECT id, agent_id, placement, title, image_url, content
            FROM advertisements
            WHERE placement = :placement
              AND is_active = 1
              AND (start_date IS NULL OR start_date <= CURDATE())
              AND (end_date IS NULL OR end_date >= CURDATE())
            ORDER BY id DESC
        ";

        $stmt = $this->db()->prepare($sql);
        $stmt->execute(['placement' => $placement]);

        return $stmt->fetchAll();
    }

    /**
     * All advertisements belonging to one agent.
     */
    public function allForAgent(int $agentId): array
    {
        $stmt = $this->db()->prepare("
            SELECT *
            FROM advertisements
            WHERE agent_id = :agent_id
              AND placement = 'agent_profile'
            ORDER BY id DESC
        ");

        $stmt->execute(['agent_id' => $agentId]);

        return $stmt->fetchAll();
    }

    /**
     * Find an advertisement only when it belongs to the specified agent.
     */
    public function findForAgent(int $id, int $agentId): ?array
    {
        $stmt = $this->db()->prepare("
            SELECT *
            FROM advertisements
            WHERE id = :id
              AND agent_id = :agent_id
              AND placement = 'agent_profile'
            LIMIT 1
        ");

        $stmt->execute([
            'id' => $id,
            'agent_id' => $agentId,
        ]);

        return $stmt->fetch() ?: null;
    }

    /**
     * Active advertisements displayed on a public agent profile.
     */
    public function activeForAgent(int $agentId): array
    {
        $stmt = $this->db()->prepare("
            SELECT id, agent_id, title, image_url, content
            FROM advertisements
            WHERE agent_id = :agent_id
              AND placement = 'agent_profile'
              AND is_active = 1
              AND (start_date IS NULL OR start_date <= CURDATE())
              AND (end_date IS NULL OR end_date >= CURDATE())
            ORDER BY id DESC
        ");

        $stmt->execute(['agent_id' => $agentId]);

        return $stmt->fetchAll();
    }

    /**
     * Existing admin advertisement listing.
     */
    public function allNewestFirst(): array
    {
        return $this->db()
            ->query('SELECT * FROM advertisements ORDER BY id DESC')
            ->fetchAll();
    }
}
