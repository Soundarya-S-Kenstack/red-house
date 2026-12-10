import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import { useId } from "react";
import { useScrollLock } from "../../hooks/useScrollLock";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { cn } from "../../lib/cn";

const sizes = { sm: "max-w-sm", md: "max-w-md", lg: "max-w-2xl", xl: "max-w-4xl" };
// Only the larger sizes (multi-step wizards, admin edit forms) need to fill
// the viewport on mobile so their internal content can scroll. Small dialogs
// (confirmations, phone capture, login) should hug their content instead —
// forcing them full-height left a wall of empty space below short content.
const fullHeightOnMobile = { sm: false, md: false, lg: true, xl: true };

/** `fullHeight` prop wins when given, so a wide-but-short dialog (the login
 *  modal needs max-w-2xl for its two-column desktop layout) can still hug its
 *  content on a phone instead of stretching to the full viewport. */
const resolveFullHeight = (size, override) =>
  override === undefined ? fullHeightOnMobile[size] : override;

// `bare` drops the header bar and body padding so a dialog can draw its own
// chrome (e.g. the login modal's split panel with its own close button).
// `backdropClassName` overrides the dimmed backdrop (the /search page shows
// its popup on plain white); `panelClassName` adds classes to the dialog box.
// `scrollable={false}` drops the scroll area and the panel's clipping, for a
// short fixed dialog whose dropdowns must open past its edge (the /search
// popup) — the dialog then draws its own rounded top if it needs one.
export default function Modal({ open, onClose, title, size = "md", children, footer, fullHeight, bare = false, labelledBy, backdropClassName, panelClassName, scrollable = true }) {
  useScrollLock(open);
  // Handles Escape, traps Tab inside the dialog, and restores focus on close.
  const trapRef = useFocusTrap(open, onClose);
  const titleId = useId();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className={cn(
            "fixed inset-0 z-50 flex items-center justify-center",
            resolveFullHeight(size, fullHeight) ? "p-0 sm:p-4" : "p-4"
          )}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        >
          <div className={cn("absolute inset-0", backdropClassName || "bg-black/50")} onClick={onClose} />
          <motion.div
            ref={trapRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : labelledBy}
            tabIndex={-1}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className={cn(
              "relative w-full max-h-full bg-white shadow-pop outline-none flex flex-col",
              scrollable ? "overflow-hidden" : "overflow-visible",
              resolveFullHeight(size, fullHeight) ? "h-full sm:h-auto sm:rounded-2xl" : "rounded-2xl",
              sizes[size],
              panelClassName
            )}
          >
            {!bare && (title || onClose) && (
              <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-line shrink-0">
                <h3 id={titleId} className="text-sm sm:text-base font-semibold text-ink truncate">{title}</h3>
                <button
                  onClick={onClose}
                  className="-mr-1 flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full hover:bg-surface-muted"
                  aria-label="Close"
                >
                  <X className="w-5 h-5 text-ink-secondary" />
                </button>
              </div>
            )}
            <div className={cn("grow", scrollable && "overflow-y-auto", !bare && "p-3 sm:p-5")}>{children}</div>
            {footer && <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-t border-line bg-surface-muted shrink-0">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
