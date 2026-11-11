import { useCallback, useEffect, useRef, useState } from "react";
import { Phone, ArrowRight, ShieldCheck, User } from "lucide-react";
import Modal from "../common/Modal";
import Input from "../common/Input";
import Button from "../common/Button";
import { api } from "../../lib/api";
import { useAuth } from "../../hooks/useAuth";

/**
 * Lead capture shown between a hero search and its results page.
 *
 * The form lives in an inner component that only mounts while `open` is true,
 * so each search starts with an empty field and a cleared loading flag — the
 * modal is kept mounted by its parent, and a single long-lived state pair
 * would otherwise carry the previous search's number into the next one.
 */
export default function PhoneCaptureModal({ open, onClose, locality, city, district, locationIds, searchQuery, searchType, category, onComplete }) {
  return (
    <Modal open={open} onClose={onClose} size="sm">
      {open && (
        <PhoneCaptureForm
          locality={locality}
          city={city}
          district={district}
          locationIds={locationIds}
          searchQuery={searchQuery}
          searchType={searchType}
          category={category}
          onComplete={onComplete}
        />
      )}
    </Modal>
  );
}

function PhoneCaptureForm({ locality, city, district, locationIds, searchQuery, searchType, category, onComplete }) {
  // A signed-in buyer's own details are prefilled, so they only confirm.
  const { user } = useAuth();
  const [phone, setPhone] = useState(() => String(user?.phone ?? "").replace(/\D/g, "").slice(-10));
  const [name, setName] = useState(() => user?.name ?? "");
  const [loading, setLoading] = useState(false);

  const inputRef = useRef(null);

  // Modal's focus trap focuses the first focusable node (the header close
  // button) on a requestAnimationFrame, which lands *after* React applies
  // autoFocus — so autoFocus alone left the cursor on the close button. Claim
  // focus on a later frame so the number pad opens on the field itself.
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  // Stable close handler — Modal's focus trap re-runs whenever this identity
  // changes, which would yank focus back to the header close button on every
  // keystroke. useCallback keeps the reference constant across renders.
  const handleSkip = useCallback(() => {
    onComplete();
  }, [onComplete]);

  const handleSubmit = async (e) => {
    e?.preventDefault();
    // Enter can fire submit again while the lead POST is still in flight,
    // which would navigate twice and double-record the lead.
    if (loading) return;
    if (phone.length === 10) {
      setLoading(true);
      try {
        await api.post("/search-leads", {
          phone,
          name: name.trim() || undefined,
          locality,
          city,
          district,
          ...locationIds,
          searchQuery,
          searchType,
          category,
        });
      } catch {
        // Continue search even if lead post fails
      } finally {
        setLoading(false);
      }
    }
    onComplete();
  };

  return (
    <div className="p-2 text-center relative">
      <div className="w-12 h-12 rounded-full bg-brand-light text-brand mx-auto flex items-center justify-center mb-3">
        <Phone className="w-6 h-6" />
      </div>

      <h3 className="text-lg font-extrabold text-ink">Get Channel Partner Assistance</h3>
      <p className="text-xs text-ink-secondary mt-1 max-w-xs mx-auto">
        Leave your phone number to receive instant updates &amp; exclusive deals from verified Channel Partners in <span className="font-bold text-brand">{locality || city || district || "this area"}</span>.
      </p>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <Input
          type="text"
          autoComplete="name"
          placeholder="Your name (optional)"
          value={name}
          onChange={(e) => setName(e.target.value.slice(0, 150))}
          prefix={<User className="w-4 h-4 text-ink-muted" />}
        />
        <Input
          ref={inputRef}
          type="tel"
          inputMode="numeric"
          placeholder="10-digit mobile number"
          value={phone}
          onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
          prefix={<Phone className="w-4 h-4 text-ink-muted" />}
          required
        />

        <Button
          type="submit"
          className="w-full justify-center"
          loading={loading}
          disabled={phone.length !== 10}
        >
          Get Expert Connect <ArrowRight className="w-4 h-4 ml-1" />
        </Button>
      </form>

      <div className="mt-3 flex items-center justify-between text-xs text-ink-muted">
        <span className="flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Safe &amp; Confidential
        </span>
        <button
          type="button"
          onClick={handleSkip}
          className="text-ink-muted hover:text-brand underline font-medium"
        >
          Skip for now
        </button>
      </div>
    </div>
  );
}
