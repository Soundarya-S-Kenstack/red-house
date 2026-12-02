import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import Container from "../components/common/Container";
import Input from "../components/common/Input";
import Button from "../components/common/Button";
import ServiceAreasPicker from "../components/agent/ServiceAreasPicker";
import { serviceAreasPayload } from "../lib/serviceAreas";
import { useAuthStore } from "../store/useAuthStore";
import { useUiStore } from "../store/useUiStore";
import { api, ApiError } from "../lib/api";
import { Building2, ShieldCheck, Phone } from "lucide-react";

/**
 * Channel Partner registration — a single self-contained form.
 *
 * Everything happens on this page: the OTP is requested and verified inline
 * rather than by handing off to the login modal, which used to bounce the user
 * between a modal and this form. Only four things are asked for — real estate
 * name, service areas, phone and the OTP.
 */
export default function AgentRegister() {
  const [searchParams] = useSearchParams();
  const [f, setF] = useState(() => {
    const u = useAuthStore.getState().user;
    // Arriving from the partner sign-in sheet with a new number.
    const fromLogin = (searchParams.get("phone") || "").replace(/\D/g, "").slice(-10);
    return {
      agencyName: "",
      areas: [],
      areaDistrictId: "",
      areaDistrict: null,
      phone: u?.phone || fromLogin || "",
      otp: "",
    };
  });
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const isAuthed = useAuthStore((s) => s.isAuthed);
  const user = useAuthStore((s) => s.user);
  const login = useAuthStore((s) => s.login);
  const toast = useUiStore((s) => s.showToast);
  const navigate = useNavigate();
  // Sent here by RequireAgent (e.g. from Post Property): go back there once
  // registered instead of dropping the partner on the dashboard.
  const location = useLocation();
  const from = location.state?.from;
  const doneTo = typeof from === "string" && from.startsWith("/") && !from.startsWith("/become-agent") ? from : "/agent/offerings";

  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const phoneValid = /^[6-9]\d{9}$/.test(f.phone);

  // A district picked with no town added counts as the whole district.
  const areasToSave = f.areas.length
    ? f.areas
    : f.areaDistrict
      ? [{ districtId: String(f.areaDistrict.id), district: f.areaDistrict.name, cityId: "", city: "" }]
      : [];
  const detailsValid = Boolean(f.agencyName.trim()) && areasToSave.length > 0 && phoneValid;

  const registerBody = (name) => ({
    name,
    phone: f.phone,
    agencyName: f.agencyName.trim(),
    serviceAreas: serviceAreasPayload(areasToSave),
    // Older API builds read only the primary district / town.
    district: areasToSave[0]?.district,
    city: areasToSave[0]?.city || undefined,
  });

  // Already a partner with a live profile — nothing to do here.
  useEffect(() => {
    if (user?.role === "agent" && user?.hasAgentProfile) {
      toast("You're already registered as a channel partner", "info");
      navigate(doneTo, { replace: true });
    }
  }, [user, navigate, toast, doneTo]);

  /** Step 1 — validate the details, then send the code to the given number. */
  const sendOtp = async () => {
    setError("");
    if (!f.agencyName.trim()) return setError("Enter your real estate / business name.");
    if (!areasToSave.length) return setError("Add at least one service area.");
    if (!phoneValid) return setError("Enter a valid 10-digit mobile number.");

    setBusy(true);
    try {
      await api.post("/auth/otp/request", { phone: f.phone }, { auth: false });
      setOtpSent(true);
      toast("OTP sent to your mobile", "info");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not send OTP");
    } finally {
      setBusy(false);
    }
  };

  /**
   * Step 2 — verify the code and register in one go. Verifying signs the
   * partner in (creating the account if the number is new), which is what
   * gives us the token that /agents/register requires.
   */
  const verifyAndRegister = async () => {
    setError("");
    if (!/^\d{6}$/.test(f.otp)) return setError("Enter the 6-digit code sent to your mobile.");

    setBusy(true);
    try {
      const auth = await api.post(
        "/auth/otp/verify",
        { phone: f.phone, code: f.otp },
        { auth: false }
      );
      // Store the session first so the registration call below is authenticated.
      login(auth.user, auth.access_token);

      const res = await api.post("/agents/register", registerBody(auth.user?.name || f.agencyName.trim()));
      login(res.user, res.access_token);
      toast("Welcome to the Red House Channel Partner Network!", "success");
      navigate(doneTo, { replace: true });
    } catch (e) {
      // An account that's already a partner shouldn't read as a failure —
      // they're signed in now, so just take them to the dashboard.
      if (e instanceof ApiError && e.status === 409) {
        toast("You're already registered as a channel partner", "info");
        navigate(doneTo, { replace: true });
        return;
      }
      setError(e instanceof ApiError ? e.message : "Registration failed");
    } finally {
      setBusy(false);
    }
  };

  // Someone already signed in only needs the profile created — no OTP, since
  // their number is already verified on the account.
  const registerSignedIn = async () => {
    setError("");
    if (!f.agencyName.trim()) return setError("Enter your real estate / business name.");
    if (!areasToSave.length) return setError("Add at least one service area.");
    if (!phoneValid) return setError("Enter a valid 10-digit mobile number.");

    setBusy(true);
    try {
      const res = await api.post("/agents/register", registerBody(user?.name || f.agencyName.trim()));
      login(res.user, res.access_token);
      toast("Welcome to the Red House Channel Partner Network!", "success");
      navigate(doneTo, { replace: true });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Registration failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Container className="py-5 lg:py-12">
      <div className="max-w-2xl mx-auto">
        <div className="bg-white border border-line rounded-3xl shadow-sm overflow-hidden">
          <div className="px-6 sm:px-8 py-5 border-b border-line">
            <h1 className="text-lg font-extrabold text-ink">Register as a Channel Partner</h1>
            <p className="text-sm text-ink-secondary mt-0.5">
              {otpSent
                ? "Enter the code we sent to confirm your number."
                : "Just four details — we'll verify your mobile with an OTP."}
            </p>
          </div>

          <div className="px-6 sm:px-8 py-6 space-y-4">
            {error && (
              <div className="rounded-lg bg-red-50 border border-red-200 text-danger text-xs font-semibold px-3 py-2">
                {error}
              </div>
            )}

            <Input
              label={<>Real estate / business name <span className="text-danger">*</span></>}
              value={f.agencyName}
              onChange={(e) => set("agencyName", e.target.value)}
              placeholder="e.g. Red House Realtors"
              prefix={<Building2 className="w-4 h-4 text-ink-muted" />}
              disabled={otpSent}
            />

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-ink">
                Service areas <span className="text-danger">*</span>
              </legend>
              <p className="text-xs text-ink-muted">Buyer leads from these towns and districts come to you.</p>
              <ServiceAreasPicker
                areas={f.areas}
                onChange={(areas) => set("areas", areas)}
                districtId={f.areaDistrictId}
                onDistrictChange={(id, district) => setF((s) => ({ ...s, areaDistrictId: id, areaDistrict: district }))}
                disabled={otpSent}
              />
            </fieldset>

            <Input
              label={<>Mobile number <span className="text-danger">*</span></>}
              value={f.phone}
              onChange={(e) => set("phone", e.target.value.replace(/\D/g, "").slice(0, 10))}
              placeholder="10-digit mobile"
              inputMode="numeric"
              prefix={<span className="text-sm text-ink-muted font-semibold">+91</span>}
              hint={otpSent ? "" : "Buyers will use this to reach you"}
              disabled={otpSent}
            />

            {/* OTP only matters for a visitor who isn't signed in yet. */}
            {!isAuthed && otpSent && (
              <Input
                label={<>OTP <span className="text-danger">*</span></>}
                value={f.otp}
                onChange={(e) => set("otp", e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="6-digit code"
                inputMode="numeric"
                autoComplete="one-time-code"
                prefix={<ShieldCheck className="w-4 h-4 text-ink-muted" />}
              />
            )}
          </div>

          <div className="px-6 sm:px-8 py-5 border-t border-line bg-surface-muted">
            {isAuthed ? (
              <Button
                className="w-full bg-agent hover:bg-agent-dark !text-white border-0"
                onClick={registerSignedIn}
                disabled={busy || !detailsValid}
              >
                {busy ? "Submitting…" : "Register as Channel Partner"}
              </Button>
            ) : !otpSent ? (
              <Button
                className="w-full bg-agent hover:bg-agent-dark !text-white border-0"
                onClick={sendOtp}
                disabled={busy || !detailsValid}
              >
                {busy ? "Sending…" : (<><Phone className="w-4 h-4 mr-1.5" /> Send OTP</>)}
              </Button>
            ) : (
              <div className="space-y-2.5">
                <Button
                  className="w-full bg-agent hover:bg-agent-dark !text-white border-0"
                  onClick={verifyAndRegister}
                  disabled={busy || f.otp.length !== 6}
                >
                  {busy ? "Verifying…" : "Verify & Register"}
                </Button>
                <div className="flex items-center justify-between text-xs">
                  <button
                    className="font-semibold text-ink-secondary hover:underline"
                    onClick={() => { setOtpSent(false); set("otp", ""); setError(""); }}
                    disabled={busy}
                  >
                    Change details
                  </button>
                  <button
                    className="font-semibold text-agent-dark hover:underline"
                    onClick={sendOtp}
                    disabled={busy}
                  >
                    Resend code
                  </button>
                </div>
              </div>
            )}
            <p className="mt-3 text-center text-xs text-ink-muted">
              You can add your KYC documents later from Settings.
            </p>
          </div>
        </div>
      </div>
    </Container>
  );
}
