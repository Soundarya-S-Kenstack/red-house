<?php

namespace App\Repositories;

class EnquiryRepository extends BaseRepository
{
    protected string $table = 'enquiries';

    /**
     * Leads for a given owner (agent/user) — i.e. enquiries against listings
     * they posted. Joins to properties/projects to attach the listing title
     * and to filter by owner_id. Newest first.
     */
    public function forOwner(int $ownerId, int $limit, int $offset, ?string $status = null): array
    {
        $statusFilter = $status ? 'AND e.status = :status' : '';
        $sql = "
            SELECT e.*, src.title AS listing_title, src.slug AS listing_slug
            FROM enquiries e
            JOIN (
                SELECT id, user_id, title, slug, 'property' AS lt FROM properties WHERE deleted_at IS NULL
                UNION ALL
                SELECT id, user_id, title, slug, 'project'  AS lt FROM projects   WHERE deleted_at IS NULL
            ) src ON src.id = e.listing_id AND src.lt = e.listing_type
            WHERE src.user_id = :owner {$statusFilter}
            ORDER BY e.id DESC
            LIMIT :limit OFFSET :offset";
        $stmt = $this->db()->prepare($sql);
        $stmt->bindValue('owner', $ownerId, \PDO::PARAM_INT);
        if ($status) {
            $stmt->bindValue('status', $status);
        }
        $stmt->bindValue('limit', $limit, \PDO::PARAM_INT);
        $stmt->bindValue('offset', $offset, \PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll();
    }

    public function countForOwner(int $ownerId, ?string $status = null): int
    {
        $statusFilter = $status ? 'AND e.status = :status' : '';
        $sql = "
            SELECT COUNT(*) AS c
            FROM enquiries e
            JOIN (
                SELECT id, user_id, 'property' AS lt FROM properties WHERE deleted_at IS NULL
                UNION ALL
                SELECT id, user_id, 'project'  AS lt FROM projects   WHERE deleted_at IS NULL
            ) src ON src.id = e.listing_id AND src.lt = e.listing_type
            WHERE src.user_id = :owner {$statusFilter}";
        $stmt = $this->db()->prepare($sql);
        $stmt->bindValue('owner', $ownerId, \PDO::PARAM_INT);
        if ($status) {
            $stmt->bindValue('status', $status);
        }
        $stmt->execute();
        return (int) $stmt->fetch()['c'];
    }

    /**
     * Platform-wide enquiry list for the Super Admin ("Manage Enquiries").
     * Joins the listing title + owner so admins can see who a lead belongs to.
     */
    public function allWithListing(int $limit, int $offset, ?string $status = null): array
    {
        $statusFilter = $status ? 'WHERE e.status = :status' : '';
        $sql = "
            SELECT e.*, src.title AS listing_title, src.slug AS listing_slug,
                   COALESCE(ownr_ag.agency_name, ownr.name) AS owner_name
            FROM enquiries e
            LEFT JOIN (
                SELECT id, user_id, title, slug, 'property' AS lt FROM properties WHERE deleted_at IS NULL
                UNION ALL
                SELECT id, user_id, title, slug, 'project'  AS lt FROM projects   WHERE deleted_at IS NULL
            ) src ON src.id = e.listing_id AND src.lt = e.listing_type
            LEFT JOIN users ownr ON ownr.id = src.user_id
            LEFT JOIN agents ownr_ag ON ownr_ag.user_id = src.user_id
            {$statusFilter}
            ORDER BY e.id DESC
            LIMIT :limit OFFSET :offset";
        $stmt = $this->db()->prepare($sql);
        if ($status) {
            $stmt->bindValue('status', $status);
        }
        $stmt->bindValue('limit', $limit, \PDO::PARAM_INT);
        $stmt->bindValue('offset', $offset, \PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll();
    }

    /** Resolve the user_id who owns a given listing (to route the lead). */
    public function ownerOfListing(string $listingType, int $listingId): ?int
    {
        $table = $listingType === 'project' ? 'projects' : 'properties';
        $stmt = $this->db()->prepare(
            "SELECT user_id FROM {$table} WHERE id = :id AND deleted_at IS NULL"
        );
        $stmt->execute(['id' => $listingId]);
        $row = $stmt->fetch();
        return $row ? (int) $row['user_id'] : null;
    }
}
