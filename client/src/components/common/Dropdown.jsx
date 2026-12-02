import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "../../lib/cn";

/**
 * Minimal custom dropdown — the one listbox every form control uses in place
 * of a native <select>.
 *
 * Drop-in for <select>: `onChange` receives `{ target: { value, name } }`, so
 * existing `(e) => set(e.target.value)` handlers keep working unchanged.
 * Values are compared as strings, like a native select's.
 *
 * The menu renders in a portal with fixed positioning, so modals and
 * `overflow-hidden` cards can't clip it. It flips above the trigger when there
 * is no room below. Keyboard: ↑/↓ move, Enter/Space pick, Esc closes,
 * Home/End jump, typing a letter jumps to the next match. Lists past
 * SEARCH_AT options get a filter box.
 */
const SEARCH_AT = 10;
const MENU_MAX_H = 288;

/** Fixed-position box under (or, without room, above) the trigger. */
function menuPosition(el) {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const below = window.innerHeight - r.bottom;
  const up = below < Math.min(MENU_MAX_H, 220) && r.top > below;
  return {
    left: r.left,
    width: Math.max(r.width, 180),
    top: up ? undefined : r.bottom + 6,
    bottom: up ? window.innerHeight - r.top + 6 : undefined,
    maxHeight: Math.max(160, Math.min(MENU_MAX_H, (up ? r.top : below) - 16)),
  };
}

const norm = (o) =>
  typeof o === "object" && o !== null
    ? { value: o.value ?? "", label: o.label ?? String(o.value ?? ""), disabled: !!o.disabled, hint: o.hint }
    : { value: o, label: String(o), disabled: false };

export default function Dropdown({
  options = [],
  value,
  onChange,
  name,
  id,
  disabled = false,
  required = false,
  placeholder = "Select…",
  searchable,
  invalid = false,
  size = "md",
  tone = "brand",
  className,
  triggerClassName,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
}) {
  const autoId = useId();
  const triggerId = id || `dd-${autoId}`;
  const listId = `${triggerId}-list`;
  const items = options.map(norm);
  const selectedIndex = items.findIndex((o) => String(o.value) === String(value ?? ""));
  const selected = selectedIndex >= 0 ? items[selectedIndex] : null;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const searchRef = useRef(null);
  const typeAhead = useRef({ text: "", at: 0 });

  const showSearch = searchable ?? items.length > SEARCH_AT;
  const needle = query.trim().toLowerCase();
  const visible = needle ? items.filter((o) => o.label.toLowerCase().includes(needle)) : items;

  const place = () => setPos(menuPosition(triggerRef.current));

  const openMenu = () => {
    if (disabled) return;
    setQuery("");
    setActive(selectedIndex >= 0 ? selectedIndex : items.findIndex((o) => !o.disabled));
    place();
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    setQuery("");
    if (refocus) triggerRef.current?.focus();
  };
  const pick = (o) => {
    if (!o || o.disabled) return;
    if (String(o.value) !== String(value ?? "")) onChange?.({ target: { value: o.value, name } });
    close();
  };

  // Keep the menu glued to its trigger while the page scrolls or resizes.
  useLayoutEffect(() => {
    if (!open) return;
    const follow = () => setPos(menuPosition(triggerRef.current));
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", follow);
    };
  }, [open]);

  // Click outside closes; the menu lives in a portal, so check both nodes.
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (triggerRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
      close(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  useEffect(() => {
    if (open && showSearch) searchRef.current?.focus();
  }, [open, showSearch]);

  // Keep the highlighted row in view.
  useEffect(() => {
    if (!open || active < 0) return;
    menuRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const move = (dir) => {
    if (!visible.length) return;
    let i = active;
    for (let n = 0; n < visible.length; n++) {
      i = (i + dir + visible.length) % visible.length;
      if (!visible[i].disabled) break;
    }
    setActive(i);
  };

  const onKeyDown = (e) => {
    if (disabled) return;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); openMenu(); }
      return;
    }
    switch (e.key) {
      case "ArrowDown": e.preventDefault(); move(1); break;
      case "ArrowUp": e.preventDefault(); move(-1); break;
      case "Home": e.preventDefault(); setActive(0); break;
      case "End": e.preventDefault(); setActive(visible.length - 1); break;
      case "Enter": e.preventDefault(); pick(visible[active]); break;
      case " ":
        if (!showSearch) { e.preventDefault(); pick(visible[active]); }
        break;
      case "Escape": e.preventDefault(); close(); break;
      case "Tab": close(false); break;
      default:
        // Type-ahead when there's no search box.
        if (!showSearch && e.key.length === 1) {
          const now = Date.now();
          const ta = typeAhead.current;
          ta.text = now - ta.at > 600 ? e.key.toLowerCase() : ta.text + e.key.toLowerCase();
          ta.at = now;
          const hit = visible.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(ta.text));
          if (hit >= 0) setActive(hit);
        }
    }
  };

  const accent = tone === "admin" ? "admin" : "brand";
  const sizes = { sm: "h-9 text-[13px]", md: "h-10 text-sm", lg: "h-12 text-[15px]" };

  return (
    <div className={cn("relative w-full", className)}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={onKeyDown}
        className={cn(
          "flex w-full items-center justify-between gap-2 rounded-lg border bg-white pl-3 pr-2.5 text-left outline-none transition",
          sizes[size] || sizes.md,
          disabled
            ? "cursor-not-allowed border-dashed border-line bg-surface-muted text-ink-muted"
            : invalid
              ? "border-danger focus-visible:ring-2 focus-visible:ring-danger/20"
              : accent === "admin"
                ? "border-line-strong/70 hover:border-admin focus-visible:border-admin focus-visible:ring-2 focus-visible:ring-admin/20"
                : "border-line-strong/70 hover:border-brand focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20",
          open && (accent === "admin" ? "border-admin ring-2 ring-admin/20" : "border-brand ring-2 ring-brand/20"),
          triggerClassName
        )}
      >
        <span className={cn("min-w-0 truncate", selected && selected.value !== "" ? "font-medium text-ink" : "text-ink-muted")}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          className={cn("h-4 w-4 shrink-0 text-ink-muted transition-transform duration-200", open && "rotate-180")}
          aria-hidden="true"
        />
      </button>

      {/* Keeps native form validation for `required`: an invisible input the
          browser can focus and anchor its "Please select…" bubble to. */}
      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value ?? ""}
          onChange={() => {}}
          onFocus={() => triggerRef.current?.focus()}
          className="pointer-events-none absolute bottom-0 left-1/2 h-px w-px opacity-0"
        />
      )}

      {open && pos && createPortal(
        <div
          ref={menuRef}
          onKeyDown={onKeyDown}
          style={{ position: "fixed", left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, zIndex: 1000 }}
          className="animate-fade-up overflow-hidden rounded-xl border border-line bg-white shadow-pop motion-reduce:animate-none"
        >
          {showSearch && (
            <div className="flex items-center gap-2 border-b border-line px-3 py-2">
              <Search className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => { setQuery(e.target.value); setActive(0); }}
                placeholder="Search…"
                aria-label="Filter options"
                aria-controls={listId}
                className="w-full border-0 bg-transparent p-0 text-sm text-ink outline-none placeholder:text-ink-muted focus:ring-0"
              />
              {query && (
                <button type="button" onClick={() => { setQuery(""); searchRef.current?.focus(); }} aria-label="Clear search" className="text-ink-muted hover:text-ink">
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
          <ul
            id={listId}
            role="listbox"
            aria-labelledby={triggerId}
            style={{ maxHeight: pos.maxHeight - (showSearch ? 44 : 0) }}
            className="overflow-y-auto overscroll-contain p-1"
          >
            {visible.length === 0 && <li className="px-3 py-4 text-center text-sm text-ink-muted">No matches</li>}
            {visible.map((o, i) => {
              const isSel = String(o.value) === String(value ?? "");
              return (
                <li
                  key={`${o.value}-${i}`}
                  data-idx={i}
                  role="option"
                  aria-selected={isSel}
                  aria-disabled={o.disabled || undefined}
                  onMouseEnter={() => !o.disabled && setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(o)}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors",
                    o.disabled && "cursor-not-allowed opacity-40",
                    i === active && !o.disabled && (accent === "admin" ? "bg-admin/10" : "bg-brand-light"),
                    isSel ? (accent === "admin" ? "font-semibold text-admin" : "font-semibold text-brand-dark") : "text-ink"
                  )}
                >
                  <span className="min-w-0">
                    <span className="block truncate">{o.label}</span>
                    {o.hint && <span className="block truncate text-xs font-normal text-ink-muted">{o.hint}</span>}
                  </span>
                  {isSel && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                </li>
              );
            })}
          </ul>
        </div>,
        document.body
      )}
    </div>
  );
}
