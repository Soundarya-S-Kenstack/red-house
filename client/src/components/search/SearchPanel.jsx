import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search as SearchIcon } from "lucide-react";

import SearchTabs from "./SearchTabs";
import PhoneCaptureModal from "./PhoneCaptureModal";
import {
  CategoryDropdown,
  CatalogCategoryPicker,
  CategoryTypePicker,
  HeroLocationPicker,
  ProjectTypeDropdown,
} from "./SearchPickers";

import { CATEGORY_META, SEARCH_TABS, emptyLoc } from "../../lib/searchMeta";
import { usePropertyTypes } from "../../hooks/useMasterData";

const TAB_ROUTES = {
  buy: "/buy",
  rent: "/rent",
  wanted: "/buy",
  project: "/projects",
  product: "/products",
  service: "/services",
  jv: "/joint-ventures",
  pg: "/pg",
};

const WANTED_FOR_OPTIONS = [
  { value: "buy", label: "Looking to Buy" },
  { value: "rent_lease", label: "For Rent" },
];

const SINGLE_OPTION = {
  jv: {
    value: "residential",
    label: "All Joint Ventures",
    ta: "அனைத்து கூட்டு முயற்சிகள்",
  },
  pg: {
    value: "residential",
    label: "All PG / Hostels",
    ta: "அனைத்து பிஜி / விடுதிகள்",
  },
};

/**
 * The search form shown in SearchModal (the /search popup): tabs, then the
 * category and location pickers. Budget, bedrooms and the other refinements
 * live on the results pages' own filters.
 *
 * `onNavigate(url)` runs when a search is submitted; `onLeadModalChange`
 * tells the host while the phone-capture dialog is stacked on top, so the
 * host can leave Escape to that dialog. `initialQ` (from /search?q=) is
 * carried through to the results page.
 */
export default function SearchPanel({ initialTab = "buy", initialQ = "", onNavigate, onLeadModalChange }) {
  const router = useNavigate();
  const nav = useCallback((url) => (onNavigate ? onNavigate(url) : router(url)), [onNavigate, router]);

  const [tab, setTab] = useState(SEARCH_TABS.includes(initialTab) ? initialTab : "buy");
  const [loc, setLoc] = useState(emptyLoc);
  const q = (initialQ || "").trim();

  const [topCategory, setTopCategory] = useState("residential");
  const [cat, setCat] = useState("residential");
  const [subType, setSubType] = useState("");

  const [wantedFor, setWantedFor] = useState("buy");
  const [catalogCat, setCatalogCat] = useState("");
  const [catalogSub, setCatalogSub] = useState("");
  // Projects tab only: "Layout" / "Apartment" (project_types name), "" = all.
  const [projectType, setProjectType] = useState("");

  const [phoneModal, setPhoneModal] = useState(null);

  useEffect(() => {
    onLeadModalChange?.(!!phoneModal);
  }, [phoneModal, onLeadModalChange]);

  const propertyTypes = usePropertyTypes();

  const isCatalog = tab === "product" || tab === "service";
  const showCategoryTypePicker = tab === "buy" || tab === "rent" || tab === "wanted";
  const isAllCat = cat === "residential" || cat === "commercial";

  const changeTab = (value) => {
    if (value === "post") {
      nav("/post-property");
      return;
    }
    setTab(value);
    setTopCategory("residential");
    setCat("residential");
    setSubType("");
    setWantedFor("buy");
    setCatalogCat("");
    setCatalogSub("");
    setProjectType("");
  };

  /** Build search results URL */
  const buildUrl = () => {
    const p = new URLSearchParams();

    if (q) p.set("q", q);
    if (loc.locality) p.set("locality", loc.locality);
    if (loc.city) p.set("city", loc.city);
    if (loc.district) p.set("district", loc.district);

    if (isCatalog) {
      if (catalogCat) p.set("category", catalogCat);
      if (catalogSub) p.set("subcategory", catalogSub);
    } else if (showCategoryTypePicker) {
      if (!isAllCat) p.set("type", cat);
      if (subType) p.set("subcategory", subType);
    } else if (tab === "project") {
      if (projectType) p.set("type", projectType);
    }

    if (tab === "wanted") {
      p.set("listingType", "wanted");
      p.set("wantedFor", wantedFor);
    }

    const route =
      showCategoryTypePicker && cat === "commercial"
        ? "/commercial"
        : TAB_ROUTES[tab];

    const qs = p.toString();
    return qs ? `${route}?${qs}` : route;
  };

  /** Category information for phone capture */
  const leadCategory = () => {
    if (isCatalog) return catalogSub || catalogCat || null;
    if (tab === "project") return projectType ? `${projectType} project` : null;
    if (subType) return subType;
    if (!showCategoryTypePicker) return null;
    if (isAllCat) return `${CATEGORY_META[cat]?.label || cat} property`;
    return cat;
  };

  /** Search submission */
  const submit = () => {
    const url = buildUrl();
    const searchQuery = loc.locality || loc.city || loc.district || "";

    if (searchQuery) {
      setPhoneModal({
        url,
        locality: loc.locality || null,
        city: loc.city || null,
        district: loc.district || null,
        locationIds: {
          districtId: loc.districtId || null,
          cityId: loc.cityId || null,
          areaId: loc.areaId || null,
        },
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

  const onLocChange = (patch) => setLoc((state) => ({ ...state, ...patch }));

  /** Category and property type picker */
  const whatPicker = (layout) =>
    showCategoryTypePicker ? (
      <CategoryTypePicker
        types={propertyTypes}
        topCategory={topCategory}
        onTopCategoryChange={(value) => {
          setTopCategory(value);
          setCat(value);
          setSubType("");
        }}
        value={cat}
        onChange={(value) => {
          setCat(value);
          setSubType("");
        }}
        subType={subType}
        onSubTypeChange={setSubType}
        className={
          layout === "mobile"
            ? "grid-cols-1 gap-2"
            : "grid-cols-3 gap-3 flex-1 min-w-0"
        }
        cellClassName="min-w-0"
      />
    ) : isCatalog ? (
      <CatalogCategoryPicker
        endpoint={
          tab === "service"
            ? "/master/service-categories"
            : "/master/product-categories"
        }
        category={catalogCat}
        onCategoryChange={(value) => {
          setCatalogCat(value);
          setCatalogSub("");
        }}
        subcategory={catalogSub}
        onSubcategoryChange={setCatalogSub}
        className={
          layout === "mobile"
            ? "grid-cols-1 gap-2"
            : "grid-cols-2 gap-3 flex-1 min-w-0"
        }
        cellClassName="min-w-0"
      />
    ) : tab === "project" ? (
      <div className="min-w-0 flex-1">
        <ProjectTypeDropdown value={projectType} onChange={setProjectType} />
      </div>
    ) : (
      <div className="min-w-0 flex-1">
        <CategoryDropdown
          options={[SINGLE_OPTION[tab]]}
          value="residential"
          onChange={() => {}}
        />
      </div>
    );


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

      <div className="w-full">
          <SearchTabs
            value={tab}
            onChange={changeTab}
            square
          />

          {/* Mobile search form */}
          <div className="space-y-2 border-t border-line p-3 md:hidden">
            <HeroLocationPicker
              value={loc}
              onChange={onLocChange}
            />

            {tab === "wanted" && (
              <CategoryDropdown
                options={WANTED_FOR_OPTIONS}
                value={wantedFor}
                onChange={setWantedFor}
              />
            )}

            {whatPicker("mobile")}

            <button
              type="button"
              onClick={submit}
              className="flex h-12 w-full items-center justify-center rounded-2xl bg-gradient-to-br from-blue-800 to-blue-950 hover:from-blue-900 hover:to-blue-950 text-sm font-bold text-white shadow-[0_8px_20px_rgba(23,37,84,0.35)] transition active:scale-[0.98]"
            >
              Search Properties
            </button>
          </div>

          {/* Desktop search form */}
          <div className="hidden border-t border-line md:flex md:flex-col">
            <div className="flex flex-row items-center gap-3 px-4 pt-4">
              {whatPicker("desktop")}

              {tab === "wanted" && (
                <div className="w-[170px] shrink-0">
                  <CategoryDropdown
                    options={WANTED_FOR_OPTIONS}
                    value={wantedFor}
                    onChange={setWantedFor}
                  />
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
                className="flex h-[46px] shrink-0 items-center gap-2 rounded-xl bg-gradient-to-br from-blue-800 to-blue-950 hover:from-blue-900 hover:to-blue-950 px-7 text-sm font-bold text-white shadow-[0_6px_16px_rgba(23,37,84,0.3)] transition active:scale-[0.98]"
              >
                <SearchIcon className="h-4 w-4" />
                Search
              </button>
            </div>
          </div>

      </div>
    </>
  );
}
