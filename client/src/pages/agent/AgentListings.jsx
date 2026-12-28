import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Pencil, Share2, Trash2, Plus, Eye, ExternalLink, Search, SlidersHorizontal, X } from "lucide-react";
import { api, ApiError } from "../../lib/api";
import { useUiStore } from "../../store/useUiStore";
import { formatINR, listingContactLinks, listingKindLabel, listingPriceText, pricedByUnit, relativeDate } from "../../lib/format";
import { jvHeadline } from "../../lib/jv";
import {
  PageHeader, StatusBadge, TableCard, Thead, Th, Tbody, Tr, Td, DataState, Select
} from "../../components/admin/ui";
import Button from "../../components/common/Button";
import { IS_PHONE, fetchShareFiles, listingPageUrl, listingShareText, sendListingToMyWhatsApp, shareFilesWithPoster, shareListing } from "../../lib/listingShare";
import Modal from "../../components/common/Modal";
import ProductServiceForm from "../../components/admin/ProductServiceForm";
import AgentListingFormModal from "../../components/agent/AgentListingFormModal";
import ListingFilters from "../../components/agent/ListingFilters";
import { cn } from "../../lib/cn";
import { BilingualJoin } from "../../components/common/Bilingual";
import { tamilOf } from "../../lib/bilingual";

/** The search-bar filters this table understands, as URL query keys. */
const FILTER_KEYS = ["category", "type", "subType", "districtId", "district", "cityId", "city", "locality"];

const ENDPOINTS = { property: "/properties", project: "/projects", product: "/products", service: "/services" };
const KIND_OPTIONS = [
  { value: "", label: "All types" },
  { value: "property", label: "Properties" },
  { value: "project", label: "Projects" },
  { value: "pg", label: "PG / Hostels" },
  { value: "jv", label: "Joint Ventures" },
  { value: "product", label: "Products" },
  { value: "service", label: "Services" },
];
// PG / Hostel and Joint Venture are property sub-types with their own pages.
const PROPERTY_SUBTYPES = ["pg", "jv"];
const STATUS_OPTIONS = [
  { value: "", label: "Any status" },
  { value: "active", label: "Active" },
  { value: "rejected", label: "Unpublished" },
  { value: "expired", label: "Expired" },
];

const KIND_META = {
  property: { title: "Properties", subtitle: "Manage every property you've posted.", postTo: "/post-property", postLabel: "New Property" },
  project:  { title: "Projects",   subtitle: "Manage every project you've posted.",  postTo: "/post-project", postLabel: "New Project"  },
  product:  { title: "Products",   subtitle: "Manage every product you've posted.",  postTo: "/post-product",  postLabel: "New Product"  },
  service:  { title: "Services",   subtitle: "Manage every service you've posted.",  postTo: "/post-service",  postLabel: "New Service"  },
  pg:       { title: "PG / Hostels", subtitle: "Manage every PG / hostel you've posted.", postTo: "/post-pg", postLabel: "New PG / Hostel" },
  jv:       { title: "Joint Ventures", subtitle: "Manage every joint venture land you've posted.", postTo: "/post-jv", postLabel: "New Joint Venture" },
};

function detailPath(item) {
  if (item.listingKind === "product") return `/product/${item.slug}`;
  if (item.listingKind === "service") return `/service/${item.slug}`;
  return `/property/${item.slug}`;
}

function displayTitle(item) {
  return item.listingKind === "service" ? item.businessName : item.title;
}

function displayPrice(item) {
  if (item.listingType === "jv") {
    const h = jvHeadline(item.jv);
    return h.suffix ? `${h.amount} ${h.suffix}` : h.amount;
  }
  if (item.listingKind === "product") return formatINR(item.discountPrice ?? item.price);
  if (item.listingKind === "service") return item.pricingPlans?.length ? `${item.pricingPlans.length} plan(s)` : "—";
  if (item.monthlyRent) return `${formatINR(item.monthlyRent)}/mo`;
  if (pricedByUnit(item)) return listingPriceText(item);
  if (item.priceMin) return formatINR(item.priceMin);
  return "—";
}

export default function AgentListings({ lockedKind } = {}) {
  const [rows, setRows] = useState(undefined);
  const [editing, setEditing] = useState(null);
  const navigate = useNavigate();
  // Properties and projects open the same form they were posted with, every
  // field editable; products and services edit in the modal below.
  const edit = (item) =>
    item.listingKind === "property" || item.listingKind === "project"
      ? navigate(`/edit-listing/${item.listingKind}/${item.slug}`)
      : setEditing(item);
  const [amenityLabels, setAmenityLabels] = useState({});
  const [posting, setPosting] = useState(null); // "property" | "project" | null
  const [params, setParams] = useSearchParams();
  const [showFilters, setShowFilters] = useState(false);
  const toast = useUiStore((s) => s.showToast);

  const kind = lockedKind || params.get("kind") || "";
  const status = params.get("status") || "";
  const q = params.get("q") || "";

  // The search-bar filter values, read straight from the URL so a filtered
  // view stays shareable and survives a refresh — same contract as `kind`/
  // `status` above.
  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || ""]));
  const activeFilterCount = FILTER_KEYS.filter((k) => k !== "district" && k !== "city" && filters[k]).length;
  const meta = lockedKind ? KIND_META[lockedKind] : null;
  // Only property/project get the modal wizard (mirrors super admin); product/
  // service keep their dedicated full-page flows.
  const modalKind = lockedKind === "project" ? "project" : lockedKind === "property" ? "property" : null;

  const loadListings = () => {
    api.get("/my-listings").then((res) => setRows(Array.isArray(res) ? res : (res?.data || []))).catch(() => setRows([]));
  };

  useEffect(loadListings, []);

  const filtered = useMemo(() => {
    if (!rows) return rows;
    return rows.filter((r) => {
      if (PROPERTY_SUBTYPES.includes(kind)) {
        if (r.listingKind !== "property" || r.listingType !== kind) return false;
      } else if (kind && r.listingKind !== kind) return false;
      if (status && r.status !== status) return false;
      if (q && !`${displayTitle(r) || ""}`.toLowerCase().includes(q.toLowerCase())) return false;

      // Category/type/sub-property and location only exist on property-shaped
      // listings; products and services carry none of them, so any of these
      // filters being set necessarily excludes those kinds.
      if (filters.category && r.category !== filters.category) return false;
      if (filters.type && r.type !== filters.type) return false;
      if (filters.subType && r.subcategory !== filters.subType) return false;
      if (filters.district && r.district !== filters.district) return false;
      if (filters.city && r.city !== filters.city) return false;
      if (filters.locality && r.locality !== filters.locality) return false;
      return true;
    });
    // `filters` is rebuilt each render from the URL, so the individual values
    // are listed as the real dependencies.
  }, [rows, kind, status, q, filters.category, filters.type, filters.subType, filters.district, filters.city, filters.locality]);

  // Rows carry amenity codes; the share text names them.
  useEffect(() => {
    api.get("/master/amenities")
      // Tamil names: the share text is in Tamil.
      .then((list) => setAmenityLabels(Object.fromEntries((list || []).map((a) => [a.code, tamilOf(a) || a.label]))))
      .catch(() => {});
  }, []);

  // Phones: straight to WhatsApp with the listing's photos and details, not a
  // page link. The photos are fetched on click (a list can't prefetch every
  // row); that and drawing the details image stay well inside the click's
  // share window for a few small photos. Computers: WhatsApp Desktop drops
  // the caption, so the post goes to the agent's own WhatsApp to forward.
  const share = async (item) => {
    if (!IS_PHONE) {
      await sendListingToMyWhatsApp({ kind: item.listingKind, slug: item.slug, toast });
      return;
    }
    const text = listingShareText(
      { ...item, title: displayTitle(item) },
      {
        amenityNames: (item.amenities || []).map((c) => amenityLabels[c]).filter(Boolean),
        contactPhone: listingContactLinks(item)?.tel?.replace(/^tel:/, ""),
        url: listingPageUrl(item.listingKind, item.slug),
      },
    );
    const files = await shareFilesWithPoster(text, await fetchShareFiles(item.images), item.publicId || item.slug);
    await shareListing({ title: displayTitle(item), text, files });
  };

  const remove = async (item) => {
    if (!confirm(`Delete "${displayTitle(item)}"? This can't be undone.`)) return;
    try {
      await api.delete(`${ENDPOINTS[item.listingKind]}/${item.id}`);
      setRows((s) => s.filter((l) => !(l.id === item.id && l.listingKind === item.listingKind)));
      toast("Listing deleted", "success");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not delete listing", "danger");
    }
  };

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v); else next.delete(k);
    setParams(next);
  };

  // ListingFilters hands back a patch of several keys at once (changing a
  // district also clears its city and locality), so they're applied in one
  // pass rather than one setParam call per key.
  const patchFilters = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => {
      if (v) next.set(k, v); else next.delete(k);
    });
    setParams(next);
  };

  const clearFilters = () => {
    const next = new URLSearchParams(params);
    FILTER_KEYS.forEach((k) => next.delete(k));
    setParams(next);
  };

  return (
    <>
      <PageHeader
        title={meta?.title || "My Listings"}
        subtitle={meta?.subtitle || "Manage every property, project, product, or service you've posted."}
        actions={
          <div className="flex items-center gap-2">
            {["product", "service", ...PROPERTY_SUBTYPES].includes(lockedKind) ? (
              <Link to={meta.postTo} className="btn-primary btn-md inline-flex items-center gap-2">
                <Plus className="w-4 h-4" /> {meta.postLabel}
              </Link>
            ) : (
              <Button onClick={() => setPosting(modalKind || "property")} leftIcon={<Plus className="w-4 h-4" />}>
                {meta?.postLabel || "New Listing"}
              </Button>
            )}
          </div>
        }
      />

      <div className="card p-4 mb-4">
        <div className={cn("grid gap-3", lockedKind ? "sm:grid-cols-[1fr_180px]" : "sm:grid-cols-[1fr_180px_180px]")}>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
            <input
              defaultValue={q}
              onChange={(e) => setParam("q", e.target.value)}
              placeholder={`Search ${meta?.title?.toLowerCase() || "listings"}…`}
              className="w-full pl-9 h-10 rounded-lg border border-line bg-white text-sm font-medium focus:border-blue-500 focus:ring-blue-500"
            />
          </div>
          {!lockedKind && (
            <Select value={kind} onChange={(e) => setParam("kind", e.target.value)} options={KIND_OPTIONS} />
          )}
          <Select value={status} onChange={(e) => setParam("status", e.target.value)} options={STATUS_OPTIONS} />
        </div>

        {/* The search bar's own filters — category/type/sub-property and the
            district/city/locality cascade. Collapsed by default so the table
            stays the focus until an agent actually wants to narrow it. */}
        <div className="mt-3 flex items-center gap-3 border-t border-line pt-3">
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className="inline-flex items-center gap-2 text-sm font-medium text-ink-secondary hover:text-brand"
          >
            <SlidersHorizontal className="w-4 h-4" />
            {showFilters ? "Hide filters" : "More filters"}
            {activeFilterCount > 0 && (
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand px-1 text-[11px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 text-xs font-medium text-danger hover:underline"
            >
              <X className="w-3.5 h-3.5" /> Clear filters
            </button>
          )}
        </div>

        {showFilters && (
          <div className="mt-3">
            <ListingFilters value={filters} onChange={patchFilters} />
          </div>
        )}
      </div>

      <DataState rows={filtered} empty={{ title: "No listings match", description: "Try clearing filters, or post a new listing." }}>
        <TableCard>
          <Thead>
            <Th>Title</Th>
            <Th>Type</Th>
            <Th>Price</Th>
            <Th>Views</Th>
            <Th>Status</Th>
            <Th>Posted</Th>
            <Th className="text-right">Actions</Th>
          </Thead>
          <Tbody>
            {(filtered || []).map((item) => (
              <Tr key={`${item.listingKind}-${item.id}`}>
                <Td>
                  <Link to={detailPath(item)} className="font-semibold hover:text-blue-600 inline-flex items-center gap-1">
                    {displayTitle(item)}
                    <ExternalLink className="w-3 h-3 opacity-60" />
                  </Link>
                  {(item.locality || item.city) && (
                    <BilingualJoin row={item} fields={["locality", "city"]} className="text-xs text-ink-muted mt-0.5" />
                  )}
                </Td>
                <Td>{listingKindLabel(item.listingKind, item.listingType)}</Td>
                <Td className="font-semibold">{displayPrice(item)}</Td>
                <Td className="tabular-nums text-ink-secondary">
                  <span className="inline-flex items-center gap-1"><Eye className="w-3.5 h-3.5" /> {item.viewsCount || 0}</span>
                </Td>
                <Td><StatusBadge value={item.status} /></Td>
                <Td className="text-ink-muted whitespace-nowrap">{item.createdAt ? relativeDate(item.createdAt) : "—"}</Td>
                <Td className="text-right">
                  <div className="inline-flex gap-1">
                    <Button variant="outline" size="sm" leftIcon={<Share2 className="w-3.5 h-3.5" />} onClick={() => share(item)}>Share</Button>
                    <Button variant="outline" size="sm" leftIcon={<Pencil className="w-3.5 h-3.5" />} onClick={() => edit(item)}>Edit</Button>
                    <Button variant="outline" size="sm" leftIcon={<Trash2 className="w-3.5 h-3.5" />} className="text-danger" onClick={() => remove(item)}>Delete</Button>
                  </div>
                </Td>
              </Tr>
            ))}
          </Tbody>
        </TableCard>
      </DataState>

      {/* Products and services get the full compact form (images, specs,
          pricing plans — the same one /post-product, /post-service and the
          super-admin modal use), so an agent can edit every column they were
          allowed to fill in. Properties and projects open their full posting
          form on /edit-listing (see edit() above). */}
      {editing && (editing.listingKind === "product" || editing.listingKind === "service") ? (
        <Modal
          open
          onClose={() => setEditing(null)}
          title={`Edit ${editing.listingKind === "service" ? "Service" : "Product"}`}
          size="xl"
        >
          <ProductServiceForm
            kind={editing.listingKind}
            existing={editing}
            onCancel={() => setEditing(null)}
            onDone={() => { setEditing(null); loadListings(); }}
          />
        </Modal>
      ) : null}

      <AgentListingFormModal
        open={!!posting}
        kind={posting}
        onClose={() => setPosting(null)}
        onDone={() => {
          setPosting(null);
          toast(`${posting === "project" ? "Project" : "Property"} published!`, "success");
          loadListings();
        }}
      />
    </>
  );
}
