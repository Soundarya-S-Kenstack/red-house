<?php

namespace App\Repositories;

class AgentRepository extends BaseRepository
{
    protected string $table = 'agents';
    protected bool $softDeletes = true;

    public function findByUserId(int $userId): ?array
    {
        return $this->findBy('user_id', $userId);
    }

    /**
     * Same lookup, but including soft-deleted rows. `uq_agents_user` is a plain
     * UNIQUE key that the `deleted_at` filter can't see past, so registration
     * has to know a closed profile still occupies the slot — otherwise the
     * INSERT dies with a duplicate-key error instead of reviving the row.
     */
    public function findAnyByUserId(int $userId): ?array
    {
        $stmt = $this->db()->prepare('SELECT * FROM agents WHERE user_id = :uid');
        $stmt->execute(['uid' => $userId]);
        return $stmt->fetch() ?: null;
    }

    public function listWithUser(int $limit = 50, int $offset = 0, ?string $city = null, ?string $specialization = null): array
    {
        $where = ['a.deleted_at IS NULL'];
        $params = [];
        if ($city) {
            $where[] = 'u.city_cache = :city';
        }
        if ($specialization) {
            $where[] = 'a.specialization = :spec';
            $params['spec'] = $specialization;
        }
        $sql = 'SELECT a.id, a.agency_name, a.specialization, a.bio, a.rating, a.listings_count, a.verified,
                       u.name, u.email, u.phone, u.avatar,
                       d.name AS district_name, c.name AS city_name
                FROM agents a
                JOIN users u ON u.id = a.user_id
                LEFT JOIN districts d ON d.id = a.district_id
                LEFT JOIN cities c ON c.id = a.city_id
                WHERE ' . implode(' AND ', $where) . '
                ORDER BY a.rating DESC, a.listings_count DESC
                LIMIT :limit OFFSET :offset';
        $stmt = $this->db()->prepare($sql);
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue('limit', $limit, \PDO::PARAM_INT);
        $stmt->bindValue('offset', $offset, \PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll();
    }

    public function findWithUser(int $id): ?array
    {
        $stmt = $this->db()->prepare(
            'SELECT a.*, u.name, u.email, u.phone, u.avatar,
                    d.name AS district_name, c.name AS city_name
             FROM agents a
             JOIN users u ON u.id = a.user_id
             LEFT JOIN districts d ON d.id = a.district_id
             LEFT JOIN cities c ON c.id = a.city_id
             WHERE a.id = :id AND a.deleted_at IS NULL'
        );
        $stmt->execute(['id' => $id]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function incrementListingsCount(int $agentId, int $delta = 1): void
    {
        $stmt = $this->db()->prepare('UPDATE agents SET listings_count = GREATEST(0, listings_count + :d) WHERE id = :id');
        $stmt->execute(['d' => $delta, 'id' => $agentId]);
    }
}
