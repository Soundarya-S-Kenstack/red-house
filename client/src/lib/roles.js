/**
 * Single source of truth for role-based routing.
 *
 * Every guard and post-login redirect resolves through here so a user can
 * never be sent to — or left sitting on — an area their role doesn't own.
 */

export const ADMIN_PERMS = [
  "analytics.view",
  "listings.view",
  "users.view",
  "agents.view",
  "master.manage",
  "audit.view",
];

export function isAdminUser(user) {
  const perms = user?.permissions || [];
  return user?.role === "super_admin" || ADMIN_PERMS.some((p) => perms.includes(p));
}

export function isAgentUser(user) {
  return user?.role === "agent";
}

/**
 * An agent who still needs to complete onboarding: the role is there but the
 * agents row isn't (a first-time partner, or one who closed their account).
 * Every agent-area action fails for them until they register, so routing has
 * to send them to the form rather than the dashboard.
 */
export function needsAgentOnboarding(user) {
  return isAgentUser(user) && user?.hasAgentProfile !== true;
}

/** The dashboard a given user belongs in. */
export function homeRouteFor(user) {
  if (!user) return "/";
  if (isAdminUser(user)) return "/admin";
  if (needsAgentOnboarding(user)) return "/become-agent";
  if (isAgentUser(user)) return "/agent/offerings";
  return "/";
}

/**
 * Whether `user` may enter the area a path belongs to. Used to stop someone
 * reaching another role's area by typing the URL.
 */
export function canAccessPath(user, pathname) {
  if (!user) return false;
  if (pathname.startsWith("/admin")) return isAdminUser(user);
  if (pathname.startsWith("/agent")) return isAgentUser(user) || isAdminUser(user);
  return true;
}
