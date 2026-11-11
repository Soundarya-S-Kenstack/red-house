import { X } from "lucide-react";

/**
 * Nearby areas / landmarks, each with an optional distance and its unit.
 *
 * Entries are stored the way they always were — a flat list of strings joined
 * into the `nearby_areas` TEXT column server-side — so nothing about the API
 * or the schema changes. A distance is encoded into the string itself:
 *
 *     "Railway Station - 800 m"
 *     "IT Corridor - 2.5 km"
 *
 * A landmark added without a distance stays a bare name, which is also what
 * every row saved before this field existed looks like. That keeps old
 * listings rendering correctly and avoids a migration for a display-only
 * detail.
 *
 * Commas are stripped from the name because the column is comma-separated —
 * one typed into a landmark would split it into two entries on read-back.
 */

const UNITS = [
  { value: "km", label: "KM" },
  { value: "m", label: "Meter" },
];

/** "Name - 800 m", or just "Name" when no distance was entered. */
function formatNearbyEntry(name, distance, unit) {
  const clean = String(name || "").replace(/,/g, " ").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const d = String(distance ?? "").trim();
  if (!d || !(Number(d) > 0)) return clean;
  return `${clean} - ${Number(d)} ${unit === "m" ? "m" : "km"}`;
}

export default function NearbyAreasEditor({
  items = [],
  name = "",
  distance = "",
  unit = "km",
  onNameChange,
  onDistanceChange,
  onUnitChange,
  onAdd,
  onRemove,
  label = "Nearby Areas / Landmarks",
  placeholder = "e.g. IT Corridor, Marina Beach",
}) {
  const add = () => {
    const entry = formatNearbyEntry(name, distance, unit);
    if (!entry || items.includes(entry)) {
      onNameChange?.("");
      onDistanceChange?.("");
      return;
    }
    onAdd?.(entry);
  };

  return (
    <div>
      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">{label}</label>
      {/* Stacks on phones; the name field takes the remaining width on wider
          screens while the distance stays narrow next to its unit. */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={name}
          onChange={(e) => onNameChange?.(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          placeholder={placeholder}
          className="flex-1 min-w-0 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
        />
        <div className="flex gap-2">
          <input
            value={distance}
            onChange={(e) => onDistanceChange?.(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
            type="number"
            min="0"
            step="0.1"
            placeholder="Dist."
            aria-label="Distance"
            className="w-20 shrink-0 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
          />
          <select
            value={unit}
            onChange={(e) => onUnitChange?.(e.target.value)}
            aria-label="Distance unit"
            className="w-24 shrink-0 rounded-lg border border-slate-200 px-2 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
          >
            {UNITS.map((u) => (
              <option key={u.value} value={u.value}>{u.label}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={add}
            className="px-4 shrink-0 rounded-lg bg-blue-600 text-white text-sm font-bold hover:bg-blue-700"
          >
            Add
          </button>
        </div>
      </div>

      {items.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-3">
          {items.map((n) => (
            <span key={n} className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 text-xs font-semibold px-3 py-1.5 rounded-full">
              {n}
              <button
                type="button"
                onClick={() => onRemove?.(n)}
                aria-label={`Remove ${n}`}
                className="hover:text-blue-900"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
