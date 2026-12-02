import { useLocation, Link, Navigate } from "react-router-dom";
import { BadgeCheck, LogIn, Sparkles } from "lucide-react";
import Container from "../common/Container";
import { useAuth } from "../../hooks/useAuth";
import { useUiStore } from "../../store/useUiStore";
import { useEffect, useState } from "react";
import { useAuthStore } from "../../store/useAuthStore";

/**
 * Route guard for Channel Partner (Agent) areas & listing creation pages.
 * Unauthenticated users trigger the Agent OTP Login Modal;
 * authenticated non-agents get a "Become a Channel Partner" upgrade path.
 * Super admins and registered agents pass through cleanly.
 */
export default function RequireAgent({ children }) {
  const { isAuthed, isAgent, isSuperAdmin, hasAgentProfile } = useAuth();
  const openLogin = useUiStore((s) => s.openLogin);
  const location = useLocation();

  const returnTo = `${location.pathname}${location.search}`;
  const needsCheck = isAuthed && isAgent && !hasAgentProfile && !isSuperAdmin;
  // Before sending an agent to registration, confirm with the server: the
  // stored hasAgentProfile can be stale (or missing on an older sign-in).
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    if (!needsCheck || checked) return;
    let live = true;
    useAuthStore.getState().refreshUser().finally(() => { if (live) setChecked(true); });
    return () => { live = false; };
  }, [needsCheck, checked]);

  useEffect(() => {
    if (!isAuthed) openLogin("agent", returnTo);
  }, [isAuthed, openLogin, returnTo]);

  if (!isAuthed) {
    return (
      <Container className="py-20">
        <div className="max-w-md mx-auto text-center rounded-3xl border border-line bg-white p-8 shadow-md">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shadow-inner">
            <LogIn className="w-7 h-7" />
          </div>
          <h1 className="mt-5 text-xl font-extrabold text-ink">Channel Partner Login Required</h1>
          <p className="mt-1.5 text-sm text-ink-secondary leading-relaxed">
            Please sign in with your mobile number via OTP to post properties and access channel partner features.
          </p>
          <button
            onClick={() => openLogin("agent", returnTo)}
            className="btn-primary btn-md mt-6 w-full inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-sm transition"
          >
            <LogIn className="w-4 h-4" /> Log in as Channel Partner
          </button>
        </div>
      </Container>
    );
  }

  // Role says agent, but the profile is gone (closed account, or a role granted
  // without onboarding). Send them through registration instead of into a
  // dashboard where every action fails — the backend revives the old row.
  if (needsCheck && !checked) {
    return (
      <Container className="py-20">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" aria-label="Loading" />
      </Container>
    );
  }
  if (needsCheck) {
    return <Navigate to="/become-agent" replace state={{ from: returnTo }} />;
  }

  if (!isAgent && !isSuperAdmin) {
    return (
      <Container className="py-20">
        <div className="max-w-md mx-auto text-center rounded-3xl border border-line bg-white p-8 shadow-md">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shadow-inner">
            <BadgeCheck className="w-7 h-7" />
          </div>
          <h1 className="mt-5 text-xl font-extrabold text-ink">Become a Channel Partner</h1>
          <p className="mt-1.5 text-sm text-ink-secondary leading-relaxed">
            Posting properties is reserved for registered channel partners. Register today to unlock unlimited property listings, verified badges, and direct buyer leads.
          </p>
          <Link
            to="/become-agent"
            state={{ from: returnTo }}
            className="btn-primary btn-md mt-6 w-full inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-sm transition"
          >
            <Sparkles className="w-4 h-4" /> Register as Channel Partner
          </Link>
        </div>
      </Container>
    );
  }

  return children;
}
