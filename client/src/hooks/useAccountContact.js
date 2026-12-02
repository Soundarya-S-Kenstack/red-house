import { useEffect } from "react";
import { api } from "../lib/api";
import { useAuthStore } from "../store/useAuthStore";

/**
 * Listing forms have no contact fields: a new listing is reached on the
 * poster's registered number. Resolves the signed-in account's contact —
 * partner profile first, then a fresh read of the account (the copy saved at
 * sign-in can predate a phone added in Settings) — and hands it to `apply`
 * once. Skipped when `enabled` is false (e.g. editing, where the listing
 * already has its contact).
 *
 * `apply` receives { name, phone, email }; phone is 10 digits or "".
 */
export function useAccountContact(enabled, apply) {
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    const store = useAuthStore.getState();
    const done = (profile, acct) => {
      if (!alive) return;
      const digits = String(profile?.phone || acct?.phone || "").replace(/\D/g, "").slice(-10);
      apply({
        name: profile?.name || acct?.name || "",
        phone: /^[6-9]\d{9}$/.test(digits) ? digits : "",
        email: profile?.email || acct?.email || "",
      });
    };
    store.refreshUser().then((fresh) => {
      const acct = fresh || store.user;
      api.get("/agents/me").then((p) => done(p, acct)).catch(() => done(null, acct));
    });
    return () => { alive = false; };
    // Once per opened form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);
}

export const ACCOUNT_PHONE_MISSING_ADMIN =
  "Your account has no mobile number. Add one in Admin → Settings, then publish.";
