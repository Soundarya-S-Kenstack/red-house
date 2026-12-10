import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { useDistrictRows, useProjectTypes } from "../../hooks/useMasterData";
import { api } from "../../lib/api";
import { cn } from "../../lib/cn";
import { englishOf, tamilOf } from "../../lib/bilingual";
import { usePropertySubTypes } from "../../hooks/usePropertySubTypes";
import { CATEGORY_META } from "../../lib/searchMeta";

/*
 * Dropdowns shared by the home hero search and the dedicated /search page.
 * Moved out of HeroSearch.jsx when the hero became a compact launcher.
 */


// `searchPlaceholder` turns on the type-ahead filter box. It switches on
// automatically for any list past SEARCH_THRESHOLD entries too, which is what
// covers the location dropdowns: a district has up to 34 cities and a city up
// to 426 localities — far past what anyone can reasonably scroll.
const SEARCH_THRESHOLD = 8;

export function CategoryDropdown({ options, value, onChange, disabled, searchPlaceholder, label }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  // Opens upward when the space below the trigger can't hold the list but the
  // space above can — fields low in the fixed /search popup, mainly on phones.
  const [dropUp, setDropUp] = useState(false);
  const ref = useRef(null);
  const searchRef = useRef(null);
  const current = options.find((o) => o.value === value) || options[0];

  useEffect(() => {
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) { setOpen(false); setQuery(""); } };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  // Focus the filter box when the list opens. The query itself is cleared in
  // the open/close handlers rather than here, so this effect only touches the
  // DOM and never sets state during render.
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => searchRef.current?.focus(), 0);
    return () => clearTimeout(t);
  }, [open]);

  const showSearch = Boolean(searchPlaceholder) || options.length >= SEARCH_THRESHOLD;
  const needle = query.trim().toLowerCase();
  // The leading entry is the placeholder ("District" / "மாவட்டம்"), which stays
  // pinned so the list can always be cleared back to it. Both languages are
  // matched, so "சென்னை" finds Chennai just as "chen" does.
  const visible = needle
    ? options.filter(
        (o) => o.value === "" || `${o.label ?? ""} ${o.ta ?? ""}`.toLowerCase().includes(needle)
      )
    : options;

  // Re-picking the current value is a no-op; firing anyway cleared the
  // dependent city/area list, which the id-keyed effect never refilled.
  const pick = (v) => { if (String(v) !== String(value ?? "")) onChange(v); setOpen(false); setQuery(""); };

  // The leading "" option is a placeholder ("District", "Select city first"…).
  // It renders in a muted weight so an empty field never reads as a choice.
  const isPlaceholder = value == null || value === "";

  return (
    <div ref={ref} className="relative">
      {label && (
        <span className="mb-1.5 block text-xs font-semibold text-ink-secondary">{label}</span>
      )}
      <button
        type="button"
        onClick={() => {
          if (disabled) return;
          if (!open && ref.current) {
            const r = ref.current.getBoundingClientRect();
            const below = window.innerHeight - r.bottom;
            setDropUp(below < 300 && r.top > below);
          }
          setOpen((v) => !v);
          setQuery("");
        }}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label ? `${label}: ${current?.label ?? ""}` : undefined}
        className={cn(
          "flex min-h-[3.25rem] w-full items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-sm outline-none transition focus-visible:border-brand focus-visible:ring-4 focus-visible:ring-brand/15",
          disabled
            ? "cursor-not-allowed border-dashed border-line bg-surface-muted text-ink-muted"
            : cn(
                "border-line-strong/70 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06)] hover:border-brand",
                isPlaceholder ? "font-medium text-ink-secondary" : "font-semibold text-ink",
                open && "border-brand ring-4 ring-brand/15"
              )
        )}
      >
        {/* Tamil sits under the English name. This is a custom listbox rather
            than a native <select>, so a second line is possible here — the
            trigger stays single-line-per-language and truncates. */}
        <span className="flex min-w-0 flex-col text-left">
          <span className="truncate">{current?.label}</span>
          {current?.ta && current.ta !== current.label && (
            <span lang="ta" className="truncate text-[0.8em] font-normal leading-snug text-ink-muted">
              {current.ta}
            </span>
          )}
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", disabled ? "text-ink-muted/60" : "text-ink-secondary", open && "rotate-180 text-brand")} />
      </button>
      {open && !disabled && (
        <div className={cn(
          "absolute left-0 z-40 w-full min-w-[220px] overflow-hidden rounded-xl border border-line bg-white shadow-pop",
          dropUp ? "bottom-full mb-2" : "top-full mt-2"
        )}>
          {showSearch && (
            <div className="flex items-center gap-2 border-b border-line px-3 py-2">
              <Search className="h-4 w-4 shrink-0 text-ink-muted" />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") { e.preventDefault(); setOpen(false); setQuery(""); }
                  // Enter commits the only remaining match, so a full search
                  // never needs the mouse.
                  if (e.key === "Enter") {
                    e.preventDefault();
                    const first = visible.find((o) => o.value !== "");
                    if (first) pick(first.value);
                  }
                }}
                placeholder={searchPlaceholder || "Search…"}
                className="w-full border-0 bg-transparent p-0 text-sm text-ink outline-none focus:ring-0"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => { setQuery(""); searchRef.current?.focus(); }}
                  aria-label="Clear search"
                  className="shrink-0 text-ink-muted hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
          {/* Capped by viewport height too, so a list opened low on a short
              screen (the /search popup can't scroll) still fits in view. */}
          <div role="listbox" className="max-h-[min(320px,40vh)] overflow-y-auto p-1">
          {visible.length === 0 && (
            <p className="px-3 py-4 text-center text-sm text-ink-muted">No matches found</p>
          )}
          {visible.map((o) => {
            const active = o.value === value;
            return (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => pick(o.value)}
                className={cn(
                  "flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition",
                  active ? "bg-brand-light text-brand-dark font-semibold" : "text-ink-secondary hover:bg-surface-muted hover:text-ink"
                )}
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate">{o.label}</span>
                  {o.ta && o.ta !== o.label && (
                    <span lang="ta" className="truncate text-[0.8em] font-normal leading-snug text-ink-muted">
                      {o.ta}
                    </span>
                  )}
                </span>
                {active && <Check className="h-4 w-4 shrink-0 text-brand" />}
              </button>
            );
          })}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Category -> Subcategory for the Products and Services tabs, backed by the
 * self-referencing product_categories / service_categories master tables
 * (the same endpoints the posting wizard's CategoryPicker uses).
 *
 * These tabs previously rendered a single hard-coded "All Products" /
 * "All Services" dropdown, so neither the real categories nor their
 * sub-categories were reachable from the search bar. The sub-category
 * dropdown stays visible but disabled until a category with children is
 * picked, matching CategoryTypePicker's behaviour.
 */
export function CatalogCategoryPicker({
  endpoint, category, onCategoryChange, subcategory, onSubcategoryChange,
  className, cellClassName,
}) {
  const [topLevel, setTopLevel] = useState({ endpoint: null, rows: [] });
  const [children, setChildren] = useState({ parentId: null, rows: [] });

  // Keyed by endpoint so a stale Products list can never render under the
  // Services tab while that tab's own fetch is still in flight.
  useEffect(() => {
    let alive = true;
    api.get(endpoint)
      .then((rows) => { if (alive) setTopLevel({ endpoint, rows: Array.isArray(rows) ? rows : [] }); })
      .catch(() => { if (alive) setTopLevel({ endpoint, rows: [] }); });
    return () => { alive = false; };
  }, [endpoint]);

  const topLevelRows = topLevel.endpoint === endpoint ? topLevel.rows : [];
  const parentId = topLevelRows.find((c) => c.name === category)?.id ?? null;

  useEffect(() => {
    if (parentId == null) return;
    let alive = true;
    api.get(endpoint, { parentId })
      .then((rows) => { if (alive) setChildren({ parentId, rows: Array.isArray(rows) ? rows : [] }); })
      .catch(() => { if (alive) setChildren({ parentId, rows: [] }); });
    return () => { alive = false; };
  }, [parentId, endpoint]);

  const isService = endpoint.includes("service");
  const allLabel = isService ? "All Services" : "All Products";
  // Children belonging to a previously selected category must not leak into
  // the new one's dropdown while its fetch is still pending.
  const childRows = parentId != null && children.parentId === parentId ? children.rows : [];
  const hasChildren = childRows.length > 0;

  const categoryOptions = [
    { value: "", label: allLabel },
    ...topLevelRows.map((c) => ({ value: c.name, label: englishOf(c), ta: tamilOf(c) })),
  ];
  const subOptions = [
    { value: "", label: hasChildren ? "All Sub-Categories" : "Sub-Category" },
    ...childRows.map((c) => ({ value: c.name, label: englishOf(c), ta: tamilOf(c) })),
  ];

  return (
    <div className={cn("grid grid-cols-2 gap-2", className)}>
      <div className={cellClassName}>
        <CategoryDropdown options={categoryOptions} value={category || ""} onChange={onCategoryChange} />
      </div>
      <div className={cellClassName}>
        <CategoryDropdown
          options={subOptions}
          value={subcategory || ""}
          onChange={onSubcategoryChange}
          disabled={!hasChildren}
        />
      </div>
    </div>
  );
}

/**
 * District -> City -> Locality, rendered as three compact dropdowns matching
 * CategoryDropdown's visual style, so Hero Search's location field looks and
 * behaves like the rest of the search bar instead of a form-style stacked
 * picker. Backed by the same Master Location API as LocationSelects.jsx.
 */
export function HeroLocationPicker({ value, onChange, className, cellClassName, showLabels = false }) {
  // Shared, de-duplicated and retried — the mobile and desktop bars both
  // mount this picker, so a direct fetch here meant two requests per load.
  const districts = useDistrictRows();
  const [cities, setCities] = useState([]);
  const [areas, setAreas] = useState([]);

  useEffect(() => {
    if (!value.districtId) return;
    api.get(`/master/cities/${value.districtId}`).then(setCities).catch(() => setCities([]));
  }, [value.districtId]);

  useEffect(() => {
    if (!value.cityId) return;
    api.get(`/localities/${value.cityId}`, { limit: 500 })
      .then((data) => setAreas(Array.isArray(data) ? data : []))
      .catch(() => {
        api.get(`/master/areas/${value.cityId}`).then(setAreas).catch(() => setAreas([]));
      });
  }, [value.cityId]);

  const onDistrictChange = (districtId) => {
    const district = districts.find((d) => String(d.id) === districtId);
    setCities([]);
    setAreas([]);
    onChange({ districtId, district: district?.name || "", cityId: "", city: "", areaId: "", locality: "" });
  };
  const onCityChange = (cityId) => {
    const city = cities.find((c) => String(c.id) === cityId);
    setAreas([]);
    onChange({ cityId, city: city?.name || "", areaId: "", locality: "" });
  };
  const onAreaChange = (name) => {
    const area = areas.find((a) => a.name === name);
    onChange({ areaId: area?.id || "", locality: name });
  };

  // Each option carries its Tamil separately so CategoryDropdown can render it
  // on its own line. Rows whose name_ta is still NULL (unseeded cities and
  // areas) get "", and the dropdown then shows the English name alone.
  const districtOptions = [
    showLabels
      ? { value: "", label: "Select district", ta: "மாவட்டத்தைத் தேர்வுசெய்யவும்" }
      : { value: "", label: "District", ta: "மாவட்டம்" },
    ...districts.map((d) => ({ value: String(d.id), label: englishOf(d), ta: tamilOf(d) })),
  ];
  const cityOptions = [
    value.districtId
      ? { value: "", label: "City", ta: "நகரம்" }
      : { value: "", label: "Select district first", ta: "முதலில் மாவட்டத்தைத் தேர்வுசெய்யவும்" },
    ...cities.map((c) => ({ value: String(c.id), label: englishOf(c), ta: tamilOf(c) })),
  ];
  const areaOptions = [
    value.cityId
      ? { value: "", label: "Locality", ta: "பகுதி" }
      : { value: "", label: "Select city first", ta: "முதலில் நகரத்தைத் தேர்வுசெய்யவும்" },
    ...areas.map((a) => ({ value: a.name, label: englishOf(a), ta: tamilOf(a) })),
  ];

  return (
    // Stacked on phones so each dropdown gets the full width — three side by
    // side truncate every label to a couple of characters, which is worse for
    // the long Tamil names. The desktop bar (md and up) passes its own
    // `grid-cols-3` and lays them back out in a row.
    <div className={cn("flex flex-col gap-2 md:grid md:grid-cols-3", className)}>
      <div className={cellClassName}>
        <CategoryDropdown label={showLabels ? "District" : undefined} options={districtOptions} value={value.districtId || ""} onChange={onDistrictChange} searchPlaceholder="Search district…" />
      </div>
      {/* City and Locality stay locked until the step before is chosen — the
          only option they hold before then is the "select … first" hint. */}
      <div className={cellClassName}>
        <CategoryDropdown label={showLabels ? "City" : undefined} options={cityOptions} value={value.cityId || ""} onChange={onCityChange} searchPlaceholder="Search city…" disabled={!value.districtId} />
      </div>
      <div className={cellClassName}>
        <CategoryDropdown label={showLabels ? "Locality" : undefined} options={areaOptions} value={value.locality || ""} onChange={onAreaChange} searchPlaceholder="Search locality…" disabled={!value.cityId} />
      </div>
    </div>
  );
}

// Three dropdowns: Category (Residential/Commercial, from live property-types
// keys), Type (the specific type within whichever category is selected —
// "All Residential"/"All Commercial" plus each named type), and Sub-Property
// (the children of the selected type, from the same master table via
// parentId). Selecting a new category resets the type dropdown to that
// category's "All" option; changing the type clears the sub-property.
//
// The Sub-Property dropdown stays visible but disabled until a named type is
// picked, so the row's column count doesn't shift as the user drills down.
export function CategoryTypePicker({
  types, topCategory, onTopCategoryChange, value, onChange,
  subType, onSubTypeChange, className, cellClassName,
}) {
  // Falls back to the known categories while property types are loading (or
  // if the request failed), so this dropdown never renders blank.
  const loaded = Object.keys(types).filter((c) => c !== "plot");
  const categories = loaded.length ? loaded : Object.keys(CATEGORY_META);
  const categoryOptions = categories.map((c) => {
    const meta = CATEGORY_META[c] || { label: c.charAt(0).toUpperCase() + c.slice(1) };
    return { value: c, label: meta.label, ta: meta.ta };
  });
  const activeMeta = CATEGORY_META[topCategory] || { label: topCategory };
  // Master entries arrive as {value,label,ta}; the "All …" row is ours, so it
  // carries the category's own Tamil from CATEGORY_META.
  const typeOptions = [
    {
      value: topCategory,
      label: `All ${activeMeta.label}`,
      ta: activeMeta.ta ? `அனைத்து ${activeMeta.ta}` : "",
    },
    ...(types[topCategory] || []),
  ];

  // Every caller resets `subType` when the category or type changes, so the
  // selected sub-property can't outlive the type it belongs to.
  const subTypes = usePropertySubTypes(topCategory, value);
  const hasSubTypes = subTypes.length > 0;
  const subTypeOptions = [
    {
      value: "",
      label: hasSubTypes ? "Sub-Properties" : "Sub-Property",
      ta: hasSubTypes ? "துணை சொத்துகள்" : "துணை சொத்து",
    },
    ...subTypes,
  ];

  return (
    <div className={cn("grid grid-cols-3 gap-2", className)}>
      <div className={cellClassName}>
        <CategoryDropdown
          options={categoryOptions}
          value={topCategory}
          onChange={(c) => onTopCategoryChange(c)}
        />
      </div>
      <div className={cellClassName}>
        <CategoryDropdown options={typeOptions} value={value} onChange={onChange} />
      </div>
      <div className={cellClassName}>
        <CategoryDropdown
          options={subTypeOptions}
          value={subType || ""}
          onChange={onSubTypeChange}
          disabled={!hasSubTypes}
        />
      </div>
    </div>
  );
}

// Projects tab: the project type (Layout / Apartment) from the project_types
// master. Apartments live only here — never as a Sell/Rent property type.
// Value is the type name ("" = all), matching the `type` the results page
// filters projects on.
const PROJECT_TYPE_ORDER = ["layout", "apartment"];
export function ProjectTypeDropdown({ value, onChange }) {
  const rows = useProjectTypes();
  const rank = (n) => {
    const i = PROJECT_TYPE_ORDER.indexOf(String(n).toLowerCase());
    return i === -1 ? PROJECT_TYPE_ORDER.length : i;
  };
  const options = [
    { value: "", label: "All Projects", ta: "அனைத்து திட்டங்கள்" },
    ...[...rows]
      .filter((r) => r?.name)
      .sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name))
      .map((r) => ({ value: r.name, label: englishOf(r), ta: tamilOf(r) })),
  ];
  return <CategoryDropdown options={options} value={value || ""} onChange={onChange} />;
}
