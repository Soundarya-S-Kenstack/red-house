import { useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { SlidersHorizontal } from "lucide-react";
import Container from "../components/common/Container";
import FilterSidebar from "../components/filters/FilterSidebar";
import FilterDrawer from "../components/filters/FilterDrawer";
import ActiveFilters from "../components/filters/ActiveFilters";
import PropertyGrid from "../components/property/PropertyGrid";
import ErrorState from "../components/common/ErrorState";
import Select from "../components/common/Select";
import Button from "../components/common/Button";
import { useAllProperties, useAllProjects, useCatalogStatus } from "../hooks/useProperties";
import { applyFilters, applySort, queryToFilters, filtersToQuery } from "../lib/filter";
import { useFiltersStore } from "../store/useFiltersStore";
import { useUiStore } from "../store/useUiStore";
import { useCompareStore } from "../store/useCompareStore";
import { pluralize } from "../lib/format";
import { cn } from "../lib/cn";

export default function ListPage({ listingType, title, subtitle, source = "properties", filterVariant = "residential" }) {
  const [qs, setQs] = useSearchParams();
  const { filters, hydrate, setFilter, activeCount } = useFiltersStore();
  const openDrawer = useUiStore((s) => s.openFilterDrawer);
  const compareCount = useCompareStore((s) => s.ids.length);
  const filterCount = activeCount();

  const props = useAllProperties();
  const projects = useAllProjects();
  const dataset = source === "projects" ? projects : props;

  // Loading now tracks the actual fetch instead of a fixed 350ms timer, which
  // used to hide the skeletons before data arrived on any slower connection.
  const { loading, error, retry } = useCatalogStatus(source === "projects" ? "projects" : "properties");

  const qsString = qs.toString();
  // Guard against the write-back effect immediately re-reading its own URL.
  const lastWritten = useRef(null);

  // `?listingType=` wins over the route's own default so /buy?listingType=wanted
  // shows Wanted requirements. It used to be overwritten by the hardcoded prop
  // below, so the Wanted link landed on /buy and silently showed Buy listings.
  const requestedType = qs.get("listingType");
  const effectiveType = requestedType || listingType;

  useEffect(() => {
    if (qsString === lastWritten.current) return;
    // Re-reads on every query-string change, not just on mount: in-app links
    // that only change the query (e.g. /buy?district=… from the footer while
    // already on /buy) were previously ignored and then overwritten.
    hydrate({ ...queryToFilters(qsString), listingType: effectiveType });
  }, [qsString, effectiveType, hydrate]);

  useEffect(() => {
    const next = filtersToQuery(filters);
    if (next === qsString) return;
    lastWritten.current = next;
    // Push, don't replace: Back should undo the last filter change rather
    // than exiting the results page entirely.
    setQs(new URLSearchParams(next));
  }, [filters, qsString, setQs]);

  const list = useMemo(() => {
    const f = { ...filters, listingType: effectiveType };
    return applySort(applyFilters(dataset, f), filters.sort);
  }, [filters, dataset, effectiveType]);

  return (
    <>
      <Container className="py-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-ink truncate">{title}</h1>
            <p className="text-sm text-ink-secondary">
              {error ? "Couldn't load listings" : loading ? "Loading…" : `${pluralize(list.length, "property", "properties")}${subtitle ? " · " + subtitle : ""}`}
            </p>
          </div>
          <Select
            wrapperClassName="mb-0 w-44"
            value={filters.sort}
            onChange={(e) => setFilter("sort", e.target.value)}
            options={[
              { value: "relevance", label: "Sort: Relevance" },
              { value: "priceAsc", label: "Price: Low – High" },
              { value: "priceDesc", label: "Price: High – Low" },
              { value: "newest", label: "Newest First" },
              { value: "areaAsc", label: "Area: Small – Large" },
              { value: "areaDesc", label: "Area: Large – Small" },
            ]}
          />
        </div>
        <div className="mt-3"><ActiveFilters /></div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-6">
          <div className="hidden lg:block">
            <div className="sticky top-24">
              <FilterSidebar variant={filterVariant} />
            </div>
          </div>
          <div className="min-w-0">
            {error ? (
              <ErrorState
                title="Couldn't load listings"
                description="We couldn't reach our servers. Your filters are still applied — try again."
                onRetry={retry}
              />
            ) : (
              <PropertyGrid items={list} loading={loading} variant="horizontal" />
            )}
          </div>
        </div>
      </Container>
      {/* Three elements are fixed to the bottom on mobile: the nav tab bar
          (bottom-0), the CompareBar (bottom-20, z-40) and this button. It used
          to sit at bottom-24/z-30, so the CompareBar covered it — leaving no
          way to open filters at all once anything was in compare. Lift it
          above the CompareBar when that bar is showing. */}
      <div
        className={cn(
          "lg:hidden fixed inset-x-0 z-50 flex justify-center gap-3 px-4 transition-[bottom] duration-200",
          compareCount > 0 ? "bottom-44" : "bottom-24"
        )}
      >
        <Button
          variant="primary"
          size="sm"
          leftIcon={<SlidersHorizontal className="w-4 h-4" />}
          onClick={openDrawer}
          className="shadow-pop"
        >
          Filters
          {filterCount > 0 && (
            <span className="ml-1.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-white px-1 text-[11px] font-bold text-brand">
              {filterCount}
            </span>
          )}
        </Button>
      </div>
      <FilterDrawer variant={filterVariant} />
    </>
  );
}
