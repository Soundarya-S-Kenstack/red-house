<?php

namespace App\Services;

use App\Core\ApiException;
use App\Repositories\ActivityLogRepository;
use App\Repositories\EnquiryRepository;
use App\Repositories\NotificationRepository;

/**
 * Enquiries / Leads. A buyer/tenant submits a contact form against a property
 * or project; the enquiry is stored and the listing owner (agent) is notified
 * so it shows up on their Leads screen.
 */
class EnquiryService
{
    private EnquiryRepository $enquiries;
    private NotificationRepository $notifications;
    private ActivityLogRepository $activityLog;

    public function __construct()
    {
        $this->enquiries = new EnquiryRepository();
        $this->notifications = new NotificationRepository();
        $this->activityLog = new ActivityLogRepository();
    }

    public function create(array $data, ?int $userId, string $ip): array
    {
        $listingType = $data['listingType'] === 'project' ? 'project' : 'property';
        $listingId = (int) $data['listingId'];

        $ownerId = $this->enquiries->ownerOfListing($listingType, $listingId);
        if ($ownerId === null) {
            throw new ApiException('Listing not found', 404);
        }

        $id = $this->enquiries->insert([
            'listing_type' => $listingType,
            'listing_id' => $listingId,
            'user_id' => $userId,
            'name' => trim((string) $data['name']),
            'phone' => trim((string) $data['phone']),
            'email' => isset($data['email']) ? trim((string) $data['email']) : null,
            'message' => isset($data['message']) ? mb_substr((string) $data['message'], 0, 500) : null,
            'status' => 'new',
        ]);

        // Notify the listing owner (don't self-notify if they enquire on their own).
        if ($ownerId !== $userId) {
            $this->notifications->push(
                $ownerId,
                'enquiry',
                'New enquiry received',
                $data['name'] . ' is interested in your listing.',
                ['enquiry_id' => $id, 'listing_type' => $listingType, 'listing_id' => $listingId]
            );
        }

        $this->activityLog->log($userId, 'enquiry_create', $listingType, $listingId, [], $ip);

        return ['id' => $id, 'status' => 'new'];
    }

    /** Leads against the current user's listings (agent Leads screen). */
    public function forOwner(int $ownerId, int $page, int $limit, ?string $status): array
    {
        $limit = max(1, min($limit, 100));
        $offset = ($page - 1) * $limit;
        $rows = $this->enquiries->forOwner($ownerId, $limit, $offset, $status);
        $total = $this->enquiries->countForOwner($ownerId, $status);

        return [
            'data' => array_map([$this, 'present'], $rows),
            'meta' => ['page' => $page, 'limit' => $limit, 'total' => $total],
        ];
    }

    /** Update lead status (new -> contacted -> closed), owner-checked. */
    public function updateStatus(int $enquiryId, int $ownerId, string $status): array
    {
        if (!in_array($status, ['new', 'contacted', 'closed'], true)) {
            throw new ApiException('Invalid status', 422);
        }
        $enquiry = $this->enquiries->find($enquiryId);
        if (!$enquiry) {
            throw new ApiException('Enquiry not found', 404);
        }
        $listingOwner = $this->enquiries->ownerOfListing($enquiry['listing_type'], (int) $enquiry['listing_id']);
        if ($listingOwner !== $ownerId) {
            throw new ApiException('You do not have permission to modify this lead', 403);
        }
        $this->enquiries->update($enquiryId, ['status' => $status]);
        return ['id' => $enquiryId, 'status' => $status];
    }

    private function present(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'listingType' => $row['listing_type'],
            'listingId' => (int) $row['listing_id'],
            'listingTitle' => $row['listing_title'] ?? null,
            'listingSlug' => $row['listing_slug'] ?? null,
            'name' => $row['name'],
            'phone' => $row['phone'],
            'email' => $row['email'],
            'message' => $row['message'],
            'status' => $row['status'],
            'createdAt' => $row['created_at'],
        ];
    }
}
