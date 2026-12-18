import { cn } from "../../lib/cn";

/**
 * Shared chrome for the step-by-step posting wizards (Sell/Rent, Wanted, PG,
 * Joint Venture, Layout and Apartment projects).
 *
 * Phones: nothing is boxed inside the page. The wizard card, its step header
 * and every FormBlock sit flat on the page with hairline dividers, so fields
 * use the full width instead of losing ~16px per nested card on each side.
 * From `sm` up the familiar card look returns, at the same density as the
 * single-page Product / Service forms (CompactFormLayout's Section).
 */

/** Outer wizard card. */
export const WIZARD_CARD =
  "bg-white sm:rounded-2xl sm:border sm:border-slate-200/80 sm:shadow-lg sm:shadow-slate-900/5 sm:overflow-hidden";

/** Step header band ("Step 2 of 4 / Towers & Units"). */
export const WIZARD_HEADER = "border-b border-slate-100 px-0 pb-3 sm:px-6 sm:py-4 sm:bg-slate-50/60";

/** Scrolling step content. */
export const WIZARD_BODY = "py-4 sm:p-6 space-y-4 sm:space-y-5";

/** Wraps one step's FormBlocks. */
export const WIZARD_STEP = "space-y-4 sm:space-y-5";

/** Previous / Continue bar under the content. Not sticky on purpose. */
export const WIZARD_FOOTER =
  "border-t border-slate-100 pt-4 sm:bg-slate-50/60 sm:px-6 sm:py-4 flex flex-wrap items-center justify-between gap-3";

const TINTS = {
  blue: "bg-blue-50 text-blue-600 ring-blue-100",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  amber: "bg-amber-50 text-amber-700 ring-amber-200",
};

/** One titled group of fields inside a wizard step. */
export function FormBlock({ icon: Icon, title, tint = "blue", children, className }) {
  return (
    <section
      className={cn(
        // Flat on phones (top hairline separates blocks); a card from sm up.
        "border-t border-slate-100 pt-4 first:border-t-0 first:pt-0",
        "sm:rounded-xl sm:border sm:border-slate-200/90 sm:p-5 sm:shadow-sm sm:first:border-t sm:first:pt-5",
        className
      )}
    >
      <div className="mb-3 flex items-center gap-2.5">
        <div className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1", TINTS[tint] || TINTS.blue)}>
          <Icon className="h-4 w-4" />
        </div>
        <h3 className="min-w-0 text-[15px] font-bold text-slate-900">{title}</h3>
      </div>
      <div>{children}</div>
    </section>
  );
}
