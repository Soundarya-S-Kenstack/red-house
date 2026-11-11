import { useState } from "react";
import { Navigate, useLocation, useNavigate, Link } from "react-router-dom";
import { Shield, Mail, Lock, ArrowLeft, Eye, EyeOff } from "lucide-react";
import { api, ApiError } from "../../lib/api";
import { useAuthStore } from "../../store/useAuthStore";
import { useAuth } from "../../hooks/useAuth";
import Input from "../../components/common/Input";
import Button from "../../components/common/Button";

const ADMIN_PERMS = ["analytics.view", "listings.view", "users.view", "agents.view", "master.manage", "audit.view"];

/**
 * Dedicated Super Admin sign-in. Uses the shared /auth/login endpoint but
 * refuses to admit accounts without any admin permission (a plain buyer/agent
 * gets a clear message rather than being dropped into an empty console).
 */
export default function AdminLogin() {
  const navigate = useNavigate();
  const location = useLocation();
  const login = useAuthStore((s) => s.login);
  const { isAuthed, canAccessAdmin } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const from = location.state?.from || "/admin";

  // Already signed in as an admin? Skip the form.
  if (isAuthed && canAccessAdmin) {
    return <Navigate to={from} replace />;
  }

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!email || !password) {
      setError("Enter your email and password.");
      return;
    }
    setBusy(true);
    try {
      const res = await api.post("/auth/login", { identifier: email.trim(), password }, { auth: false });
      const perms = res.user?.permissions || [];
      const isAdmin = res.user?.role === "super_admin" || ADMIN_PERMS.some((p) => perms.includes(p));
      if (!isAdmin) {
        setError("This account doesn’t have admin access.");
        return;
      }
      login(res.user, res.access_token);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Login failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-scope min-h-screen bg-ink text-white flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-admin flex items-center justify-center shadow-pop">
            <Shield className="w-7 h-7 text-white" />
          </div>
          {/* Explicit text-white: the base `h1 { text-ink }` rule beats the
              inherited colour, which rendered the heading navy-on-navy. */}
          <h1 className="mt-4 text-xl font-bold text-white">Admin Console</h1>
          <p className="mt-1 text-sm text-slate-400">Sign in to manage Red House</p>
        </div>

        <form
          onSubmit={submit}
          className="bg-white text-ink rounded-2xl shadow-hero p-6 space-y-4"
        >
          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 text-danger text-sm px-3 py-2">
              {error}
            </div>
          )}

          <Input
            label="Email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@redhouse.in"
            prefix={<Mail className="w-4 h-4 text-ink-muted" />}
            disabled={busy}
          />

          <Input
            label="Password"
            type={showPw ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            prefix={<Lock className="w-4 h-4 text-ink-muted" />}
            suffix={
              <button
                type="button"
                onClick={() => setShowPw((s) => !s)}
                className="text-ink-muted hover:text-ink"
                tabIndex={-1}
                aria-label={showPw ? "Hide password" : "Show password"}
              >
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            }
            disabled={busy}
          />

          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </Button>
        </form>

        <div className="mt-6 text-center">
          <Link to="/" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white">
            <ArrowLeft className="w-4 h-4" /> Back to site
          </Link>
        </div>
      </div>
    </div>
  );
}
