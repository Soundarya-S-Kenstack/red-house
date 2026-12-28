import { useEffect, useRef, useState } from "react";
import { api } from "../../lib/api";
import { useAuth } from "../../hooks/useAuth";
import { useAuthStore } from "../../store/useAuthStore";
import CustomerContactField from "./CustomerContactField";

/** The account has no usable mobile — shown by the wizards' step validation. */
export const ACCOUNT_PHONE_MISSING =
  "This listing has no valid mobile number. Check the contact number, or add one in your profile settings.";

/**
 * Listing contact, taken from the poster's account. Partners have no field for
 * it; a Super Admin can type the customer's number instead (shown while
 * `visible`, starting from `savedPhone` when editing).
 * Buyers' Call / WhatsApp reach the registered number: the channel partner
 * profile's number for partners, otherwise the account's own phone (OTP
 * sign-ups always have one). Mount it once per wizard, on every step, so the
 * `agent` block is filled before the last step's validation runs.
 *
 * The parent form's `agent` object receives:
 *   postedBy ("agent" for partners, the form's default otherwise),
 *   name, phone, email, agencyName, specialization, licenseNo, reraId
 */
export default function AgentDetailsStep({ value, onChange, visible = false, savedPhone }) {
  const { user, isAgent, isSuperAdmin } = useAuth();
  const [customer, setCustomer] = useState((isSuperAdmin && savedPhone) || "");
  const customerRef = useRef(customer);
  const [accountPhone, setAccountPhone] = useState("");

  const changeCustomer = (v) => {
    customerRef.current = v;
    setCustomer(v);
    onChange({ ...value, phone: v || accountPhone });
  };

  useEffect(() => {
    let alive = true;
    const apply = (acct, profile) => {
      if (!alive) return;
      const digits = String(profile?.phone || acct?.phone || "").replace(/\D/g, "").slice(-10);
      setAccountPhone(digits);
      onChange({
        ...value,
        ...(profile ? { postedBy: "agent" } : {}),
        name: profile?.name || acct?.name || "",
        phone: customerRef.current || digits,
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

  return visible ? <CustomerContactField value={customer} onChange={changeCustomer} /> : null;
}
