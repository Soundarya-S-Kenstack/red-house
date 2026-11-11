import { Loader2, Upload } from "lucide-react";
import { cn } from "../../lib/cn";

/**
 * Compact single-page posting layout used by /post-product and /post-service.
 *
 * Replaces the multi-step wizard shell: every field lives on one scrolling
 * page, grouped into small titled cards with a tinted section icon. Related
 * short fields sit two-per-row, which is what actually shortens the page —
 * the old flow put each field on its own full-width row across eight steps.
 */

/** Page title bar. Sticky so the poster keeps context while scrolling. */
export function CompactHeader({ title, subtitle, onBack }) {
  return (
    <div className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-2xl px-4 py-3.5 flex items-center gap-3">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className="shrink-0 p-1.5 -ml-1.5 rounded-lg text-slate-700 transition hover:bg-slate-100"
          >
            <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </button>
        )}
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">{title}</h1>
          {subtitle && <p className="text-xs text-slate-500 truncate">{subtitle}</p>}
        </div>
      </div>
    </div>
  );
}

const TINTS = {
  blue:   "bg-blue-50 text-blue-600",
  indigo: "bg-indigo-50 text-indigo-600",
  green:  "bg-emerald-50 text-emerald-600",
  amber:  "bg-amber-50 text-amber-600",
  red:    "bg-red-50 text-red-600",
  purple: "bg-purple-50 text-purple-600",
  teal:   "bg-teal-50 text-teal-600",
};

/**
 * One titled group of fields. `tint` colours the leading icon so sections are
 * scannable at a glance, matching the reference design.
 */
export function Section({ icon: Icon, title, tint = "blue", children, className }) {
  return (
    <section className={cn("rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm", className)}>
      <div className="flex items-center gap-3 mb-4">
        <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center shrink-0", TINTS[tint] || TINTS.blue)}>
          <Icon className="w-[18px] h-[18px]" />
        </div>
        <h2 className="text-base font-extrabold text-slate-900">{title}</h2>
      </div>
      <div className="space-y-3.5">{children}</div>
    </section>
  );
}

/** Two fields side by side on all but the narrowest screens. */
export function Row({ children, className }) {
  return <div className={cn("grid grid-cols-2 gap-3", className)}>{children}</div>;
}

/**
 * Repeating single-value rows (What's included / Features) rendered as a
 * numbered list with one "Add more" button, as in the reference.
 */
export function RepeatList({ items, onChange, placeholder, addLabel = "Add More", max = 15 }) {
  const setAt = (i, v) => onChange(items.map((x, idx) => (idx === i ? v : x)));
  const add = () => onChange([...items, ""]);
  const removeAt = (i) => onChange(items.filter((_, idx) => idx !== i));

  return (
    <div className="space-y-2.5">
      {items.map((val, i) => (
        <div key={i} className="flex items-center gap-2.5">
          <span className="w-8 h-9 shrink-0 rounded-lg bg-slate-100 text-slate-500 text-xs font-bold flex items-center justify-center">
            {i + 1}
          </span>
          <input
            value={val}
            onChange={(e) => setAt(i, e.target.value)}
            placeholder={placeholder}
            className="flex-1 min-w-0 h-9 rounded-lg border border-line-strong bg-white px-3 text-sm text-ink placeholder:text-ink-muted outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/30"
          />
          {items.length > 1 && (
            <button
              type="button"
              onClick={() => removeAt(i)}
              aria-label={`Remove item ${i + 1}`}
              className="shrink-0 w-9 h-9 rounded-lg border border-slate-300 bg-white text-slate-400 flex items-center justify-center transition hover:border-danger hover:text-danger"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
            </button>
          )}
        </div>
      ))}
      {items.length < max && (
        <button
          type="button"
          onClick={add}
          className="w-full h-10 rounded-lg border border-emerald-500/60 bg-emerald-50 text-sm font-bold text-emerald-700 transition hover:bg-emerald-100 inline-flex items-center justify-center gap-2"
        >
          <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><path d="M12 8v8M8 12h8" strokeLinecap="round" /></svg>
          {addLabel}
        </button>
      )}
    </div>
  );
}

/**
 * Submit / cancel actions. Deliberately NOT sticky — the bar sits at the end
 * of the form and scrolls away with the content, so it never covers the last
 * fields on short screens.
 */
export function SubmitBar({ onSubmit, onCancel, submitting, submitLabel = "Submit", disabled }) {
  return (
    <div className="mx-auto max-w-2xl px-4 pb-6 space-y-2.5">
      <button
        type="button"
        onClick={onSubmit}
        disabled={submitting || disabled}
        className="w-full h-12 rounded-xl bg-brand text-white text-base font-extrabold shadow-lg shadow-brand/25 transition hover:bg-brand-dark disabled:opacity-50 disabled:pointer-events-none inline-flex items-center justify-center gap-2"
      >
        {submitting
          ? <><Loader2 className="w-5 h-5 animate-spin" /> Submitting…</>
          : <><Upload className="w-5 h-5" /> {submitLabel}</>}
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="w-full h-11 rounded-xl border border-brand/40 bg-white text-sm font-bold text-brand transition hover:bg-brand-light"
      >
        Cancel
      </button>
    </div>
  );
}

/** Shared label + optional required marker for raw controls. */
export function Field({ label, required, error, hint, children }) {
  return (
    <div className="w-full min-w-0">
      {label && (
        <label className="block text-sm font-bold text-slate-800 mb-1.5">
          {label} {required && <span className="text-danger">*</span>}
        </label>
      )}
      {children}
      {(error || hint) && (
        <p className={cn("mt-1 text-xs", error ? "text-danger" : "text-slate-500")}>{error || hint}</p>
      )}
    </div>
  );
}
