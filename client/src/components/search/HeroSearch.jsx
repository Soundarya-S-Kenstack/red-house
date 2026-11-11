import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, ChevronDown, Search, X } from "lucide-react";
import SearchTabs from "./SearchTabs";
import PhoneCaptureModal from "./PhoneCaptureModal";
import { useDistrictRows, usePropertyTypes } from "../../hooks/useMasterData";
import { usePropertySubTypes } from "../../hooks/usePropertySubTypes";
import { api } from "../../lib/api";
import { cn } from "../../lib/cn";
import { englishOf, tamilOf } from "../../lib/bilingual";

const tabRoutes = {
  buy: "/buy", rent: "/rent", wanted: "/buy",
  project: "/projects", product: "/products", service: "/services",
};

/**
 * Built from live master property types rather than a bundled JSON file.
 * Plots are intentionally excluded from the search bar's category list —
 * they live only on the dedicated /plots page.
 */
function buildCategoryOptions(types) {
  // `types[category]` is already a list of {value,label,ta} master entries.
  const residential = types.residential || [];
  const commercial = types.commercial || [];
  const allResidential = { value: "residential", label: "All Residential", ta: "அனைத்து குடியிருப்பு" };
  const allCommercial = { value: "commercial", label: "All Commercial", ta: "அனைத்து வணிக" };
  const buyRentWanted = [
    allResidential,
    ...residential,
    allCommercial,
    ...commercial,
  ];
  return {
    buy: buyRentWanted,
    rent: buyRentWanted,
    wanted: buyRentWanted,
    project: [allResidential],
    product: [{ value: "residential", label: "All Products", ta: "அனைத்து பொருட்கள்" }],
    service: [{ value: "residential", label: "All Services", ta: "அனைத்து சேவைகள்" }],
  };
}

// Label dressing for known categories. Anything the DB returns that isn't in
// here still renders (via the fallback below) — this is cosmetic only, not
// the source of which categories exist.
// `category` is a fixed enum on the listing tables rather than a master row,
// so unlike types and localities its Tamil has no database column to come
// from and lives here alongside the English label.
const CATEGORY_META = {
  residential: { label: "Residential", ta: "குடியிருப்பு" },
  commercial: { label: "Commercial", ta: "வணிக" },
};

// `searchPlaceholder` turns on the type-ahead filter box. It switches on
// automatically for any list past SEARCH_THRESHOLD entries too, which is what
// covers the location dropdowns: a district has up to 34 cities and a city up
// to 426 localities — far past what anyone can reasonably scroll.
const SEARCH_THRESHOLD = 8;

function CategoryDropdown({ options, value, onChange, disabled, searchPlaceholder }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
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

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => !disabled && (setOpen((v) => !v), setQuery(""))}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          "flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-white px-4 py-3 text-sm font-semibold text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-light",
          disabled ? "cursor-not-allowed text-ink-muted opacity-60" : "hover:border-brand/40"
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
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-ink-muted transition-transform", open && "rotate-180 text-brand")} />
      </button>
      {open && !disabled && (
        <div className="absolute left-0 top-full z-40 mt-2 w-full min-w-[220px] overflow-hidden rounded-xl border border-line bg-white shadow-pop">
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
          <div role="listbox" className="max-h-[320px] overflow-y-auto p-1">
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

// Three dropdowns: Category (Residential/Commercial, from live property-types
// keys), Type (the specific type within whichever category is selected —
// "All Residential"/"All Commercial" plus each named type), and Sub-Property
// (the children of the selected type, from the same master table via
// parentId). Selecting a new category resets the type dropdown to that
// category's "All" option; changing the type clears the sub-property.
//
// The Sub-Property dropdown stays visible but disabled until a named type is
// picked, so the row's column count doesn't shift as the user drills down.
function CategoryTypePicker({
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
function CatalogCategoryPicker({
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

const WANTED_FOR_OPTIONS = [
  { value: "buy", label: "Looking to Buy" },
  { value: "rent_lease", label: "For Rent" },
];

/**
 * District -> City -> Locality, rendered as three compact dropdowns matching
 * CategoryDropdown's visual style, so Hero Search's location field looks and
 * behaves like the rest of the search bar instead of a form-style stacked
 * picker. Backed by the same Master Location API as LocationSelects.jsx.
 */
function HeroLocationPicker({ value, onChange, className, cellClassName }) {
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
    { value: "", label: "District", ta: "மாவட்டம்" },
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
        <CategoryDropdown options={districtOptions} value={value.districtId || ""} onChange={onDistrictChange} searchPlaceholder="Search district…" />
      </div>
      <div className={cellClassName}>
        <CategoryDropdown options={cityOptions} value={value.cityId || ""} onChange={onCityChange} searchPlaceholder="Search city…" />
      </div>
      <div className={cellClassName}>
        <CategoryDropdown options={areaOptions} value={value.locality || ""} onChange={onAreaChange} searchPlaceholder="Search locality…" />
      </div>
    </div>
  );
}

const emptyLoc = { districtId: "", district: "", cityId: "", city: "", areaId: "", locality: "" };

export default function HeroSearch() {
  // Defaults to Buy — the first tab visually. It previously defaulted to
  // "plot", so the underline sat on the fifth tab while the eye read the first.
  const [tab, setTab] = useState("buy");
  const [cat, setCat] = useState("residential");
  // Tracks which top-level category tile is active in the mobile grid,
  // independent of `cat` (which can be a specific type within it).
  const [topCategory, setTopCategory] = useState("residential");
  // The sub-property (child of `cat`) — empty means "all sub-properties".
  const [subType, setSubType] = useState("");
  // Products/Services tabs have their own master-table category tree, kept
  // separate from the property `cat`/`subType` pair above so switching tabs
  // never mixes a product category into a property search.
  const [catalogCat, setCatalogCat] = useState("");
  const [catalogSub, setCatalogSub] = useState("");
  const [loc, setLoc] = useState(emptyLoc);
  // Only shown/used on the Wanted tab: is this a buy-requirement or a
  // rent-requirement, mirroring WantedWizard's own wantedFor field.
  const [wantedFor, setWantedFor] = useState("buy");
  const [phoneModal, setPhoneModal] = useState(null); // { url, locality, city, district, searchQuery, searchType, category }
  const nav = useNavigate();

  const propertyTypes = usePropertyTypes();
  const categoryOptions = useMemo(() => buildCategoryOptions(propertyTypes), [propertyTypes]);

  // Products/Services get their own Category + Sub-Category pair, sourced
  // from the master category tables rather than the property types.
  const isCatalogTab = tab === "product" || tab === "service";
  const catalogEndpoint = tab === "service" ? "/master/service-categories" : "/master/product-categories";

  const buildUrlFor = () => {
    const params = new URLSearchParams();
    if (loc.locality) params.set("locality", loc.locality);
    if (loc.city) params.set("city", loc.city);
    if (loc.district) params.set("district", loc.district);
    if (isCatalogTab) {
      // Products/Services filter on their own master-table category tree,
      // using the `category`/`subcategory` keys queryToFilters already reads.
      if (catalogCat) params.set("category", catalogCat);
      if (catalogSub) params.set("subcategory", catalogSub);
    } else {
      if (cat && cat !== "residential" && cat !== "commercial") params.set("type", cat);
      // Matches the `subcategory` key that queryToFilters/applyFilters already
      // understand, so the results page picks it up with no extra plumbing.
      if (subType) params.set("subcategory", subType);
    }
    if (tab === "wanted") {
      params.set("listingType", "wanted");
      params.set("wantedFor", wantedFor);
    }
    // Commercial lives on its own dedicated page (not a Buy/Rent query
    // param), so picking it routes there directly regardless of tab.
    const route = (tab === "buy" || tab === "rent" || tab === "wanted") && cat === "commercial" ? "/commercial" : tabRoutes[tab];
    return `${route}?${params.toString()}`;
  };

  // What the buyer picked, in words a partner can act on ("Apartment",
  // "Commercial property", "Furniture"); null for an unfiltered search.
  const leadCategory = () => {
    if (isCatalogTab) return catalogSub || catalogCat || null;
    if (subType) return subType;
    if (cat === "residential" || cat === "commercial") return tab === "project" ? null : `${cat[0].toUpperCase()}${cat.slice(1)} property`;
    return cat || null;
  };

  const submit = () => {
    const url = buildUrlFor();
    const searchQuery = loc.locality || loc.city || loc.district || "";

    // Every search that carries a location signal opens the lead-capture
    // modal before navigating. This matches product intent: capture the
    // buyer's number for every search so channel partners in that area can
    // follow up.
    if (searchQuery.trim()) {
      setPhoneModal({
        url,
        locality: loc.locality || null,
        city: loc.city || null,
        district: loc.district || null,
        // Partner matching keys on these — area and city names repeat
        // across districts, so names alone reached the wrong partners.
        locationIds: { districtId: loc.districtId || null, cityId: loc.cityId || null, areaId: loc.areaId || null },
        searchQuery,
        searchType: tab === "wanted" ? `wanted_${wantedFor}` : tab,
        category: leadCategory(),
      });
      return;
    }
    nav(url);
  };

  const options = categoryOptions[tab] || categoryOptions.buy;
  // Buy/Rent/Wanted have two categories (Residential/Commercial) to pick
  // between, each with its own list of types — shown as two dropdowns. The
  // other tabs (Projects/Products/Services) only ever have one category, so
  // they keep the single flat dropdown.
  const showCategoryTypePicker = tab === "buy" || tab === "rent" || tab === "wanted";

  // Stable refs so PhoneCaptureModal's Modal focus-trap does not re-run on
  // every keystroke and steal focus back to the close button.
  const handleModalClose = useCallback(() => setPhoneModal(null), []);
  const handleModalComplete = useCallback(() => {
    setPhoneModal((current) => {
      if (current?.url) nav(current.url);
      return null;
    });
  }, [nav]);

  return (
    <>
    <PhoneCaptureModal
      open={!!phoneModal}
      onClose={handleModalClose}
      locality={phoneModal?.locality}
      city={phoneModal?.city}
      district={phoneModal?.district}
      locationIds={phoneModal?.locationIds}
      searchQuery={phoneModal?.searchQuery}
      searchType={phoneModal?.searchType}
      category={phoneModal?.category}
      onComplete={handleModalComplete}
    />
    <div className="mx-auto max-w-[1080px] overflow-visible rounded-[24px] border border-line/70 bg-white shadow-[0_30px_80px_rgba(15,23,42,.18)]">
      <SearchTabs
        value={tab}
        onChange={(v) => {
          if (v === "post") {
            nav("/post-property");
            return;
          }
          setTab(v);
          setCat(categoryOptions[v]?.[0]?.value || "residential");
          setTopCategory("residential");
          setSubType("");
          setCatalogCat("");
          setCatalogSub("");
        }}
      />

      {/* ── Mobile-first stacked layout (default) ── */}
      <div className="border-t border-line p-4 space-y-3 md:hidden">
        {/* Location — District/City/Locality dropdowns, prominent, full width */}
        <HeroLocationPicker value={loc} onChange={(patch) => setLoc((s) => ({ ...s, ...patch }))} />

        {/* Wanted-only: what the requirement is for */}
        {tab === "wanted" && (
          <CategoryDropdown options={WANTED_FOR_OPTIONS} value={wantedFor} onChange={setWantedFor} />
        )}

        {/* Category + Type — two stacked dropdowns for Buy/Rent/Wanted;
            other tabs keep the single-category dropdown. */}
        {showCategoryTypePicker ? (
          <CategoryTypePicker
            types={propertyTypes}
            topCategory={topCategory}
            onTopCategoryChange={(c) => { setTopCategory(c); setCat(c); setSubType(""); }}
            value={cat}
            onChange={(v) => { setCat(v); setSubType(""); }}
            subType={subType}
            onSubTypeChange={setSubType}
            className="grid-cols-1 gap-2"
          />
        ) : isCatalogTab ? (
          <CatalogCategoryPicker
            endpoint={catalogEndpoint}
            category={catalogCat}
            onCategoryChange={(c) => { setCatalogCat(c); setCatalogSub(""); }}
            subcategory={catalogSub}
            onSubcategoryChange={setCatalogSub}
            className="grid-cols-1 gap-2"
          />
        ) : (
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <CategoryDropdown options={options} value={cat} onChange={setCat} />
            </div>
          </div>
        )}

        {/* Search CTA — full width, tall */}
        <button
          onClick={() => submit()}
          className="flex w-full items-center justify-center h-12 rounded-2xl bg-brand text-sm font-bold text-white shadow-[0_8px_20px_rgba(0,120,219,0.35)] transition active:scale-[0.98] hover:bg-brand-dark"
        >
          Search Properties
        </button>
      </div>

      {/* ── Desktop layout ── */}
      <div className="hidden md:flex md:flex-col border-t border-line">
        {/* Each field is its own bordered pill, so the row is spaced with real
            gaps rather than divider lines butted up against the dropdowns —
            the dividers read as a second border right next to each control. */}
        {/* Two rows: what (category pickers) then where (location + Search).
            Squeezing three fixed 170px category cells, three location cells
            and the button into one line left the location dropdowns a few
            pixels wide on tablets and "District …" truncated on laptops. */}
        <div className="flex flex-row items-center gap-3 px-4 pt-4">
          {showCategoryTypePicker ? (
            <CategoryTypePicker
              types={propertyTypes}
              topCategory={topCategory}
              onTopCategoryChange={(c) => { setTopCategory(c); setCat(c); setSubType(""); }}
              value={cat}
              onChange={(v) => { setCat(v); setSubType(""); }}
              subType={subType}
              onSubTypeChange={setSubType}
              className="grid-cols-3 gap-3 flex-1 min-w-0"
              cellClassName="min-w-0"
            />
          ) : isCatalogTab ? (
            <CatalogCategoryPicker
              endpoint={catalogEndpoint}
              category={catalogCat}
              onCategoryChange={(c) => { setCatalogCat(c); setCatalogSub(""); }}
              subcategory={catalogSub}
              onSubcategoryChange={setCatalogSub}
              className="grid-cols-2 gap-3 flex-1 min-w-0"
              cellClassName="min-w-0"
            />
          ) : (
            <div className="flex-1 min-w-0">
              <CategoryDropdown options={options} value={cat} onChange={setCat} />
            </div>
          )}

          {/* Wanted-only: what the requirement is for */}
          {tab === "wanted" && (
            <div className="w-[170px] shrink-0">
              <CategoryDropdown options={WANTED_FOR_OPTIONS} value={wantedFor} onChange={setWantedFor} />
            </div>
          )}
        </div>

        <div className="flex flex-row items-center gap-3 px-4 py-4">
          <HeroLocationPicker
            value={loc}
            onChange={(patch) => setLoc((s) => ({ ...s, ...patch }))}
            className="md:grid-cols-3 gap-3 flex-1 min-w-0"
            cellClassName="min-w-0"
          />

          {/* Action button */}
          <div className="flex shrink-0 items-center">
            <button
              className="flex h-[46px] items-center rounded-xl bg-brand px-7 text-sm font-bold text-white transition hover:bg-brand-dark active:scale-[0.98]"
              onClick={() => submit()}
            >
              Search
            </button>
          </div>
        </div>
      </div>
    </div>
    </>
  );
}
