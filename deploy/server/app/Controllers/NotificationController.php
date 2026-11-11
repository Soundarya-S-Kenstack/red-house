<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Request;
use App\Repositories\NotificationRepository;

/**
 * Per-user notifications (all routes require auth).
 *  GET    /api/notifications              — list (paginated; ?unread=1, ?page, ?limit)
 *  GET    /api/notifications/unread-count — badge count
 *  PUT    /api/notifications/{id}/read    — mark one read
 *  PUT    /api/notifications/read-all     — mark all read
 *  DELETE /api/notifications/{id}         — delete one
 */
class NotificationController
{
    private NotificationRepository $repo;

    public function __construct()
    {
        $this->repo = new NotificationRepository();
    }

    public function index(Request $request): array
    {
        $q = $request->allQuery();
        $page = max(1, (int) ($q['page'] ?? 1));
        $limit = max(1, min((int) ($q['limit'] ?? 20), 100));
        $unreadOnly = ($q['unread'] ?? null) === '1';
        $offset = ($page - 1) * $limit;

        $rows = $this->repo->forUser((int) $request->userId, $limit, $offset, $unreadOnly);
        return [
            'data' => array_map([$this, 'present'], $rows),
            'meta' => [
                'page' => $page,
                'limit' => $limit,
                'unreadCount' => $this->repo->unreadCount((int) $request->userId),
            ],
        ];
    }

    public function unreadCount(Request $request): array
    {
        return ['unreadCount' => $this->repo->unreadCount((int) $request->userId)];
    }

    public function markRead(Request $request): array
    {
        $ok = $this->repo->markRead((int) $request->param('id'), (int) $request->userId);
        if (!$ok) {
            throw new ApiException('Notification not found or already read', 404);
        }
        return ['read' => true];
    }

    public function markAllRead(Request $request): array
    {
        return ['updated' => $this->repo->markAllRead((int) $request->userId)];
    }

    public function destroy(Request $request): array
    {
        $ok = $this->repo->deleteForUser((int) $request->param('id'), (int) $request->userId);
        if (!$ok) {
            throw new ApiException('Notification not found', 404);
        }
        return ['deleted' => true];
    }

    private function present(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'type' => $row['type'],
            'title' => $row['title'],
            'body' => $row['body'],
            'data' => $row['data'] ? json_decode($row['data'], true) : null,
            'readAt' => $row['read_at'],
            'createdAt' => $row['created_at'],
        ];
    }
}
