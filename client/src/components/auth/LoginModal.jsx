import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Phone, Sparkles } from "lucide-react";
import Modal from "../common/Modal";
import Input from "../common/Input";
import Button from "../common/Button";
import { useUiStore } from "../../store/useUiStore";
import { useAuthStore } from "../../store/useAuthStore";
import { api, ApiError } from "../../lib/api";
import { canAccessPath, homeRouteFor, isAdminUser, isAgentUser, needsAgentOnboarding } from "../../lib/roles";
import logo from "../../assets/logo.webp";

export default function LoginModal() {
  const open = useUiStore((s) => s.loginOpen);
  const close = useUiStore((s) => s.closeLogin);
  const returnTo = useUiStore((s) => s.loginReturnTo);
  const intent = useUiStore((s) => s.loginIntent);
  const clearLoginIntent = useUiStore((s) => s.clearLoginIntent);
  const login = useAuthStore((s) => s.login);
  const toast = useUiStore((s) => s.showToast);
  const navigate = useNavigate();
  const location = useLocation();

  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setError("");
      setOtpSent(false);
      setOtp("");
      setPhone("");
    }
  }, [open]);

  const redirectFor = (user) => {
    if (isAdminUser(user)) {
      if (returnTo && canAccessPath(user, returnTo)) return returnTo;
      if (location.pathname && location.pathname !== "/" && canAccessPath(user, location.pathname)) {
        return location.pathname;
      }
      return "/admin";
    }
    // A partner signing in for the first time (or after closing their account)
    // has the role but no profile — finish onboarding before the dashboard.
    if (needsAgentOnboarding(user)) return "/become-agent";
    if (isAgentUser(user)) return "/agent/offerings";
    // A plain user who signed in to become a partner must land back on the
    // registration form, not on the home page — otherwise the journey dead-ends.
    if (intent === "agent-register") return "/become-agent";
    return homeRouteFor(user);
  };

  const finish = (res, greeting) => {
    const to = redirectFor(res.user);
    login(res.user, res.access_token);
    toast(greeting, "success");
    close();
    clearLoginIntent();
    navigate(to, { replace: true });
  };

  const sendOtp = async () => {
    setError("");
    if (!/^[6-9]\d{9}$/.test(phone)) {
      setError("Enter a valid 10-digit Indian phone number.");
      return;
    }
    setBusy(true);
    try {
      await api.post("/auth/otp/request", { phone }, { auth: false });
      setOtpSent(true);
      toast("OTP sent to your phone", "info");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not send OTP");
    } finally {
      setBusy(false);
    }
  };

  const verifyOtp = async () => {
    setError("");
    setBusy(true);
    try {
      const res = await api.post("/auth/otp/verify", { phone, code: otp }, { auth: false });
      // Someone signing in *in order to* register is a plain `user` by
      // definition — rejecting them here made /become-agent unreachable for
      // every new partner. Only enforce the role when they're not on that path.
      if (
        intent !== "agent-register" &&
        res.user?.role !== "agent" &&
        res.user?.role !== "super_admin"
      ) {
        setError("This account isn't registered as a Channel Partner.");
        return;
      }
      finish(res, `Welcome back, ${res.user?.name?.split(" ")[0] || "Partner"}!`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "OTP verification failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={close} size="lg" fullHeight={false}>
      <div className="grid md:grid-cols-[280px_1fr] -m-3 sm:-m-5">
        {/* Compact branded header — the desktop side panel is too tall for a
            phone, but dropping it entirely left the mobile sheet unbranded and
            indistinguishable from a generic form. */}
        <div className="md:hidden relative overflow-hidden px-5 py-4 text-white bg-gradient-to-br from-indigo-700 via-violet-600 to-purple-700">
          <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-10" viewBox="0 0 400 120" aria-hidden="true">
            <defs>
              <pattern id="dots-m" width="24" height="24" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1.2" fill="white" />
              </pattern>
            </defs>
            <rect width="400" height="120" fill="url(#dots-m)" />
          </svg>
          <div className="relative flex items-center gap-3">
            <img src={logo} alt="Red House" className="h-8 w-24 object-contain brightness-0 invert" />
            <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold">
              <Sparkles className="h-2.5 w-2.5" /> Partner Portal
            </span>
          </div>
          <p className="relative mt-1.5 text-xs text-white/85">
            Sign in to access your agent workspace.
          </p>
        </div>

        {/* LEFT — Channel Partner brand panel */}
        <div className="hidden md:flex flex-col justify-between p-8 text-white relative overflow-hidden bg-gradient-to-br from-indigo-700 via-violet-600 to-purple-700">
          <svg className="pointer-events-none absolute inset-0 w-full h-full opacity-10" viewBox="0 0 400 400">
            <defs>
              <pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1.2" fill="white" />
              </pattern>
            </defs>
            <rect width="400" height="400" fill="url(#dots)" />
          </svg>
          <div className="relative">
            <img src={logo} alt="Red House" className="w-32 h-12 object-contain brightness-0 invert" />
            <p className="mt-2 text-sm text-white/85 leading-relaxed">
              Sign in to access your agent workspace.
            </p>
          </div>
          <div className="relative space-y-2 text-xs text-white/80">
            <div className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-white" /> 15,000+ verified TN listings</div>
            <div className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-white" /> RERA & KYC verified agents</div>
            <div className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-white" /> Zero brokerage plans</div>
          </div>
        </div>

        {/* RIGHT — form */}
        <div className="p-5 sm:p-8">
          <div className="mb-4 sm:mb-5">
            {/* Hidden on mobile — the branded header above already carries the
                Partner Portal badge, so repeating it just costs vertical space. */}
            <div className="hidden md:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold mb-2">
              <Sparkles className="w-3 h-3 text-indigo-600" /> Channel Partner Portal
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-ink">Channel Partner Sign In</h3>
            <p className="text-sm text-ink-secondary mt-0.5">Sign in with your phone number and OTP.</p>
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 text-danger text-xs font-semibold px-3 py-2 mb-3">
              {error}
            </div>
          )}

          <div className="space-y-3">
            <Input
              label="Phone number"
              prefix={<span className="text-sm text-ink-muted font-semibold">+91</span>}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
              placeholder="10-digit mobile"
              disabled={busy || otpSent}
            />
            {otpSent && (
              <Input
                label="OTP"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="Enter 6-digit code"
                disabled={busy}
              />
            )}
            {!otpSent ? (
              <Button className="w-full bg-agent hover:bg-agent-dark !text-white border-0" onClick={sendOtp} disabled={busy}>
                {busy ? "Sending…" : (<><Phone className="w-4 h-4 mr-1.5" /> Send OTP</>)}
              </Button>
            ) : (
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => { setOtpSent(false); setOtp(""); }} disabled={busy}>Change</Button>
                <button
                  onClick={verifyOtp}
                  disabled={busy || otp.length !== 6}
                  className="flex-1 h-10 rounded-lg text-white text-sm font-bold transition disabled:opacity-60 bg-agent hover:bg-agent-dark"
                >
                  {busy ? "Verifying…" : "Verify & Sign in"}
                </button>
              </div>
            )}
          </div>

          <div className="mt-5 pt-5 border-t border-line text-center text-sm text-ink-secondary">
            New Channel Partner?{" "}
            <button className="font-bold hover:underline text-agent-dark" onClick={() => { clearLoginIntent(); close(); navigate("/become-agent"); }}>
              Register as Channel Partner
            </button>
          </div>

          <div className="mt-3 text-center text-[11px] text-ink-muted font-medium">
            Verified channel partners
          </div>
        </div>
      </div>
    </Modal>
  );
}
