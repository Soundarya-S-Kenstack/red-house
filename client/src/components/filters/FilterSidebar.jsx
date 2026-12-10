import {
  BadgeCheck, Building2, ChevronDown, Compass, HardHat, Home, Layers, MapPin, Navigation,
  Search, SlidersHorizontal, Tags, X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useDistricts, useProjectTypes, usePropertyTypes } from "../../hooks/useMasterData";
import { withoutApartments } from "../../lib/searchMeta";
import { useFiltersStore } from "../../store/useFiltersStore";
import { api } from "../../lib/api";
import { cn } from "../../lib/cn";
import { rememberMasterTamil } from "../../hooks/useMasterTamil";
import { POSSESSION_TA } from "../../lib/bilingual";

/**
 * The six listing types, matching the hero search bar's tabs — same labels,
 * same order, same blue-family accents.
 *
 * These are links rather than checkboxes: each listing type is its own route
 * with its own dataset (products and services aren't even properties), and
 * ListPage sets `listingType` from the route itself — so a checkbox here
 * would be overwritten on the next render. Navigating is the honest control.
 *
 * Colours are inline styles, not Tailwind classes: class names must exist as
 * complete literals at build time, so `text-[${t.color}]` would be purged.
 * Every colour clears 4.5:1 (WCAG AA) on both its tint and white.
 */
const LISTING_TYPES = [
  { label: "Sell",     to: "/buy",                       color: "#4F46E5", tint: "#EEF2FF" },
  { label: "Rent",     to: "/rent",                      color: "#2563EB", tint: "#EFF6FF" },
  { label: "Wanted",   to: "/buy?listingType=wanted",    color: "#0059A8", tint: "#EAF6FF" },
  { label: "Projects", to: "/projects",                  color: "#0369A1", tint: "#E0F2FE" },
  { label: "Products", to: "/products",                  color: "#0E7490", tint: "#ECFEFF" },
  { label: "Services", to: "/services",                  color: "#0F766E", tint: "#F0FDFA" },
];

/** Matches the hero search bar's Wanted dropdown, plus an "Any" default. */
const WANTED_FOR_OPTIONS = [
  { value: "", label: "Any" },
  { value: "buy", label: "To Buy" },
  { value: "rent_lease", label: "To Rent" },
];

/**
 * Listing-type navigation, rendered as a quiet vertical list with a colour
 * rail rather than six filled pills. Six saturated tiles competed with the
 * filters underneath and read as a colour swatch grid; a 3px accent bar keeps
 * each type identifiable while letting the active row be the only filled one.
 */
function ListingTypeLinks() {
  const { pathname, search } = useLocation();
  const current = `${pathname}${search}`;

  return (
    <nav className="-mx-1.5 flex flex-col gap-0.5">
      {LISTING_TYPES.map((t) => {
        // "Wanted" and "Sell" share /buy, so match the query too.
        const active = t.to.includes("?") ? current === t.to : pathname === t.to;
        return (
          <Link
            key={t.label}
            to={t.to}
            aria-current={active ? "page" : undefined}
            style={{
              color: active ? t.color : undefined,
              backgroundColor: active ? t.tint : undefined,
            }}
            className={cn(
              "group flex items-center gap-2.5 rounded-lg px-1.5 py-2 text-sm transition-colors",
              active ? "font-semibold" : "font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink"
            )}
          >
            <span
              aria-hidden="true"
              style={{ backgroundColor: t.color }}
              className={cn(
                "h-4 w-[3px] shrink-0 rounded-full transition-opacity",
                active ? "opacity-100" : "opacity-35 group-hover:opacity-70"
              )}
            />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * Accordion section. Open state lives in the sidebar (so "Expand all /
 * Collapse all" can drive every section at once).
 *
 * - `count` badges how many options are picked inside;
 * - `summary` is shown under the title while collapsed, so a closed section
 *   still says what it holds ("Chennai, Madurai +1") instead of looking empty;
 * - `locked` + `lockedHint` render a disabled row for cascading steps (City
 *   before a District is picked) rather than an empty panel.
 *
 * The body animates with the grid-rows 0fr→1fr technique and is `inert`
 * while closed, so its search boxes and checkboxes leave the tab order.
 */
function Section({ id, title, icon: Icon, open, onToggle, count = 0, summary, locked = false, lockedHint, children }) {
  const panelId = `filter-section-${id}`;
  const expanded = open && !locked;
  return (
    <div className="border-b border-line last:border-b-0">
      <h3>
        <button
          type="button"
          onClick={locked ? undefined : onToggle}
          aria-expanded={expanded}
          aria-controls={panelId}
          aria-disabled={locked || undefined}
          className={cn(
            "group flex w-full items-center gap-3 px-5 py-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand",
            locked ? "cursor-not-allowed" : "hover:bg-surface-muted/70"
          )}
        >
          {Icon && (
            <span
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors",
                locked
                  ? "bg-surface-muted text-ink-muted/60"
                  : count > 0
                    ? "bg-brand text-white"
                    : "bg-brand-light text-brand group-hover:bg-brand/15"
              )}
              aria-hidden="true"
            >
              <Icon className="h-4 w-4" />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className={cn("truncate text-[13.5px] font-semibold", locked ? "text-ink-muted" : "text-ink")}>{title}</span>
              {count > 0 && (
                <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-brand px-1.5 text-[11px] font-bold tabular-nums text-white">
                  {count}
                </span>
              )}
            </span>
            {locked ? (
              <span className="mt-0.5 block truncate text-xs text-ink-muted">{lockedHint}</span>
            ) : (
              !expanded && summary && <span className="mt-0.5 block truncate text-xs text-ink-secondary">{summary}</span>
            )}
          </span>
          {!locked && (
            <span
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line text-ink-secondary transition-all group-hover:border-brand group-hover:text-brand",
                expanded && "border-brand/40 bg-brand-light text-brand"
              )}
              aria-hidden="true"
            >
              <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", expanded && "rotate-180")} />
            </span>
          )}
        </button>
      </h3>
      <div
        id={panelId}
        role="region"
        aria-label={title}
        inert={!expanded}
        className={cn(
          "grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none",
          expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="px-5 pb-5 pt-1">{children}</div>
        </div>
      </div>
    </div>
  );
}

/** "Chennai, Madurai +2" — compact summary of a section's picks. */
function summarize(values, limit = 2) {
  const list = (values || []).filter(Boolean);
  if (!list.length) return "";
  const head = list.slice(0, limit).join(", ");
  return list.length > limit ? `${head} +${list.length - limit}` : head;
}

/** Which sections start open. Cascading steps open themselves as they unlock. */
const DEFAULT_OPEN = {
  browse: true, district: true, city: false, locality: false,
  type: true, subcategory: false, possession: true, catalogCategory: true, condition: true,
};

/**
 * Master rows -> CheckList options. The option *value* stays the English name
 * because that is what listings store and what the filter store matches on;
 * the Tamil name rides along purely as a display sub-label.
 */
function masterOptions(rows) {
  const seen = new Map();
  (Array.isArray(rows) ? rows : []).forEach((r) => {
    const name = (r?.name ?? r)?.toString().trim();
    if (!name || seen.has(name)) return;
    seen.set(name, { value: name, label: name, ta: (r?.name_ta || "").trim() });
  });
  return [...seen.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/** Muted helper line shown when a cascading list has no options yet. */
function Hint({ children }) {
  return (
    <p className="rounded-lg bg-surface-muted px-3 py-2.5 text-xs text-ink-muted">{children}</p>
  );
}

/**
 * `searchable` adds a filter box above the list. It is on by default for any
 * list past SEARCH_THRESHOLD rows, which is what makes the location filters
 * usable — a city can have 426 localities, and `max` would otherwise silently
 * hide most of them behind a scroll with no way to reach a known name.
 *
 * Filtering is display-only: rows that scroll out of view stay selected, and
 * the count in the section header still reflects them.
 */
const SEARCH_THRESHOLD = 8;

function CheckList({ options, value, onToggle, max = 200, searchable }) {
  const [query, setQuery] = useState("");
  if (!options.length) return null;

  const showSearch = searchable ?? options.length >= SEARCH_THRESHOLD;
  const needle = query.trim().toLowerCase();
  // Matches English and Tamil alike, so "சென்னை" finds Chennai as "chen" does.
  const visible = needle
    ? options.filter((o) => {
        const label = typeof o === "string" ? o : o.label;
        const ta = typeof o === "string" ? "" : (o.ta || "");
        return `${label} ${ta}`.toLowerCase().includes(needle);
      })
    : options;

  return (
    <>
      {showSearch && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-line-strong/60 bg-white px-3 py-2 transition focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15">
          <Search className="h-4 w-4 shrink-0 text-ink-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search…"
            className="w-full border-0 bg-transparent p-0 text-[13px] text-ink placeholder:text-ink-muted outline-none focus:ring-0"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="shrink-0 text-ink-muted hover:text-ink"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      )}
      {visible.length === 0 && (
        <p className="px-1.5 py-3 text-xs text-ink-muted">No matches found</p>
      )}
      <CheckRows options={visible} value={value} onToggle={onToggle} max={max} />
    </>
  );
}

function CheckRows({ options, value, onToggle, max }) {
  if (!options.length) return null;
  return (
    <div className={cn("-mx-1.5 flex flex-col", options.length > 8 && "max-h-64 overflow-y-auto overscroll-contain pr-1")}>
      {options.slice(0, max).map((o) => {
        const v = typeof o === "string" ? o : o.value;
        const l = typeof o === "string" ? o : o.label;
        // `ta` is optional and purely decorative — the checkbox value stays
        // the English name, which is what the filter store matches on.
        const ta = typeof o === "string" ? "" : (o.ta || "");
        const on = value.includes(v);
        return (
          <label
            key={v}
            className={cn(
              "flex cursor-pointer items-start gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors",
              on ? "bg-brand-light/60" : "hover:bg-surface-muted"
            )}
          >
            <input
              type="checkbox"
              checked={on}
              onChange={() => onToggle(v)}
              className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-line-strong text-brand focus:ring-brand focus:ring-offset-0"
            />
            <span className={cn("flex min-w-0 flex-col text-sm", on ? "font-medium text-brand-dark" : "text-ink-secondary")}>
              <span className="truncate">{l}</span>
              {ta && ta !== l && (
                <span lang="ta" className="truncate text-[0.85em] font-normal leading-snug text-ink-muted">{ta}</span>
              )}
            </span>
          </label>
        );
      })}
    </div>
  );
}

/**
 * Which sections make sense per results page. BHK, Budget, Area, Possession,
 * Furnishing, Posted By and Trust were removed, leaving the panel focused on
 * the fields the search bar itself produces: location and property type.
 */
const SECTIONS_BY_VARIANT = {
  residential: ["location", "type", "subcategory"],
  commercial: ["location", "type", "subcategory"],
  plot: ["location", "type", "subcategory"],
  // New projects / layouts can also be narrowed by possession status
  // (Ready to Move / Under Construction / Upcoming).
  // Their type is the project type (Layout / Apartment), which has no
  // sub-properties.
  project: ["location", "type", "possession"],
  // Products and services aren't properties: they have no property type, and
  // their categories come from their own master tables. They do carry
  // district/city/locality, so Location still applies.
  product: ["location", "catalogCategory", "condition"],
  service: ["location", "catalogCategory"],
};

/** Catalog variants read categories from their own master endpoint. */
const CATALOG_CATEGORY_ENDPOINT = {
  product: "/master/product-categories",
  service: "/master/service-categories",
};

const POSSESSION_FILTER_OPTIONS = Object.entries(POSSESSION_TA).map(([value, ta]) => ({ value, label: value, ta }));

const CONDITION_OPTIONS = [
  { value: "", label: "All" },
  { value: "New", label: "New" },
  { value: "Used", label: "Used" },
];

export default function FilterSidebar({ variant = "residential", className, hideHeader = false }) {
  const allowed = SECTIONS_BY_VARIANT[variant] || SECTIONS_BY_VARIANT.residential;
  const shows = (section) => allowed.includes(section);

  // setMany is still used by the district→city cascade below, which clears
  // stale cities and their localities together.
  const { filters, setFilter, setMany, toggleArrayValue, reset } = useFiltersStore();
  const location = useLocation();

  // Counted from just the filters this panel renders, not the store's
  // activeCount() — that also tallies BHK/budget/possession etc., which were
  // removed from the panel, so a stale URL param would inflate the badge
  // above with a number the user has no control here to clear.
  const locationCount =
    filters.district.length + filters.city.length + filters.locality.length;
  const total =
    locationCount +
    filters.type.length +
    (filters.subcategory || []).length +
    (filters.category || []).length +
    (shows("possession") ? (filters.possession || []).length : 0) +
    (filters.condition ? 1 : 0);

  // Live master data, so districts/types added in the admin panel are
  // immediately searchable (they previously came from a bundled JSON file).
  const districts = useDistricts();
  const propertyTypes = usePropertyTypes();

  // Buy/Rent list both residential and commercial stock, but the panel used to
  // hardcode `residential` for those pages — so commercial types (Office,
  // Warehouse …) were unreachable from the filters entirely. Those variants
  // now get a Category switch; /commercial and /plots stay pinned to their own
  // category, since that IS the page.
  const isProject = variant === "project";
  const projectTypes = useProjectTypes();
  // Projects filter on their own type (Layout / Apartment), not on the
  // residential/commercial property types, so they get no category switch.
  const pinnedCategory = variant === "commercial" ? "commercial" : variant === "plot" ? "plot" : isProject ? "project" : null;
  const [category, setCategory] = useState(pinnedCategory || "residential");
  const activeCategory = pinnedCategory || category;
  const typeList = propertyTypes[activeCategory] || [];

  // City and Locality cascade off the selected District(s)/City(ies); both
  // need master-data ids, which the flat name lists above don't carry, so
  // they're resolved here from the id-bearing rows.
  const [districtRows, setDistrictRows] = useState([]);
  useEffect(() => { api.get("/master/districts").then((r) => setDistrictRows(Array.isArray(r) ? r : [])).catch(() => {}); }, []);

  const [cityOptions, setCityOptions] = useState([]);
  const [cityRows, setCityRows] = useState({}); // name -> id, for the locality cascade below
  useEffect(() => {
    const ids = districtRows.filter((d) => filters.district.includes(d.name)).map((d) => d.id);
    if (!ids.length) { setCityOptions([]); setCityRows({}); return; }
    let alive = true;
    Promise.all(ids.map((id) => api.get(`/master/cities/${id}`).catch(() => [])))
      .then((lists) => {
        if (!alive) return;
        const flat = lists.flat();
        rememberMasterTamil(flat);
        const options = masterOptions(flat);
        const names = options.map((o) => o.value);
        setCityOptions(options);
        const rows = {};
        flat.forEach((c) => { if (c?.name) rows[c.name] = c.id; });
        setCityRows(rows);
        // A district being unchecked can leave previously-selected cities
        // (and their localities) pointing at a no-longer-eligible city.
        const stale = filters.city.filter((c) => !names.includes(c));
        if (stale.length) setMany({ city: filters.city.filter((c) => names.includes(c)), locality: [] });
      });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [districtRows, filters.district]);

  const [localityOptions, setLocalityOptions] = useState([]);
  useEffect(() => {
    const ids = filters.city.map((name) => cityRows[name]).filter(Boolean);
    if (!ids.length) { setLocalityOptions([]); return; }
    let alive = true;
    Promise.all(ids.map((id) => api.get(`/localities/${id}`, { limit: 500 }).catch(() => [])))
      .then((lists) => {
        if (!alive) return;
        const flat = lists.flat();
        rememberMasterTamil(flat);
        const options = masterOptions(flat);
        const names = options.map((o) => o.value);
        setLocalityOptions(options);
        const stale = filters.locality.filter((l) => !names.includes(l));
        if (stale.length) setFilter("locality", filters.locality.filter((l) => names.includes(l)));
      });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.city, cityRows]);

  // Sub-category cascades off the selected Property Type(s); needs the
  // type's id (parentId) to fetch its children.
  // Product/service categories, from their own self-referencing master tables.
  const [catalogCategories, setCatalogCategories] = useState([]);
  useEffect(() => {
    const endpoint = CATALOG_CATEGORY_ENDPOINT[variant];
    if (!endpoint) { setCatalogCategories([]); return; }
    let alive = true;
    api.get(endpoint)
      .then((r) => { if (alive) { rememberMasterTamil(r); setCatalogCategories(masterOptions(r)); } })
      .catch(() => { if (alive) setCatalogCategories([]); });
    return () => { alive = false; };
  }, [variant]);

  const [typeRows, setTypeRows] = useState([]);
  useEffect(() => {
    // Follows the selected category, not the page variant — otherwise picking
    // Commercial would list commercial types but look their children up in
    // the residential set, and Sub-Property would silently stay empty.
    if (isProject) return;
    api.get("/master/property-types", { category: activeCategory })
      .then((r) => setTypeRows(withoutApartments(r)))
      .catch(() => setTypeRows([]));
  }, [activeCategory, isProject]);

  // Both lists below are derived from the id-bearing master rows, which carry
  // name_ta. `districts` and `typeList` are the hook-provided lists that render
  // until those fetches land — they are {value,label,ta} entries too, so the
  // fallback path is bilingual as well.
  const districtOptions = districtRows.length ? masterOptions(districtRows) : districts;
  const typeCheckOptions = isProject
    ? masterOptions(projectTypes)
    : typeRows.length ? masterOptions(typeRows) : typeList;

  const [subcategoryOptions, setSubcategoryOptions] = useState([]);
  useEffect(() => {
    const ids = typeRows.filter((t) => filters.type.includes(t.name)).map((t) => t.id);
    if (!ids.length) { setSubcategoryOptions([]); return; }
    let alive = true;
    Promise.all(ids.map((id) => api.get("/master/property-types", { parentId: id }).catch(() => [])))
      .then((lists) => {
        if (!alive) return;
        const flat = lists.flat();
        rememberMasterTamil(flat);
        const options = masterOptions(flat);
        const names = options.map((o) => o.value);
        setSubcategoryOptions(options);
        const stale = (filters.subcategory || []).filter((s) => !names.includes(s));
        if (stale.length) setFilter("subcategory", filters.subcategory.filter((s) => names.includes(s)));
      });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typeRows, filters.type]);

  // ── Accordion state ──
  const [openMap, setOpenMap] = useState(DEFAULT_OPEN);
  const toggleSection = (id) => setOpenMap((m) => ({ ...m, [id]: !m[id] }));
  const openSection = (id) => setOpenMap((m) => (m[id] ? m : { ...m, [id]: true }));

  // Which sections this page renders, in order — drives Expand/Collapse all.
  const visibleSections = [
    "browse", "district", "city", "locality",
    ...(shows("type") ? ["type"] : []),
    ...(shows("subcategory") ? ["subcategory"] : []),
    ...(shows("possession") ? ["possession"] : []),
    ...(shows("catalogCategory") ? ["catalogCategory"] : []),
    ...(shows("condition") ? ["condition"] : []),
  ];
  const allOpen = visibleSections.every((id) => openMap[id]);
  const setAll = (open) => setOpenMap((m) => ({ ...m, ...Object.fromEntries(visibleSections.map((id) => [id, open])) }));

  // Picking a parent unlocks and opens the next step of the cascade.
  const toggleDistrict = (v) => { toggleArrayValue("district", v); openSection("city"); };
  const toggleCity = (v) => { toggleArrayValue("city", v); openSection("locality"); };
  const toggleType = (v) => { toggleArrayValue("type", v); if (shows("subcategory")) openSection("subcategory"); };

  // Everything currently applied, as removable chips under the header.
  const applied = [
    ...filters.district.map((v) => ({ key: "district", v })),
    ...filters.city.map((v) => ({ key: "city", v })),
    ...filters.locality.map((v) => ({ key: "locality", v })),
    ...filters.type.map((v) => ({ key: "type", v })),
    ...(filters.subcategory || []).map((v) => ({ key: "subcategory", v })),
    ...(shows("possession") ? (filters.possession || []).map((v) => ({ key: "possession", v })) : []),
    ...(filters.category || []).map((v) => ({ key: "category", v })),
  ];

  // Exact URL first, so /buy?listingType=wanted reads as Wanted, not Sell.
  const here = `${location.pathname}${location.search}`;
  const currentBrowse =
    LISTING_TYPES.find((t) => t.to === here) ||
    LISTING_TYPES.find((t) => !t.to.includes("?") && t.to === location.pathname);

  return (
    <aside className={cn("card overflow-hidden bg-white", className)}>
      {/* The drawer supplies its own title, so it opts out via `hideHeader`. */}
      {!hideHeader && (
        <div className="border-b border-line bg-gradient-to-b from-surface-muted/80 to-white px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-[15px] font-bold text-ink">
              <SlidersHorizontal className="h-4 w-4 text-brand" aria-hidden="true" />
              Filters
              {total > 0 && (
                <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold tabular-nums text-white">{total}</span>
              )}
            </h2>
            <button
              type="button"
              onClick={() => setAll(!allOpen)}
              className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-brand transition-colors hover:bg-brand-light"
            >
              {allOpen ? "Collapse all" : "Expand all"}
            </button>
          </div>

          {applied.length > 0 && (
            <div className="mt-3">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Applied</span>
                <button
                  type="button"
                  onClick={reset}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold text-danger transition-colors hover:bg-danger/10"
                >
                  Clear all
                </button>
              </div>
              <ul className="flex flex-wrap gap-1.5">
                {applied.map(({ key, v }) => (
                  <li key={`${key}-${v}`}>
                    <button
                      type="button"
                      onClick={() => toggleArrayValue(key, v)}
                      aria-label={`Remove ${v}`}
                      className="group inline-flex max-w-[200px] items-center gap-1 rounded-full border border-brand/30 bg-brand-light py-1 pl-2.5 pr-1.5 text-xs font-medium text-brand-dark transition hover:border-brand"
                    >
                      <span className="truncate">{v}</span>
                      <X className="h-3 w-3 shrink-0 opacity-60 group-hover:opacity-100" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div>
        <Section
          id="browse" title="Browse" icon={Compass}
          open={openMap.browse} onToggle={() => toggleSection("browse")}
          summary={currentBrowse?.label}
        >
          <ListingTypeLinks />

          {/* Wanted requirements are either "looking to buy" or "looking to
              rent", mirroring the search bar's own Wanted dropdown. */}
          {filters.listingType === "wanted" && (
            <div className="mt-3 border-t border-line pt-3">
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Requirement</div>
              <SegmentedControl
                options={WANTED_FOR_OPTIONS}
                value={filters.wantedFor || ""}
                onChange={(v) => setFilter("wantedFor", v || null)}
              />
            </div>
          )}
        </Section>

        <Section
          id="district" title="District" icon={MapPin}
          open={openMap.district} onToggle={() => toggleSection("district")}
          count={filters.district.length} summary={summarize(filters.district)}
        >
          <CheckList options={districtOptions} value={filters.district} onToggle={toggleDistrict} />
        </Section>

        <Section
          id="city" title="City" icon={Building2}
          open={openMap.city} onToggle={() => toggleSection("city")}
          count={filters.city.length} summary={summarize(filters.city)}
          locked={!filters.district.length} lockedHint="Select a district first"
        >
          {cityOptions.length
            ? <CheckList options={cityOptions} value={filters.city} onToggle={toggleCity} />
            : <Hint>Loading cities…</Hint>}
        </Section>

        <Section
          id="locality" title="Locality" icon={Navigation}
          open={openMap.locality} onToggle={() => toggleSection("locality")}
          count={filters.locality.length} summary={summarize(filters.locality)}
          locked={!filters.city.length} lockedHint="Select a city first"
        >
          {localityOptions.length
            ? <CheckList options={localityOptions} value={filters.locality} onToggle={(v) => toggleArrayValue("locality", v)} />
            : <Hint>No localities listed for this city yet.</Hint>}
        </Section>

        {shows("type") && (
          <Section
            id="type" title={isProject ? "Project Type" : "Property Type"} icon={Home}
            open={openMap.type} onToggle={() => toggleSection("type")}
            count={filters.type.length}
            summary={summarize(filters.type) || (!pinnedCategory ? `All ${category}` : "")}
          >
            {/* Category switch — only where the page covers more than one
                category. /commercial and /plots are already one category. */}
            {!pinnedCategory && (
              <div className="mb-3">
                <SegmentedControl
                  options={[{ value: "residential", label: "Residential" }, { value: "commercial", label: "Commercial" }]}
                  value={category}
                  onChange={(c) => {
                    if (c === category) return;
                    setCategory(c);
                    // Types/sub-properties belong to the old category, so
                    // they'd filter everything out if carried across.
                    setMany({ type: [], subcategory: [] });
                  }}
                />
              </div>
            )}
            <CheckList options={typeCheckOptions} value={filters.type} onToggle={toggleType} />
          </Section>
        )}

        {shows("subcategory") && (
          <Section
            id="subcategory" title="Sub-Property" icon={Layers}
            open={openMap.subcategory} onToggle={() => toggleSection("subcategory")}
            count={(filters.subcategory || []).length} summary={summarize(filters.subcategory)}
            locked={!filters.type.length} lockedHint="Select a property type first"
          >
            {subcategoryOptions.length
              ? <CheckList options={subcategoryOptions} value={filters.subcategory || []} onToggle={(v) => toggleArrayValue("subcategory", v)} />
              : <Hint>No sub-properties for this type.</Hint>}
          </Section>
        )}

        {shows("possession") && (
          <Section
            id="possession" title="Possession Status" icon={HardHat}
            open={openMap.possession} onToggle={() => toggleSection("possession")}
            count={(filters.possession || []).length} summary={summarize(filters.possession)}
          >
            <CheckList options={POSSESSION_FILTER_OPTIONS} value={filters.possession || []} onToggle={(v) => toggleArrayValue("possession", v)} />
          </Section>
        )}

        {shows("catalogCategory") && (
          <Section
            id="catalogCategory" title="Category" icon={Tags}
            open={openMap.catalogCategory} onToggle={() => toggleSection("catalogCategory")}
            count={(filters.category || []).length} summary={summarize(filters.category)}
          >
            {catalogCategories.length
              ? <CheckList options={catalogCategories} value={filters.category || []} onToggle={(v) => toggleArrayValue("category", v)} />
              : <Hint>No categories available yet.</Hint>}
          </Section>
        )}

        {shows("condition") && (
          <Section
            id="condition" title="Condition" icon={BadgeCheck}
            open={openMap.condition} onToggle={() => toggleSection("condition")}
            count={filters.condition ? 1 : 0} summary={filters.condition || "All"}
          >
            <SegmentedControl
              options={CONDITION_OPTIONS}
              value={filters.condition || ""}
              onChange={(v) => setFilter("condition", v || null)}
            />
          </Section>
        )}
      </div>
    </aside>
  );
}

/** Two- or three-way pill switch used for category / requirement / condition. */
function SegmentedControl({ options, value, onChange }) {
  return (
    <div role="radiogroup" className="flex rounded-lg bg-surface-muted p-1">
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value || "any"}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "flex-1 rounded-md px-2 py-1.5 text-[13px] font-semibold transition",
              on ? "bg-white text-brand shadow-sm ring-1 ring-line" : "text-ink-secondary hover:text-ink"
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
