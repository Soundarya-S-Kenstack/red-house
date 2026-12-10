import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { SlidersHorizontal } from "lucide-react";
import SearchTabs from "./SearchTabs";
import PhoneCaptureModal from "./PhoneCaptureModal";
import { CategoryDropdown, CatalogCategoryPicker, CategoryTypePicker, HeroLocationPicker, ProjectTypeDropdown } from "./SearchPickers";
import { usePropertyTypes } from "../../hooks/useMasterData";
import { emptyLoc } from "../../lib/searchMeta";

const tabRoutes = {
  buy: "/buy", rent: "/rent", wanted: "/buy",
  project: "/projects", product: "/products", service: "/services",
  jv: "/joint-ventures", pg: "/pg",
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
    jv: [{ value: "residential", label: "All Joint Ventures", ta: "அனைத்து கூட்டு முயற்சிகள்" }],
    pg: [{ value: "residential", label: "All PG / Hostels", ta: "அனைத்து பிஜி / விடுதிகள்" }],
    product: [{ value: "residential", label: "All Products", ta: "அனைத்து பொருட்கள்" }],
    service: [{ value: "residential", label: "All Services", ta: "அனைத்து சேவைகள்" }],
  };
}

const WANTED_FOR_OPTIONS = [
  { value: "buy", label: "Looking to Buy" },
  { value: "rent_lease", label: "For Rent" },
];

/**
 * The home page's inline search. Covers the everyday search (type, location)
 * right on the hero; "More filters" opens /search — the search popup on a
 * plain white page — with
 * budget, bedrooms, construction status and posted-by.
 */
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
  // Projects tab only: "Layout" / "Apartment" (project_types name), "" = all.
  const [projectType, setProjectType] = useState("");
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
    } else if (tab === "project") {
      if (projectType) params.set("type", projectType);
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
    if (tab === "project") return projectType ? `${projectType} project` : null;
    if (tab === "jv" || tab === "pg") return null;
    if (cat === "residential" || cat === "commercial") return `${cat[0].toUpperCase()}${cat.slice(1)} property`;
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

  const moreFilters = () => nav(`/search?tab=${tab}`);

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
          setProjectType("");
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
        ) : tab === "project" ? (
          <ProjectTypeDropdown value={projectType} onChange={setProjectType} />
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
        <button
          type="button"
          onClick={moreFilters}
          className="flex w-full items-center justify-center gap-2 py-1 text-sm font-semibold text-brand"
        >
          <SlidersHorizontal className="h-4 w-4" /> More filters
        </button>
      </div>

      {/* ── Desktop layout ── */}
      <div className="hidden md:flex md:flex-col border-t border-line">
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
          ) : tab === "project" ? (
            <div className="flex-1 min-w-0">
              <ProjectTypeDropdown value={projectType} onChange={setProjectType} />
            </div>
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

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={moreFilters}
              title="Budget, bedrooms, construction status and more"
              className="flex h-[46px] items-center gap-2 rounded-xl border border-line px-4 text-sm font-semibold text-ink-secondary transition hover:border-brand/40 hover:text-brand"
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span className="hidden lg:inline">More filters</span>
            </button>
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
