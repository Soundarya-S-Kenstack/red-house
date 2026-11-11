import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "../../lib/cn";

/**
 * A <Select>-shaped dropdown with a type-ahead filter.
 *
 * Drop-in for `common/Select` — same `label` / `options` / `value` / `onChange`
 * / `disabled` / `error` / `hint` / `wrapperClassName` contract, and `onChange`
 * still receives an event-like `{ target: { value } }` so existing handlers
 * work unchanged.
 *
 * It exists because the location lists are far too long to scroll: one city
 * has 426 localities, and Tamil Nadu has 731 cities. A native <select> offers
 * only first-letter jumping, which is useless when the user knows the name but
 * not its position.
 *
 * Options may carry an optional `ta` (Tamil name), which is both **displayed
 * on its own line** and **matched against** — so typing "சென்னை" finds Chennai
 * just as "chen" does. A native <option> can hold neither, which is the other
 * reason this isn't just a <select>.
 *
 * The option `value` is untouched: callers keep posting whatever they always
 * did (an id for district/city, a name for locality).
 */

/** Case- and accent-insensitive "does this option match what was typed". */
function matches(option, needle) {
  if (!needle) return true;
  const hay = `${option.label ?? ""} ${option.ta ?? ""}`.toLowerCase();
  return hay.includes(needle);
}

export default function SearchableSelect({
  label,
  options = [],
  value,
  onChange,
  disabled,
  error,
  hint,
  hintLang,
  wrapperClassName,
  className,
  placeholder = "Search…",
  // Below this many options the filter box is hidden — a 4-item list is
  // faster to read than to search, and the input would just add a step.
  searchThreshold = 8,
  id,
}) {
  const autoId = useId();
  const iid = id || autoId;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const selected = options.find((o) => String(o.value) === String(value)) || null;

  // The first option is conventionally the placeholder ("Select district"),
  // which should stay pinned and never be filtered away.
  const needle = query.trim().toLowerCase();
  const filtered = useMemo(
    () => (needle ? options.filter((o) => o.value === "" || matches(o, needle)) : options),
    [options, needle]
  );

  // Opening resets the previous search and highlights the current selection,
  // so the list always opens showing everything with the right row focused.
  const openList = () => {
    setQuery("");
    setActiveIndex(Math.max(0, options.findIndex((o) => String(o.value) === String(value))));
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  // Close on outside click.
  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) close();
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  // Focus the filter box when the list opens. The query and the highlighted
  // row are reset by `openList`/`close` instead of here, so this effect only
  // touches the DOM and never sets state during render.
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 0);
    return () => clearTimeout(t);
  }, [open]);

  // Keep the highlighted row in view during keyboard navigation.
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const commit = (option) => {
    if (!option) return;
    // Re-picking the current option is a no-op, as with a native <select>.
    // Firing anyway made cascading pickers wipe the dependent list (cities)
    // while the fetch effect, keyed on the unchanged id, never refilled it.
    if (String(option.value) !== String(value ?? "")) {
      onChange?.({ target: { value: option.value } });
    }
    close();
  };

  const onKeyDown = (e) => {
    if (disabled) return;
    if (!open && (e.key === "Enter" || e.key === "ArrowDown" || e.key === " ")) {
      e.preventDefault();
      openList();
      return;
    }
    if (!open) return;

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActiveIndex((i) => Math.min(i + 1, filtered.length - 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActiveIndex((i) => Math.max(i - 1, 0));
        break;
      case "Enter":
        e.preventDefault();
        commit(filtered[activeIndex]);
        break;
      case "Escape":
        e.preventDefault();
        close();
        break;
      case "Home":
        e.preventDefault();
        setActiveIndex(0);
        break;
      case "End":
        e.preventDefault();
        setActiveIndex(filtered.length - 1);
        break;
      default:
        break;
    }
  };

  const showSearch = options.length >= searchThreshold;

  return (
    <div className={cn("w-full", wrapperClassName)} ref={rootRef}>
      {label && (
        <label htmlFor={iid} className="block text-sm font-medium text-ink mb-1">
          {label}
        </label>
      )}

      <div className="relative">
        <button
          type="button"
          id={iid}
          disabled={disabled}
          onClick={() => !disabled && (open ? close() : openList())}
          onKeyDown={onKeyDown}
          aria-haspopup="listbox"
          aria-expanded={open}
          className={cn(
            "flex w-full items-center justify-between gap-2 rounded-lg border border-line-strong bg-white px-3 py-2 text-left text-sm text-ink transition",
            "hover:border-ink-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30",
            disabled && "cursor-not-allowed bg-surface-muted text-ink-muted opacity-70 hover:border-line-strong",
            error && "border-danger",
            className
          )}
        >
          <span className="flex min-w-0 flex-col">
            <span className={cn("truncate", !selected?.label && "text-ink-muted")}>
              {selected?.label ?? ""}
            </span>
            {selected?.ta && selected.ta !== selected.label && (
              <span lang="ta" className="truncate text-[0.8em] leading-snug text-ink-muted">
                {selected.ta}
              </span>
            )}
          </span>
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-ink-muted transition-transform",
              open && "rotate-180 text-brand"
            )}
          />
        </button>

        {open && !disabled && (
          <div className="absolute left-0 right-0 top-full z-40 mt-1 overflow-hidden rounded-xl border border-line bg-white shadow-pop">
            {showSearch && (
              <div className="flex items-center gap-2 border-b border-line px-3 py-2">
                <Search className="h-4 w-4 shrink-0 text-ink-muted" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={onKeyDown}
                  placeholder={placeholder}
                  // The listbox owns the focus ring; a second one inside it
                  // reads as two separate controls.
                  className="w-full border-0 bg-transparent p-0 text-sm text-ink outline-none focus:ring-0"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      inputRef.current?.focus();
                    }}
                    aria-label="Clear search"
                    className="shrink-0 text-ink-muted hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            <div ref={listRef} role="listbox" className="max-h-64 overflow-y-auto p-1">
              {filtered.length === 0 ? (
                <p className="px-3 py-4 text-center text-sm text-ink-muted">No matches found</p>
              ) : (
                filtered.map((o, i) => {
                  const active = i === activeIndex;
                  const isSelected = String(o.value) === String(value);
                  return (
                    <button
                      key={o.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      data-active={active || undefined}
                      onMouseEnter={() => setActiveIndex(i)}
                      onClick={() => commit(o)}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition",
                        isSelected
                          ? "bg-brand-light font-semibold text-brand-dark"
                          : active
                            ? "bg-surface-muted text-ink"
                            : "text-ink-secondary"
                      )}
                    >
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate">{o.label}</span>
                        {o.ta && o.ta !== o.label && (
                          <span lang="ta" className="truncate text-[0.85em] font-normal leading-snug text-ink-muted">
                            {o.ta}
                          </span>
                        )}
                      </span>
                      {isSelected && <Check className="h-4 w-4 shrink-0 text-brand" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {error ? (
        <p className="mt-1 text-xs text-danger">{error}</p>
      ) : (
        hint && (
          <p className="mt-1 truncate text-xs text-ink-muted" lang={hintLang}>
            {hint}
          </p>
        )
      )}
    </div>
  );
}
