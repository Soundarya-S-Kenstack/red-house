import { useEffect, useRef, useState } from "react";
import { MapPin, Search, Loader2 } from "lucide-react";
import { api } from "../../lib/api";
import { cn } from "../../lib/cn";

/**
 * Live location autocomplete backed by the unified /api/location-search
 * endpoint. Debounces user input (250ms) and returns districts, cities and
 * localities pulled straight from MySQL — no bundled JSON, always in sync
 * with what admins add.
 */
export default function LocationAutocomplete({
  value,
  onChange,
  onSubmit,
  onSelect,
  placeholder = "Search district, city, or locality across Tamil Nadu",
  inputId,
}) {
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const abortRef = useRef(null);
  const debounceRef = useRef(null);

  useEffect(() => {
    const q = (value || "").trim();
    if (!q) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      if (abortRef.current) abortRef.current = null;
      try {
        const data = await api.get("/location-search", { q, limit: 15 });
        setResults(Array.isArray(data) ? data : []);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(debounceRef.current);
  }, [value]);

  // Ids ride along (as strings, matching the master dropdowns' option
  // values) so a picked suggestion can also drive the District → City →
  // Locality pickers and partner matching, which key on ids not names.
  const ids = (r) => ({
    districtId: r.district_id != null ? String(r.district_id) : "",
    cityId: r.city_id != null ? String(r.city_id) : "",
    areaId: r.locality_id != null ? String(r.locality_id) : "",
  });
  const toSelected = (r) => {
    if (r.type === "district") {
      return { type: "District", value: r.name, district: r.district || r.name, ...ids(r) };
    }
    if (r.type === "city") {
      return { type: "City", value: r.name, city: r.city, district: r.district, ...ids(r) };
    }
    return {
      type: "Locality",
      value: r.label,
      locality: r.name,
      city: r.city,
      district: r.district,
      ...ids(r),
    };
  };

  const badgeClass = (type) => {
    if (type === "district") return "bg-brand-light text-brand-dark";
    if (type === "city") return "bg-emerald-100 text-emerald-700";
    return "bg-brand-accentLight text-brand-accentDark";
  };

  const badgeLabel = (type) => (type === "district" ? "District" : type === "city" ? "City" : "Locality");

  return (
    <div className="relative flex-1 min-w-0 h-full">
      <div className="flex items-center gap-2 h-full min-h-[3rem] px-4">
        <Search className="w-5 h-5 text-ink-muted" />
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => e.key === "Enter" && onSubmit?.(value)}
          placeholder={placeholder}
          id={inputId}
          className="flex-1 bg-transparent outline-none text-ink text-base placeholder:text-ink-muted border-0 focus:ring-0 p-0"
        />
        {loading && <Loader2 className="w-4 h-4 text-ink-muted animate-spin" />}
      </div>

      {open && (
        <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-line rounded-xl shadow-pop max-h-80 overflow-y-auto z-20">
          {!value?.trim() ? (
            <div className="px-4 py-6 text-sm text-ink-muted text-center">
              Start typing a district, city or locality…
            </div>
          ) : results.length === 0 && !loading ? (
            <div className="px-4 py-6 text-sm text-ink-muted text-center">
              No matches. Try another Tamil Nadu location.
            </div>
          ) : (
            results.map((r) => {
              const sel = toSelected(r);
              return (
                <button
                  key={`${r.type}-${r.district_id}-${r.city_id}-${r.locality_id}-${r.name}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onChange(sel.value);
                    onSelect?.(sel);
                    onSubmit?.(sel.value, sel);
                    setOpen(false);
                  }}
                  className="w-full text-left px-4 py-2 hover:bg-surface-muted flex items-center gap-3"
                >
                  <MapPin className="w-4 h-4 text-ink-muted shrink-0" />
                  <span className="text-sm text-ink flex-1 truncate">{r.label}</span>
                  <span
                    className={cn(
                      "text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded shrink-0",
                      badgeClass(r.type)
                    )}
                  >
                    {badgeLabel(r.type)}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
