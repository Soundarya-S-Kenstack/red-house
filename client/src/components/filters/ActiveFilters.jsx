import Chip from "../common/Chip";
import { useFiltersStore } from "../../store/useFiltersStore";
import { formatINR } from "../../lib/format";
import { BilingualText } from "../common/Bilingual";
import { useAmenityRows } from "../../hooks/useMasterData";
import { FURNISHING_TA, POSSESSION_TA, pairFromMaster } from "../../lib/bilingual";
import { useMasterTamil } from "../../hooks/useMasterTamil";

export default function ActiveFilters() {
  const { filters, setFilter, setMany, toggleArrayValue, reset, activeCount } = useFiltersStore();
  // Chips hold the stored English master value; these lookups supply the
  // Tamil counterpart for the ones that have one. Hooks must run before the
  // early return below.
  const tamilOfName = useMasterTamil();
  const amenityRows = useAmenityRows();
  if (!activeCount()) return null;
  const chips = [];
  // Location and category values come straight from master tables, so their
  // Tamil is looked up by name. `possession`/`postedBy` are app-level enums
  // with no master row; possession's Tamil comes from POSSESSION_TA.
  ["district","city","locality","type","subcategory","category"].forEach((k) =>
    (filters[k] || []).forEach((v) =>
      chips.push({ k, v, label: v, ta: tamilOfName(v), onRemove: () => toggleArrayValue(k, v) }))
  );
  (filters.furnishing || []).forEach((v) =>
    chips.push({ k: "furnishing", v, label: v, ta: FURNISHING_TA[v] || "", onRemove: () => toggleArrayValue("furnishing", v) }));
  (filters.possession || []).forEach((v) =>
    chips.push({ k: "possession", v, label: v, ta: POSSESSION_TA[v] || "", onRemove: () => toggleArrayValue("possession", v) }));
  (filters.postedBy || []).forEach((v) =>
    chips.push({ k: "postedBy", v, label: v, onRemove: () => toggleArrayValue("postedBy", v) }));
  (filters.bhk || []).forEach((v) => chips.push({ k: "bhk", v, label: `${v} BHK`, onRemove: () => toggleArrayValue("bhk", v) }));
  (filters.amenities || []).forEach((v) => {
    const pair = pairFromMaster(amenityRows, v, ["code", "label"]);
    chips.push({ k: "amenities", v, label: pair.en || v, ta: pair.ta, onRemove: () => toggleArrayValue("amenities", v) });
  });
  if (filters.minPrice != null || filters.maxPrice != null) chips.push({ k: "price", label: `Budget: ${filters.minPrice ? formatINR(filters.minPrice) : "Any"} – ${filters.maxPrice ? formatINR(filters.maxPrice) : "Any"}`, onRemove: () => setMany({ minPrice: null, maxPrice: null }) });
  if (filters.minArea != null || filters.maxArea != null) chips.push({ k: "area", label: `Area: ${filters.minArea ?? "Any"} – ${filters.maxArea ?? "Any"} sqft`, onRemove: () => setMany({ minArea: null, maxArea: null }) });
  if (filters.reraOnly) chips.push({ k: "rera", label: "RERA only", onRemove: () => setFilter("reraOnly", false) });
  if (filters.verifiedOnly) chips.push({ k: "verified", label: "Verified only", onRemove: () => setFilter("verifiedOnly", false) });
  if (filters.condition) chips.push({ k: "condition", label: filters.condition, onRemove: () => setFilter("condition", null) });
  if (filters.wantedFor) chips.push({ k: "wantedFor", label: filters.wantedFor === "rent_lease" ? "To Rent" : "To Buy", onRemove: () => setFilter("wantedFor", null) });
  if (filters.q) chips.push({ k: "q", label: `"${filters.q}"`, onRemove: () => setFilter("q", "") });
  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((c, i) => (
        <Chip key={`${c.k}-${c.v ?? c.label}-${i}`} removable onRemove={c.onRemove}>
          <BilingualText pair={{ en: c.label, ta: c.ta || "" }} inline separator=" · " />
        </Chip>
      ))}
      <button className="text-sm text-danger hover:underline" onClick={reset}>Clear all</button>
    </div>
  );
}
