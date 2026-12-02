import { useCallback, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight, BedDouble, Building2, Check, ChevronDown, Clock, Handshake, Home, KeyRound, LandPlot,
  MapPinned, Megaphone, Search as SearchIcon, ShieldCheck, SlidersHorizontal, Sofa, Store, Users, Wrench, X,
} from "lucide-react";
import Container from "../components/common/Container";
import SearchTabs from "../components/search/SearchTabs";
import PhoneCaptureModal from "../components/search/PhoneCaptureModal";
import { CategoryDropdown, CatalogCategoryPicker, CategoryTypePicker, HeroLocationPicker } from "../components/search/SearchPickers";
import { CATEGORY_META, emptyLoc } from "../lib/searchMeta";
import { usePropertyTypes } from "../hooks/useMasterData";
import { useLocalStorage } from "../hooks/useLocalStorage";
import { POSSESSION_TA } from "../lib/bilingual";
import { formatINR } from "../lib/format";
import { cn } from "../lib/cn";
import RecommendedProjects from "../components/property/RecommendedProjects";
import HomeCarouselSection from "../components/common/HomeCarouselSection";
import PropertyCard from "../components/property/PropertyCard";
import ProductCard from "../components/property/ProductCard";
import ServiceCard from "../components/property/ServiceCard";
import { useAllProperties } from "../hooks/useProperties";
import { useAllProducts, useAllServices } from "../hooks/useListings";

/**
 * Dedicated search page (/search?tab=buy) — the "More filters" destination
 * from the home hero.
 *
 * Layout mirrors the home HeroSearch card (tabs, Category/Type/Sub-Property,
 * District/City/Locality + Search) and adds a "Refine" row of pills (Budget,
 * Bedroom, Construction Status, Posted By) whose options open underneath.
 *
 * It produces the same query string the results pages already read via
 * queryToFilters (type, subcategory, bhk, minPrice/maxPrice, possession,
 * postedBy …), so nothing downstream had to change.
 */

const TABS = [
  { value: "buy", label: "Sell" },
  { value: "rent", label: "Rent / Lease" },
  { value: "wanted", label: "Wanted" },
  { value: "project", label: "Projects" },
  { value: "jv", label: "JV" },
  { value: "pg", label: "PG / Hostel" },
  { value: "product", label: "Products" },
  { value: "service", label: "Services" },
];

const TAB_ROUTES = {
  buy: "/buy", rent: "/rent", wanted: "/buy",
  project: "/projects", product: "/products", service: "/services",
  jv: "/joint-ventures", pg: "/pg",
};

// Which filter sections each tab offers. Budget is left off Rent: rent
// listings don't carry a sale price, so a budget there would hide everything.
const FILTERS_BY_TAB = {
  buy: ["types", "budget", "bhk", "possession", "postedBy"],
  rent: ["types", "bhk", "postedBy"],
  wanted: ["wantedFor", "types", "bhk"],
  project: ["bhk", "budget", "possession"],
  jv: [],
  pg: [],
  product: ["catalog"],
  service: ["catalog"],
};

const BUDGET_STEPS = [
  5_00_000, 10_00_000, 20_00_000, 30_00_000, 40_00_000, 50_00_000, 75_00_000,
  1_00_00_000, 1_50_00_000, 2_00_00_000, 3_00_00_000, 5_00_00_000, 10_00_00_000,
];
// One-tap ranges shown above the Min/Max pickers.
const BUDGET_PRESETS = [
  { label: "Under ₹30 L", min: null, max: 30_00_000 },
  { label: "₹30 L – ₹50 L", min: 30_00_000, max: 50_00_000 },
  { label: "₹50 L – ₹1 Cr", min: 50_00_000, max: 1_00_00_000 },
  { label: "₹1 Cr – ₹2 Cr", min: 1_00_00_000, max: 2_00_00_000 },
  { label: "Above ₹2 Cr", min: 2_00_00_000, max: null },
];
const BHK_OPTIONS = ["1", "2", "3", "4", "5"];
// Values match the listing API's `postedBy` ("Agent" when a partner posted it).
const POSTED_BY_OPTIONS = [
  { value: "Owner", label: "Owner" },
  { value: "Agent", label: "Channel Partner" },
];
const WANTED_FOR_OPTIONS = [
  { value: "buy", label: "Looking to Buy" },
  { value: "rent_lease", label: "For Rent" },
];

const toggle = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/** Pill toggle for short single/multi choices (budget ranges, BHK, status…). */
function Chip({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition",
        active
          ? "border-brand bg-brand-light text-brand-dark"
          : "border-line-strong/60 bg-white text-ink hover:border-brand hover:text-brand-dark"
      )}
    >
      {active && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
      {children}
    </button>
  );
}

/** One filter "tab" in the pill row. Shows a count once something is picked. */
function FilterPill({ label, count, open, onClick, id }) {
  return (
    <button
      type="button"
      id={`pill-${id}`}
      onClick={onClick}
      aria-expanded={open}
      aria-controls="filter-panel"
      className={cn(
        "inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition",
        open
          ? "border-brand bg-brand-light text-brand-dark"
          : count
            ? "border-brand/50 bg-white text-brand-dark hover:border-brand"
            : "border-line-strong/60 bg-white text-ink hover:border-brand"
      )}
    >
      {label}
      {count > 0 && <span className="tabular-nums">({count})</span>}
      <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
    </button>
  );
}

function budgetLabel(min, max) {
  if (min == null && max == null) return "";
  if (min == null) return `Under ${formatINR(max)}`;
  if (max == null) return `Above ${formatINR(min)}`;
  return `${formatINR(min)} – ${formatINR(max)}`;
}

// Quick-browse tiles under the search card. Colours follow SearchTabs' accents.
const BROWSE = [
  { to: "/buy", label: "Buy", desc: "Homes for sale", Icon: Home, color: "#4F46E5", tint: "#EEF2FF" },
  { to: "/rent", label: "Rent / Lease", desc: "Homes to rent", Icon: KeyRound, color: "#2563EB", tint: "#EFF6FF" },
  { to: "/projects", label: "New Projects", desc: "Builder launches", Icon: Building2, color: "#0369A1", tint: "#E0F2FE" },
  { to: "/plots", label: "Plots", desc: "Land & layouts", Icon: LandPlot, color: "#15803D", tint: "#F0FDF4" },
  { to: "/commercial", label: "Commercial", desc: "Shops & offices", Icon: Store, color: "#B45309", tint: "#FFFBEB" },
  { to: "/pg", label: "PG / Hostel", desc: "Shared stays", Icon: BedDouble, color: "#BE185D", tint: "#FDF2F8" },
  { to: "/joint-ventures", label: "Joint Ventures", desc: "JV lands", Icon: Handshake, color: "#6D28D9", tint: "#F5F3FF" },
  { to: "/services", label: "Services", desc: "Interiors, legal…", Icon: Wrench, color: "#0F766E", tint: "#F0FDFA" },
  { to: "/products", label: "Products", desc: "Furniture & more", Icon: Sofa, color: "#0E7490", tint: "#ECFEFF" },
  { to: "/buy?listingType=wanted", label: "Wanted", desc: "Buyer requirements", Icon: Megaphone, color: "#0059A8", tint: "#EAF6FF" },
];

const TRUST = [
  { Icon: ShieldCheck, title: "Verified listings", desc: "Every post is checked before it goes live." },
  { Icon: MapPinned, title: "Every district", desc: "Coverage across the whole of Tamil Nadu." },
  { Icon: Users, title: "Local partners", desc: "Channel partners who know your area." },
];

// The single-option tabs show one fixed "All …" dropdown, as on the hero.
const SINGLE_OPTION = {
  project: { value: "residential", label: "All Residential", ta: "அனைத்து குடியிருப்பு" },
  jv: { value: "residential", label: "All Joint Ventures", ta: "அனைத்து கூட்டு முயற்சிகள்" },
  pg: { value: "residential", label: "All PG / Hostels", ta: "அனைத்து பிஜி / விடுதிகள்" },
};

export default function Search() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const initialTab = TABS.some((t) => t.value === params.get("tab")) ? params.get("tab") : "buy";

  const [tab, setTab] = useState(initialTab);
  const [loc, setLoc] = useState(emptyLoc);
  // Same model as the home hero: top category, a type within it (or the
  // category itself for "All …"), and an optional sub-property.
  const [topCategory, setTopCategory] = useState("residential");
  const [cat, setCat] = useState("residential");
  const [subType, setSubType] = useState("");
  const [minPrice, setMinPrice] = useState(null);
  const [maxPrice, setMaxPrice] = useState(null);
  const [bhk, setBhk] = useState([]);
  const [possession, setPossession] = useState([]);
  const [postedBy, setPostedBy] = useState([]);
  const [wantedFor, setWantedFor] = useState("buy");
  const [catalogCat, setCatalogCat] = useState("");
  const [catalogSub, setCatalogSub] = useState("");
  const [phoneModal, setPhoneModal] = useState(null);
  const [recent, setRecent] = useLocalStorage("cholan.recent", []);
  const [openPanel, setOpenPanel] = useState(null);

  const propertyTypes = usePropertyTypes();
  const properties = useAllProperties();
  const products = useAllProducts();
  const services = useAllServices();
  const filters = FILTERS_BY_TAB[tab] || [];
  const has = (k) => filters.includes(k);
  const isCatalog = tab === "product" || tab === "service";
  const showCategoryTypePicker = tab === "buy" || tab === "rent" || tab === "wanted";
  const possessionOptions = Object.keys(POSSESSION_TA).filter((v) => tab === "project" || v !== "Upcoming");
  const tabLabel = TABS.find((t) => t.value === tab)?.label || "Search";
  const isAllCat = cat === "residential" || cat === "commercial";

  const clearFilters = () => {
    setTopCategory("residential"); setCat("residential"); setSubType("");
    setMinPrice(null); setMaxPrice(null); setBhk([]); setPossession([]); setPostedBy([]);
    setWantedFor("buy"); setCatalogCat(""); setCatalogSub("");
  };
  const changeTab = (v) => {
    if (v === "post") { nav("/post-property"); return; }
    setTab(v); clearFilters(); setOpenPanel(null);
  };

  const hasLoc = Boolean(loc.district || loc.city || loc.locality);
  const locationLabel = [loc.locality, loc.city, loc.district].filter(Boolean).join(", ");

  // The refine filters that are set, as removable chips under the bar.
  const summary = [
    ...(has("budget") && (minPrice != null || maxPrice != null) ? [{ k: "b", label: budgetLabel(minPrice, maxPrice), onRemove: () => { setMinPrice(null); setMaxPrice(null); } }] : []),
    ...(has("bhk") ? bhk.map((b) => ({ k: `bhk-${b}`, label: `${b} BHK`, onRemove: () => setBhk(bhk.filter((x) => x !== b)) })) : []),
    ...(has("possession") ? possession.map((p) => ({ k: `p-${p}`, label: p, onRemove: () => setPossession(possession.filter((x) => x !== p)) })) : []),
    ...(has("postedBy") ? postedBy.map((p) => ({ k: `pb-${p}`, label: POSTED_BY_OPTIONS.find((o) => o.value === p)?.label, onRemove: () => setPostedBy(postedBy.filter((x) => x !== p)) })) : []),
  ];
  const appliedCount = summary.length
    + (showCategoryTypePicker && (!isAllCat || topCategory !== "residential") ? 1 : 0)
    + (subType ? 1 : 0)
    + (isCatalog && catalogCat ? 1 : 0) + (isCatalog && catalogSub ? 1 : 0);

  const buildUrl = () => {
    const p = new URLSearchParams();
    if (loc.locality) p.set("locality", loc.locality);
    if (loc.city) p.set("city", loc.city);
    if (loc.district) p.set("district", loc.district);
    if (isCatalog) {
      if (catalogCat) p.set("category", catalogCat);
      if (catalogSub) p.set("subcategory", catalogSub);
    } else if (showCategoryTypePicker) {
      if (!isAllCat) p.set("type", cat);
      if (subType) p.set("subcategory", subType);
    }
    if (has("budget")) {
      if (minPrice != null) p.set("minPrice", String(minPrice));
      if (maxPrice != null) p.set("maxPrice", String(maxPrice));
    }
    if (has("bhk") && bhk.length) p.set("bhk", bhk.join(","));
    if (has("possession") && possession.length) p.set("possession", possession.join(","));
    if (has("postedBy") && postedBy.length) p.set("postedBy", postedBy.join(","));
    if (tab === "wanted") {
      p.set("listingType", "wanted");
      p.set("wantedFor", wantedFor);
    }
    // Commercial has its own results page rather than a Buy/Rent param.
    const route = showCategoryTypePicker && cat === "commercial" ? "/commercial" : TAB_ROUTES[tab];
    const qs = p.toString();
    return qs ? `${route}?${qs}` : route;
  };

  // What the buyer picked, in words a partner can act on; null when unfiltered.
  const leadCategory = () => {
    if (isCatalog) return catalogSub || catalogCat || null;
    if (subType) return subType;
    if (!showCategoryTypePicker) return null;
    if (isAllCat) return `${CATEGORY_META[cat]?.label || cat} property`;
    return cat;
  };

  const remember = (url) => {
    const label = locationLabel ? `${tabLabel} in ${locationLabel}` : tabLabel;
    setRecent((list) => [{ label, to: url }, ...(list || []).filter((r) => r.to !== url)].slice(0, 6));
  };

  const submit = () => {
    const url = buildUrl();
    remember(url);
    const searchQuery = loc.locality || loc.city || loc.district || "";
    // Same lead capture as the hero search: a search with a location asks
    // for the buyer's number so partners in that area can follow up.
    if (searchQuery) {
      setPhoneModal({
        url,
        locality: loc.locality || null,
        city: loc.city || null,
        district: loc.district || null,
        locationIds: { districtId: loc.districtId || null, cityId: loc.cityId || null, areaId: loc.areaId || null },
        searchQuery,
        searchType: tab === "wanted" ? `wanted_${wantedFor}` : tab,
        category: leadCategory(),
      });
      return;
    }
    nav(url);
  };

  const handleModalClose = useCallback(() => setPhoneModal(null), []);
  const handleModalComplete = useCallback(() => {
    setPhoneModal((current) => {
      if (current?.url) nav(current.url);
      return null;
    });
  }, [nav]);

  const minOptions = useMemo(() => [
    { value: "", label: "No minimum" },
    ...BUDGET_STEPS.filter((v) => maxPrice == null || v < maxPrice).map((v) => ({ value: String(v), label: formatINR(v) })),
  ], [maxPrice]);
  const maxOptions = useMemo(() => [
    { value: "", label: "No maximum" },
    ...BUDGET_STEPS.filter((v) => minPrice == null || v > minPrice).map((v) => ({ value: String(v), label: formatINR(v) })),
  ], [minPrice]);

  // ── Refine pills ── the filters the hero bar doesn't carry. Click a pill
  // to open its options underneath; click it again to fold them away.
  const pills = [
    ...(has("budget") ? [{ id: "budget", label: "Budget", count: minPrice != null || maxPrice != null ? 1 : 0 }] : []),
    ...(has("bhk") ? [{ id: "bhk", label: "Bedroom", count: bhk.length }] : []),
    ...(has("possession") ? [{ id: "possession", label: "Construction Status", count: possession.length }] : []),
    ...(has("postedBy") ? [{ id: "postedBy", label: "Posted By", count: postedBy.length }] : []),
  ];
  const current = pills.some((p) => p.id === openPanel) ? openPanel : null;
  const anySelected = appliedCount > 0 || hasLoc;
  const clearAll = () => { clearFilters(); setLoc(emptyLoc); };
  const onLocChange = (patch) => setLoc((s) => ({ ...s, ...patch }));

  // "What" pickers — identical to the hero's for each tab.
  const whatPicker = (layout) => showCategoryTypePicker ? (
    <CategoryTypePicker
      types={propertyTypes}
      topCategory={topCategory}
      onTopCategoryChange={(c) => { setTopCategory(c); setCat(c); setSubType(""); }}
      value={cat}
      onChange={(v) => { setCat(v); setSubType(""); }}
      subType={subType}
      onSubTypeChange={setSubType}
      className={layout === "mobile" ? "grid-cols-1 gap-2" : "grid-cols-3 gap-3 flex-1 min-w-0"}
      cellClassName="min-w-0"
    />
  ) : isCatalog ? (
    <CatalogCategoryPicker
      endpoint={tab === "service" ? "/master/service-categories" : "/master/product-categories"}
      category={catalogCat}
      onCategoryChange={(c) => { setCatalogCat(c); setCatalogSub(""); }}
      subcategory={catalogSub}
      onSubcategoryChange={setCatalogSub}
      className={layout === "mobile" ? "grid-cols-1 gap-2" : "grid-cols-2 gap-3 flex-1 min-w-0"}
      cellClassName="min-w-0"
    />
  ) : (
    <div className="min-w-0 flex-1">
      <CategoryDropdown options={[SINGLE_OPTION[tab]]} value="residential" onChange={() => {}} />
    </div>
  );

  return (
    <div className="bg-[#EEF3F9] pb-36 lg:pb-20">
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

      {/* Plain header: heading sits on the same column as the search card. */}
      <Container className="pt-8 sm:pt-10">
        <div className="mx-auto max-w-[1080px] pb-5">
          <h1 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">Find your property</h1>
          <p className="mt-1 text-sm text-muted">Search verified listings across every district of Tamil Nadu.</p>
        </div>
      </Container>

      {/* z-20 so open dropdowns paint above the listing rails below. */}
      <Container className="relative z-20">
        {/* Same card as the home hero search: tabs on top, then what / where. */}
        <div className="mx-auto max-w-[1080px] overflow-visible rounded-2xl border border-line bg-white shadow-sm">
          <SearchTabs value={tab} onChange={changeTab} />

          {/* ── Mobile: stacked ── */}
          <div className="space-y-3 border-t border-line p-4 md:hidden">
            <HeroLocationPicker value={loc} onChange={onLocChange} />
            {tab === "wanted" && (
              <CategoryDropdown options={WANTED_FOR_OPTIONS} value={wantedFor} onChange={setWantedFor} />
            )}
            {whatPicker("mobile")}
            <button
              type="button"
              onClick={submit}
              className="flex h-12 w-full items-center justify-center rounded-2xl bg-brand text-sm font-bold text-white shadow-[0_8px_20px_rgba(0,120,219,0.35)] transition hover:bg-brand-dark active:scale-[0.98]"
            >
              Search Properties
            </button>
          </div>

          {/* ── Desktop: what row, then where row + Search ── */}
          <div className="hidden border-t border-line md:flex md:flex-col">
            <div className="flex flex-row items-center gap-3 px-4 pt-4">
              {whatPicker("desktop")}
              {tab === "wanted" && (
                <div className="w-[170px] shrink-0">
                  <CategoryDropdown options={WANTED_FOR_OPTIONS} value={wantedFor} onChange={setWantedFor} />
                </div>
              )}
            </div>
            <div className="flex flex-row items-center gap-3 px-4 py-4">
              <HeroLocationPicker
                value={loc}
                onChange={onLocChange}
                className="flex-1 min-w-0 gap-3 md:grid-cols-3"
                cellClassName="min-w-0"
              />
              <button
                type="button"
                onClick={submit}
                className="flex h-[46px] shrink-0 items-center gap-2 rounded-xl bg-brand px-7 text-sm font-bold text-white transition hover:bg-brand-dark active:scale-[0.98]"
              >
                <SearchIcon className="h-4 w-4" /> Search
              </button>
            </div>
          </div>

          {/* ── Refine: the extra filters this page adds over the hero ── */}
          {(pills.length > 0 || anySelected) && (
            <div className="border-t border-line px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                {pills.length > 0 && (
                  <span className="mr-1 flex items-center gap-1.5 text-sm font-semibold text-ink-secondary">
                    <SlidersHorizontal className="h-4 w-4" /> Refine
                  </span>
                )}
                {pills.map((p) => (
                  <FilterPill key={p.id} id={p.id} label={p.label} count={p.count} open={current === p.id} onClick={() => setOpenPanel(current === p.id ? null : p.id)} />
                ))}
                {anySelected && (
                  <button type="button" onClick={clearAll} className="ml-auto text-sm font-semibold text-brand hover:underline">
                    Clear all
                  </button>
                )}
              </div>

              {current && (
                <div id="filter-panel" role="region" aria-labelledby={`pill-${current}`} className="mt-4 animate-fade-up pb-1">
                  {current === "budget" && (
                    <>
                      <div className="flex flex-wrap gap-2">
                        {BUDGET_PRESETS.map((b) => (
                          <Chip key={b.label} active={minPrice === b.min && maxPrice === b.max} onClick={() => { setMinPrice(b.min); setMaxPrice(b.max); }}>
                            {b.label}
                          </Chip>
                        ))}
                      </div>
                      <div className="mt-4 grid max-w-xl grid-cols-2 gap-3">
                        <CategoryDropdown label="Minimum" options={minOptions} value={minPrice != null ? String(minPrice) : ""} onChange={(v) => setMinPrice(v ? Number(v) : null)} />
                        <CategoryDropdown label="Maximum" options={maxOptions} value={maxPrice != null ? String(maxPrice) : ""} onChange={(v) => setMaxPrice(v ? Number(v) : null)} />
                      </div>
                    </>
                  )}

                  {current === "bhk" && (
                    <div className="flex flex-wrap gap-2">
                      {BHK_OPTIONS.map((b) => (
                        <Chip key={b} active={bhk.includes(b)} onClick={() => setBhk(toggle(bhk, b))}>{b} BHK</Chip>
                      ))}
                    </div>
                  )}

                  {current === "possession" && (
                    <div className="flex flex-wrap gap-2">
                      {possessionOptions.map((v) => (
                        <Chip key={v} active={possession.includes(v)} onClick={() => setPossession(toggle(possession, v))}>{v}</Chip>
                      ))}
                    </div>
                  )}

                  {current === "postedBy" && (
                    <div className="flex flex-wrap gap-2">
                      {POSTED_BY_OPTIONS.map((o) => (
                        <Chip key={o.value} active={postedBy.includes(o.value)} onClick={() => setPostedBy(toggle(postedBy, o.value))}>{o.label}</Chip>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {summary.length > 0 && !current && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {summary.map((s) => (
                    <span key={s.k} className="inline-flex items-center gap-1 rounded-full bg-brand-light px-3 py-1 text-xs font-semibold text-brand-dark">
                      {s.label}
                      <button type="button" onClick={s.onRemove} aria-label={`Remove ${s.label}`} className="rounded-full p-0.5 hover:bg-white/70">
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mx-auto max-w-[1080px]">
          {recent?.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-2 rounded-2xl border border-line/70 bg-white/80 px-4 py-3 text-sm shadow-sm">
              <span className="mr-1 flex items-center gap-1.5 font-semibold text-ink-secondary">
                <Clock className="h-4 w-4 text-brand" /> Recent searches
              </span>
              {recent.slice(0, 5).map((r, i) => (
                <Link key={i} to={r.to} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1 text-ink-secondary transition hover:border-brand hover:bg-brand-light hover:text-brand-dark">
                  {r.label}
                  <ArrowRight className="h-3.5 w-3.5 opacity-60" />
                </Link>
              ))}
            </div>
          )}

          {/* Quick browse: one tap to any listing type, no filters needed. */}
          <section className="mt-10" aria-labelledby="browse-heading">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 id="browse-heading" className="text-xl font-bold text-ink sm:text-2xl">Browse by category</h2>
                <p className="mt-1 text-sm text-ink-secondary">Jump straight into what you&apos;re looking for.</p>
              </div>
            </div>
            <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {BROWSE.map(({ to, label, desc, Icon, color, tint }) => (
                <li key={to}>
                  <Link
                    to={to}
                    className="group flex h-full items-center gap-3 rounded-2xl border border-line/70 bg-white p-3.5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-pop focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105" style={{ backgroundColor: tint, color }}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-ink group-hover:text-brand-dark">{label}</span>
                      <span className="block truncate text-xs text-ink-muted">{desc}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {/* Trust points + owner call-to-action. */}
          <section className="mt-8 overflow-hidden rounded-3xl bg-gradient-to-r from-brand-dark via-brand to-sky-500 p-6 text-white shadow-hero sm:p-8">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <ul className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:flex-1">
                {TRUST.map(({ Icon, title, desc }) => (
                  <li key={title} className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span>
                      <span className="block text-sm font-bold">{title}</span>
                      <span className="block text-xs text-white/80">{desc}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <Link
                to="/post-property"
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-brand-dark shadow-sm transition hover:bg-brand-light active:scale-[0.98]"
              >
                Post Property, It&apos;s FREE <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </section>
        </div>
      </Container>

      {/* Browse while you search: the same listing rails as the home page,
          so the page is useful before a single filter is touched. */}
      <div className="mt-6">
        <div className="container-app">
          <RecommendedProjects />
        </div>
        <div className="container-app">
          <HomeCarouselSection
            title="Property Listing"
            subtitle="Fresh buy &amp; rent listings across Tamil Nadu"
            viewAllLink="/buy"
            items={properties.slice(0, 10)}
            renderItem={(p) => <div className="flex h-full w-[280px] max-w-[300px]"><PropertyCard property={p} compact className="w-full" /></div>}
          />
          <HomeCarouselSection
            title="Service Listing"
            subtitle="Interior design, cleaning, legal, packers &amp; movers, and more"
            viewAllLink="/services"
            items={services.slice(0, 10)}
            renderItem={(sv) => <div className="flex h-full w-[240px] sm:w-[260px]"><ServiceCard service={sv} className="w-full" /></div>}
          />
          <HomeCarouselSection
            title="Product Listing"
            subtitle="Furniture, appliances, and building materials for your new home"
            viewAllLink="/products"
            items={products.slice(0, 10)}
            renderItem={(pr) => <div className="flex h-full w-[220px] sm:w-[240px]"><ProductCard product={pr} className="w-full" /></div>}
          />
        </div>
      </div>

      {/* Mobile: keep Search within reach. bottom-14 clears MobileNav's tab bar. */}
      <div className="fixed inset-x-0 bottom-14 z-30 flex items-center gap-3 border-t border-line bg-white px-4 py-3 shadow-pop lg:hidden">
        <div className="min-w-0 flex-1 text-xs">
          <p className="truncate font-semibold text-ink">{tabLabel} · {locationLabel || "All of Tamil Nadu"}</p>
          <p className="text-ink-muted">{appliedCount ? `${appliedCount} filter${appliedCount > 1 ? "s" : ""} applied` : "No filters"}</p>
        </div>
        <button
          type="button"
          onClick={submit}
          className="flex h-11 shrink-0 items-center gap-2 rounded-xl bg-brand px-6 text-sm font-bold text-white transition hover:bg-brand-dark active:scale-[0.98]"
        >
          <SearchIcon className="h-4 w-4" /> Search
        </button>
      </div>
    </div>
  );
}
