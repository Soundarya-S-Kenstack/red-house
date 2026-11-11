-- ============================================================================
-- Cholan Properties — Schema v12: Agent KYC documents + search_leads fix
-- ============================================================================
-- 1. Adds storage for agent KYC document uploads (ID proof, address proof,
--    RERA/GST certificates) so AgentSettings.jsx's KYC tab has somewhere to
--    persist upload results.
-- 2. Fixes search_leads: SearchLeadController::store() has always inserted
--    name/agents_notified/ip/user_agent, but the live table never had those
--    columns — every locality-search phone capture was failing with
--    "Column not found: 1054 Unknown column 'name'". This adds them.
-- Run after schema_v11.sql / schema_unified.sql.
-- ============================================================================

USE cholan_properties;

ALTER TABLE agents
  ADD COLUMN documents LONGTEXT NULL DEFAULT NULL CHECK (json_valid(documents)) AFTER verified;

ALTER TABLE search_leads
  ADD COLUMN name VARCHAR(150) NULL AFTER phone,
  ADD COLUMN agents_notified INT UNSIGNED NOT NULL DEFAULT 0 AFTER sent_to_agents,
  ADD COLUMN ip VARCHAR(45) NULL AFTER agents_notified,
  ADD COLUMN user_agent VARCHAR(255) NULL AFTER ip;
