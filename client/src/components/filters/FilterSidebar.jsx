import { ChevronDown, Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useDistricts, usePropertyTypes } from "../../hooks/useMasterData";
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
 * Collapsible section. `count` surfaces how many options are selected inside,
 * so a collapsed section still reports its state instead of looking untouched
 * — the old panel gave no indication at all once a section was closed.
 */
function Section({ title, defaultOpen = true, count = 0, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-t border-line first:border-t-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 py-3.5 text-left group"
      >
        <span className="flex items-center gap-2 min-w-0">
          <span className="text-[13px] font-semibold text-ink truncate">{title}</span>
          {count > 0 && (
            <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-brand-light px-1.5 text-[11px] font-bold text-brand-dark">
              {count}
            </span>
          )}
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-ink-muted transition-transform group-hover:text-ink",
            open && "rotate-180"
          )}
        />
      </button>
      {open && <div className="pb-4">{children}</div>}
    </div>
  );
}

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
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-line bg-white px-2.5 py-1.5">
          <Search className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search…"
            className="w-full border-0 bg-transparent p-0 text-xs text-ink outline-none focus:ring-0"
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
    <div className={cn("-mx-1.5 flex flex-col", options.length > 8 && "max-h-60 overflow-y-auto pr-1")}>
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
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-line text-brand focus:ring-brand focus:ring-offset-0"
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
  project: ["location", "type", "subcategory", "possession"],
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
  const pinnedCategory = variant === "commercial" ? "commercial" : variant === "plot" ? "plot" : null;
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
    api.get("/master/property-types", { category: activeCategory })
      .then((r) => setTypeRows(Array.isArray(r) ? r : []))
      .catch(() => setTypeRows([]));
  }, [activeCategory]);

  // Both lists below are derived from the id-bearing master rows, which carry
  // name_ta. `districts` and `typeList` are the hook-provided lists that render
  // until those fetches land — they are {value,label,ta} entries too, so the
  // fallback path is bilingual as well.
  const districtOptions = districtRows.length ? masterOptions(districtRows) : districts;
  const typeCheckOptions = typeRows.length ? masterOptions(typeRows) : typeList;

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

  return (
    <aside className={cn("card bg-white overflow-hidden", className)}>
      {/* Header sits on its own tinted band so "Filters" reads as a panel
          title rather than as another section heading in the stack. The
          drawer supplies its own title, so it opts out via `hideHeader`. */}
      {!hideHeader && (
        <div className="flex items-center justify-between gap-2 border-b border-line bg-surface-muted/60 px-5 py-3.5">
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink">Filters</h2>
          {total > 0 && (
            <button
              onClick={reset}
              className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-xs font-semibold text-danger transition-colors hover:bg-danger/10"
            >
              <X className="h-3.5 w-3.5" /> Clear all ({total})
            </button>
          )}
        </div>
      )}

      <div className={cn(!hideHeader && "px-5")}>
        <Section title="Browse">
          <ListingTypeLinks />

          {/* Wanted requirements are either "looking to buy" or "looking to
              rent", mirroring the search bar's own Wanted dropdown. Shown only
              on the Wanted view, where the distinction exists. */}
          {filters.listingType === "wanted" && (
            <div className="mt-3 border-t border-line pt-3">
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                Requirement
              </div>
              <div className="flex rounded-lg bg-surface-muted p-1">
                {WANTED_FOR_OPTIONS.map((o) => {
                  const on = (filters.wantedFor || "") === o.value;
                  return (
                    <button
                      key={o.value || "any"}
                      type="button"
                      onClick={() => setFilter("wantedFor", o.value || null)}
                      className={cn(
                        "flex-1 rounded-md px-2 py-1.5 text-[13px] font-semibold transition",
                        on ? "bg-white text-brand shadow-sm" : "text-ink-secondary hover:text-ink"
                      )}
                    >
                      {o.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </Section>

        {/* District/City/Locality are one drill-down, so they live in a single
            section instead of three sibling rows that hid their relationship
            (and left City/Locality looking permanently empty). */}
        <Section title="Location" count={locationCount}>
          <div className="space-y-4">
            <div>
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">District</div>
              <CheckList options={districtOptions} value={filters.district} onToggle={(v) => toggleArrayValue("district", v)} />
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">City</div>
              {cityOptions.length
                ? <CheckList options={cityOptions} value={filters.city} onToggle={(v) => toggleArrayValue("city", v)} />
                : <Hint>Select a district to see cities.</Hint>}
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Locality</div>
              {localityOptions.length
                ? <CheckList options={localityOptions} value={filters.locality} onToggle={(v) => toggleArrayValue("locality", v)} />
                : <Hint>Select a city to see localities.</Hint>}
            </div>
          </div>
        </Section>

        {shows("type") && (
          <Section title="Property Type" count={filters.type.length}>
            {/* Category switch — only where the page covers more than one
                category. /commercial and /plots are already one category. */}
            {!pinnedCategory && (
              <div className="mb-3 flex rounded-lg bg-surface-muted p-1">
                {["residential", "commercial"].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      if (c === category) return;
                      setCategory(c);
                      // Types/sub-properties belong to the old category, so
                      // they'd filter everything out if carried across.
                      setMany({ type: [], subcategory: [] });
                    }}
                    className={cn(
                      "flex-1 rounded-md px-3 py-1.5 text-[13px] font-semibold capitalize transition",
                      category === c ? "bg-white text-brand shadow-sm" : "text-ink-secondary hover:text-ink"
                    )}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
            <CheckList options={typeCheckOptions} value={filters.type} onToggle={(v) => toggleArrayValue("type", v)} />
          </Section>
        )}

        {shows("subcategory") && (
          <Section title="Sub-Property" defaultOpen={false} count={(filters.subcategory || []).length}>
            {subcategoryOptions.length
              ? <CheckList options={subcategoryOptions} value={filters.subcategory || []} onToggle={(v) => toggleArrayValue("subcategory", v)} />
              : <Hint>Select a property type to see sub-properties.</Hint>}
          </Section>
        )}

        {shows("possession") && (
          <Section title="Possession Status" count={(filters.possession || []).length}>
            <CheckList options={POSSESSION_FILTER_OPTIONS} value={filters.possession || []} onToggle={(v) => toggleArrayValue("possession", v)} />
          </Section>
        )}

        {shows("catalogCategory") && (
          <Section title="Category" count={(filters.category || []).length}>
            {catalogCategories.length
              ? <CheckList options={catalogCategories} value={filters.category || []} onToggle={(v) => toggleArrayValue("category", v)} />
              : <Hint>No categories available yet.</Hint>}
          </Section>
        )}

        {shows("condition") && (
          <Section title="Condition">
            <div className="flex rounded-lg bg-surface-muted p-1">
              {CONDITION_OPTIONS.map((o) => {
                const on = (filters.condition || "") === o.value;
                return (
                  <button
                    key={o.value || "any"}
                    type="button"
                    onClick={() => setFilter("condition", o.value || null)}
                    className={cn(
                      "flex-1 rounded-md px-2 py-1.5 text-[13px] font-semibold transition",
                      on ? "bg-white text-brand shadow-sm" : "text-ink-secondary hover:text-ink"
                    )}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          </Section>
        )}
      </div>
    </aside>
  );
}
