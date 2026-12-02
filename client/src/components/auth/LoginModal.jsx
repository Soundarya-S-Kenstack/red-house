import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowRight, BadgeCheck, Lock, Phone, ShieldCheck, Wallet, X } from "lucide-react";
import Modal from "../common/Modal";
import Input from "../common/Input";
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
      // A number that isn't a partner yet goes straight to the registration
      // form (phone prefilled) — it verifies the OTP there, so there's no
      // sign-in round trip ending in "not a Channel Partner".
      if (intent !== "agent-register") {
        const status = await api
          .post("/auth/partner-status", { phone }, { auth: false })
          .catch(() => null); // older API without the endpoint: plain sign-in
        if (status && status.registered === false) {
          toast("New Channel Partner — complete your registration", "info");
          clearLoginIntent();
          close();
          navigate(`/become-agent?phone=${phone}`);
          return;
        }
      }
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
      // Not a partner yet — they're verified now, so finish signing in and
      // open the registration form rather than dead-ending on an error.
      if (res.user?.role !== "agent" && res.user?.role !== "super_admin") {
        login(res.user, res.access_token);
        toast("Complete your Channel Partner registration", "info");
        close();
        clearLoginIntent();
        navigate("/become-agent", { replace: true });
        return;
      }
      finish(res, `Welcome back, ${res.user?.name?.split(" ")[0] || "Partner"}!`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "OTP verification failed");
    } finally {
      setBusy(false);
    }
  };

  const BENEFITS = [
    { Icon: BadgeCheck, text: "15,000+ verified TN listings" },
    { Icon: ShieldCheck, text: "RERA & KYC verified agents" },
    { Icon: Wallet, text: "Zero brokerage plans" },
  ];

  return (
    <Modal open={open} onClose={close} size="lg" fullHeight={false} bare labelledBy="login-title">
      <div className="relative grid md:grid-cols-[260px_1fr]">
        {/* Own close button — the modal runs `bare`, so there's no header bar. */}
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full text-white/90 transition hover:bg-white/15 md:text-ink-secondary md:hover:bg-surface-muted"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Brand panel — a compact header on phones, a side panel from md up. */}
        <div className="relative overflow-hidden bg-brand-gradient px-6 py-5 text-white md:flex md:flex-col md:justify-between md:p-7">
          <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-white/10" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-20 -left-10 h-56 w-56 rounded-full bg-sky-400/20" aria-hidden="true" />

          <div className="relative">
            <img src={logo} alt="Red House" className="h-8 w-28 object-contain object-left brightness-0 invert md:h-10 md:w-32" />
            <h4 className="mt-3 text-base font-bold leading-snug text-white md:mt-6 md:text-xl">Partner Portal</h4>
            <p className="mt-1 text-xs leading-relaxed text-white/80 md:text-sm">
              Manage your listings, leads and enquiries in one place.
            </p>
          </div>

          <ul className="relative mt-6 hidden space-y-3 md:block">
            {BENEFITS.map(({ Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-white/90">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/20">
                  <Icon className="h-4 w-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        {/* Form */}
        <div className="flex flex-col p-6 sm:p-8">
          <span className="inline-flex w-max items-center gap-1.5 rounded-full bg-brand-light px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-brand-dark">
            <span className="h-1.5 w-1.5 rounded-full bg-brand" /> Channel Partner
          </span>
          <h3 id="login-title" className="mt-3 text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
            {otpSent ? "Enter verification code" : "Sign in to your account"}
          </h3>
          <p className="mt-1 text-sm text-ink-secondary">
            {otpSent ? (
              <>We sent a 6-digit code to <span className="font-semibold text-ink">+91 {phone}</span>.{" "}
                <button type="button" onClick={() => { setOtpSent(false); setOtp(""); setError(""); }} disabled={busy} className="font-semibold text-brand hover:underline">Change</button>
              </>
            ) : "Use your registered mobile number. We'll send you a one-time code."}
          </p>

          {error && (
            <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-danger">
              {error}
            </div>
          )}

          <form
            className="mt-5 space-y-4"
            onSubmit={(e) => { e.preventDefault(); if (otpSent) { if (otp.length === 6) verifyOtp(); } else sendOtp(); }}
          >
            {!otpSent ? (
              <Input
                label="Mobile number"
                prefix={<span className="text-sm font-semibold text-ink-muted">+91</span>}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                placeholder="10-digit mobile number"
                inputMode="numeric"
                autoComplete="tel-national"
                disabled={busy}
                autoFocus
              />
            ) : (
              <div>
                <label htmlFor="login-otp" className="mb-1.5 block text-sm font-semibold text-ink">One-time password</label>
                <input
                  id="login-otp"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="••••••"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  disabled={busy}
                  autoFocus
                  className="h-12 w-full rounded-xl border border-line-strong/70 bg-white text-center text-xl font-bold tracking-[0.6em] text-ink outline-none transition placeholder:text-ink-muted/60 focus:border-brand focus:ring-4 focus:ring-brand/15"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busy || (otpSent && otp.length !== 6)}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand text-[15px] font-bold text-white shadow-[0_8px_20px_rgba(0,120,219,0.28)] transition hover:bg-brand-dark active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none"
            >
              {otpSent
                ? (busy ? "Verifying…" : <>Verify &amp; Sign in <ArrowRight className="h-4 w-4" /></>)
                : (busy ? "Sending…" : <><Phone className="h-4 w-4" /> Send OTP</>)}
            </button>
          </form>

          <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-ink-muted">
            <Lock className="h-3.5 w-3.5" /> Secured with one-time password verification
          </p>

          <div className="mt-6 rounded-xl border border-line bg-surface-muted/60 px-4 py-3 text-center text-sm text-ink-secondary">
            New Channel Partner?{" "}
            <button type="button" className="font-bold text-brand hover:text-brand-dark hover:underline" onClick={() => { clearLoginIntent(); close(); navigate("/become-agent"); }}>
              Register now
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
