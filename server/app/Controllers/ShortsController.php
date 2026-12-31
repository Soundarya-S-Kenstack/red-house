<?php

namespace App\Controllers;

use App\Core\Request;
use App\Services\ShortsService;

/** Shorts: the public video feed, partner posting and admin moderation. */
class ShortsController
{
    private ShortsService $shorts;

    public function __construct()
    {
        $this->shorts = new ShortsService();
    }

    // ---- Public ---------------------------------------------------------------

    public function index(Request $request): array
    {
        return $this->shorts->feed($request->allQuery(), $request->userId, $this->viewerKey($request, $request->query('viewer')));
    }

    public function show(Request $request): array
    {
        return $this->shorts->detail($this->id($request), $request->userId, $request->userRole);
    }

    public function views(Request $request): array
    {
        $views = $request->input('views');
        return $this->shorts->recordViews(is_array($views) ? $views : [], $this->viewerKey($request, $request->input('viewer')), $request->userId);
    }

    public function share(Request $request): array
    {
        return $this->shorts->share($this->id($request), $request->userId, (string) $request->input('type', ''));
    }

    public function comments(Request $request): array
    {
        return $this->shorts->comments(
            $this->id($request),
            (int) $request->query('parent') ?: null,
            (int) $request->query('cursor') ?: null,
            $request->userId,
            $request->userRole
        );
    }

    // ---- Signed in -------------------------------------------------------------

    public function saved(Request $request): array
    {
        return $this->shorts->saved((int) $request->userId, $request->query('cursor'));
    }

    public function likers(Request $request): array
    {
        return $this->shorts->likers($this->id($request), max(0, (int) $request->query('cursor')));
    }

    public function like(Request $request): array
    {
        return $this->shorts->react('likes', $this->id($request), (int) $request->userId, true);
    }

    public function unlike(Request $request): array
    {
        return $this->shorts->react('likes', $this->id($request), (int) $request->userId, false);
    }

    public function bookmark(Request $request): array
    {
        return $this->shorts->react('bookmarks', $this->id($request), (int) $request->userId, true);
    }

    public function unbookmark(Request $request): array
    {
        return $this->shorts->react('bookmarks', $this->id($request), (int) $request->userId, false);
    }

    public function addComment(Request $request): array
    {
        return $this->shorts->addComment($this->id($request), (int) $request->userId, $request->userRole, $request->all());
    }

    public function removeComment(Request $request): array
    {
        return $this->shorts->removeComment((int) $request->param('commentId'), (int) $request->userId, $request->userRole);
    }

    public function report(Request $request): array
    {
        return $this->shorts->report($this->id($request), (int) $request->userId, $request->all());
    }

    // ---- Channel Partner -------------------------------------------------------

    public function mine(Request $request): array
    {
        return $this->shorts->mine((int) $request->userId, (int) $request->query('cursor') ?: null);
    }

    public function store(Request $request): array
    {
        return $this->shorts->create((int) $request->userId, $request->all());
    }

    public function update(Request $request): array
    {
        return $this->shorts->update($this->id($request), (int) $request->userId, $request->all());
    }

    public function destroy(Request $request): array
    {
        return $this->shorts->delete($this->id($request), (int) $request->userId);
    }

    // ---- Super Admin -----------------------------------------------------------

    public function adminIndex(Request $request): array
    {
        return $this->shorts->adminList($request->query('status'), (int) $request->query('cursor') ?: null);
    }

    public function adminStore(Request $request): array
    {
        return $this->shorts->createAsRedHouse((int) $request->userId, $request->all(), $request->ip());
    }

    public function adminUpdate(Request $request): array
{
    return $this->shorts->updateAsRedHouse(
        $this->id($request),
        (int) $request->userId,
        $request->all(),
        $request->ip()
    );
}

    public function listingChoices(): array
    {
        return $this->shorts->listingChoices();
    }

    public function moderate(Request $request): array
    {
        return $this->shorts->moderate($this->id($request), (string) $request->input('status', ''), (int) $request->userId, $request->ip(), $request->input('note'), $request->input('videoUrl'));
    }

    public function reports(Request $request): array
    {
        return $this->shorts->reports((string) $request->query('status', 'pending'), (int) $request->query('cursor') ?: null);
    }

    public function dismissReport(Request $request): array
    {
        return $this->shorts->dismissReport((int) $request->param('reportId'), (int) $request->userId);
    }

    // ----------------------------------------------------------------------------

    private function id(Request $request): string
    {
        return (string) $request->param('publicId');
    }

    /** Identifies who is watching: the account, else a random id the browser keeps. */
    private function viewerKey(Request $request, mixed $guestId): ?string
    {
        if ($request->userId) {
            return md5('u:' . $request->userId, true);
        }
        return is_string($guestId) && preg_match('/^[\w-]{16,64}$/', $guestId) ? md5('g:' . $guestId, true) : null;
    }
}
