<?php

declare(strict_types=1);

namespace App\Core;

/**
 * Who may open a listing's detail page.
 *
 * Public list endpoints only return `active` rows, but the by-slug detail
 * endpoints used to return any non-deleted row, so a listing a Super Admin
 * had unpublished (status `rejected`) stayed public to anyone holding its
 * link. Non-active listings are now visible only to their owner (to preview /
 * edit) and to Super Admins; everyone else gets the same 404 as a missing
 * listing, so the endpoint doesn't reveal that it exists.
 */
final class ListingVisibility
{
    public static function canView(array $row, ?int $viewerId, ?string $viewerRole): bool
    {
        if (($row['status'] ?? null) === 'active') {
            return true;
        }
        if ($viewerRole === 'super_admin') {
            return true;
        }
        return $viewerId !== null && $viewerId > 0 && (int) ($row['user_id'] ?? 0) === $viewerId;
    }
}
