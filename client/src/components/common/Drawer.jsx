import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useId } from "react";
import { useScrollLock } from "../../hooks/useScrollLock";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { cn } from "../../lib/cn";

const sideMap = {
  right: { closed: { x: "100%" }, open: { x: 0 }, pos: "right-0 top-0 h-full w-full max-w-md" },
  left:  { closed: { x: "-100%" }, open: { x: 0 }, pos: "left-0 top-0 h-full w-full max-w-md" },
  bottom:{ closed: { y: "100%" }, open: { y: 0 }, pos: "bottom-0 left-0 right-0 max-h-[90vh] rounded-t-2xl" },
};

export default function Drawer({ open, onClose, side = "right", title, children, footer, className }) {
  useScrollLock(open);
  // The drawer previously had no Escape handler at all — the mobile nav and
  // filter drawer could only be closed with a pointer.
  const trapRef = useFocusTrap(open, onClose);
  const titleId = useId();
  const s = sideMap[side] || sideMap.right;

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/50" onClick={onClose} />
          <motion.div
            ref={trapRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            tabIndex={-1}
            className={cn("absolute bg-white shadow-pop flex flex-col outline-none", s.pos, className)}
            initial={s.closed} animate={s.open} exit={s.closed}
            transition={{ type: "spring", damping: 26, stiffness: 220 }}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-line">
              <h3 id={titleId} className="text-base font-semibold text-ink">{title}</h3>
              <button
                onClick={onClose}
                className="-mr-1 flex h-10 w-10 items-center justify-center rounded-full hover:bg-surface-muted"
                aria-label="Close"
              >
                <X className="w-5 h-5 text-ink-secondary" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">{children}</div>
            {footer && <div className="px-5 py-4 border-t border-line bg-surface-muted">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
