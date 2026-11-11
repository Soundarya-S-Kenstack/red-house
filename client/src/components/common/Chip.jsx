import { X } from "lucide-react";
import { cn } from "../../lib/cn";

/**
 * When `removable`, this renders as two sibling buttons inside a wrapper
 * rather than a button nested in a button. The old markup put a
 * `<span role="button">` inside the outer `<button>` — invalid HTML, not
 * focusable, and with no key handler, so active filter chips could not be
 * removed by keyboard at all.
 */
export default function Chip({ children, active, removable, onRemove, onClick, className, removeLabel }) {
  if (!removable) {
    return (
      <button type="button" onClick={onClick} className={cn("chip", active && "chip-active", className)}>
        {children}
      </button>
    );
  }

  return (
    <span className={cn("chip gap-0 pr-0", active && "chip-active", className)}>
      <button
        type="button"
        onClick={onClick}
        className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        {children}
      </button>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onRemove?.(); }}
        aria-label={removeLabel || `Remove ${typeof children === "string" ? children : "filter"}`}
        className="ml-1 flex h-7 w-7 items-center justify-center rounded-full hover:bg-black/10"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </span>
  );
}
