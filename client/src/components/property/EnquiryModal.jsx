import { useId, useState } from "react";
import { CheckCircle2, Send } from "lucide-react";
import Modal from "../common/Modal";
import Input from "../common/Input";
import Button from "../common/Button";
import { useAuthStore } from "../../store/useAuthStore";
import { api, ApiError } from "../../lib/api";

const MESSAGE_MAX = 500; // mirrors the server-side truncation in EnquiryService::create

const intents = {
  contact: {
    title: "Contact Owner",
    lead: "Share your details and the owner will get back to you.",
    defaultMessage: "",
    cta: "Send enquiry",
  },
  visit: {
    title: "Book a Site Visit",
    lead: "Tell us when you'd like to visit and we'll arrange it.",
    defaultMessage: "I'd like to schedule a site visit. Please suggest available times.",
    cta: "Request visit",
  },
  whatsapp: {
    title: "WhatsApp Enquiry",
    lead: "We'll record your enquiry and open WhatsApp so you can chat directly.",
    defaultMessage: "",
    cta: "Send & open WhatsApp",
  },
};

/**
 * Shared lead-capture modal for properties, projects and products.
 *
 * Deliberately NOT gated behind auth: `POST /api/enquiries` uses optional auth
 * so guests can enquire, which is the majority of real traffic. When a user IS
 * signed in we prefill their details and the server links the lead to them.
 */
export default function EnquiryModal({ open, onClose, intent = "contact", ...rest }) {
  const copy = intents[intent] || intents.contact;
  return (
    <Modal open={open} onClose={onClose} title={copy.title} size="sm">
      {/* Keyed on intent so switching CTAs (or reopening) remounts the form
          with fresh state — no stale values or lingering success screen. */}
      <EnquiryForm key={intent} onClose={onClose} copy={copy} intent={intent} {...rest} />
    </Modal>
  );
}

export function EnquiryForm({
  onClose,
  copy,
  intent,
  listingType = "property",
  listingId,
  listingTitle,
  ownerPhone,
}) {
  const user = useAuthStore((s) => s.user);
  const messageId = useId();

  const [f, setF] = useState(() => ({
    name: user?.name || "",
    phone: user?.phone || "",
    email: user?.email || "",
    message: copy.defaultMessage,
  }));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const set = (k, v) => {
    setF((s) => ({ ...s, [k]: v }));
    setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e)); // clear as the user corrects
  };

  const validate = () => {
    const errs = {};
    if (!f.name.trim()) errs.name = "Required";
    else if (f.name.trim().length > 120) errs.name = "Name is too long";
    if (!/^[6-9]\d{9}$/.test(f.phone)) errs.phone = "Enter a 10-digit Indian mobile number";
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) errs.email = "Enter a valid email";
    if (f.message.length > MESSAGE_MAX) errs.message = `Keep it under ${MESSAGE_MAX} characters`;
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const openWhatsApp = () => {
    if (!ownerPhone) return;
    const digits = String(ownerPhone).replace(/\D/g, "").slice(-10);
    if (digits.length !== 10) return;
    const text = encodeURIComponent(
      `Hi, I'm interested in "${listingTitle || "your listing"}" on Red House.`
    );
    window.open(`https://wa.me/91${digits}?text=${text}`, "_blank", "noopener,noreferrer");
  };

  const submit = async (e) => {
    e?.preventDefault();
    if (!validate()) return;
    setBusy(true);
    try {
      await api.post(
        "/enquiries",
        {
          listingType,
          listingId,
          name: f.name.trim(),
          phone: f.phone,
          email: f.email.trim() || undefined,
          message: f.message.trim() || undefined,
        },
        { auth: false }
      );
      setSent(true);
      if (intent === "whatsapp") openWhatsApp();
    } catch (err) {
      if (err instanceof ApiError && err.status === 422 && err.errors) {
        // Server validation shape is { field: ["message"] } — surface it inline
        // rather than as a toast, so the user can see which field is wrong.
        const mapped = {};
        Object.entries(err.errors).forEach(([k, v]) => {
          mapped[k] = Array.isArray(v) ? v[0] : String(v);
        });
        setErrors(mapped);
      } else if (err instanceof ApiError && err.status === 429) {
        setErrors({ form: "Too many enquiries just now. Please wait a moment and try again." });
      } else if (err instanceof ApiError && err.status === 404) {
        setErrors({ form: "This listing is no longer available." });
      } else {
        setErrors({ form: err instanceof ApiError ? err.message : "Could not send your enquiry. Check your connection and try again." });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {sent ? (
        <div className="text-center py-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-green-50 text-success">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-ink">Enquiry sent</h3>
          <p className="mt-1 text-sm text-ink-secondary">
            {listingTitle
              ? `The owner of "${listingTitle}" has been notified and will contact you shortly.`
              : "The owner has been notified and will contact you shortly."}
          </p>
          <Button className="mt-5 w-full" onClick={onClose}>Done</Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3" noValidate>
          <p className="text-sm text-ink-secondary">{copy.lead}</p>

          {errors.form && (
            <div role="alert" className="rounded-lg border border-danger/30 bg-red-50 px-3 py-2 text-sm text-danger">
              {errors.form}
            </div>
          )}

          <Input
            label="Your name"
            value={f.name}
            onChange={(e) => set("name", e.target.value)}
            error={errors.name}
            autoComplete="name"
          />
          <Input
            label="Phone"
            prefix={<span className="text-sm text-ink-muted">+91</span>}
            value={f.phone}
            onChange={(e) => set("phone", e.target.value.replace(/\D/g, "").slice(0, 10))}
            error={errors.phone}
            placeholder="10-digit mobile"
            inputMode="numeric"
            autoComplete="tel-national"
          />
          <Input
            label="Email (optional)"
            type="email"
            value={f.email}
            onChange={(e) => set("email", e.target.value)}
            error={errors.email}
            placeholder="you@email.com"
            autoComplete="email"
          />

          <div>
            <label htmlFor={messageId} className="block text-sm font-medium text-ink mb-1">
              Message (optional)
            </label>
            <textarea
              id={messageId}
              rows={3}
              maxLength={MESSAGE_MAX}
              value={f.message}
              onChange={(e) => set("message", e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-brand"
            />
            <div className="mt-1 flex justify-between text-xs">
              <span className="text-danger">{errors.message}</span>
              <span className="text-ink-muted">{f.message.length}/{MESSAGE_MAX}</span>
            </div>
          </div>

          <Button
            type="submit"
            className="w-full"
            loading={busy}
            leftIcon={<Send className="h-4 w-4" />}
          >
            {busy ? "Sending…" : copy.cta}
          </Button>
          <p className="text-center text-[11px] text-ink-muted">
            Free enquiry &middot; No spam &middot; Verified listings
          </p>
        </form>
      )}
    </>
  );
}
