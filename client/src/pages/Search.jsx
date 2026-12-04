
import { useCallback, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Check,
  ChevronDown,
  Search as SearchIcon,
  SlidersHorizontal,
  X,
} from "lucide-react";

import Container from "../components/common/Container";
import SearchTabs from "../components/search/SearchTabs";
import PhoneCaptureModal from "../components/search/PhoneCaptureModal";
import {
  CategoryDropdown,
  CatalogCategoryPicker,
  CategoryTypePicker,
  HeroLocationPicker,
} from "../components/search/SearchPickers";

import { CATEGORY_META, emptyLoc } from "../lib/searchMeta";
import { usePropertyTypes } from "../hooks/useMasterData";
import { POSSESSION_TA } from "../lib/bilingual";
import { formatINR } from "../lib/format";
import { cn } from "../lib/cn";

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
  buy: "/buy",
  rent: "/rent",
  wanted: "/buy",
  project: "/projects",
  product: "/products",
  service: "/services",
  jv: "/joint-ventures",
  pg: "/pg",
};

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
  5_00_000,
  10_00_000,
  20_00_000,
  30_00_000,
  40_00_000,
  50_00_000,
  75_00_000,
  1_00_00_000,
  1_50_00_000,
  2_00_00_000,
  3_00_00_000,
  5_00_00_000,
  10_00_00_000,
];

const BUDGET_PRESETS = [
  { label: "Under ₹30 L", min: null, max: 30_00_000 },
  { label: "₹30 L – ₹50 L", min: 30_00_000, max: 50_00_000 },
  { label: "₹50 L – ₹1 Cr", min: 50_00_000, max: 1_00_00_000 },
  { label: "₹1 Cr – ₹2 Cr", min: 1_00_00_000, max: 2_00_00_000 },
  { label: "Above ₹2 Cr", min: 2_00_00_000, max: null },
];

const BHK_OPTIONS = ["1", "2", "3", "4", "5"];

const POSTED_BY_OPTIONS = [
  { value: "Owner", label: "Owner" },
  { value: "Agent", label: "Channel Partner" },
];

const WANTED_FOR_OPTIONS = [
  { value: "buy", label: "Looking to Buy" },
  { value: "rent_lease", label: "For Rent" },
];

const SINGLE_OPTION = {
  project: {
    value: "residential",
    label: "All Residential",
    ta: "அனைத்து குடியிருப்பு",
  },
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

const toggle = (list, value) =>
  list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value];

/** Filter option chip */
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
      {active && (
        <Check className="h-3.5 w-3.5" strokeWidth={3} />
      )}
      {children}
    </button>
  );
}

/** Refine filter button */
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

      {count > 0 && (
        <span className="tabular-nums">({count})</span>
      )}

      <ChevronDown
        className={cn(
          "h-4 w-4 transition-transform",
          open && "rotate-180"
        )}
      />
    </button>
  );
}

function budgetLabel(min, max) {
  if (min == null && max == null) return "";
  if (min == null) return `Under ${formatINR(max)}`;
  if (max == null) return `Above ${formatINR(min)}`;

  return `${formatINR(min)} – ${formatINR(max)}`;
}

export default function Search() {
  const [params] = useSearchParams();
  const nav = useNavigate();

  const initialTab = TABS.some(
    (item) => item.value === params.get("tab")
  )
    ? params.get("tab")
    : "buy";

  const [tab, setTab] = useState(initialTab);
  const [loc, setLoc] = useState(emptyLoc);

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
  const [openPanel, setOpenPanel] = useState(null);

  const propertyTypes = usePropertyTypes();

  const filters = FILTERS_BY_TAB[tab] || [];

  const has = (key) => filters.includes(key);

  const isCatalog =
    tab === "product" || tab === "service";

  const showCategoryTypePicker =
    tab === "buy" || tab === "rent" || tab === "wanted";

  const possessionOptions = Object.keys(POSSESSION_TA).filter(
    (value) => tab === "project" || value !== "Upcoming"
  );

  const tabLabel =
    TABS.find((item) => item.value === tab)?.label || "Search";

  const isAllCat =
    cat === "residential" || cat === "commercial";

  const clearFilters = () => {
    setTopCategory("residential");
    setCat("residential");
    setSubType("");

    setMinPrice(null);
    setMaxPrice(null);

    setBhk([]);
    setPossession([]);
    setPostedBy([]);

    setWantedFor("buy");
    setCatalogCat("");
    setCatalogSub("");
  };

  const changeTab = (value) => {
    if (value === "post") {
      nav("/post-property");
      return;
    }

    setTab(value);
    clearFilters();
    setOpenPanel(null);
  };

  const hasLoc = Boolean(
    loc.district || loc.city || loc.locality
  );

  const locationLabel = [
    loc.locality,
    loc.city,
    loc.district,
  ]
    .filter(Boolean)
    .join(", ");

  /** Selected filter summary */
  const summary = [
    ...(has("budget") &&
    (minPrice != null || maxPrice != null)
      ? [
          {
            k: "b",
            label: budgetLabel(minPrice, maxPrice),
            onRemove: () => {
              setMinPrice(null);
              setMaxPrice(null);
            },
          },
        ]
      : []),

    ...(has("bhk")
      ? bhk.map((value) => ({
          k: `bhk-${value}`,
          label: `${value} BHK`,
          onRemove: () =>
            setBhk(bhk.filter((item) => item !== value)),
        }))
      : []),

    ...(has("possession")
      ? possession.map((value) => ({
          k: `p-${value}`,
          label: value,
          onRemove: () =>
            setPossession(
              possession.filter((item) => item !== value)
            ),
        }))
      : []),

    ...(has("postedBy")
      ? postedBy.map((value) => ({
          k: `pb-${value}`,
          label: POSTED_BY_OPTIONS.find(
            (item) => item.value === value
          )?.label,
          onRemove: () =>
            setPostedBy(
              postedBy.filter((item) => item !== value)
            ),
        }))
      : []),
  ];

  const appliedCount =
    summary.length +
    (showCategoryTypePicker &&
    (!isAllCat || topCategory !== "residential")
      ? 1
      : 0) +
    (subType ? 1 : 0) +
    (isCatalog && catalogCat ? 1 : 0) +
    (isCatalog && catalogSub ? 1 : 0);

  /** Build search results URL */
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
      if (minPrice != null) {
        p.set("minPrice", String(minPrice));
      }

      if (maxPrice != null) {
        p.set("maxPrice", String(maxPrice));
      }
    }

    if (has("bhk") && bhk.length) {
      p.set("bhk", bhk.join(","));
    }

    if (has("possession") && possession.length) {
      p.set("possession", possession.join(","));
    }

    if (has("postedBy") && postedBy.length) {
      p.set("postedBy", postedBy.join(","));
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
    if (isCatalog) {
      return catalogSub || catalogCat || null;
    }

    if (subType) return subType;

    if (!showCategoryTypePicker) return null;

    if (isAllCat) {
      return `${CATEGORY_META[cat]?.label || cat} property`;
    }

    return cat;
  };

  /** Search submission */
  const submit = () => {
    const url = buildUrl();

    const searchQuery =
      loc.locality || loc.city || loc.district || "";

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

        searchType:
          tab === "wanted"
            ? `wanted_${wantedFor}`
            : tab,

        category: leadCategory(),
      });

      return;
    }

    nav(url);
  };

  const handleModalClose = useCallback(
    () => setPhoneModal(null),
    []
  );

  const handleModalComplete = useCallback(() => {
    setPhoneModal((current) => {
      if (current?.url) nav(current.url);
      return null;
    });
  }, [nav]);

  /** Budget dropdown options */
  const minOptions = useMemo(
    () => [
      { value: "", label: "No minimum" },
      ...BUDGET_STEPS.filter(
        (value) => maxPrice == null || value < maxPrice
      ).map((value) => ({
        value: String(value),
        label: formatINR(value),
      })),
    ],
    [maxPrice]
  );

  const maxOptions = useMemo(
    () => [
      { value: "", label: "No maximum" },
      ...BUDGET_STEPS.filter(
        (value) => minPrice == null || value > minPrice
      ).map((value) => ({
        value: String(value),
        label: formatINR(value),
      })),
    ],
    [minPrice]
  );

  /** Refine filter pills */
  const pills = [
    ...(has("budget")
      ? [
          {
            id: "budget",
            label: "Budget",
            count:
              minPrice != null || maxPrice != null ? 1 : 0,
          },
        ]
      : []),

    ...(has("bhk")
      ? [
          {
            id: "bhk",
            label: "Bedroom",
            count: bhk.length,
          },
        ]
      : []),

    ...(has("possession")
      ? [
          {
            id: "possession",
            label: "Construction Status",
            count: possession.length,
          },
        ]
      : []),

    ...(has("postedBy")
      ? [
          {
            id: "postedBy",
            label: "Posted By",
            count: postedBy.length,
          },
        ]
      : []),
  ];

  const current = pills.some(
    (pill) => pill.id === openPanel
  )
    ? openPanel
    : null;

  const anySelected = appliedCount > 0 || hasLoc;

  const clearAll = () => {
    clearFilters();
    setLoc(emptyLoc);
  };

  const onLocChange = (patch) =>
    setLoc((state) => ({
      ...state,
      ...patch,
    }));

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
    <div className="min-h-screen bg-[#EEF3F9] pb-36 lg:pb-10">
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

      {/* Find your property heading */}
      <Container className="pt-8 sm:pt-10">
        <div className="mx-auto max-w-[1080px] pb-5">
          <h1 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">
            Find your property
          </h1>

          <p className="mt-1 text-sm text-muted">
            Search verified listings across every district of Tamil Nadu.
          </p>
        </div>
      </Container>

      {/* Main search section */}
      <Container className="relative z-20">
        <div className="mx-auto max-w-[1080px] overflow-visible rounded-2xl border border-line bg-white shadow-sm">
          <SearchTabs
            value={tab}
            onChange={changeTab}
          />

          {/* Mobile search form */}
          <div className="space-y-3 border-t border-line p-4 md:hidden">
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
              className="flex h-12 w-full items-center justify-center rounded-2xl bg-brand text-sm font-bold text-white shadow-[0_8px_20px_rgba(0,120,219,0.35)] transition hover:bg-brand-dark active:scale-[0.98]"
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
                className="flex h-[46px] shrink-0 items-center gap-2 rounded-xl bg-brand px-7 text-sm font-bold text-white transition hover:bg-brand-dark active:scale-[0.98]"
              >
                <SearchIcon className="h-4 w-4" />
                Search
              </button>
            </div>
          </div>

          {/* Refine filters */}
          {(pills.length > 0 || anySelected) && (
            <div className="border-t border-line px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                {pills.length > 0 && (
                  <span className="mr-1 flex items-center gap-1.5 text-sm font-semibold text-ink-secondary">
                    <SlidersHorizontal className="h-4 w-4" />
                    Refine
                  </span>
                )}

                {pills.map((pill) => (
                  <FilterPill
                    key={pill.id}
                    id={pill.id}
                    label={pill.label}
                    count={pill.count}
                    open={current === pill.id}
                    onClick={() =>
                      setOpenPanel(
                        current === pill.id ? null : pill.id
                      )
                    }
                  />
                ))}

                {anySelected && (
                  <button
                    type="button"
                    onClick={clearAll}
                    className="ml-auto text-sm font-semibold text-brand hover:underline"
                  >
                    Clear all
                  </button>
                )}
              </div>

              {/* Filter options */}
              {current && (
                <div
                  id="filter-panel"
                  role="region"
                  aria-labelledby={`pill-${current}`}
                  className="mt-4 animate-fade-up pb-1"
                >
                  {current === "budget" && (
                    <>
                      <div className="flex flex-wrap gap-2">
                        {BUDGET_PRESETS.map((budget) => (
                          <Chip
                            key={budget.label}
                            active={
                              minPrice === budget.min &&
                              maxPrice === budget.max
                            }
                            onClick={() => {
                              setMinPrice(budget.min);
                              setMaxPrice(budget.max);
                            }}
                          >
                            {budget.label}
                          </Chip>
                        ))}
                      </div>

                      <div className="mt-4 grid max-w-xl grid-cols-2 gap-3">
                        <CategoryDropdown
                          label="Minimum"
                          options={minOptions}
                          value={
                            minPrice != null
                              ? String(minPrice)
                              : ""
                          }
                          onChange={(value) =>
                            setMinPrice(
                              value ? Number(value) : null
                            )
                          }
                        />

                        <CategoryDropdown
                          label="Maximum"
                          options={maxOptions}
                          value={
                            maxPrice != null
                              ? String(maxPrice)
                              : ""
                          }
                          onChange={(value) =>
                            setMaxPrice(
                              value ? Number(value) : null
                            )
                          }
                        />
                      </div>
                    </>
                  )}

                  {current === "bhk" && (
                    <div className="flex flex-wrap gap-2">
                      {BHK_OPTIONS.map((value) => (
                        <Chip
                          key={value}
                          active={bhk.includes(value)}
                          onClick={() =>
                            setBhk(toggle(bhk, value))
                          }
                        >
                          {value} BHK
                        </Chip>
                      ))}
                    </div>
                  )}

                  {current === "possession" && (
                    <div className="flex flex-wrap gap-2">
                      {possessionOptions.map((value) => (
                        <Chip
                          key={value}
                          active={possession.includes(value)}
                          onClick={() =>
                            setPossession(
                              toggle(possession, value)
                            )
                          }
                        >
                          {value}
                        </Chip>
                      ))}
                    </div>
                  )}

                  {current === "postedBy" && (
                    <div className="flex flex-wrap gap-2">
                      {POSTED_BY_OPTIONS.map((option) => (
                        <Chip
                          key={option.value}
                          active={postedBy.includes(option.value)}
                          onClick={() =>
                            setPostedBy(
                              toggle(postedBy, option.value)
                            )
                          }
                        >
                          {option.label}
                        </Chip>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Applied filter chips */}
              {summary.length > 0 && !current && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {summary.map((item) => (
                    <span
                      key={item.k}
                      className="inline-flex items-center gap-1 rounded-full bg-brand-light px-3 py-1 text-xs font-semibold text-brand-dark"
                    >
                      {item.label}

                      <button
                        type="button"
                        onClick={item.onRemove}
                        aria-label={`Remove ${item.label}`}
                        className="rounded-full p-0.5 hover:bg-white/70"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </Container>

      {/* Mobile fixed search button */}
      <div className="fixed inset-x-0 bottom-14 z-30 flex items-center gap-3 border-t border-line bg-white px-4 py-3 shadow-pop lg:hidden">
        <div className="min-w-0 flex-1 text-xs">
          <p className="truncate font-semibold text-ink">
            {tabLabel} · {locationLabel || "All of Tamil Nadu"}
          </p>

          <p className="text-ink-muted">
            {appliedCount
              ? `${appliedCount} filter${appliedCount > 1 ? "s" : ""} applied`
              : "No filters"}
          </p>
        </div>

        <button
          type="button"
          onClick={submit}
          className="flex h-11 shrink-0 items-center gap-2 rounded-xl bg-brand px-6 text-sm font-bold text-white transition hover:bg-brand-dark active:scale-[0.98]"
        >
          <SearchIcon className="h-4 w-4" />
          Search
        </button>
      </div>
    </div>
  );
}
