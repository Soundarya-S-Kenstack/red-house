import { useEffect, useMemo, useState } from "react";
import * as LucideIcons from "lucide-react";
import { api } from "../../lib/api";
import { cn } from "../../lib/cn";
import { tamilOf } from "../../lib/bilingual";

const GROUP_LABELS = {
  society: "Society",
  furniture: "Furniture",
  general: "General",
};
const GROUP_ORDER = ["society", "furniture", "general"];
// Every group is surfaced. "general" used to be hidden here, which silently
// dropped 20 of the 38 master amenities (Parking, Lift, CCTV, Power Backup...)
// from the posting wizard even though admins could manage them.
const HIDDEN_GROUPS = new Set();

/**
 * Multi-select from master Amenities, grouped by amenity.group_name
 * (society / furniture / general).
 */
export default function AmenitiesPicker({ selected = [], onChange }) {
  const [amenities, setAmenities] = useState([]);

  useEffect(() => { api.get("/master/amenities").then(setAmenities).catch(() => {}); }, []);

  const grouped = useMemo(() => {
    const buckets = {};
    for (const a of amenities) {
      const g = a.group_name || a.group || "general";
      if (HIDDEN_GROUPS.has(g)) continue;
      (buckets[g] ||= []).push(a);
    }
    return buckets;
  }, [amenities]);

  const toggle = (code) => {
    onChange(selected.includes(code) ? selected.filter((c) => c !== code) : [...selected, code]);
  };

  const groupsToShow = [
    ...GROUP_ORDER.filter((g) => grouped[g]?.length),
    ...Object.keys(grouped).filter((g) => !GROUP_ORDER.includes(g) && !HIDDEN_GROUPS.has(g)),
  ];

  if (!amenities.length) {
    return <div className="text-sm text-slate-500">Loading amenities…</div>;
  }

  return (
    <div className="space-y-6">
      {groupsToShow.map((g) => (
        <div key={g}>
          <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2">
            {GROUP_LABELS[g] || g}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {grouped[g].map((a) => {
              const Icon = LucideIcons[a.icon] || LucideIcons.Check;
              const active = selected.includes(a.code);
              return (
                <button
                  type="button"
                  key={a.code}
                  onClick={() => toggle(a.code)}
                  className={cn(
                    "flex items-start gap-2 rounded-lg border px-3 py-2 text-sm text-left transition h-full",
                    active ? "border-blue-600 bg-blue-50 text-blue-900" : "border-slate-200 hover:border-blue-400"
                  )}
                >
                  <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                  {/* Full names, never truncated — English with the Tamil
                      underneath, wrapping as needed. */}
                  <span className="min-w-0 break-words leading-snug">
                    <span className="block font-medium">{a.label}</span>
                    {tamilOf(a) && <span className="block text-xs text-ink-muted" lang="ta">{tamilOf(a)}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
