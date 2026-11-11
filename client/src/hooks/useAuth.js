import { useCallback } from "react";
import { useAuthStore } from "../store/useAuthStore";

/**
 * Convenience auth/permission accessor. Reads the user (with role +
 * permissions[] as returned by the backend /auth/me + login) and exposes
 * role/permission checks used to gate the Agent and Super Admin panels.
 */
export function useAuth() {
  const user = useAuthStore((s) => s.user);
  const isAuthed = useAuthStore((s) => s.isAuthed);

  const role = user?.role ?? null;
  const rawPermissions = user?.permissions;
  const permissions = rawPermissions ?? [];

  // Stable identities: AdminShell lists `hasAny` as an effect dependency, and
  // a fresh function every render re-ran its /admin/dashboard fetch after each
  // setState, so every admin page hammered the API ~17 times a second.
  const has = useCallback((perm) => (rawPermissions ?? []).includes(perm), [rawPermissions]);
  const hasAny = useCallback((...perms) => perms.some((p) => (rawPermissions ?? []).includes(p)), [rawPermissions]);

  return {
    user,
    isAuthed,
    role,
    permissions,
    has,
    hasAny,
    isSuperAdmin: role === "super_admin",
    isAgent: role === "agent",
    // Carrying the agent role isn't enough to use the partner area — the
    // matching agents row must still be live. Someone who closed their account
    // keeps role=agent, and without this every dashboard action 404s with
    // "You are not registered as an agent".
    hasAgentProfile: user?.hasAgentProfile === true,
    // The admin panel is shown to anyone holding at least one admin-scoped
    // permission (super_admin holds them all).
    canAccessAdmin: hasAny(
      "analytics.view",
      "listings.view",
      "users.view",
      "agents.view",
      "master.manage",
      "audit.view"
    ),
  };
}
