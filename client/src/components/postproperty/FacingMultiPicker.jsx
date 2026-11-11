import { Check, Compass } from "lucide-react";
import { cn } from "../../lib/cn";
import { usePropertyFacing } from "../../hooks/useMasterData";

// Display order only — the options themselves come from /master/property-facing.
const COMPASS_ORDER = ["North", "North-East", "East", "South-East", "South", "South-West", "West", "North-West"];

/**
 * Multi-select facing for Wanted posts — a buyer usually accepts more than
 * one direction. `value` is an array of English facing names (the stored
 * form, joined as "East, North" by the caller); an empty array means any.
 */
export default function FacingMultiPicker({ value = [], onChange, label = "Preferred Facing Directions" }) {
  const rows = usePropertyFacing();
  const rank = (n) => { const i = COMPASS_ORDER.indexOf(n); return i < 0 ? COMPASS_ORDER.length : i; };
  const options = (rows || [])
    .map((r) => ({ name: r.name, ta: r.name_ta }))
    .sort((a, b) => rank(a.name) - rank(b.name));
  // Keep the saved order stable (compass order) whatever order they were tapped in.
  const toggle = (name) => {
    const next = value.includes(name) ? value.filter((v) => v !== name) : [...value, name];
    onChange(options.map((o) => o.name).filter((n) => next.includes(n)));
  };
  const any = value.length === 0;

  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label className="block text-sm font-medium text-slate-700">{label}</label>
        <span className="text-xs text-slate-500">
          {any ? "Any facing" : `${value.length} selected`}
        </span>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        <FacingChip active={any} onClick={() => onChange([])}>
          <Compass className="h-3.5 w-3.5" /> Any
        </FacingChip>
        {options.map((o) => (
          <FacingChip key={o.name} active={value.includes(o.name)} onClick={() => toggle(o.name)}>
            {value.includes(o.name) && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
            {o.name}
            {o.ta && <span lang="ta" className="text-[11px] font-normal opacity-75">{o.ta}</span>}
          </FacingChip>
        ))}
      </div>
    </div>
  );
}

function FacingChip({ active, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition",
        active
          ? "border-amber-500 bg-amber-50 text-amber-900 shadow-sm"
          : "border-slate-200 bg-white text-slate-700 hover:border-amber-300 hover:bg-amber-50/40"
      )}
    >
      {children}
    </button>
  );
}
