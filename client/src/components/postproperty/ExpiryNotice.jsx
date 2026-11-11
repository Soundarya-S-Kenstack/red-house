import { CalendarClock } from "lucide-react";

/**
 * Shows when a freshly-published listing will expire, plus the reminder date.
 * Channel partners are notified 5 days before expiry, so both dates are
 * surfaced here to set expectations at the moment of publishing.
 *
 * Durations are set server-side (property 60 days, project 90 days, service
 * 6 months, product 180 days); this component only renders whatever
 * `expiresAt` came back.
 */

const REMINDER_DAYS = 5;

const fmt = (d) =>
  d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

export default function ExpiryNotice({ expiresAt, className = "" }) {
  if (!expiresAt) return null;

  const expiry = new Date(expiresAt);
  if (Number.isNaN(expiry.getTime())) return null;

  const remindOn = new Date(expiry);
  remindOn.setDate(remindOn.getDate() - REMINDER_DAYS);

  const daysLeft = Math.max(
    0,
    Math.ceil((expiry - new Date()) / (1000 * 60 * 60 * 24))
  );

  return (
    <div className={`rounded-2xl border border-amber-200 bg-amber-50/80 p-5 shadow-sm ${className}`}>
      <div className="flex items-start gap-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-white text-amber-700">
          <CalendarClock className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h4 className="text-sm font-extrabold text-amber-950">
            Listing active until {fmt(expiry)}
          </h4>
          <p className="mt-1 text-xs leading-relaxed text-amber-900">
            That is <span className="font-bold">{daysLeft} days</span> from today. We will send you a
            reminder on <span className="font-bold">{fmt(remindOn)}</span> — {REMINDER_DAYS} days
            before it expires — so you can renew it in time.
          </p>
        </div>
      </div>
    </div>
  );
}
