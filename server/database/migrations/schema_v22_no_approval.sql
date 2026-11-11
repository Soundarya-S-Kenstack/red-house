-- v22: Drop the super-admin approval gate.
--
-- The four listing tables defaulted `status` to 'pending', a leftover from the
-- moderation flow. Every create path in app/Services already sets
-- 'active' explicitly, so the default only bit rows inserted by other means
-- (direct SQL, imports) — those silently became invisible to the public site.
--
-- 'pending' stays in each enum so existing rows remain readable; it is simply
-- no longer reachable through the app.

ALTER TABLE `products`   MODIFY `status` enum('draft','pending','active','rejected','expired','sold') NOT NULL DEFAULT 'active';
ALTER TABLE `projects`   MODIFY `status` enum('draft','pending','active','rejected','expired')        NOT NULL DEFAULT 'active';
ALTER TABLE `properties` MODIFY `status` enum('draft','pending','active','rejected','expired','sold') NOT NULL DEFAULT 'active';
ALTER TABLE `services`   MODIFY `status` enum('draft','pending','active','rejected','expired')        NOT NULL DEFAULT 'active';

-- Release anything already stuck in the queue. These listings were submitted
-- in good faith under a flow that no longer exists, so leaving them invisible
-- would be a silent data loss for their posters.
UPDATE `products`   SET `status` = 'active' WHERE `status` = 'pending';
UPDATE `projects`   SET `status` = 'active' WHERE `status` = 'pending';
UPDATE `properties` SET `status` = 'active' WHERE `status` = 'pending';
UPDATE `services`   SET `status` = 'active' WHERE `status` = 'pending';
