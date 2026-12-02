<?php

namespace App\Repositories;

use PDO;

/**
 * Read/aggregate queries backing the Super Admin panel: platform-wide
 * dashboard counters, a unified moderation queue across all four listing
 * kinds, and paginated user/agent management lists.
 *
 * Per-listing status mutations (approve/reject/feature/delete) are done via
 * the concrete listing repositories in AdminService, which know their own
 * table; this repository is for cross-table reads.
 */
class AdminRepository extends BaseRepository
{
    protected string $table = 'users'; // nominal; this repo is query-oriented

    /** Map a listing kind to (table, title column). */
    private const LISTING_TABLES = [
        'property' => ['properties', 'title'],
        'project'  => ['projects', 'title'],
        'product'  => ['products', 'title'],
        'service'  => ['services', 'business_name'],
    ];

    // ---- Dashboard counters -------------------------------------------------

    public function dashboardStats(): array
    {
        $db = $this->db();
        $scalar = fn(string $sql) => (int) $db->query($sql)->fetchColumn();

        $listingCounts = [];
        foreach (self::LISTING_TABLES as $kind => [$table]) {
            $listingCounts[$kind] = [
                'total'    => $scalar("SELECT COUNT(*) FROM {$table} WHERE deleted_at IS NULL"),
                'active'   => $scalar("SELECT COUNT(*) FROM {$table} WHERE status='active' AND deleted_at IS NULL"),
                'rejected' => $scalar("SELECT COUNT(*) FROM {$table} WHERE status='rejected' AND deleted_at IS NULL"),
            ];
        }

        return [
            'users' => [
                'total'     => $scalar("SELECT COUNT(*) FROM users WHERE deleted_at IS NULL"),
                'active'    => $scalar("SELECT COUNT(*) FROM users WHERE status='active' AND deleted_at IS NULL"),
                'suspended' => $scalar("SELECT COUNT(*) FROM users WHERE status='suspended' AND deleted_at IS NULL"),
            ],
            'agents' => [
                'total'     => $scalar("SELECT COUNT(*) FROM agents WHERE deleted_at IS NULL"),
                'verified'  => $scalar("SELECT COUNT(*) FROM agents WHERE verified=1 AND deleted_at IS NULL"),
                'suspended' => $scalar("SELECT COUNT(*) FROM agents WHERE suspended=1 AND deleted_at IS NULL"),
            ],
            'listings' => $listingCounts,
            'enquiries' => [
                'total' => $scalar("SELECT COUNT(*) FROM enquiries"),
                'new'   => $scalar("SELECT COUNT(*) FROM enquiries WHERE status='new'"),
            ],
            'trend'     => $this->dashboardTrend(),
            'topAgents' => $this->topAgents(),
        ];
    }

    /**
     * Running totals at six points over the last 30 days (every 5 days,
     * ending today) for the dashboard chart and the stat-card sparklines.
     * A row counts on a day if it existed then: created on/before it and not
     * yet soft-deleted.
     */
    private function dashboardTrend(): array
    {
        $db = $this->db();
        $existedBy = function (string $table, string $day, bool $soft = true) use ($db): int {
            $sql = "SELECT COUNT(*) FROM {$table} WHERE created_at < :next"
                . ($soft ? " AND (deleted_at IS NULL OR deleted_at >= :next2)" : '');
            $stmt = $db->prepare($sql);
            $next = date('Y-m-d', strtotime($day . ' +1 day'));
            $stmt->bindValue('next', $next);
            if ($soft) $stmt->bindValue('next2', $next);
            $stmt->execute();
            return (int) $stmt->fetchColumn();
        };

        $points = [];
        for ($i = 5; $i >= 0; $i--) {
            $day = date('Y-m-d', strtotime('-' . ($i * 5) . ' days'));
            $listings = 0;
            foreach (self::LISTING_TABLES as [$table]) {
                $listings += $existedBy($table, $day);
            }
            $points[] = [
                'date'      => $day,
                'listings'  => $listings,
                'enquiries' => $existedBy('enquiries', $day, false),
                'users'     => $existedBy('users', $day),
                'agents'    => $existedBy('agents', $day),
            ];
        }
        return $points;
    }

    /**
     * Channel partners ranked by live listings across all four kinds, with
     * the enquiries those listings drew. (There is no deal-closed timestamp,
     * so a close-speed ranking can't be computed honestly.)
     */
    private function topAgents(int $limit = 5): array
    {
        $live = [];
        foreach (self::LISTING_TABLES as [$table]) {
            $live[] = "SELECT user_id FROM {$table} WHERE status='active' AND deleted_at IS NULL";
        }
        $sql = "SELECT a.id, COALESCE(NULLIF(a.agency_name, ''), u.name) AS name, d.name AS district,
                       COUNT(l.user_id) AS listings,
                       (SELECT COUNT(*) FROM enquiries e
                          JOIN properties p ON e.listing_type = 'property' AND p.id = e.listing_id
                         WHERE p.user_id = a.user_id)
                     + (SELECT COUNT(*) FROM enquiries e
                          JOIN projects pj ON e.listing_type = 'project' AND pj.id = e.listing_id
                         WHERE pj.user_id = a.user_id) AS enquiries
                FROM agents a
                JOIN users u ON u.id = a.user_id
                LEFT JOIN districts d ON d.id = a.district_id
                JOIN (" . implode(' UNION ALL ', $live) . ") l ON l.user_id = a.user_id
                WHERE a.deleted_at IS NULL AND a.suspended = 0
                GROUP BY a.id, name, district, a.user_id
                ORDER BY listings DESC, enquiries DESC
                LIMIT " . (int) $limit;
        return array_map(fn($r) => [
            'id'        => (int) $r['id'],
            'name'      => $r['name'],
            'district'  => $r['district'],
            'listings'  => (int) $r['listings'],
            'enquiries' => (int) $r['enquiries'],
        ], $this->db()->query($sql)->fetchAll());
    }

    // ---- Unified moderation queue ------------------------------------------

    /**
     * Cross-table listing list for the admin. Filter by ?kind, ?status and
     * ?listingType (a property sub-type such as 'pg' or 'jv').
     * Returns a normalized row shape regardless of listing kind.
     */
    public function listings(?string $kind, ?string $status, int $limit, int $offset, ?string $listingType = null): array
    {
        $selects = [];
        $params = [];
        $kinds = $kind && isset(self::LISTING_TABLES[$kind])
            ? [$kind => self::LISTING_TABLES[$kind]]
            : self::LISTING_TABLES;

        foreach ($kinds as $k => [$table, $titleCol]) {
            // CAST keeps the UNION column one collation: a bare string
            // literal vs the enum column trips live MySQL's collation check.
            $typeCol = $k === 'property' ? 'CAST(t.listing_type AS CHAR(20))' : 'CAST(NULL AS CHAR(20))';
            // Projects and services carry their own contact number; everything
            // else is reached on the poster's account phone.
            // Properties gained one in schema_v33 (seller number typed on the
            // form) — only referenced once the column exists.
            $hasContact = in_array($k, ['project', 'service'], true)
                || ($k === 'property' && (new PropertyRepository())->hasColumn('contact_phone'));
            $phoneCol = $hasContact
                ? "CAST(COALESCE(NULLIF(t.contact_phone, ''), u.phone) AS CHAR(20))"
                : 'CAST(u.phone AS CHAR(20))';
            $selects[] = "
                SELECT '{$k}' AS kind, {$typeCol} AS listing_type, t.id, t.uuid, t.public_id, t.slug, t.{$titleCol} AS title,
                       t.status, t.user_id, COALESCE(ag.agency_name, u.name) AS owner_name, {$phoneCol} AS owner_phone,
                       t.moderated_at, t.created_at
                FROM {$table} t
                LEFT JOIN users u ON u.id = t.user_id
                LEFT JOIN agents ag ON ag.user_id = t.user_id
                WHERE t.deleted_at IS NULL";
        }

        $union = '(' . implode(') UNION ALL (', $selects) . ')';
        $outerWhere = '1=1';
        if ($status) {
            $outerWhere = 'q.status = :status';
            $params['status'] = $status;
        }
        // Only property sub-types are filterable; anything else is ignored
        // rather than interpolated.
        $propertyTypes = ['buy', 'rent', 'wanted', 'commercial', 'plot', 'pg', 'jv'];
        if ($listingType && in_array($listingType, $propertyTypes, true)) {
            $outerWhere .= " AND q.listing_type = '{$listingType}'";
        }

        $sql = "SELECT q.* FROM ({$union}) q
                WHERE {$outerWhere}
                ORDER BY q.created_at DESC
                LIMIT :limit OFFSET :offset";
        $stmt = $this->db()->prepare($sql);
        foreach ($params as $key => $val) {
            $stmt->bindValue($key, $val);
        }
        $stmt->bindValue('limit', $limit, PDO::PARAM_INT);
        $stmt->bindValue('offset', $offset, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll();
    }

    // ---- User & agent management -------------------------------------------

    public function users(?string $search, ?string $status, int $limit, int $offset): array
    {
        $where = ['u.deleted_at IS NULL'];
        $params = [];
        if ($search) {
            $where[] = '(u.name LIKE :s1 OR u.email LIKE :s2 OR u.phone LIKE :s3)';
            // Native prepares (ATTR_EMULATE_PREPARES=false) reject a named
            // placeholder used more than once — every keyword search 500'd.
            $params['s1'] = $params['s2'] = $params['s3'] = '%' . $search . '%';
        }
        if ($status) {
            $where[] = 'u.status = :status';
            $params['status'] = $status;
        }
        $sql = 'SELECT u.id, u.uuid, u.name, u.email, u.phone, u.status,
                       r.slug AS role, u.created_at
                FROM users u
                JOIN roles r ON r.id = u.role_id
                WHERE ' . implode(' AND ', $where) . '
                ORDER BY u.id DESC
                LIMIT :limit OFFSET :offset';
        $stmt = $this->db()->prepare($sql);
        foreach ($params as $key => $val) {
            $stmt->bindValue($key, $val);
        }
        $stmt->bindValue('limit', $limit, PDO::PARAM_INT);
        $stmt->bindValue('offset', $offset, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll();
    }

    public function agents(?string $search, int $limit, int $offset): array
    {
        $where = ['a.deleted_at IS NULL'];
        $params = [];
        if ($search) {
            $where[] = '(u.name LIKE :s1 OR a.agency_name LIKE :s2)';
            // Native prepares (ATTR_EMULATE_PREPARES=false) reject a named
            // placeholder used more than once — every keyword search 500'd.
            $params['s1'] = $params['s2'] = '%' . $search . '%';
        }
        $sql = 'SELECT a.id, a.agency_name, a.specialization, a.rating, a.listings_count,
                       a.verified, a.suspended, u.id AS user_id, u.name, u.email, u.phone,
                       u.status AS user_status, a.created_at
                FROM agents a
                JOIN users u ON u.id = a.user_id
                WHERE ' . implode(' AND ', $where) . '
                ORDER BY a.id DESC
                LIMIT :limit OFFSET :offset';
        $stmt = $this->db()->prepare($sql);
        foreach ($params as $key => $val) {
            $stmt->bindValue($key, $val);
        }
        $stmt->bindValue('limit', $limit, PDO::PARAM_INT);
        $stmt->bindValue('offset', $offset, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll();
    }
}
