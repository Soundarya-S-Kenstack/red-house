-- ============================================================================
-- Cholan Properties — Schema v39
--   Super Admins can post shorts as Red House. Such a short belongs to no
--   partner, so social_media_posts.agent_id is NULL.
-- ============================================================================
-- Run after v37. Safe to re-run. Until it runs, everything else about Shorts
-- works; only "Create short" in the admin panel is refused.
-- ============================================================================

ALTER TABLE `social_media_posts` MODIFY `agent_id` int(10) unsigned DEFAULT NULL;
