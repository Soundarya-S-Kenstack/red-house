<?php

namespace App\Services;

use App\Core\ApiException;
use App\Repositories\AdminRepository;
use App\Repositories\AgentRepository;
use App\Repositories\AuditLogRepository;
use App\Repositories\EnquiryRepository;
use App\Repositories\NotificationRepository;
use App\Repositories\PermissionRepository;
use App\Repositories\ProductRepository;
use App\Repositories\ProjectRepository;
use App\Repositories\PropertyRepository;
use App\Repositories\ServiceRepository;
use App\Repositories\UserRepository;

/**
 * Super Admin operations: moderation (approve/reject/feature/delete any
 * listing), user & agent management, and dashboard analytics. Every mutation
 * is recorded to audit_logs, and owners are notified of moderation decisions.
 */
class AdminService
{
    private AdminRepository $admin;
    private AuditLogRepository $audit;
    private NotificationRepository $notifications;
    private UserRepository $users;
    private AgentRepository $agents;
    private EnquiryRepository $enquiries;

    public function __construct()
    {
        $this->admin = new AdminRepository();
        $this->audit = new AuditLogRepository();
        $this->notifications = new NotificationRepository();
        $this->users = new UserRepository();
        $this->agents = new AgentRepository();
        $this->enquiries = new EnquiryRepository();
    }

    /** Resolve the concrete repository for a listing kind. */
    private function repoFor(string $kind)
    {
        return match ($kind) {
            'property' => new PropertyRepository(),
            'project'  => new ProjectRepository(),
            'product'  => new ProductRepository(),
            'service'  => new ServiceRepository(),
            default    => throw new ApiException('Unknown listing kind: ' . $kind, 422),
        };
    }

    private function titleOf(string $kind, array $row): string
    {
        return $kind === 'service' ? ($row['business_name'] ?? 'listing') : ($row['title'] ?? 'listing');
    }

    // ---- Dashboard ----------------------------------------------------------

    public function dashboard(): array
    {
        return $this->admin->dashboardStats();
    }

    // ---- Moderation queue ---------------------------------------------------

    public function listings(?string $kind, ?string $status, int $page, int $limit): array
    {
        $limit = max(1, min($limit, 100));
        $offset = ($page - 1) * $limit;
        $rows = $this->admin->listings($kind, $status, $limit, $offset);
        return [
            'data' => array_map(fn($r) => [
                'kind' => $r['kind'],
                'id' => (int) $r['id'],
                'uuid' => $r['uuid'],
                'publicId' => $r['public_id'] ?? null,
                'slug' => $r['slug'],
                'title' => $r['title'],
                'status' => $r['status'],
                'ownerId' => (int) $r['user_id'],
                'ownerName' => $r['owner_name'],
                'moderatedAt' => $r['moderated_at'],
                'createdAt' => $r['created_at'],
            ], $rows),
            'meta' => ['page' => $page, 'limit' => $limit],
        ];
    }

    // ---- Republish / Unpublish / Feature / Delete ---------------------------
    //
    // Listings go live on submit, so these are no longer an approval gate:
    // `approve` puts a taken-down listing back on the site and `reject`
    // removes a live one. The route names are kept for API compatibility.

    public function approve(string $kind, int $id, int $adminId, string $ip): array
    {
        return $this->moderate($kind, $id, 'active', null, $adminId, $ip);
    }

    public function reject(string $kind, int $id, ?string $reason, int $adminId, string $ip): array
    {
        return $this->moderate($kind, $id, 'rejected', $reason, $adminId, $ip);
    }

    private function moderate(string $kind, int $id, string $newStatus, ?string $reason, int $adminId, string $ip): array
    {
        $repo = $this->repoFor($kind);
        $row = $repo->find($id);
        if (!$row) {
            throw new ApiException(ucfirst($kind) . ' not found', 404);
        }

        $update = [
            'status' => $newStatus,
            'moderated_by' => $adminId,
            'moderated_at' => date('Y-m-d H:i:s'),
        ];
        if (array_key_exists('rejection_reason', $row)) {
            $update['rejection_reason'] = $newStatus === 'rejected' ? $reason : null;
        }
        $repo->update($id, $update);

        $this->audit->record(
            $adminId,
            $newStatus === 'active' ? 'listing.approve' : 'listing.reject',
            $kind,
            $id,
            ['status' => $row['status']],
            ['status' => $newStatus, 'reason' => $reason],
            $ip
        );

        // Notify the owner of the decision.
        $title = $this->titleOf($kind, $row);
        if ($newStatus === 'active') {
            $this->notifications->push(
                (int) $row['user_id'],
                'listing_approved',
                'Your listing is now live',
                '"' . $title . '" is visible on the site again.',
                ['kind' => $kind, 'id' => $id]
            );
        } else {
            $this->notifications->push(
                (int) $row['user_id'],
                'listing_rejected',
                'Your listing was unpublished',
                '"' . $title . '" was removed from the site by an admin'
                    . ($reason ? ': ' . $reason : '') . '. Edit it and contact support to restore it.',
                ['kind' => $kind, 'id' => $id, 'reason' => $reason]
            );
        }

        return ['kind' => $kind, 'id' => $id, 'status' => $newStatus];
    }

    public function setFeatured(string $kind, int $id, bool $featured, int $adminId, string $ip): array
    {
        $repo = $this->repoFor($kind);
        $row = $repo->find($id);
        if (!$row) {
            throw new ApiException(ucfirst($kind) . ' not found', 404);
        }
        $repo->update($id, ['featured' => $featured ? 1 : 0]);
        $this->audit->record($adminId, 'listing.feature', $kind, $id,
            ['featured' => (int) ($row['featured'] ?? 0)], ['featured' => $featured ? 1 : 0], $ip);
        return ['kind' => $kind, 'id' => $id, 'featured' => $featured];
    }

    public function deleteListing(string $kind, int $id, int $adminId, string $ip): array
    {
        $repo = $this->repoFor($kind);
        $row = $repo->find($id);
        if (!$row) {
            throw new ApiException(ucfirst($kind) . ' not found', 404);
        }
        $repo->delete($id); // soft delete
        $this->audit->record($adminId, 'listing.delete', $kind, $id, ['status' => $row['status']], null, $ip);
        return ['kind' => $kind, 'id' => $id, 'deleted' => true];
    }

    // ---- Users --------------------------------------------------------------

    public function users(?string $search, ?string $status, int $page, int $limit): array
    {
        $limit = max(1, min($limit, 100));
        $offset = ($page - 1) * $limit;
        return [
            'data' => array_map(fn($u) => [
                'id' => (int) $u['id'],
                'uuid' => $u['uuid'],
                'name' => $u['name'],
                'email' => $u['email'],
                'phone' => $u['phone'],
                'role' => $u['role'],
                'status' => $u['status'],
                'createdAt' => $u['created_at'],
            ], $this->admin->users($search, $status, $limit, $offset)),
            'meta' => ['page' => $page, 'limit' => $limit],
        ];
    }

    public function setUserStatus(int $userId, string $status, int $adminId, string $ip): array
    {
        if (!in_array($status, ['active', 'suspended'], true)) {
            throw new ApiException('Status must be active or suspended', 422);
        }
        $user = $this->users->find($userId);
        if (!$user) {
            throw new ApiException('User not found', 404);
        }
        if ((int) $user['role_id'] === 1) {
            throw new ApiException('Cannot change status of a super admin', 403);
        }
        $this->users->update($userId, ['status' => $status]);
        $this->audit->record($adminId, 'user.status', 'user', $userId,
            ['status' => $user['status']], ['status' => $status], $ip);
        return ['id' => $userId, 'status' => $status];
    }

    // ---- Agents -------------------------------------------------------------

    public function agents(?string $search, int $page, int $limit): array
    {
        $limit = max(1, min($limit, 100));
        $offset = ($page - 1) * $limit;
        return [
            'data' => array_map(fn($a) => [
                'id' => (int) $a['id'],
                'userId' => (int) $a['user_id'],
                'name' => $a['name'],
                'agencyName' => $a['agency_name'],
                'specialization' => $a['specialization'],
                'email' => $a['email'],
                'phone' => $a['phone'],
                'rating' => (float) $a['rating'],
                'listingsCount' => (int) $a['listings_count'],
                'verified' => (bool) $a['verified'],
                'suspended' => (bool) $a['suspended'],
                'userStatus' => $a['user_status'],
                'createdAt' => $a['created_at'],
            ], $this->admin->agents($search, $limit, $offset)),
            'meta' => ['page' => $page, 'limit' => $limit],
        ];
    }

    public function getAgent(int $agentId): array
    {
        $agent = $this->agents->findWithUser($agentId);
        if (!$agent) {
            throw new ApiException('Agent not found', 404);
        }
        return [
            'id' => (int) $agent['id'],
            'userId' => (int) $agent['user_id'],
            'name' => $agent['name'],
            'agencyName' => $agent['agency_name'],
            'specialization' => $agent['specialization'],
            'email' => $agent['email'],
            'phone' => $agent['phone'],
            'bio' => $agent['bio'] ?? null,
            'city' => $agent['city'] ?? null,
            'rating' => (float) ($agent['rating'] ?? 0),
            'verified' => (bool) $agent['verified'],
            'suspended' => (bool) $agent['suspended'],
        ];
    }

    public function createAgent(array $data, int $adminId, string $ip): array
    {
        // Admin-created agents must be attached to an existing user row. Accept
        // either an existing userId or an email/phone we can resolve.
        $userId = isset($data['userId']) ? (int) $data['userId'] : 0;
        if (!$userId && !empty($data['email'])) {
            $u = (new \App\Repositories\UserRepository())->findBy('email', $data['email']);
            if ($u) $userId = (int) $u['id'];
        }
        if (!$userId) {
            throw new ApiException('Provide userId or an existing user email to attach the agent to', 422);
        }
        if ($this->agents->findByUserId($userId)) {
            throw new ApiException('This user already has an agent profile', 409);
        }
        $row = [
            'user_id'        => $userId,
            'name'           => trim((string) $data['name']),
            'agency_name'    => $data['agencyName'] ?? null,
            'specialization' => $data['specialization'] ?? null,
            'phone'          => $data['phone'] ?? null,
            'email'          => $data['email'] ?? null,
            'bio'            => $data['bio'] ?? null,
            'city'           => $data['city'] ?? null,
            'verified'       => !empty($data['verified']) ? 1 : 0,
            'suspended'      => !empty($data['suspended']) ? 1 : 0,
        ];
        $id = $this->agents->insert($row);
        $this->audit->record($adminId, 'agent.create', 'agent', $id, null, $row, $ip);
        return $this->getAgent($id);
    }

    public function updateAgent(int $agentId, array $data, int $adminId, string $ip): array
    {
        $agent = $this->agents->find($agentId);
        if (!$agent) {
            throw new ApiException('Agent not found', 404);
        }
        $update = [];
        foreach ([
            'name' => 'name', 'agencyName' => 'agency_name', 'specialization' => 'specialization',
            'phone' => 'phone', 'email' => 'email', 'bio' => 'bio', 'city' => 'city',
        ] as $in => $col) {
            if (array_key_exists($in, $data)) $update[$col] = $data[$in];
        }
        if (array_key_exists('verified', $data))  $update['verified'] = !empty($data['verified']) ? 1 : 0;
        if (array_key_exists('suspended', $data)) $update['suspended'] = !empty($data['suspended']) ? 1 : 0;
        if ($update === []) {
            throw new ApiException('Nothing to update', 422);
        }
        $this->agents->update($agentId, $update);
        $this->audit->record($adminId, 'agent.update', 'agent', $agentId, $agent, $update, $ip);
        return $this->getAgent($agentId);
    }

    public function deleteAgent(int $agentId, int $adminId, string $ip): array
    {
        $agent = $this->agents->find($agentId);
        if (!$agent) {
            throw new ApiException('Agent not found', 404);
        }
        $this->agents->delete($agentId);
        $this->audit->record($adminId, 'agent.delete', 'agent', $agentId, $agent, null, $ip);
        return ['deleted' => true];
    }

    public function setAgentFlags(int $agentId, ?bool $verified, ?bool $suspended, int $adminId, string $ip): array
    {
        $agent = $this->agents->find($agentId);
        if (!$agent) {
            throw new ApiException('Agent not found', 404);
        }
        $update = [];
        if ($verified !== null) {
            $update['verified'] = $verified ? 1 : 0;
        }
        if ($suspended !== null) {
            $update['suspended'] = $suspended ? 1 : 0;
        }
        if ($update === []) {
            throw new ApiException('Nothing to update (send verified and/or suspended)', 422);
        }
        $this->agents->update($agentId, $update);
        $this->audit->record($adminId, 'agent.flags', 'agent', $agentId,
            ['verified' => (int) $agent['verified'], 'suspended' => (int) $agent['suspended']], $update, $ip);
        return array_merge(['id' => $agentId], $update);
    }

    // ---- Enquiries (platform-wide) -----------------------------------------

    public function enquiries(?string $status, int $page, int $limit): array
    {
        $limit = max(1, min($limit, 100));
        $offset = ($page - 1) * $limit;
        $rows = $this->enquiries->allWithListing($limit, $offset, $status);
        return [
            'data' => array_map(fn($r) => [
                'id' => (int) $r['id'],
                'listingType' => $r['listing_type'],
                'listingId' => (int) $r['listing_id'],
                'listingTitle' => $r['listing_title'],
                'listingSlug' => $r['listing_slug'],
                'ownerName' => $r['owner_name'],
                'name' => $r['name'],
                'phone' => $r['phone'],
                'email' => $r['email'],
                'message' => $r['message'],
                'status' => $r['status'],
                'createdAt' => $r['created_at'],
            ], $rows),
            'meta' => ['page' => $page, 'limit' => $limit],
        ];
    }

    // ---- Audit log & permissions -------------------------------------------

    public function auditTrail(?string $entityType, int $page, int $limit): array
    {
        $limit = max(1, min($limit, 100));
        $offset = ($page - 1) * $limit;
        $rows = $this->audit->paginate($limit, $offset, $entityType);
        return [
            'data' => array_map(fn($r) => [
                'id' => (int) $r['id'],
                'actorId' => $r['actor_id'] !== null ? (int) $r['actor_id'] : null,
                'actorName' => $r['actor_name'],
                'action' => $r['action'],
                'entityType' => $r['entity_type'],
                'entityId' => $r['entity_id'] !== null ? (int) $r['entity_id'] : null,
                'oldValues' => $r['old_values'] ? json_decode($r['old_values'], true) : null,
                'newValues' => $r['new_values'] ? json_decode($r['new_values'], true) : null,
                'createdAt' => $r['created_at'],
            ], $rows),
            'meta' => ['page' => $page, 'limit' => $limit],
        ];
    }

    public function permissions(): array
    {
        return (new PermissionRepository())->grouped();
    }
}
