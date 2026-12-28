<?php

namespace App\Services;

use App\Core\ApiException;
use App\Core\Database;
use App\Core\Deferred;
use App\Core\ObjectStorage;
use App\Core\Uploads;
use App\Helpers\Str;
use App\Repositories\AgentRepository;
use App\Repositories\AuditLogRepository;
use App\Repositories\MasterLocationRepository;
use App\Repositories\NotificationRepository;
use App\Repositories\SocialPostRepository;

class ShortsService
{
    /** Shown as the poster of a short a Super Admin made. */
    private const RED_HOUSE = 'Red House';
    /** Newest listings of each kind offered to a Super Admin. */
    private const LISTING_CHOICES = 1000;
    public const PAGE = 10;
    /** Slightly over 60s: phones often record a few frames past the limit. */
    private const MAX_DURATION_MS = 61000;
    private const LIST_PAGE = 30;
    private const COMMENT_PAGE = 20;
    private const KINDS = ['property', 'project', 'product', 'service'];
    /** English and Tamil labels live in the client's lib/shorts.js. */
    public const CATEGORIES = ['sale', 'rent', 'service', 'product'];

    /** What a partner may upload for a short => its extension. */
    public const FILE_TYPES = ['video/mp4' => 'mp4', 'image/jpeg' => 'jpg', 'image/webp' => 'webp'];

    /** What a Super Admin may set => the statuses it can be set from. */
    private const MODERATION = [
        'published' => ['pending', 'rejected', 'removed'],
        'rejected' => ['pending'],
        'removed' => ['published', 'archived'],
    ];

    private SocialPostRepository $posts;

    public function __construct()
    {
        $this->posts = new SocialPostRepository();
    }

    // ---- Watching ------------------------------------------------------------

    /**
     * One page of the feed: shorts this viewer hasn't seen, newest first, then
     * the ones they had already seen when this visit started. The cursor
     * carries which part the page is in, so clients just pass it back.
     * With `agent`, one partner's shorts for their profile: plainly newest
     * first, larger pages, and totals on the first.
     */
    public function feed(array $query, ?int $userId, ?string $viewerKey): array
    {
        $category = (string) ($query['category'] ?? '');
        if ($category !== '' && !in_array($category, self::CATEGORIES, true)) {
            throw new ApiException('Unknown category', 422);
        }
        $filters = [
            'category' => $category,
            'districtId' => (int) ($query['district'] ?? 0),
            'cityId' => (int) ($query['city'] ?? 0),
            'areaId' => (int) ($query['area'] ?? 0),
            // An invalid id must match nothing, not show everyone's shorts.
            'agentId' => ($query['agent'] ?? '') === '' ? 0 : ((int) $query['agent'] ?: -1),
            'viewerKey' => $viewerKey,
        ];
        $agentId = $filters['agentId'];
        $limit = $agentId ? self::LIST_PAGE : self::PAGE;
        // The picker may know an area only by name (see areaId()). An unknown
        // name must match nothing, not quietly show the whole city.
        $locality = trim((string) ($query['locality'] ?? ''));
        if (!$filters['areaId'] && $locality !== '' && $filters['cityId']) {
            $area = (new MasterLocationRepository())->findAreaByName($filters['cityId'], $locality);
            $filters['areaId'] = (int) ($area['id'] ?? -1);
        }
        $cursor = $this->decodeCursor($query['cursor'] ?? null);
        $mode = $cursor['m'] ?? ($viewerKey ? 'new' : 'all');
        if ($agentId || !$viewerKey) {
            $mode = 'all';
        }
        $since = $cursor['s'] ?? time();
        $before = isset($cursor['t']) ? [$cursor['t'], $cursor['i']] : null;

        $rows = $this->posts->feed($filters + [
            'seen' => ['new' => false, 'seen' => true, 'all' => null][$mode],
            'since' => $since,
            'before' => $before,
        ], $userId, $limit);

        $next = null;
        if (count($rows) === $limit) {
            $last = end($rows);
            $next = ['m' => $mode, 's' => $since, 't' => $last['published_at'], 'i' => (int) $last['id']];
        } elseif ($mode === 'new') {
            $next = ['m' => 'seen', 's' => $since];
            if (!$rows) {
                // Nothing new: answer with seen shorts now, not an empty page.
                return $this->feed(['cursor' => $this->encodeCursor($next)] + $query, $userId, $viewerKey);
            }
        }
        $page = ['items' => array_map([$this, 'map'], $rows), 'nextCursor' => $this->encodeCursor($next)];
        return $agentId && !$before ? $page + ['totals' => $this->posts->agentLiveTotals($agentId)] : $page;
    }

    public function saved(int $userId, ?string $cursor): array
    {
        $c = $this->decodeCursor($cursor);
        $rows = $this->posts->saved($userId, isset($c['t']) ? [$c['t'], $c['i']] : null, self::PAGE);
        $last = count($rows) === self::PAGE ? end($rows) : null;
        return [
            'items' => array_map([$this, 'map'], $rows),
            'nextCursor' => $this->encodeCursor($last ? ['t' => $last['saved_at'], 'i' => (int) $last['id']] : null),
        ];
    }

    public function detail(string $publicId, ?int $userId, ?string $role): array
    {
        $row = $this->posts->findLive($publicId, $userId);
        if (!$row) {
            // Its owner and admins may preview a short that isn't public.
            $row = $this->posts->findAny($publicId, $userId);
            if (!$row || !$userId || ($role !== 'super_admin' && (int) $row['agent_user_id'] !== $userId)) {
                throw new ApiException('This short is no longer available', 404);
            }
        }
        return $this->map($row);
    }

    /** Who liked a short, latest first: name and photo only, never contact details. */
    public function likers(string $publicId, int $offset): array
    {
        $rows = $this->posts->likers($this->liveId($publicId), self::LIST_PAGE, $offset);
        return [
            'items' => array_map(fn ($r) => ['name' => $r['agency_name'] ?: $r['name'], 'avatar' => $r['avatar'], 'agentId' => $r['agent_id'] ? (int) $r['agent_id'] : null], $rows),
            'nextCursor' => count($rows) === self::LIST_PAGE ? $offset + self::LIST_PAGE : null,
        ];
    }

    public function react(string $what, string $publicId, int $userId, bool $on): array
    {
        $id = $this->liveId($publicId);
        Database::transaction(fn () => $this->posts->setReaction($what, $id, $userId, $on));
        return [
            $what === 'likes' ? 'liked' : 'saved' => $on,
            'count' => (int) ($this->posts->counters($id)["{$what}_count"] ?? 0),
        ];
    }

    /** @param array $views [{id, ms, done}] */
    public function recordViews(array $views, ?string $viewerKey, ?int $userId): array
    {
        if (!$viewerKey) {
            throw new ApiException('Viewer id is required', 422);
        }
        $byId = [];
        foreach (array_slice($views, 0, 20) as $view) {
            if (is_array($view) && is_string($view['id'] ?? null)) {
                $byId[$view['id']] = $view;
            }
        }
        foreach ($this->posts->liveIds(array_map('strval', array_keys($byId))) as $publicId => $id) {
            $view = $byId[$publicId];
            $ms = max(0, min(600000, (int) ($view['ms'] ?? 0)));
            Database::transaction(fn () => $this->posts->recordView($id, $viewerKey, $userId, $ms, !empty($view['done'])));
        }
        return ['recorded' => true];
    }

    public function share(string $publicId, ?int $userId, string $type): array
    {
        if (!in_array($type, ['whatsapp', 'copy_link', 'native', 'internal'], true)) {
            throw new ApiException('Unknown share type', 422);
        }
        $id = $this->liveId($publicId);
        Database::transaction(fn () => $this->posts->addShare($id, $userId, $type));
        return ['shared' => true];
    }

    public function report(string $publicId, int $userId, array $data): array
    {
        $reason = (string) ($data['reason'] ?? '');
        if (!in_array($reason, ['spam', 'misleading', 'inappropriate', 'fraud', 'other'], true)) {
            throw new ApiException('Please choose a reason', 422);
        }
        $new = $this->posts->report($this->liveId($publicId), $userId, $reason, $this->text($data['description'] ?? null, 1000, 'Details'));
        return ['reported' => true, 'alreadyReported' => !$new];
    }

    // ---- Comments ------------------------------------------------------------

    public function comments(string $publicId, ?int $parentId, ?int $cursor, ?int $userId, ?string $role): array
    {
        $post = $this->detailRow($publicId);
        $rows = $this->posts->comments((int) $post['id'], $parentId, $cursor, self::COMMENT_PAGE);
        return [
            'items' => array_map(fn ($c) => $this->mapComment($c, $post, $userId, $role), $rows),
            'nextCursor' => count($rows) === self::COMMENT_PAGE ? (int) end($rows)['id'] : null,
        ];
    }

    public function addComment(string $publicId, int $userId, ?string $role, array $data): array
    {
        $post = $this->detailRow($publicId);
        if (!$post['comments_enabled']) {
            throw new ApiException('Comments are turned off for this short', 403);
        }
        $text = $this->text($data['text'] ?? null, 1000, 'Comment');
        if ($text === null) {
            throw new ApiException('Please write a comment', 422);
        }
        $parentId = (int) ($data['parentId'] ?? 0) ?: null;

        $id = Database::transaction(function () use ($post, $userId, $parentId, $text) {
            if ($parentId) {
                $parent = $this->posts->lockComment($parentId);
                if (!$parent || $parent['status'] !== 'active' || (int) $parent['post_id'] !== (int) $post['id'] || $parent['parent_comment_id']) {
                    throw new ApiException('This comment can no longer be replied to', 422);
                }
            }
            return $this->posts->addComment((int) $post['id'], $userId, $parentId, $text);
        });
        return $this->mapComment($this->posts->comment($id), $post, $userId, $role);
    }

    /** The author deletes; the short's owner and admins hide. */
    public function removeComment(int $commentId, int $userId, ?string $role): array
    {
        return Database::transaction(function () use ($commentId, $userId, $role) {
            $found = $this->posts->comment($commentId);
            if (!$found) {
                throw new ApiException('Comment not found', 404);
            }
            // Parent first, the same order addComment() uses.
            if ($found['parent_comment_id']) {
                $this->posts->lockComment((int) $found['parent_comment_id']);
            }
            $comment = $this->posts->lockComment($commentId);
            $isAuthor = (int) $comment['user_id'] === $userId;
            if (!$isAuthor && $role !== 'super_admin' && !$this->ownsPost((int) $comment['post_id'], $userId)) {
                throw new ApiException('You can only delete your own comments', 403);
            }
            if ($comment['status'] === 'active') {
                $this->posts->hideComment($comment, $isAuthor ? 'deleted' : 'hidden');
            }
            return ['deleted' => true];
        });
    }

    private function ownsPost(int $postId, int $userId): bool
    {
        $post = $this->posts->find($postId);
        $agent = $post ? (new AgentRepository())->find((int) $post['agent_id']) : null;
        return $agent && (int) $agent['user_id'] === $userId;
    }

    // ---- Posting (Channel Partners) ------------------------------------------

    /** The signed-in user's live partner profile, or 403. */
    public function requireAgent(int $userId): array
    {
        $agent = (new AgentRepository())->findByUserId($userId);
        if (!$agent || !empty($agent['suspended'])) {
            throw new ApiException('Active Channel Partner account required', 403);
        }
        return $agent;
    }

    /** Posts a partner's short. It stays off the site until a Super Admin approves it. */
    public function create(int $userId, array $data): array
    {
        $agent = $this->requireAgent($userId);
        $publicId = $this->store($userId, $data, (int) $agent['id']);
        $short = $this->map($this->posts->findAny($publicId, $userId));
        $this->askApproval($short);
        return $short;
    }

    /** Posts a short as Red House, for any public listing. Live at once: a Super Admin made it. */
    public function createAsRedHouse(int $adminId, array $data, string $ip): array
    {
        if (!$this->posts->allowsRedHouse()) {
            throw new ApiException('Shorts by Red House need the v39 database update first', 503);
        }
        $publicId = $this->store($adminId, $data, null, function (int $id) use ($adminId, $ip) {
            $this->posts->publish($id);
            (new AuditLogRepository())->record($adminId, 'short.created', 'short', $id, null, ['status' => 'published'], $ip);
        });
        return $this->map($this->posts->findAny($publicId, $adminId));
    }

    /** What a Super Admin can choose from; keys as in GET /api/my-listings. */
    public function listingChoices(): array
    {
        return array_map(fn ($r) => [
            'listingKind' => $r['kind'],
            'id' => (int) $r['id'],
            'publicId' => $r['public_id'],
            'title' => $r['title'],
            'listingType' => $r['listing_type'],
            'wantedFor' => $r['wanted_for'],
            'district' => $r['district'],
            'city' => $r['city'],
            'locality' => $r['locality'],
        ], $this->posts->promotableListings(self::LISTING_CHOICES));
    }

    /**
     * Saves a new `pending` short and returns its public id. $agentId is null for
     * Red House. $afterSave gets the row id, inside the same transaction.
     */
    private function store(int $userId, array $data, ?int $agentId, ?callable $afterSave = null): string
    {
        $this->checkDuration($data);
        $post = $this->editable($data) + [
            'public_id' => Str::randomToken(8),
            'agent_id' => $agentId,
            'status' => 'pending',
        ];

        if (!empty($data['listingId'])) {
            $kind = (string) ($data['listingKind'] ?? '');
            if (!in_array($kind, self::KINDS, true)) {
                throw new ApiException('Unknown listing type', 422);
            }
            $listing = $this->posts->promotableListing($kind, (int) $data['listingId'], $agentId ? ['user' => $userId, 'agent' => $agentId] : null);
            if (!$listing) {
                throw new ApiException($agentId ? 'Choose one of your own active listings' : 'Choose an active listing', 422);
            }
            $post = [
                'creation_type' => 'existing_listing',
                'listing_type' => $kind,
                'listing_id' => (int) $listing['id'],
                'category' => $listing['category'],
                'district_id' => $listing['district_id'],
                'city_id' => $listing['city_id'],
                'area_id' => $listing['area_id'],
            ] + $post;
        } else {
            $post = ['creation_type' => 'new_promotion'] + $this->promotionDetails($data) + $post;
        }

        // Last, because on S3 this publishes the files.
        $media = $this->acceptMedia($data, $userId);
        Database::transaction(function () use ($post, $media, $afterSave) {
            $id = $this->posts->createWithMedia($post, $media);
            if ($afterSave) {
                $afterSave($id);
            }
        });
        return $post['public_id'];
    }

    private function checkDuration(array $data): void
    {
        $duration = (int) ($data['durationMs'] ?? 0);
        if ($duration <= 0 || $duration > self::MAX_DURATION_MS) {
            throw new ApiException('Shorts can be up to 60 seconds', 422);
        }
    }

    /** The uploaded video and cover in $data, as SocialPostRepository stores them. */
    private function acceptMedia(array $data, int $userId): array
    {
        $this->checkDuration($data);
        $video = $this->acceptFile($data['videoUrl'] ?? null, 'shorts', $userId)
            ?? throw new ApiException('Please upload a video', 422);
        $cover = $this->acceptFile($data['thumbnailUrl'] ?? null, 'shorts/covers', $userId);
        return [
            'path' => $video['url'],
            'thumb' => $cover['url'] ?? null,
            'ms' => (int) $data['durationMs'],
            'w' => min(65535, max(0, (int) ($data['width'] ?? 0))) ?: null,
            'h' => min(65535, max(0, (int) ($data['height'] ?? 0))) ?: null,
            'bytes' => $video['bytes'],
        ];
    }

    /** Edits a Red House short. Like posting one, it needs no approval. */
    public function updateAsRedHouse(string $publicId, int $adminId, array $data, string $ip): array
    {
        $row = $this->posts->findAny($publicId, $adminId);
        if (!$row || $row['agent_id'] !== null) {
            throw new ApiException('Short not found', 404);
        }
        $updates = $this->contentUpdates($row, $data);
        $media = $this->newMedia($row, $data, $adminId);
        $this->saveEdits($row, $updates, $media, function () use ($row, $updates, $media, $adminId, $ip) {
            $new = $updates + ($media ? ['video' => $media['path']] : []);
            $current = ['title' => $row['own_title'], 'price_min' => $row['own_price_min'], 'video' => $row['media_path']] + $row;
            (new AuditLogRepository())->record($adminId, 'short.updated', 'short', (int) $row['id'], array_intersect_key($current, $new), $new, $ip);
        });
        return $this->map($this->posts->findAny($publicId, $adminId));
    }

    private function contentUpdates(array $row, array $data): array
    {
        $updates = $this->editable($data);
        if ($row['listing_id'] === null && array_key_exists('title', $data)) {
            $updates += $this->promotionDetails($data);
        }
        return $updates;
    }

    /** The video that replaces the current one, or null when none was sent. */
    private function newMedia(array $row, array $data, int $userId): ?array
    {
        // The same file again is no change; replacing it would delete it.
        if (empty($data['videoUrl']) || $data['videoUrl'] === $row['media_path']) {
            return null;
        }
        return $this->acceptMedia($data, $userId);
    }

    private function saveEdits(array $row, array $updates, ?array $media, ?callable $afterSave = null): void
    {
        if (!$updates && !$media) {
            return;
        }
        Database::transaction(function () use ($row, $updates, $media, $afterSave) {
            if ($updates) {
                $this->posts->update((int) $row['id'], $updates);
            }
            if ($media) {
                $this->posts->replaceMedia((int) $row['id'], $media);
            }
            if ($afterSave) {
                $afterSave();
            }
        });
        if ($media) {
            $this->deleteFiles($row);
        }
    }

    public function update(string $publicId, int $userId, array $data): array
    {
        $row = $this->ownPost($publicId, $userId);
        $updates = $this->contentUpdates($row, $data);
        if (isset($data['status'])) {
            if ($row['status'] === 'removed') {
                throw new ApiException('This short was removed by Red House and can\'t be published again', 403);
            }
            if (!in_array($data['status'], ['published', 'archived'], true)) {
                throw new ApiException('Unknown status', 422);
            }
            // Only an approved short can be hidden and shown again, so hiding
            // one that is still waiting is not a way around approval.
            if (!in_array($row['status'], ['published', 'archived'], true)) {
                throw new ApiException('This short needs Red House approval first', 403);
            }
            $updates['status'] = $data['status'];
        }
        // A Super Admin approved what they saw: changed content needs approval
        // again, and so does a rejected short once its partner saves it.
        $media = $this->newMedia($row, $data, $userId);
        $resubmitted = (($updates || $media) && $row['status'] === 'rejected')
            || (in_array($row['status'], ['published', 'archived'], true) && ($media || $this->contentChanged($row, $updates)));
        if ($resubmitted) {
            $updates = ['status' => 'pending', 'review_note' => null] + $updates;
        }
        $this->saveEdits($row, $updates, $media);
        $short = $this->map($this->posts->findAny($publicId, $userId));
        if ($resubmitted) {
            $this->askApproval($short);
        }
        return $short;
    }

    private function contentChanged(array $row, array $updates): bool
    {
        $current = ['title' => $row['own_title'], 'price_min' => $row['own_price_min']] + $row;
        foreach (['caption', 'title', 'category', 'price_min', 'district_id', 'city_id', 'area_id'] as $field) {
            if (array_key_exists($field, $updates) && (string) $updates[$field] !== (string) $current[$field]) {
                return true;
            }
        }
        return false;
    }

    private function askApproval(array $short): void
    {
        (new NotificationRepository())->pushToSuperAdmins(
            'short_pending',
            'A short is waiting for approval',
            mb_substr($short['agent']['name'] . ': ' . ($short['title'] ?: $short['caption'] ?: 'Untitled'), 0, 500),
            ['shortId' => $short['id']]
        );
    }

    public function delete(string $publicId, int $userId): array
    {
        $row = $this->ownPost($publicId, $userId);
        $this->posts->softDelete((int) $row['id']);
        $this->deleteFiles($row);
        return ['deleted' => true];
    }

    /** Deletes a saved short's video and cover. Red House shorts can hold any Super Admin's upload. */
    private function deleteFiles(array $row): void
    {
        foreach (['shorts' => $row['media_path'], 'shorts/covers' => $row['thumbnail_path']] as $folder => $url) {
            if (preg_match('~/u(\d+)-[^/]+$~', (string) $url, $m)) {
                $this->deleteFile($url, $folder, (int) $m[1]);
            }
        }
    }

    public function mine(int $userId, ?int $before): array
    {
        $agent = $this->requireAgent($userId);
        $page = $this->idPage($this->posts->forAgent((int) $agent['id'], $before, self::LIST_PAGE));
        // The profile header's numbers; later pages don't need them again.
        return $before ? $page : $page + ['totals' => $this->posts->agentTotals((int) $agent['id'])];
    }

    private function ownPost(string $publicId, int $userId): array
    {
        $this->requireAgent($userId);
        $row = $this->posts->findAny($publicId, $userId);
        if (!$row || (int) $row['agent_user_id'] !== $userId) {
            throw new ApiException('Short not found', 404);
        }
        return $row;
    }

    /** Fields a partner may change on any short; only those sent. */
    private function editable(array $data): array
    {
        $out = [];
        if (array_key_exists('caption', $data)) {
            $out['caption'] = $this->text($data['caption'], 2200, 'Caption');
            preg_match_all('/#[\p{L}\p{M}\p{N}_]+/u', (string) $out['caption'], $tags);
            $out['hashtags'] = mb_substr(implode(' ', array_unique($tags[0])), 0, 500) ?: null;
        }
        if (array_key_exists('commentsEnabled', $data)) {
            $out['comments_enabled'] = $data['commentsEnabled'] ? 1 : 0;
        }
        return $out;
    }

    private function promotionDetails(array $data): array
    {
        $title = $this->text($data['title'] ?? null, 200, 'Title');
        if ($title === null) {
            throw new ApiException('Title is required', 422);
        }
        if (!in_array($data['category'] ?? '', self::CATEGORIES, true)) {
            throw new ApiException('Please choose a category', 422);
        }
        $price = static function ($value): ?int {
            if ($value === null || $value === '') {
                return null;
            }
            if (!is_numeric($value) || $value < 0 || $value > 1e13) {
                throw new ApiException('Enter a valid price', 422);
            }
            return (int) $value;
        };
        $district = (int) ($data['districtId'] ?? 0);
        $city = (int) ($data['cityId'] ?? 0);
        $stmt = Database::connection()->prepare('SELECT id FROM cities WHERE id = :c AND district_id = :d AND deleted_at IS NULL');
        $stmt->execute(['c' => $city, 'd' => $district]);
        if (!$stmt->fetchColumn()) {
            throw new ApiException('Please choose a district and city', 422);
        }
        return [
            'title' => $title,
            'category' => $data['category'],
            'price_min' => $price($data['price'] ?? null),
            'district_id' => $district,
            'city_id' => $city,
            'area_id' => $this->areaId($city, $data),
        ];
    }

    /**
     * The picker sends an id for areas in the master list, or only a name for
     * ones it found on the map; those are added, as the listing forms do.
     */
    private function areaId(int $cityId, array $data): ?int
    {
        $name = $this->text($data['locality'] ?? null, 100, 'Area');
        if ($name === null) {
            return null;
        }
        $locations = new MasterLocationRepository();
        $area = $locations->findAreaByName($cityId, $name);
        return (int) ($area['id'] ?? $locations->insertArea($cityId, $name));
    }

    private function text(mixed $value, int $max, string $label): ?string
    {
        $value = is_string($value) ? trim($value) : '';
        if (mb_strlen($value) > $max) {
            throw new ApiException("$label must be at most $max characters", 422);
        }
        return $value === '' ? null : $value;
    }

    public static function maxBytes(string $mime): int
    {
        return ($mime === 'video/mp4' ? 20 : 5) * 1024 * 1024;
    }

    /**
     * Checks a file this user uploaded and returns its public URL and size, or
     * null when there is no such file. $ref is what the upload gave the browser:
     * a key in S3's incoming folder, or the URL of a file on this server.
     */
    private function acceptFile(mixed $ref, string $folder, int $userId): ?array
    {
        if (!is_string($ref) || !str_starts_with($ref, ObjectStorage::INCOMING)) {
            $path = $this->uploadedFile($ref, $folder, $userId);
            return $path ? ['url' => $ref, 'bytes' => filesize($path) ?: null] : null;
        }
        $name = substr($ref, strlen(ObjectStorage::INCOMING));
        if (!ObjectStorage::enabled() || !$this->ownsFileName($name, $userId)) {
            return null;
        }
        $file = ObjectStorage::inspect($ref);
        $allowed = $folder === 'shorts' ? ['video/mp4'] : ['image/jpeg', 'image/webp'];
        // The form limits the size too; only the file itself proves its type.
        if (!$file || !in_array($file['mime'], $allowed, true) || $file['bytes'] > self::maxBytes($file['mime'])) {
            return null;
        }
        $key = "$folder/$name";
        ObjectStorage::copy($ref, $key, $file['mime'], $file['etag']);
        Deferred::run(fn () => ObjectStorage::delete($ref));
        return ['url' => ObjectStorage::url($key), 'bytes' => $file['bytes']];
    }

    private function deleteFile(mixed $url, string $folder, int $userId): void
    {
        if ($path = $this->uploadedFile($url, $folder, $userId)) {
            @unlink($path);
            return;
        }
        if (!is_string($url) || !ObjectStorage::enabled()) {
            return;
        }
        $name = basename($url);
        if ($this->ownsFileName($name, $userId) && $url === ObjectStorage::url("$folder/$name")) {
            Deferred::run(fn () => ObjectStorage::delete("$folder/$name"));
        }
    }

    /**
     * Path on disk of a file this user uploaded to $folder, or null. Upload
     * names start with the uploader's id, so nobody can publish, or delete,
     * a file that belongs to someone else.
     */
    private function uploadedFile(mixed $url, string $folder, int $userId): ?string
    {
        $prefix = Uploads::url($folder, '');
        if (!is_string($url) || !str_starts_with($url, $prefix)) {
            return null;
        }
        $name = substr($url, strlen($prefix));
        if (!$this->ownsFileName($name, $userId)) {
            return null;
        }
        $path = Uploads::dir($folder) . '/' . $name;
        return is_file($path) ? $path : null;
    }

    private function ownsFileName(string $name, int $userId): bool
    {
        return (bool) preg_match('/^u' . $userId . '-\d{8}-[0-9a-f]{16}\.(mp4|jpg|webp)$/D', $name);
    }

    // ---- Moderation (Super Admin) --------------------------------------------

    public function adminList(?string $status, ?int $before): array
    {
        if ($status && !in_array($status, ['pending', 'published', 'rejected', 'archived', 'removed'], true)) {
            throw new ApiException('Unknown status', 422);
        }
        return $this->idPage($this->posts->forAdmin($status ?: null, $before, self::LIST_PAGE));
    }

    /**
     * Approve or reject a waiting short, remove a live one, or put a removed one back.
     * $videoUrl is the video the admin's list showed: a partner can replace it
     * meanwhile, and one nobody has watched must not go live.
     */
    public function moderate(string $publicId, string $status, int $adminId, string $ip, mixed $note = null, mixed $videoUrl = null): array
    {
        if (!isset(self::MODERATION[$status])) {
            throw new ApiException('Unknown status', 422);
        }
        $row = $this->posts->findAny($publicId);
        if (!$row) {
            throw new ApiException('Short not found', 404);
        }
        if (!in_array($row['status'], self::MODERATION[$status], true)
            || ($status === 'published' && $videoUrl !== null && $videoUrl !== $row['media_path'])) {
            throw new ApiException('This short has changed since you opened the list. Please refresh.', 409);
        }
        $note = $status === 'published' ? null : $this->text($note, 500, 'Remarks');
        if ($status !== 'published' && $note === null) {
            throw new ApiException('Please write remarks, so the partner knows why', 422);
        }
        Database::transaction(function () use ($row, $status, $note, $adminId, $ip) {
            $id = (int) $row['id'];
            if ($status === 'published') {
                $this->posts->publish($id);
            } else {
                $this->posts->update($id, ['status' => $status, 'review_note' => $note]);
            }
            if ($status === 'removed') {
                $this->posts->closeReportsFor($id, $adminId);
            }
            (new AuditLogRepository())->record($adminId, "short.$status", 'short', $id, ['status' => $row['status']], array_filter(['status' => $status, 'remarks' => $note]), $ip);
        });
        $short = $this->map($this->posts->findAny($publicId));
        (new WhatsAppService())->notifyShortReviewed($short, $row['status'] === 'removed' ? 'restored' : $status, $note);
        return $short;
    }

    public function reports(string $status, ?int $before): array
    {
        if (!in_array($status, ['pending', 'dismissed', 'action_taken'], true)) {
            throw new ApiException('Unknown status', 422);
        }
        $rows = $this->posts->reports($status, $before, self::LIST_PAGE);
        return [
            'items' => array_map(fn ($r) => [
                'id' => (int) $r['id'],
                'reason' => $r['reason'],
                'description' => $r['description'],
                'status' => $r['status'],
                'createdAt' => date('c', (int) $r['created_ts']),
                'reporter' => $r['reporter'],
                'short' => [
                    'id' => $r['public_id'],
                    'title' => $r['title'] ?: $r['caption'],
                    'status' => $r['deleted_at'] ? 'deleted' : $r['post_status'],
                    'agentId' => $r['agent_id'] !== null ? (int) $r['agent_id'] : null,
                    'agentName' => $r['agent_id'] !== null ? $r['agent_name'] : self::RED_HOUSE,
                    'poster' => $r['thumbnail_path'],
                    'videoUrl' => $r['media_path'],
                ],
            ], $rows),
            'nextCursor' => count($rows) === self::LIST_PAGE ? (int) end($rows)['id'] : null,
        ];
    }

    public function dismissReport(int $id, int $adminId): array
    {
        if (!$this->posts->findReport($id)) {
            throw new ApiException('Report not found', 404);
        }
        $this->posts->closeReport($id, 'dismissed', $adminId);
        return ['dismissed' => true];
    }

    // ---- Shared --------------------------------------------------------------

    private function liveId(string $publicId): int
    {
        return $this->posts->liveIds([$publicId])[$publicId]
            ?? throw new ApiException('This short is no longer available', 404);
    }

    private function detailRow(string $publicId): array
    {
        return $this->posts->findLive($publicId, null)
            ?? throw new ApiException('This short is no longer available', 404);
    }

    private function idPage(array $rows): array
    {
        return [
            'items' => array_map([$this, 'map'], $rows),
            'nextCursor' => count($rows) === self::LIST_PAGE ? (int) end($rows)['id'] : null,
        ];
    }

    private function encodeCursor(?array $cursor): ?string
    {
        return $cursor ? rtrim(strtr(base64_encode(json_encode($cursor)), '+/', '-_'), '=') : null;
    }

    private function decodeCursor(mixed $cursor): array
    {
        if (!is_string($cursor) || $cursor === '') {
            return [];
        }
        $c = json_decode((string) base64_decode(strtr($cursor, '-_', '+/')), true);
        $valid = is_array($c)
            && in_array($c['m'] ?? 'all', ['new', 'seen', 'all'], true)
            && (!isset($c['s']) || is_int($c['s']))
            && (!isset($c['t']) || (is_string($c['t']) && preg_match('/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/', $c['t']) && is_int($c['i'] ?? null)));
        if (!$valid) {
            throw new ApiException('Invalid cursor', 422);
        }
        return $c;
    }

    /** What a listing short shows as its price, by listing type. */
    private function price(array $r): ?array
    {
        $make = static fn ($min, $max = null, string $label = '', string $suffix = ''): ?array =>
            (int) $min > 0 || (int) $max > 0
                ? ['min' => (int) $min ?: null, 'max' => (int) $max ?: null, 'label' => $label, 'suffix' => $suffix]
                : null;

        if ($r['listing_type'] === null) {
            return $make($r['own_price_min'], $r['own_price_max'], '', $r['category'] === 'rent' ? '/month' : '');
        }
        return match ($r['property_type'] ?? $r['listing_type']) {
            'wanted' => $make($r['budget_min'], $r['budget_max'], 'Budget'),
            'rent' => $r['rent_or_lease'] === 'lease' ? $make($r['lease_deposit'], null, 'Lease') : $make($r['monthly_rent'], null, '', '/month'),
            'pg' => $make($r['monthly_rent'], null, 'From', '/month'),
            'jv', 'service' => null,
            'project' => $make($r['listing_price_min'], $r['listing_price_max'])
                ?? $make($r['unit_price'], null, '', '/' . str_replace(['per_', '_'], ['', ' '], (string) ($r['listing_price_unit'] ?: 'unit'))),
            default => $make($r['listing_price_min'], $r['listing_price_max']),
        };
    }

    private function map(array $r): array
    {
        return [
            'id' => $r['public_id'],
            'cursorId' => (int) $r['id'],
            'category' => $r['category'],
            'title' => $r['listing_title'] ?? $r['own_title'],
            'caption' => $r['caption'],
            'price' => $this->price($r),
            'location' => implode(', ', array_unique(array_filter([$r['area_name'], $r['city_name'], $r['district_name']]))) ?: null,
            'districtId' => $r['district_id'] !== null ? (int) $r['district_id'] : null,
            'cityId' => $r['city_id'] !== null ? (int) $r['city_id'] : null,
            'locality' => $r['area_name'],
            'listing' => $r['listing_slug'] ? ['kind' => $r['listing_type'], 'slug' => $r['listing_slug']] : null,
            'isPromotion' => $r['listing_type'] === null,
            // id null: Red House itself. The client adds its logo and phone number.
            'agent' => $r['agent_id'] === null ? ['id' => null, 'name' => self::RED_HOUSE, 'avatar' => null, 'phone' => null] : [
                'id' => (int) $r['agent_id'],
                'name' => $r['agency_name'] ?: $r['agent_name'],
                'avatar' => $r['agent_avatar'],
                'phone' => $r['agent_phone'],
            ],
            'video' => [
                'source' => $r['source_type'],
                'url' => $r['media_path'],
                'poster' => $r['thumbnail_path'],
                'durationMs' => (int) $r['duration_ms'],
                'width' => (int) $r['width'],
                'height' => (int) $r['height'],
            ],
            'counts' => [
                'views' => (int) $r['views_count'],
                'likes' => (int) $r['likes_count'],
                'comments' => (int) $r['comments_count'],
                'shares' => (int) $r['shares_count'],
            ],
            'liked' => (bool) $r['liked'],
            'saved' => (bool) $r['saved'],
            'commentsEnabled' => (bool) $r['comments_enabled'],
            'status' => $r['status'],
            'reviewNote' => $r['review_note'],
            'publishedAt' => date('c', (int) $r['published_ts']),
        ];
    }

    private function mapComment(array $c, array $post, ?int $userId, ?string $role): array
    {
        return [
            'id' => (int) $c['id'],
            'text' => $c['comment_text'],
            'author' => ['name' => $c['name'], 'avatar' => $c['avatar'], 'isOwner' => (int) $c['user_id'] === (int) $post['agent_user_id']],
            'replies' => (int) $c['replies_count'],
            'createdAt' => date('c', (int) $c['created_ts']),
            'canDelete' => $userId && ($role === 'super_admin' || in_array($userId, [(int) $c['user_id'], (int) $post['agent_user_id']], true)),
        ];
    }
}
