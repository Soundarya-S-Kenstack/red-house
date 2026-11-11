import { Link } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import Container from "../common/Container";
import { useAuth } from "../../hooks/useAuth";
import { homeRouteFor } from "../../lib/roles";

/**
 * Shown when a signed-in user reaches an area their role doesn't own — e.g. a
 * plain user typing /admin. Rather than a bare 403, it routes them back to the
 * dashboard they do have access to.
 */
export default function AccessDenied({ area = "this area" }) {
  const { user } = useAuth();
  const home = homeRouteFor(user);

  return (
    <Container className="py-20">
      <div className="mx-auto max-w-md text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-danger">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-ink">Access denied</h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Your account doesn't have permission to open {area}. If you believe this
          is a mistake, contact a super admin.
        </p>
        <div className="mt-5 flex items-center justify-center gap-3">
          <Link to={home} className="btn-primary btn-md">Go to my dashboard</Link>
          <Link to="/" className="btn-outline btn-md">Back to site</Link>
        </div>
      </div>
    </Container>
  );
}
