import { Navigate, useLocation } from "react-router-dom";
import AccessDenied from "../auth/AccessDenied";
import { useAuth } from "../../hooks/useAuth";

/**
 * Route guard for the Super Admin panel. Unauthenticated users are sent to the
 * dedicated /admin/login page (with the attempted path preserved so they land
 * back on it after signing in); authenticated-but-unauthorized users get a
 * clear 403 screen rather than a silent redirect. Pass `anyOf` to require at
 * least one of several permissions.
 */
export default function RequirePermission({ anyOf = [], children }) {
  const { isAuthed, hasAny } = useAuth();
  const location = useLocation();

  if (!isAuthed) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }

  const allowed = anyOf.length === 0 || hasAny(...anyOf);
  if (!allowed) {
    // Routes the user back to the dashboard their role does own, rather than
    // leaving them on a dead 403 with nowhere to go.
    return <AccessDenied area="the admin panel" />;
  }

  return children;
}
