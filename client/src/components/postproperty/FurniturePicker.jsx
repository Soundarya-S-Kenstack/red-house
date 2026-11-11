import * as LucideIcons from "lucide-react";
import { cn } from "../../lib/cn";
import { tamilOf } from "../../lib/bilingual";
import { useAmenityRows } from "../../hooks/useMasterData";

/** Master amenities in the "furniture" group (Sofa, AC, Wardrobe...). */
function useFurnitureRows() {
  return useAmenityRows().filter((a) => (a.group_name || a.groupName) === "furniture");
}

/**
 * Compact multi-select of furniture for a single site in a project. Reads the
 * shared, cached master list, so a 50-site layout still makes one request.
 */
export default function FurniturePicker({ selected = [], onChange }) {
  const rows = useFurnitureRows();
  if (!rows.length) return null;

  const toggle = (code) =>
    onChange(selected.includes(code) ? selected.filter((c) => c !== code) : [...selected, code]);

  return (
    <div>
      <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Furniture & Fittings</div>
      <div className="flex flex-wrap gap-2">
        {rows.map((a) => {
          const Icon = LucideIcons[a.icon] || LucideIcons.Check;
          const active = selected.includes(a.code);
          return (
            <button
              type="button"
              key={a.code}
              onClick={() => toggle(a.code)}
              aria-pressed={active}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                active ? "border-blue-600 bg-blue-50 text-blue-900" : "border-slate-200 bg-white text-slate-700 hover:border-blue-400"
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              {a.label}
              {tamilOf(a) && <span className="text-ink-muted" lang="ta">{tamilOf(a)}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Read-only chips for the furniture a site comes with. */
export function FurnitureChips({ codes = [] }) {
  const rows = useFurnitureRows();
  const items = rows.filter((a) => codes.includes(a.code));
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((a) => {
        const Icon = LucideIcons[a.icon] || LucideIcons.Check;
        return (
          <span key={a.code} className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-800">
            <Icon className="h-3.5 w-3.5 shrink-0" />
            {a.label}
            {tamilOf(a) && <span className="text-ink-muted" lang="ta">{tamilOf(a)}</span>}
          </span>
        );
      })}
    </div>
  );
}
