import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { LogIn, Lock } from "lucide-react";
import Container from "../common/Container";
import Button from "../common/Button";
import AccessDenied from "./AccessDenied";
import { useAuthStore } from "../../store/useAuthStore";
import { useUiStore } from "../../store/useUiStore";
import { canAccessPath } from "../../lib/roles";

/**
 * Route guard for signed-in-only areas (the user dashboard, posting flows).
 *
 * Unlike the admin panel — which has a dedicated /admin/login page and can
 * therefore <Navigate> — the public site authenticates through a modal, so
 * there is nowhere to redirect to. Instead we open the login modal and block
 * the protected content behind an explicit prompt. That prompt matters: it is
 * what a user sees after dismissing the modal, and it replaces the previous
 * behaviour where gated pages rendered underneath (leaving people on an
 * interactive wizard that could only fail at submit).
 *
 * `intent` is stored on the UI store so LoginModal can return the user to
 * where they were headed once they sign in.
 */
export default function RequireAuth({ children, intent = null, title, description }) {
  const isAuthed = useAuthStore((s) => s.isAuthed);
  const user = useAuthStore((s) => s.user);
  const openLogin = useUiStore((s) => s.openLogin);
  const location = useLocation();

  const returnTo = `${location.pathname}${location.search}`;

  useEffect(() => {
    if (!isAuthed) openLogin(intent, returnTo);
  }, [isAuthed, openLogin, intent, returnTo]);

  if (isAuthed) {
    // Role check runs even for signed-in users, so typing another role's URL
    // lands on access-denied instead of a half-working page. The API enforces
    // the same rules independently — this is the UX half of that pair.
    if (!canAccessPath(user, location.pathname)) {
      return <AccessDenied area="this page" />;
    }
    return children;
  }

  return (
    <Container className="py-20">
      <div className="mx-auto max-w-md text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-light text-brand">
          <Lock className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-ink">{title || "Please sign in"}</h1>
        <p className="mt-1 text-sm text-ink-secondary">
          {description || "You need an account to view this page. It only takes a minute."}
        </p>
        <Button
          className="mt-5"
          leftIcon={<LogIn className="h-4 w-4" />}
          onClick={() => openLogin(intent, returnTo)}
        >
          Sign in to continue
        </Button>
      </div>
    </Container>
  );
}
