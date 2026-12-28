<?php

namespace App\Repositories;

use App\Core\Logger;

/**
 * Shorts (schema v37). The feed query's shape matters for speed; see
 * docs/shorts-architecture.md before changing its joins or ordering.
 */
class SocialPostRepository extends BaseRepository
{
    protected string $table = 'social_media_posts';

    /** kind => [table alias, title column] */
    private const LISTINGS = [
        'property' => ['pr', 'properties'],
        'project' => ['pj', 'projects'],
        'product' => ['pd', 'products'],
        'service' => ['sv', 'services'],
    ];

    /** The feed category of a property row `l`; the other kinds have a fixed one. */
    private const PROPERTY_CATEGORY = "IF(l.listing_type IN ('rent', 'pg') OR l.wanted_for = 'rent_lease', 'rent', 'sale')";
    private const KIND_CATEGORY = ['project' => 'sale', 'product' => 'product', 'service' => 'service'];

    /**
     * A listing short is shown only while its listing is publicly visible, and a
     * partner's only while the partner is active. Red House's own have no agent_id.
     */
    private const IS_SHOWN = "(p.creation_type = 'new_promotion' OR COALESCE(pr.id, pj.id, pd.id, sv.id) IS NOT NULL)
        AND (p.agent_id IS NULL OR u.id IS NOT NULL)";

    /**
     * SELECT ... FROM ... for a short with everything a slide shows.
     * $driver is the table MariaDB reads first (STRAIGHT_JOIN keeps this order).
     * FORCE INDEX matters too: MariaDB would otherwise scan a small table (a few
     * partners) into a join buffer, which loses the order and sorts every short.
     * With $liveOnly, unfinished videos drop out, and IS_SHOWN drops hidden
     * listings and suspended partners; without it the owner and admins still see
     * those rows.
     */
    private function select(string $driver, bool $liveOnly, ?int $userId, array &$params): string
    {
        $inner = $liveOnly ? 'JOIN' : 'LEFT JOIN';
        $agentLive = $liveOnly ? 'AND a.suspended = 0 AND a.deleted_at IS NULL' : '';
        $userLive = $liveOnly ? "AND u.status = 'active' AND u.deleted_at IS NULL" : '';
        $mediaLive = $liveOnly ? "AND m.processing_status = 'ready'" : '';

        $listingJoins = '';
        foreach (self::LISTINGS as $kind => [$alias, $table]) {
            $live = $liveOnly
                ? "AND $alias.status = 'active' AND $alias.deleted_at IS NULL AND ($alias.expires_at IS NULL OR $alias.expires_at > NOW())"
                : '';
            $listingJoins .= " LEFT JOIN $table $alias FORCE INDEX (PRIMARY) ON p.listing_type = '$kind' AND $alias.id = p.listing_id $live";
        }

        $viewer = '0 AS liked, 0 AS saved';
        if ($userId) {
            $viewer = 'EXISTS (SELECT 1 FROM social_post_likes l WHERE l.user_id = :like_user AND l.post_id = p.id) AS liked,
                       EXISTS (SELECT 1 FROM social_post_bookmarks bm WHERE bm.user_id = :save_user AND bm.post_id = p.id) AS saved';
            $params['like_user'] = $userId;
            $params['save_user'] = $userId;
        }

        return "SELECT STRAIGHT_JOIN
                p.id, p.public_id, p.category, p.listing_type, p.listing_id, p.caption, p.hashtags, p.title AS own_title,
                p.price_min AS own_price_min, p.price_max AS own_price_max, p.price_unit AS own_price_unit,
                p.district_id, p.city_id, p.area_id, p.visibility, p.status, p.review_note, p.comments_enabled,
                p.published_at, UNIX_TIMESTAMP(COALESCE(p.published_at, p.created_at)) AS published_ts, p.is_live, p.deleted_at,
                COALESCE(pr.title, pj.title, pd.title, sv.business_name) AS listing_title,
                COALESCE(pr.slug, pj.slug, pd.slug, sv.slug) AS listing_slug,
                COALESCE(pr.price_min, pj.price_min, pd.discount_price, pd.price) AS listing_price_min,
                COALESCE(pr.price_max, pj.price_max) AS listing_price_max,
                pr.listing_type AS property_type, pr.monthly_rent, pr.lease_deposit, pr.rent_or_lease, pr.budget_min, pr.budget_max,
                pj.unit_price, COALESCE(pj.price_unit, pd.price_unit) AS listing_price_unit,
                di.name AS district_name, ci.name AS city_name, ar.name AS area_name,
                a.id AS agent_id, a.user_id AS agent_user_id, a.agency_name, u.name AS agent_name, u.avatar AS agent_avatar, u.phone AS agent_phone,
                m.source_type, m.media_path, m.thumbnail_path, m.duration_ms, m.width, m.height,
                s.views_count, s.likes_count, s.comments_count, s.shares_count, s.bookmarks_count,
                $viewer
            FROM $driver
            LEFT JOIN agents a FORCE INDEX (PRIMARY) ON a.id = p.agent_id $agentLive
            LEFT JOIN users u FORCE INDEX (PRIMARY) ON u.id = a.user_id $userLive
            $inner social_post_media m FORCE INDEX (uq_spm_post_order) ON m.post_id = p.id AND m.sort_order = 0 $mediaLive
            $inner social_post_stats s FORCE INDEX (PRIMARY) ON s.post_id = p.id
            $listingJoins
            LEFT JOIN districts di FORCE INDEX (PRIMARY) ON di.id = p.district_id
            LEFT JOIN cities ci FORCE INDEX (PRIMARY) ON ci.id = p.city_id
            LEFT JOIN areas ar FORCE INDEX (PRIMARY) ON ar.id = p.area_id";
    }

    private function fetch(string $sql, array $params): array
    {
        $stmt = $this->db()->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll();
    }

    /**
     * @param array $f category, districtId, cityId, areaId, agentId; seen (null = any,
     *                 false = only unseen, true = only seen before $f['since']),
     *                 viewerKey; before = [published_at, id]
     */
    public function feed(array $f, ?int $userId, int $limit): array
    {
        $params = [];
        $sql = $this->select('social_media_posts p', true, $userId, $params)
            . ' WHERE p.is_live = 1 AND p.published_at <= NOW() AND ' . self::IS_SHOWN;

        foreach (['category' => 'category', 'districtId' => 'district_id', 'cityId' => 'city_id', 'areaId' => 'area_id', 'agentId' => 'agent_id'] as $key => $column) {
            if (!empty($f[$key])) {
                $sql .= " AND p.$column = :$column";
                $params[$column] = $f[$key];
            }
        }
        if (!empty($f['before'])) {
            $sql .= ' AND (p.published_at < :before1 OR (p.published_at = :before2 AND p.id < :before_id))';
            [$params['before1'], $params['before_id']] = $f['before'];
            $params['before2'] = $params['before1'];
        }
        if (($f['seen'] ?? null) !== null) {
            $since = $f['seen'] ? ' AND v.first_viewed_at < FROM_UNIXTIME(:since)' : '';
            $sql .= ($f['seen'] ? ' AND' : ' AND NOT')
                . " EXISTS (SELECT 1 FROM social_post_views v WHERE v.viewer_key = :viewer AND v.post_id = p.id$since)";
            $params['viewer'] = $f['viewerKey'];
            if ($f['seen']) {
                $params['since'] = (int) $f['since'];
            }
        }
        return $this->fetch($sql . ' ORDER BY p.published_at DESC, p.id DESC LIMIT ' . $limit, $params);
    }

    /** Shorts this user saved, newest save first. $before = [saved_at, id]. */
    public function saved(int $userId, ?array $before, int $limit): array
    {
        $params = ['owner' => $userId];
        $sql = $this->select('social_post_bookmarks b JOIN social_media_posts p ON p.id = b.post_id', true, $userId, $params);
        $sql = str_replace('s.bookmarks_count,', 's.bookmarks_count, b.created_at AS saved_at,', $sql)
            . ' WHERE b.user_id = :owner AND p.is_live = 1 AND ' . self::IS_SHOWN;
        if ($before) {
            $sql .= ' AND (b.created_at < :before1 OR (b.created_at = :before2 AND b.post_id < :before_id))';
            [$params['before1'], $params['before_id']] = $before;
            $params['before2'] = $params['before1'];
        }
        return $this->fetch($sql . ' ORDER BY b.created_at DESC, b.post_id DESC LIMIT ' . $limit, $params);
    }

    public function findLive(string $publicId, ?int $userId): ?array
    {
        $params = ['public_id' => $publicId];
        $sql = $this->select('social_media_posts p', true, $userId, $params)
            . ' WHERE p.public_id = :public_id AND p.is_live = 1 AND ' . self::IS_SHOWN;
        return $this->fetch($sql, $params)[0] ?? null;
    }

    /** Any non-deleted short, whatever its state: for its owner and admins. */
    public function findAny(string $publicId, ?int $userId = null): ?array
    {
        $params = ['public_id' => $publicId];
        $sql = $this->select('social_media_posts p', false, $userId, $params)
            . ' WHERE p.public_id = :public_id AND p.deleted_at IS NULL';
        return $this->fetch($sql, $params)[0] ?? null;
    }

    public function forAgent(int $agentId, ?int $beforeId, int $limit): array
    {
        $params = ['agent' => $agentId];
        return $this->paged('p.agent_id = :agent', $params, $beforeId, $limit);
    }

    /** Counts over the shorts the public can see, by the same rules as feed(). */
    public function agentLiveTotals(int $agentId): array
    {
        $params = ['agent' => $agentId];
        $live = $this->select('social_media_posts p', true, null, $params)
            . ' WHERE p.agent_id = :agent AND p.is_live = 1 AND p.published_at <= NOW() AND ' . self::IS_SHOWN;
        $row = $this->fetch("SELECT COUNT(*) AS shorts, SUM(views_count) AS views, SUM(likes_count) AS likes FROM ($live) t", $params)[0];
        return array_map('intval', $row);
    }

    /** Counts over all of a partner's shorts, hidden ones included. */
    public function agentTotals(int $agentId): array
    {
        $row = $this->fetch(
            'SELECT COUNT(*) AS shorts, SUM(s.views_count) AS views, SUM(s.likes_count) AS likes
             FROM social_media_posts p LEFT JOIN social_post_stats s ON s.post_id = p.id
             WHERE p.agent_id = :agent AND p.deleted_at IS NULL',
            ['agent' => $agentId]
        )[0];
        return array_map('intval', $row);
    }

    public function forAdmin(?string $status, ?int $beforeId, int $limit): array
    {
        $params = $status ? ['status' => $status] : [];
        return $this->paged($status ? 'p.status = :status' : '1 = 1', $params, $beforeId, $limit);
    }

    private function paged(string $where, array $params, ?int $beforeId, int $limit): array
    {
        $sql = $this->select('social_media_posts p', false, null, $params) . " WHERE $where AND p.deleted_at IS NULL";
        if ($beforeId) {
            $sql .= ' AND p.id < :before_id';
            $params['before_id'] = $beforeId;
        }
        return $this->fetch($sql . ' ORDER BY p.id DESC LIMIT ' . $limit, $params);
    }

    // ---- Posting -------------------------------------------------------------

    /** Inserts the post, its counters and its video. Call inside a transaction. */
    public function createWithMedia(array $post, array $media): int
    {
        $id = $this->insert($post);
        $this->db()->prepare('INSERT INTO social_post_stats (post_id) VALUES (:id)')->execute(['id' => $id]);
        $this->db()->prepare(
            "INSERT INTO social_post_media (post_id, media_type, media_path, thumbnail_path, duration_ms, width, height, size_bytes)
             VALUES (:post, 'video', :path, :thumb, :ms, :w, :h, :bytes)"
        )->execute(['post' => $id] + $media);
        return $id;
    }

    /** Swaps the video; the post keeps its link and counters. $media as in createWithMedia(). */
    public function replaceMedia(int $id, array $media): void
    {
        $this->db()->prepare(
            'UPDATE social_post_media SET media_path = :path, thumbnail_path = :thumb, duration_ms = :ms,
                width = :w, height = :h, size_bytes = :bytes WHERE post_id = :post AND sort_order = 0'
        )->execute(['post' => $id] + $media);
    }

    /** Approve, or restore. A short enters the feed when first approved, not when it was posted. */
    public function publish(int $id): void
    {
        $this->db()->prepare("UPDATE social_media_posts SET status = 'published', review_note = NULL, published_at = COALESCE(published_at, NOW()) WHERE id = :id")
            ->execute(['id' => $id]);
    }

    public function softDelete(int $id): void
    {
        $this->db()->prepare('UPDATE social_media_posts SET deleted_at = NOW() WHERE id = :id')->execute(['id' => $id]);
    }

    /** Whether schema v39 has run, which lets a short belong to Red House. */
    public function allowsRedHouse(): bool
    {
        return $this->fetch(
            "SELECT IS_NULLABLE FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'social_media_posts' AND COLUMN_NAME = 'agent_id'",
            []
        )[0]['IS_NULLABLE'] === 'YES';
    }

    private const PUBLIC_LISTING = "l.status = 'active' AND l.deleted_at IS NULL AND (l.expires_at IS NULL OR l.expires_at > NOW())";

    /** Every public listing, newest first, for a Super Admin to choose from. */
    public function promotableListings(int $limitPerKind): array
    {
        $rows = [];
        foreach (self::LISTINGS as $kind => [, $table]) {
            $title = $kind === 'service' ? 'l.business_name' : 'l.title';
            $type = $kind === 'property' ? 'l.listing_type, l.wanted_for' : 'NULL AS listing_type, NULL AS wanted_for';
            array_push($rows, ...$this->fetch(
                "SELECT '$kind' AS kind, l.id, l.public_id, $title AS title, $type,
                        di.name AS district, ci.name AS city, ar.name AS locality
                 FROM $table l
                 LEFT JOIN districts di ON di.id = l.district_id
                 LEFT JOIN cities ci ON ci.id = l.city_id
                 LEFT JOIN areas ar ON ar.id = l.area_id
                 WHERE " . self::PUBLIC_LISTING . " ORDER BY l.id DESC LIMIT $limitPerKind",
                []
            ));
        }
        return $rows;
    }

    /**
     * The listing to promote, if it is public and belongs to $owner
     * (['user' => id, 'agent' => id]); null = anyone's, for a Super Admin.
     * Returns category, district_id, city_id and area_id for the post.
     */
    public function promotableListing(string $kind, int $listingId, ?array $owner): ?array
    {
        [, $table] = self::LISTINGS[$kind];
        $category = $kind === 'property' ? self::PROPERTY_CATEGORY : "'" . self::KIND_CATEGORY[$kind] . "'";
        return $this->fetch(
            "SELECT id, $category AS category, district_id, city_id, area_id FROM $table l
             WHERE id = :id AND " . self::PUBLIC_LISTING . ($owner ? ' AND (user_id = :user OR agent_id = :agent)' : ''),
            ['id' => $listingId] + ($owner ?? [])
        )[0] ?? null;
    }

    /**
     * Copies a saved listing's category and location to its shorts, which the
     * feed filters on. Never breaks the listing save: until schema v37 has run
     * the table doesn't exist.
     */
    public static function syncListing(string $kind, int $listingId): void
    {
        [, $table] = self::LISTINGS[$kind];
        $category = $kind === 'property' ? 'p.category = ' . self::PROPERTY_CATEGORY . ', ' : '';
        try {
            (new self())->db()->prepare(
                "UPDATE social_media_posts p JOIN $table l ON l.id = p.listing_id
                 SET {$category}p.district_id = l.district_id, p.city_id = l.city_id, p.area_id = l.area_id
                 WHERE p.listing_type = :kind AND p.listing_id = :id"
            )->execute(['kind' => $kind, 'id' => $listingId]);
        } catch (\PDOException $e) {
            Logger::error("Shorts not synced for $kind $listingId: " . $e->getMessage());
        }
    }

    // ---- Engagement ----------------------------------------------------------
    // Counters change only when a row really was added or removed, so repeats
    // and double taps can't skew them. Call each inside a transaction.

    private function bump(int $postId, string $counter, int $by): void
    {
        $this->db()->prepare(
            "UPDATE social_post_stats SET $counter = GREATEST(0, CAST($counter AS SIGNED) + :by) WHERE post_id = :id"
        )->execute(['by' => $by, 'id' => $postId]);
    }

    /** $what is 'likes' or 'bookmarks'. */
    public function setReaction(string $what, int $postId, int $userId, bool $on): void
    {
        $table = $what === 'likes' ? 'social_post_likes' : 'social_post_bookmarks';
        $stmt = $this->db()->prepare($on
            ? "INSERT IGNORE INTO $table (user_id, post_id) VALUES (:u, :p)"
            : "DELETE FROM $table WHERE user_id = :u AND post_id = :p");
        $stmt->execute(['u' => $userId, 'p' => $postId]);
        if ($stmt->rowCount() === 1) {
            $this->bump($postId, "{$what}_count", $on ? 1 : -1);
        }
    }

    public function likers(int $postId, int $limit, int $offset): array
    {
        return $this->fetch(
            "SELECT u.name, u.avatar, a.id AS agent_id, a.agency_name
             FROM social_post_likes l
             JOIN users u ON u.id = l.user_id AND u.status = 'active' AND u.deleted_at IS NULL
             LEFT JOIN agents a ON a.user_id = u.id AND a.suspended = 0 AND a.deleted_at IS NULL
             WHERE l.post_id = :post
             ORDER BY l.created_at DESC, l.user_id DESC LIMIT $limit OFFSET $offset",
            ['post' => $postId]
        );
    }

    public function counters(int $postId): array
    {
        return $this->fetch('SELECT * FROM social_post_stats WHERE post_id = :id', ['id' => $postId])[0] ?? [];
    }

    public function recordView(int $postId, string $viewerKey, ?int $userId, int $watchMs, bool $completed): void
    {
        $stmt = $this->db()->prepare(
            'INSERT INTO social_post_views (viewer_key, post_id, user_id, watch_ms, completed)
             VALUES (:viewer, :post, :user, :ms, :done)
             ON DUPLICATE KEY UPDATE watch_ms = GREATEST(watch_ms, VALUES(watch_ms)),
               completed = GREATEST(completed, VALUES(completed)), last_viewed_at = NOW()'
        );
        $stmt->execute(['viewer' => $viewerKey, 'post' => $postId, 'user' => $userId, 'ms' => $watchMs, 'done' => (int) $completed]);
        if ($stmt->rowCount() === 1) { // 1 = first view, 2 or 0 = a repeat
            $this->bump($postId, 'views_count', 1);
        }
    }

    /** @return array<string,int> public id => id, live shorts only */
    public function liveIds(array $publicIds): array
    {
        if (!$publicIds) {
            return [];
        }
        $marks = implode(',', array_fill(0, count($publicIds), '?'));
        $stmt = $this->db()->prepare("SELECT public_id, id FROM social_media_posts WHERE is_live = 1 AND public_id IN ($marks)");
        $stmt->execute(array_values($publicIds));
        return array_map('intval', $stmt->fetchAll(\PDO::FETCH_KEY_PAIR));
    }

    public function addShare(int $postId, ?int $userId, string $type): void
    {
        $this->db()->prepare('INSERT INTO social_post_shares (post_id, user_id, share_type) VALUES (:p, :u, :t)')
            ->execute(['p' => $postId, 'u' => $userId, 't' => $type]);
        $this->bump($postId, 'shares_count', 1);
    }

    // ---- Comments ------------------------------------------------------------

    private const COMMENT = 'SELECT c.id, c.post_id, c.user_id, c.parent_comment_id, c.comment_text, c.status, c.replies_count,
            UNIX_TIMESTAMP(c.created_at) AS created_ts, u.name, u.avatar
        FROM social_post_comments c JOIN users u ON u.id = c.user_id';

    /** Top-level newest first; replies oldest first. */
    public function comments(int $postId, ?int $parentId, ?int $cursor, int $limit): array
    {
        $params = ['post' => $postId];
        $where = "c.post_id = :post AND c.status = 'active'";
        if ($parentId) {
            $where .= ' AND c.parent_comment_id = :parent';
            $params['parent'] = $parentId;
        } else {
            $where .= ' AND c.parent_comment_id IS NULL';
        }
        if ($cursor) {
            $where .= $parentId ? ' AND c.id > :cursor' : ' AND c.id < :cursor';
            $params['cursor'] = $cursor;
        }
        return $this->fetch(self::COMMENT . " WHERE $where ORDER BY c.id " . ($parentId ? 'ASC' : 'DESC') . " LIMIT $limit", $params);
    }

    public function comment(int $id): ?array
    {
        return $this->fetch(self::COMMENT . ' WHERE c.id = :id', ['id' => $id])[0] ?? null;
    }

    /** Locks a comment before changing it or its reply count, which avoids deadlocks between concurrent replies. */
    public function lockComment(int $id): ?array
    {
        return $this->fetch('SELECT * FROM social_post_comments WHERE id = :id FOR UPDATE', ['id' => $id])[0] ?? null;
    }

    public function addComment(int $postId, int $userId, ?int $parentId, string $text): int
    {
        $this->db()->prepare(
            'INSERT INTO social_post_comments (post_id, user_id, parent_comment_id, comment_text) VALUES (:p, :u, :parent, :t)'
        )->execute(['p' => $postId, 'u' => $userId, 'parent' => $parentId, 't' => $text]);
        $id = (int) $this->db()->lastInsertId();
        if ($parentId) {
            $this->db()->prepare('UPDATE social_post_comments SET replies_count = replies_count + 1 WHERE id = :id')->execute(['id' => $parentId]);
        }
        $this->bump($postId, 'comments_count', 1);
        return $id;
    }

    /** $comment is a locked, active row. Its replies stop showing with it. */
    public function hideComment(array $comment, string $status): void
    {
        $this->db()->prepare('UPDATE social_post_comments SET status = :s WHERE id = :id')->execute(['s' => $status, 'id' => $comment['id']]);
        if ($comment['parent_comment_id']) {
            $this->db()->prepare('UPDATE social_post_comments SET replies_count = GREATEST(0, CAST(replies_count AS SIGNED) - 1) WHERE id = :id')
                ->execute(['id' => $comment['parent_comment_id']]);
        }
        $this->bump((int) $comment['post_id'], 'comments_count', -1 - (int) $comment['replies_count']);
    }

    // ---- Reports -------------------------------------------------------------

    /** False when this user already reported the short. */
    public function report(int $postId, int $userId, string $reason, ?string $description): bool
    {
        $stmt = $this->db()->prepare(
            'INSERT IGNORE INTO social_post_reports (post_id, reported_by, reason, description) VALUES (:p, :u, :r, :d)'
        );
        $stmt->execute(['p' => $postId, 'u' => $userId, 'r' => $reason, 'd' => $description]);
        return $stmt->rowCount() === 1;
    }

    public function reports(string $status, ?int $beforeId, int $limit): array
    {
        $params = ['status' => $status];
        $sql = 'SELECT r.id, r.reason, r.description, r.status, UNIX_TIMESTAMP(r.created_at) AS created_ts, rep.name AS reporter,
                    p.public_id, p.caption, p.title, p.status AS post_status, p.deleted_at, p.agent_id, u.name AS agent_name, m.media_path, m.thumbnail_path
                FROM social_post_reports r
                JOIN social_media_posts p ON p.id = r.post_id
                JOIN users rep ON rep.id = r.reported_by
                LEFT JOIN agents a ON a.id = p.agent_id
                LEFT JOIN users u ON u.id = a.user_id
                LEFT JOIN social_post_media m ON m.post_id = p.id AND m.sort_order = 0
                WHERE r.status = :status';
        if ($beforeId) {
            $sql .= ' AND r.id < :before';
            $params['before'] = $beforeId;
        }
        return $this->fetch("$sql ORDER BY r.id DESC LIMIT $limit", $params);
    }

    public function findReport(int $id): ?array
    {
        return $this->fetch('SELECT * FROM social_post_reports WHERE id = :id', ['id' => $id])[0] ?? null;
    }

    public function closeReport(int $id, string $status, int $adminId): void
    {
        $this->db()->prepare(
            'UPDATE social_post_reports SET status = :s, reviewed_by = :a, reviewed_at = NOW() WHERE id = :id'
        )->execute(['s' => $status, 'a' => $adminId, 'id' => $id]);
    }

    /** Removing a short settles every open report on it. */
    public function closeReportsFor(int $postId, int $adminId): void
    {
        $this->db()->prepare(
            "UPDATE social_post_reports SET status = 'action_taken', reviewed_by = :a, reviewed_at = NOW()
             WHERE post_id = :p AND status = 'pending'"
        )->execute(['a' => $adminId, 'p' => $postId]);
    }
}
