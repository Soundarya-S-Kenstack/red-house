import { Link, useParams, useSearchParams } from "react-router-dom";
import { Clapperboard, Eye, LayoutGrid, MessageCircle, Phone, QrCode, Search, X } from "lucide-react";
import Container from "../components/common/Container";
import Button from "../components/common/Button";
import EmptyState from "../components/common/EmptyState";
import ErrorState from "../components/common/ErrorState";
import Skeleton from "../components/common/Skeleton";
import PartnerProfileHeader from "../components/agent/PartnerProfileHeader";
import ShortTile, { SHORT_GRID } from "../components/shorts/ShortTile";
import PropertyCard from "../components/property/PropertyCard";
import ProductCard from "../components/property/ProductCard";
import ServiceCard from "../components/property/ServiceCard";
import { useAgentStatus, useAllProjects, useAllProperties } from "../hooks/useProperties";
import { useAllProducts, useAllServices } from "../hooks/useListings";
import Modal from "../components/common/Modal";
import Dropdown from "../components/common/Dropdown";
import { ProfileQrPanel } from "../components/agent/AgentProfileQr";
import { agentProfileUrl } from "../lib/agentProfile";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { applyFilters, applySort } from "../lib/filter";
import { cn } from "../lib/cn";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";

const ownedBy = (rows, agentId) => rows.filter((r) => String(r.agentId) === String(agentId));

// Type chips on the profile, in the same order as the post-property grid.
// Only types the partner actually has are shown.
const KIND_CHIPS = [
  { value: "buy", label: "Sell" },
  { value: "rent", label: "Rent / Lease" },
  { value: "wanted", label: "Wanted" },
  { value: "commercial", label: "Commercial" },
  { value: "plot", label: "Plots" },
  { value: "project", label: "Projects" },
  { value: "jv", label: "JV" },
  { value: "pg", label: "PG / Hostel" },
  { value: "product", label: "Products" },
  { value: "service", label: "Services" },
];
const SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "priceAsc", label: "Price: low to high" },
  { value: "priceDesc", label: "Price: high to low" },
];
const EMPTY_FILTERS = { kind: "", type: "", q: "", district: "", city: "", sort: "newest" };
const uniqueSorted = (vals) => [...new Set(vals.filter(Boolean))].sort((a, b) => a.localeCompare(b));

function AdvertisementSlideshow({ ad }) {
  const images = Array.isArray(ad.images) && ad.images.length > 0
    ? ad.images
        .map((image) =>
          typeof image === "string"
            ? image
            : image.image_url || image.image_path || image.url || ""
        )
        .filter(Boolean)
    : Array.isArray(ad.image_urls) && ad.image_urls.length > 0
      ? ad.image_urls.filter(Boolean)
      : ad.image_url
        ? [ad.image_url]
        : [];

  const [activeIndex, setActiveIndex] = useState(0);

  const imageKey = images.join("|");

  useEffect(() => {
    setActiveIndex(0);
  }, [imageKey]);

  useEffect(() => {
    if (images.length <= 1) return;

    const interval = setInterval(() => {
      setActiveIndex((previous) => (previous + 1) % images.length);
    }, 4000);

    return () => clearInterval(interval);
  }, [images.length, imageKey]);

  const previousImage = () => {
    setActiveIndex((previous) =>
      (previous - 1 + images.length) % images.length
    );
  };

  const nextImage = () => {
    setActiveIndex((previous) =>
      (previous + 1) % images.length
    );
  };

  if (images.length === 0) return null;

  const currentImage = (
    <img
      src={images[activeIndex]}
      alt={`${ad.title} - Image ${activeIndex + 1}`}
      className="block w-full h-auto max-h-[550px] object-contain"
    />
  );

  return (
    <div className="relative w-full overflow-hidden bg-gray-50">
      {currentImage}

      {images.length > 1 && (
        <>
          {/* Previous button */}
          <button
            type="button"
            onClick={previousImage}
            aria-label="Previous advertisement image"
            className="absolute left-3 top-1/2 -translate-y-1/2 
                       flex items-center justify-center
                       w-10 h-10 rounded-full bg-black/50
                       text-white hover:bg-black/75 transition"
          >
            <ChevronLeft size={24} />
          </button>

          {/* Next button */}
          <button
            type="button"
            onClick={nextImage}
            aria-label="Next advertisement image"
            className="absolute right-3 top-1/2 -translate-y-1/2
                       flex items-center justify-center
                       w-10 h-10 rounded-full bg-black/50
                       text-white hover:bg-black/75 transition"
          >
            <ChevronRight size={24} />
          </button>

          {/* Image counter */}
          <div className="absolute bottom-3 right-3 rounded-full
                          bg-black/60 px-3 py-1 text-xs font-medium
                          text-white">
            {activeIndex + 1} / {images.length}
          </div>

          {/* Navigation dots */}
          <div className="absolute bottom-3 left-1/2
                          -translate-x-1/2 flex items-center gap-2">
            {images.map((_, index) => (
              <button
                key={index}
                type="button"
                onClick={() => setActiveIndex(index)}
                aria-label={`Show image ${index + 1}`}
                className={`h-2.5 rounded-full transition-all ${
                  activeIndex === index
                    ? "w-6 bg-white"
                    : "w-2.5 bg-white/60 hover:bg-white"
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** The partner's public shorts, newest first, with their totals. */
function usePartnerShorts(agentId) {
  const [state, setState] = useState({ status: "loading", items: [], totals: null, next: null });
  const load = useCallback((cursor) => api.get("/shorts", { agent: agentId, cursor })
    .then((d) => setState((s) => ({
      status: "ready",
      items: cursor ? [...s.items, ...d.items] : d.items,
      totals: d.totals || s.totals,
      next: d.nextCursor,
    })))
    .catch(() => setState((s) => (cursor ? s : { ...s, status: "error" }))), [agentId]);
  useEffect(() => { load(); }, [load]);
  return { ...state, load };
}

function PartnerShorts({ shorts }) {
  if (shorts.status === "error") return <ErrorState title="Couldn't load shorts" onRetry={() => shorts.load()} compact />;
  if (shorts.status === "ready" && !shorts.items.length) {
    return <EmptyState title="No shorts yet" description="This channel partner hasn't posted any videos." icon={<Clapperboard />} />;
  }
  return (
    <div className="mt-6">
      <ul className={SHORT_GRID}>
        {shorts.status === "loading"
          ? [0, 1, 2].map((i) => <li key={i} className="skeleton aspect-[9/16] rounded-none" />)
          : shorts.items.map((s) => <ShortTile key={s.id} short={s} />)}
      </ul>
      {shorts.next && <Button variant="outline" className="mx-auto mt-6 flex" onClick={() => shorts.load(shorts.next)}>Load more</Button>}
    </div>
  );
}

const TABS = [
  { value: "listings", label: "Listings", icon: LayoutGrid },
  { value: "shorts", label: "Shorts", icon: Clapperboard },
];

// Remounted per partner, so one partner's shorts and filters never show on another's profile.
export default function AgentDetails() {
  const { id } = useParams();
  return <AgentProfile key={id} id={id} />;
}

function AgentProfile({ id }) {
  const shorts = usePartnerShorts(id);
  // Kept in the address, so Back from a video returns to the Shorts tab.
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "shorts" ? "shorts" : "listings";
  const [advertisements, setAdvertisements] = useState([]);


useEffect(() => {
  let cancelled = false;

  const loadAdvertisements = async () => {
    try {
      const response = await api.get(`/agents/${id}/advertisements`);

      console.log("PUBLIC PROFILE ADS RESPONSE:", response);

      const ads = Array.isArray(response)
        ? response
        : Array.isArray(response?.data?.data)
          ? response.data.data
          : Array.isArray(response?.data)
            ? response.data
            : [];

      console.log(
        "ADVERTISEMENT IMAGE COUNTS:",
        ads.map((ad) => ({
          id: ad.id,
          title: ad.title,
          imageCount: ad.images?.length ?? 0,
          images: ad.images,
          image_urls: ad.image_urls,
        }))
      );

      console.log(
        "ADVERTISEMENT 13 FULL RESPONSE:",
        JSON.stringify(
          ads.find((ad) => Number(ad.id) === 13),
          null,
          2
        )
      );

      if (!cancelled) {
        setAdvertisements(ads);
      }
    } catch (error) {
      console.error(
        "Failed to load profile advertisements:",
        error.response?.data || error
      );

      if (!cancelled) {
        setAdvertisements([]);
      }
    }
  };

  if (id) loadAdvertisements();

  return () => {
    cancelled = true;
  };
}, [id]);


  const { agent, error, retry } = useAgentStatus(id);
  useDocumentTitle(agent === null ? "Channel Partner Not Found" : agent?.name);
  const props = useAllProperties();
  const projects = useAllProjects();
  const products = useAllProducts();
  const services = useAllServices();
  const allListings = useMemo(() => ownedBy(props, id), [props, id]);
  const allProjects = useMemo(() => ownedBy(projects, id), [projects, id]);
  const allProducts = useMemo(() => ownedBy(products, id), [products, id]);
  const allServices = useMemo(() => ownedBy(services, id), [services, id]);

  // Profile filters: type, keyword, location and sort over everything this
  // partner has posted. Location options come from their own listings, so a
  // choice never leads to an empty page.
  const [f, setF] = useState(EMPTY_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const setFilter = (patch) => setF((s) => ({ ...s, ...patch }));
  const filtersActive = Boolean(f.kind || f.type || f.q || f.district || f.city);

  const kindCounts = useMemo(() => {
    const counts = {};
    for (const r of allListings) counts[r.listingType] = (counts[r.listingType] || 0) + 1;
    counts.project = (counts.project || 0) + allProjects.length;
    counts.product = allProducts.length;
    counts.service = allServices.length;
    return counts;
  }, [allListings, allProjects, allProducts, allServices]);
  const kindChips = KIND_CHIPS.filter((k) => kindCounts[k.value] > 0);

  const everything = useMemo(
    () => [...allListings, ...allProjects, ...allProducts, ...allServices],
    [allListings, allProjects, allProducts, allServices]
  );
  const districtOptions = useMemo(() => uniqueSorted(everything.map((r) => r.district)), [everything]);
  // Property types (Apartment, Villa, Plot, …) among the listings of the
  // chosen kind, so the list never offers a type that leads to nothing.
  const typeOptions = useMemo(
    () => uniqueSorted(
      [...allListings, ...allProjects]
        .filter((r) => !f.kind || (f.kind === "project" ? allProjects.includes(r) || r.listingType === "project" : r.listingType === f.kind))
        .map((r) => r.type)
    ),
    [allListings, allProjects, f.kind]
  );
  const cityOptions = useMemo(
    () => uniqueSorted(everything.filter((r) => !f.district || r.district === f.district).map((r) => r.city)),
    [everything, f.district]
  );

  const run = (rows, kindsHere) => {
    if (f.kind && !kindsHere(f.kind)) return [];
    let out = applyFilters(rows, {
      q: f.q.trim() || undefined,
      type: f.type ? [f.type] : undefined,
      district: f.district ? [f.district] : undefined,
      city: f.city ? [f.city] : undefined,
    });
    if (f.kind && !["product", "service", "project"].includes(f.kind)) {
      out = out.filter((r) => r.listingType === f.kind);
    }
    return applySort(out, f.sort);
  };
  const listings = run(allListings.filter((r) => r.listingType !== "project"), (k) => !["product", "service", "project"].includes(k));
  const agentProjects = run([...allProjects, ...allListings.filter((r) => r.listingType === "project")], (k) => k === "project");
  const agentProducts = run(allProducts, (k) => k === "product");
  const agentServices = run(allServices, (k) => k === "service");
  const shownCount = listings.length + agentProjects.length + agentProducts.length + agentServices.length;

  const [qrOpen, setQrOpen] = useState(false);

  // Straight to WhatsApp with the profile link, not the OS share sheet.
  const share = () => {
    const place = [...new Set([agent.city, agent.district].filter(Boolean))].join(", ");
    const text = [
      `*${agent.name}*`,
      `Channel Partner on Red House${place ? ` · ${place}` : ""}`,
      agent.phone ? `Phone: ${agent.phone}` : null,
      "",
      "View my properties:",
      agentProfileUrl(agent),
    ].filter((l) => l !== null).join("\n");
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  if (error) {
    return (
      <Container className="py-16">
        <ErrorState title="Couldn't load this agent" onRetry={retry} />
      </Container>
    );
  }

  // undefined = still loading. Returning the "not found" state here (which is
  // what a plain `!agent` check did) flashed a definitive error on every visit.
  if (agent === undefined) {
    return (
      <Container className="py-8">
        <div className="card p-6 flex flex-col md:flex-row items-center gap-6">
          <Skeleton className="h-28 w-28 rounded-full" />
          <div className="flex-1 space-y-3 w-full">
            <Skeleton className="h-7 w-56" />
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-full max-w-md" />
          </div>
        </div>
      </Container>
    );
  }

  if (!agent) return <Container className="py-16"><EmptyState title="Channel Partner not found" description="This channel partner profile may have been removed." action={<Link to="/agents" className="btn-primary btn-md">All channel partners</Link>} /></Container>;
  return (
    // -mb/pb: carries the soft background through the footer's top margin.
    <div className="-mb-16 min-h-[70vh] bg-slate-50 pb-16">
    <Container className="py-6 sm:py-8">
      <PartnerProfileHeader
        name={agent.name} avatar={agent.avatar} verified={agent.verified}
        stats={[["Listings", everything.length, LayoutGrid], ["Shorts", shorts.totals?.shorts, Clapperboard], ["Shorts views", shorts.totals?.views, Eye]]}
        specialization={[agent.specialization, agent.rating > 0 && `★ ${agent.rating}`].filter(Boolean).join(" · ")}
        bio={agent.bio}
        place={[...new Set([agent.city, agent.district].filter(Boolean))].join(", ") || "Tamil Nadu"}
      >
        {agent.phone && <a href={`tel:${agent.phone}`} className="btn-primary btn-sm w-full sm:w-auto"><Phone className="h-4 w-4" />{agent.phone}</a>}
        {/* Share and QR always side by side. */}
        <div className="flex w-full gap-2 sm:w-auto">
        <Button
          variant="outline" size="sm" aria-label="Share on WhatsApp"
          className="flex-1 whitespace-nowrap border-[#25D366] text-[#128C4A] hover:bg-[#25D366] hover:text-white sm:flex-none"
          leftIcon={<MessageCircle className="h-4 w-4" />} onClick={share}
        >
          WhatsApp Share
        </Button>
        <Button variant="outline" size="sm" className="flex-1 whitespace-nowrap sm:flex-none" leftIcon={<QrCode className="h-4 w-4" />} onClick={() => setQrOpen(true)}>QR Code</Button>
        </div>
      </PartnerProfileHeader>

      <div role="group" aria-label="Show" className="mt-6 flex w-full gap-1 rounded-xl border border-line bg-white p-1 sm:w-fit">
        {TABS.map(({ value, label, icon: Icon }) => (
          <button
            key={value} type="button" aria-pressed={tab === value}
            onClick={() => setParams(value === "shorts" ? { tab: value } : {}, { replace: true, preventScrollReset: true })}
            className={cn(
              "flex flex-1 items-center justify-center gap-2 rounded-lg px-6 py-2.5 text-sm font-semibold transition-colors sm:flex-none",
              tab === value ? "bg-brand text-white" : "text-ink-secondary hover:bg-surface-muted hover:text-ink"
            )}
          >
            <Icon className="h-4 w-4" />{label}
          </button>
        ))}
      </div>
      <Modal open={qrOpen} onClose={() => setQrOpen(false)} title="Profile QR Code" size="sm">
        <p className="text-sm text-ink-secondary mb-4 text-center">Scan to open {agent.name}&apos;s Red House profile.</p>
        <ProfileQrPanel agent={agent} showLinkActions={false} />
      </Modal>

      {tab === "shorts" ? <PartnerShorts shorts={shorts} /> : (
      <>
{/* CHANNEL PARTNER ADVERTISEMENTS */}
{advertisements.length > 0 && (
  <section className="mt-4 w-full">
    <h2 className="text-xl font-bold mb-4">
      Advertisements
    </h2>

    <div className="flex flex-col gap-5 w-full">
      {advertisements.map((ad) => (
        <article
          key={ad.id}
          className="w-full overflow-hidden rounded-2xl border border-line bg-white shadow-sm"
        >
          <AdvertisementSlideshow ad={ad} />

          <div className="p-4">
            <h3 className="font-bold text-lg">
              {ad.title}
            </h3>

            {ad.content && (
              <p className="mt-1 text-sm text-ink-secondary">
                {ad.content}
              </p>
            )}
          </div>
        </article>
      ))}
    </div>
  </section>
)}

      {/* FILTERS */}
      {everything.length > 0 && (
        <div className="card p-4 mt-4 space-y-3">
          {/* One line until the search is tapped; the filters open below it. */}
          <div className="flex items-center gap-2">
            <label className="relative block min-w-0 flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
              <input
                value={f.q}
                onFocus={() => setFiltersOpen(true)}
                onChange={(e) => setFilter({ q: e.target.value })}
                placeholder="Search listings..."
                aria-label="Search listings"
                className="w-full h-10 pl-9 rounded-lg border-line text-sm focus:border-brand focus:ring-brand-light"
              />
            </label>
            {filtersActive && (
              <button
                type="button"
                onClick={() => setF(EMPTY_FILTERS)}
                className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-ink-secondary hover:text-danger"
              >
                <X className="w-3.5 h-3.5" /> Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              aria-expanded={filtersOpen}
              aria-controls="profile-filters"
              aria-label={filtersOpen ? "Hide filters" : "Show filters"}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line text-ink-secondary transition hover:border-brand/40 hover:text-brand"
            >
              <ChevronDown className={cn("h-4 w-4 transition-transform", filtersOpen && "rotate-180")} />
            </button>
          </div>
          {filtersOpen && (
          <div id="profile-filters" className="space-y-3">
          {kindChips.length > 1 && (
            <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5">
              {[{ value: "", label: "All" }, ...kindChips].map((k) => (
                <button
                  key={k.value || "all"}
                  type="button"
                  onClick={() => setFilter({ kind: k.value, type: "" })}
                  className={cn(
                    "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                    f.kind === k.value
                      ? "border-brand bg-brand text-white"
                      : "border-line bg-white text-ink-secondary hover:border-brand/40 hover:text-ink"
                  )}
                >
                  {k.label}
                  <span className={cn("ml-1.5 tabular-nums", f.kind === k.value ? "text-white/80" : "text-ink-muted")}>
                    {k.value ? kindCounts[k.value] : everything.length}
                  </span>
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {typeOptions.length > 0 && (
              <Dropdown
                value={f.type}
                onChange={(e) => setFilter({ type: e.target.value })}
                aria-label="Property type"
                options={[{ value: "", label: "All property types" }, ...typeOptions]}
              />
            )}
            <Dropdown
              value={f.district}
              onChange={(e) => setFilter({ district: e.target.value, city: "" })}
              aria-label="District"
              options={[{ value: "", label: "All districts" }, ...districtOptions]}
            />
            <Dropdown
              value={f.city}
              onChange={(e) => setFilter({ city: e.target.value })}
              aria-label="City"
              options={[{ value: "", label: "All cities" }, ...cityOptions]}
            />
            <Dropdown
              value={f.sort}
              onChange={(e) => setFilter({ sort: e.target.value })}
              aria-label="Sort"
              options={SORTS}
            />
          </div>
          </div>
          )}
          {filtersActive && (
            <div className="text-xs text-ink-muted">Showing {shownCount} of {everything.length}</div>
          )}
        </div>
      )}

      {shownCount === 0 && (
        <div className="mt-6">
          {filtersActive
            ? <EmptyState title="No listings match" description="Try a different type, location or keyword." />
            : <EmptyState title="No listings" />}
        </div>
      )}

      {listings.length > 0 && (
        <>
          <h2 className="text-xl font-bold mt-8 mb-4">Listings by {agent.name}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {listings.map((p) => <PropertyCard key={p.id} property={p} compact />)}
          </div>
        </>
      )}
      {agentProjects.length > 0 && (
        <>
          <h2 className="text-xl font-bold mt-8 mb-4">Projects by {agent.name}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {agentProjects.map((p) => <PropertyCard key={p.id} property={p} compact />)}
          </div>
        </>
      )}
      {agentProducts.length > 0 && (
        <>
          <h2 className="text-xl font-bold mt-8 mb-4">Products by {agent.name}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
            {agentProducts.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </>
      )}
      {agentServices.length > 0 && (
        <>
          <h2 className="text-xl font-bold mt-8 mb-4">Services by {agent.name}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {agentServices.map((s) => <ServiceCard key={s.id} service={s} />)}
          </div>
        </>
      )}
      </>
      )}
    </Container>
    </div>
  );
}
