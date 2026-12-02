import { useEffect } from "react";
import { api } from "../../lib/api";
import { useAuth } from "../../hooks/useAuth";
import { useAuthStore } from "../../store/useAuthStore";

/** The account has no usable mobile — shown by the wizards' step validation. */
export const ACCOUNT_PHONE_MISSING =
  "Your account has no mobile number. Add one in your profile settings, then publish.";

/**
 * Listing contact, taken from the poster's account — there is no form for it.
 * Buyers' Call / WhatsApp reach the registered number: the channel partner
 * profile's number for partners, otherwise the account's own phone (OTP
 * sign-ups always have one). Renders nothing; mount it once per wizard so the
 * `agent` block is filled before the last step's validation runs.
 *
 * The parent form's `agent` object receives:
 *   postedBy ("agent" for partners, the form's default otherwise),
 *   name, phone, email, agencyName, specialization, licenseNo, reraId
 */
export default function AgentDetailsStep({ value, onChange }) {
  const { user, isAgent } = useAuth();

  useEffect(() => {
    let alive = true;
    const apply = (acct, profile) => {
      if (!alive) return;
      const digits = String(profile?.phone || acct?.phone || "").replace(/\D/g, "").slice(-10);
      onChange({
        ...value,
        ...(profile ? { postedBy: "agent" } : {}),
        name: profile?.name || acct?.name || "",
        phone: digits,
        email: profile?.email || acct?.email || "",
        agencyName: profile?.agency || value.agencyName || "",
        specialization: profile?.specialization || value.specialization || "Residential",
        licenseNo: profile?.licenseNo || value.licenseNo || "",
        reraId: profile?.reraId || value.reraId || "",
        contactConsent: true,
      });
    };
    // Fresh account (the signed-in copy can predate a phone added later),
    // then the partner profile when there is one.
    useAuthStore.getState().refreshUser().then((fresh) => {
      const acct = fresh || user;
      if (!isAgent) { apply(acct, null); return; }
      api.get("/agents/me").then((p) => apply(acct, p)).catch(() => apply(acct, null));
    });
    return () => { alive = false; };
    // Once per wizard; the account does not change while posting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAgent]);

  return null;
}
