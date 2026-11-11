import { useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { SlidersHorizontal } from "lucide-react";
import Container from "../components/common/Container";
import FilterSidebar from "../components/filters/FilterSidebar";
import FilterDrawer from "../components/filters/FilterDrawer";
import ActiveFilters from "../components/filters/ActiveFilters";
import ProductCard from "../components/property/ProductCard";
import ServiceCard from "../components/property/ServiceCard";
import ResultsState from "../components/common/ResultsState";
import Button from "../components/common/Button";
import { useAllProducts, useAllServices } from "../hooks/useListings";
import { useCatalogStatus } from "../hooks/useProperties";
import { applyFilters, queryToFilters, filtersToQuery } from "../lib/filter";
import { useFiltersStore } from "../store/useFiltersStore";
import { useUiStore } from "../store/useUiStore";
import { pluralize } from "../lib/format";
import { cn } from "../lib/cn";

/**
 * Products and Services results page — the same sidebar + grid layout as
 * ListPage, so the filter panel's Browse links lead somewhere consistent
 * instead of dropping into a bespoke page with no filters.
 *
 * These aren't properties, so the shared FilterSidebar renders its
 * product/service variants (Location + Category, plus Condition for
 * products) rather than property type / sub-property.
 */
export default function CatalogPage({ kind }) {
  const [qs, setQs] = useSearchParams();
  const { filters, hydrate, activeCount } = useFiltersStore();
  const openDrawer = useUiStore((s) => s.openFilterDrawer);
  const filterCount = activeCount();

  const products = useAllProducts();
  const services = useAllServices();
  const dataset = kind === "service" ? services : products;
  const { loading, error, retry } = useCatalogStatus(kind === "service" ? "services" : "products");

  const qsString = qs.toString();
  // Guard against the write-back effect immediately re-reading its own URL.
  const lastWritten = useRef(null);

  useEffect(() => {
    if (qsString === lastWritten.current) return;
    hydrate(queryToFilters(qsString));
  }, [qsString, hydrate]);

  useEffect(() => {
    const next = filtersToQuery(filters);
    if (next === qsString) return;
    lastWritten.current = next;
    setQs(new URLSearchParams(next));
  }, [filters, qsString, setQs]);

  const list = useMemo(() => {
    // listingType is a property concept; clearing it stops a stale value (say,
    // from a previous /rent visit) from filtering every catalog row out.
    const searchable = (item) =>
      !filters.q ||
      `${item.title || ""} ${item.businessName || ""} ${item.brand || ""} ${item.description || ""}`
        .toLowerCase()
        .includes(filters.q.toLowerCase());

    return applyFilters(dataset, { ...filters, q: "", listingType: null }).filter(searchable);
  }, [dataset, filters]);

  const meta = kind === "service"
    ? { title: "Home Services in Tamil Nadu", subtitle: "Interior design, cleaning, legal, packers & movers, and more", noun: "service" }
    : { title: "Buy Home Products", subtitle: "Furniture, appliances, and building materials from trusted sellers", noun: "product" };

  return (
    <>
      <Container className="py-6">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-ink">{meta.title}</h1>
          <p className="text-sm text-ink-secondary">
            {error ? `Couldn't load ${meta.noun}s` : loading ? "Loading…" : `${pluralize(list.length, meta.noun)} · ${meta.subtitle}`}
          </p>
        </div>
        <div className="mt-3"><ActiveFilters /></div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-6">
          <div className="hidden lg:block">
            <div className="sticky top-24">
              <FilterSidebar variant={kind} />
            </div>
          </div>
          <div className="min-w-0">
            <ResultsState
              loading={loading}
              error={error}
              onRetry={retry}
              isEmpty={list.length === 0}
              skeletonCount={8}
              gridClassName="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4"
              errorTitle={`Couldn't load ${meta.noun}s`}
              emptyTitle={dataset.length ? `No ${meta.noun}s match` : `No ${meta.noun}s listed yet`}
              emptyDescription={dataset.length ? "Try a different search or clear your filters." : "Check back soon — new listings are added regularly."}
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {list.map((item) => (kind === "service"
                  ? <ServiceCard key={item.id} service={item} />
                  : <ProductCard key={item.id} product={item} />))}
              </div>
            </ResultsState>
          </div>
        </div>
      </Container>

      <div className={cn("lg:hidden fixed inset-x-0 bottom-24 z-50 flex justify-center px-4")}>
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
      <FilterDrawer variant={kind} />
    </>
  );
}
