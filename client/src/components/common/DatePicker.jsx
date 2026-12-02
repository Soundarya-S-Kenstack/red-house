import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "../../lib/cn";

/**
 * Minimal calendar date picker, replacing <input type="date">.
 *
 * Value in/out is the same "YYYY-MM-DD" string a native date input uses, and
 * `onChange` receives `{ target: { value, name } }`, so it drops into the
 * existing `(e) => set(e.target.value)` handlers. `min` / `max` (also
 * "YYYY-MM-DD") disable out-of-range days.
 *
 * Keyboard on the grid: arrows move by day/week, PageUp/PageDown by month,
 * Enter picks, Esc closes.
 */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DOW = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

const pad = (n) => String(n).padStart(2, "0");
const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseISO = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};
const sameDay = (a, b) => a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const display = (d) => d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

export default function DatePicker({
  value, onChange, name, id, min, max, disabled = false, invalid = false,
  placeholder = "Select date", clearable = true, tone = "brand", className,
  "aria-label": ariaLabel, "aria-labelledby": ariaLabelledBy,
}) {
  const autoId = useId();
  const triggerId = id || `dp-${autoId}`;
  const selected = parseISO(value);
  const minD = parseISO(min);
  const maxD = parseISO(max);
  const today = new Date();

  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => selected || today);   // month on screen
  const [focus, setFocus] = useState(() => selected || today); // keyboard cursor
  const [mode, setMode] = useState("days"); // days | years
  const [pos, setPos] = useState(null);
  const triggerRef = useRef(null);
  const popRef = useRef(null);
  const gridRef = useRef(null);

  const outOfRange = (d) => (minD && d < minD) || (maxD && d > maxD);
  const accent = tone === "admin" ? "admin" : "brand";

  const place = useCallback(() => {
    const r = triggerRef.current?.getBoundingClientRect();
    if (!r) return;
    const H = 360;
    const up = window.innerHeight - r.bottom < H && r.top > H;
    const left = Math.min(r.left, window.innerWidth - 308);
    setPos({ left: Math.max(8, left), top: up ? undefined : r.bottom + 6, bottom: up ? window.innerHeight - r.top + 6 : undefined });
  }, []);

  const openPicker = () => {
    if (disabled) return;
    const start = selected || today;
    setView(start); setFocus(start); setMode("days");
    place(); setOpen(true);
  };
  const close = (refocus = true) => { setOpen(false); if (refocus) triggerRef.current?.focus(); };
  const emit = (v) => onChange?.({ target: { value: v, name } });
  const pick = (d) => { if (outOfRange(d)) return; emit(toISO(d)); close(); };

  useLayoutEffect(() => {
    if (!open) return;
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => { window.removeEventListener("scroll", place, true); window.removeEventListener("resize", place); };
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (triggerRef.current?.contains(e.target) || popRef.current?.contains(e.target)) return;
      close(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  // Move real focus onto the cursor day so screen readers follow it.
  useEffect(() => {
    if (open && mode === "days") gridRef.current?.querySelector('[data-focus="true"]')?.focus();
  }, [open, focus, mode]);

  const moveFocus = (d) => { setFocus(d); if (d.getMonth() !== view.getMonth() || d.getFullYear() !== view.getFullYear()) setView(d); };
  const onGridKey = (e) => {
    const map = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (map[e.key] != null) { e.preventDefault(); moveFocus(addDays(focus, map[e.key])); return; }
    if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      moveFocus(new Date(focus.getFullYear(), focus.getMonth() + (e.key === "PageUp" ? -1 : 1), Math.min(focus.getDate(), 28)));
      return;
    }
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(focus); return; }
    if (e.key === "Escape") { e.preventDefault(); close(); }
  };

  // Monday-first 6×7 grid.
  const first = new Date(view.getFullYear(), view.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i - offset));
  const yearStart = view.getFullYear() - 6;

  const ringFocus = accent === "admin" ? "focus-visible:ring-admin" : "focus-visible:ring-brand";

  return (
    <div className={cn("relative w-full", className)}>
      <div
        className={cn(
          "flex h-10 w-full items-center rounded-lg border bg-white transition",
          disabled
            ? "cursor-not-allowed border-dashed border-line bg-surface-muted"
            : invalid
              ? "border-danger"
              : accent === "admin"
                ? "border-line-strong/70 hover:border-admin focus-within:border-admin focus-within:ring-2 focus-within:ring-admin/20"
                : "border-line-strong/70 hover:border-brand focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20",
          open && (accent === "admin" ? "border-admin ring-2 ring-admin/20" : "border-brand ring-2 ring-brand/20")
        )}
      >
        <button
          ref={triggerRef}
          id={triggerId}
          type="button"
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          onClick={() => (open ? close() : openPicker())}
          onKeyDown={(e) => { if (!open && (e.key === "ArrowDown" || e.key === "Enter")) { e.preventDefault(); openPicker(); } }}
          className="flex h-full min-w-0 flex-1 items-center gap-2 pl-3 pr-2 text-left text-sm outline-none"
        >
          <CalendarDays className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
          <span className={cn("truncate", selected ? "font-medium text-ink" : "text-ink-muted")}>
            {selected ? display(selected) : placeholder}
          </span>
        </button>
        {clearable && selected && !disabled && (
          <button type="button" onClick={() => emit("")} aria-label="Clear date" className="mr-2 rounded-full p-1 text-ink-muted hover:bg-surface-muted hover:text-ink">
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && pos && createPortal(
        <div
          ref={popRef}
          role="dialog"
          aria-modal="false"
          aria-label="Choose date"
          style={{ position: "fixed", left: pos.left, top: pos.top, bottom: pos.bottom, zIndex: 1000 }}
          onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); close(); } }}
          className="w-[300px] animate-fade-up rounded-2xl border border-line bg-white p-3 shadow-pop motion-reduce:animate-none"
        >
          {/* Header */}
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setView(mode === "years" ? new Date(view.getFullYear() - 12, view.getMonth(), 1) : new Date(view.getFullYear(), view.getMonth() - 1, 1))}
              aria-label={mode === "years" ? "Earlier years" : "Previous month"}
              className={cn("flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2", ringFocus)}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setMode((m) => (m === "days" ? "years" : "days"))}
              aria-live="polite"
              className={cn("rounded-lg px-3 py-1.5 text-sm font-bold text-ink hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2", ringFocus)}
            >
              {mode === "years" ? `${yearStart} – ${yearStart + 11}` : `${MONTHS[view.getMonth()]} ${view.getFullYear()}`}
            </button>
            <button
              type="button"
              onClick={() => setView(mode === "years" ? new Date(view.getFullYear() + 12, view.getMonth(), 1) : new Date(view.getFullYear(), view.getMonth() + 1, 1))}
              aria-label={mode === "years" ? "Later years" : "Next month"}
              className={cn("flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2", ringFocus)}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {mode === "years" ? (
            <div className="grid grid-cols-3 gap-1.5 py-1">
              {Array.from({ length: 12 }, (_, i) => yearStart + i).map((y) => {
                const on = y === view.getFullYear();
                return (
                  <button
                    key={y}
                    type="button"
                    onClick={() => { setView(new Date(y, view.getMonth(), 1)); setFocus(new Date(y, view.getMonth(), Math.min(focus.getDate(), 28))); setMode("days"); }}
                    className={cn(
                      "rounded-lg py-2.5 text-sm font-medium transition",
                      on ? (accent === "admin" ? "bg-admin text-white" : "bg-brand text-white") : "text-ink hover:bg-surface-muted"
                    )}
                  >
                    {y}
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-7 text-center text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                {DOW.map((d) => <div key={d} className="py-1.5">{d}</div>)}
              </div>
              <div ref={gridRef} role="grid" onKeyDown={onGridKey} className="grid grid-cols-7 gap-0.5">
                {cells.map((d) => {
                  const inMonth = d.getMonth() === view.getMonth();
                  const isSel = sameDay(d, selected);
                  const isToday = sameDay(d, today);
                  const isFocus = sameDay(d, focus);
                  const off = outOfRange(d);
                  return (
                    <button
                      key={toISO(d)}
                      type="button"
                      role="gridcell"
                      tabIndex={isFocus ? 0 : -1}
                      data-focus={isFocus}
                      aria-selected={isSel}
                      aria-disabled={off || undefined}
                      aria-label={d.toDateString()}
                      onClick={() => pick(d)}
                      className={cn(
                        "relative flex h-9 items-center justify-center rounded-lg text-sm tabular-nums transition focus-visible:outline-none focus-visible:ring-2",
                        ringFocus,
                        off && "cursor-not-allowed text-ink-muted/40 line-through",
                        !off && !isSel && (inMonth ? "text-ink hover:bg-surface-muted" : "text-ink-muted/60 hover:bg-surface-muted"),
                        isSel && (accent === "admin" ? "bg-admin font-bold text-white" : "bg-brand font-bold text-white"),
                        isToday && !isSel && "font-bold text-brand"
                      )}
                    >
                      {d.getDate()}
                      {isToday && !isSel && <span className="absolute bottom-1 h-1 w-1 rounded-full bg-brand" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
            <button
              type="button"
              onClick={() => pick(today)}
              disabled={outOfRange(today)}
              className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-brand hover:bg-brand-light disabled:opacity-40"
            >
              Today
            </button>
            {clearable && (
              <button type="button" onClick={() => { emit(""); close(); }} className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink">
                Clear
              </button>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
