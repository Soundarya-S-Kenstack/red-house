import { Link, useParams } from "react-router-dom";
import ListingMap from "../components/common/ListingMap";
import { useEffect, useMemo, useState } from "react";
import * as LucideIcons from "lucide-react";
import { Building2, Calendar, CheckCircle2, ChevronRight, Compass, Heart, Layers, MapPin, MessageSquare, Package, PiggyBank, Phone, Play, ShieldCheck, Wallet, XCircle } from "lucide-react";
import Container from "../components/common/Container";
import Button from "../components/common/Button";
import Badge from "../components/common/Badge";
import PropertyGallery from "../components/property/PropertyGallery";
import PropertyCard from "../components/property/PropertyCard";
import EnquiryModal from "../components/property/EnquiryModal";
import EmptyState from "../components/common/EmptyState";
import ListingPartnerCard from "../components/agent/ListingPartnerCard";
import PlotMap from "../components/project/PlotMap";
import { useProperty, useSimilar, useAgent } from "../hooks/useProperties";
import { useAuth } from "../hooks/useAuth";
import { api } from "../lib/api";
import { formatArea, formatCentPrice, formatDimensions, formatINR, formatListingPrice, formatPossession, formatPropertyAge, formatUnitPrice, listingContactLinks } from "../lib/format";
import ListingPurposeTag from "../components/property/ListingPurposeTag";
import { BilingualField, BilingualJoin, BilingualText } from "../components/common/Bilingual";
import { usePropertyFacing, useAreaUnits } from "../hooks/useMasterData";
import { FURNISHING_TA, POSSESSION_TA, facingPair, pairFromMaster, tamilOf } from "../lib/bilingual";
import { useFavoritesStore } from "../store/useFavoritesStore";
import { useCompareStore } from "../store/useCompareStore";
import { useUiStore } from "../store/useUiStore";
import { listingPageUrl, listingShareText, useShareBundle } from "../lib/listingShare";
import ShareButton from "../components/common/ShareButton";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { formatLocation, locationsOf } from "../lib/wantedLocations";
import { cn } from "../lib/cn";
import { pgLabel, pgTa } from "../lib/pg";
import { jvLabel, jvTa, jvTermsText, formatLandArea, formatRoadWidth, shareRatio } from "../lib/jv";

const CONTACT_BTN = "group flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-bold text-white shadow-[0_10px_24px_rgba(0,120,219,0.35)] transition hover:bg-brand-dark hover:text-white hover:shadow-[0_12px_28px_rgba(0,120,219,0.45)] active:scale-[0.98]";
const WHATSAPP_BTN = "group flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#25D366] bg-white px-5 py-3 text-sm font-bold text-[#128C4A] transition hover:bg-[#25D366] hover:text-white active:scale-[0.98]";

// Badge colour per possession status; anything unrecognised reads as pending.
const POSSESSION_TONE = { "Ready to Move": "success", "Under Construction": "warning", "Upcoming": "accent" };

// Catalogue page each listing type belongs to, for the "Property" crumb.
const LISTING_INDEX = { rent: "/rent", pg: "/pg", jv: "/joint-ventures", project: "/projects", commercial: "/commercial", plot: "/plots" };

const AMENITY_PALETTE = [
  { bg: "bg-cyan-50 text-cyan-800 border-cyan-100 hover:bg-cyan-100/60 hover:border-cyan-200 dark:bg-cyan-950/20 dark:text-cyan-300 dark:border-cyan-900/30", iconBg: "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/50 dark:text-cyan-300" },
  { bg: "bg-rose-50 text-rose-800 border-rose-100 hover:bg-rose-100/60 hover:border-rose-200 dark:bg-rose-950/20 dark:text-rose-300 dark:border-rose-900/30", iconBg: "bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300" },
  { bg: "bg-violet-50 text-violet-800 border-violet-100 hover:bg-violet-100/60 hover:border-violet-200 dark:bg-violet-950/20 dark:text-violet-300 dark:border-violet-900/30", iconBg: "bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300" },
  { bg: "bg-emerald-50 text-emerald-800 border-emerald-100 hover:bg-emerald-100/60 hover:border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-300 dark:border-emerald-900/30", iconBg: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300" },
  { bg: "bg-amber-50 text-amber-800 border-amber-100 hover:bg-amber-100/60 hover:border-amber-200 dark:bg-amber-950/20 dark:text-amber-300 dark:border-amber-900/30", iconBg: "bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300" },
  { bg: "bg-indigo-50 text-indigo-800 border-indigo-100 hover:bg-indigo-100/60 hover:border-indigo-200 dark:bg-indigo-950/20 dark:text-indigo-300 dark:border-indigo-900/30", iconBg: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300" },
  { bg: "bg-pink-50 text-pink-800 border-pink-100 hover:bg-pink-100/60 hover:border-pink-200 dark:bg-pink-950/20 dark:text-pink-300 dark:border-pink-900/30", iconBg: "bg-pink-100 text-pink-700 dark:bg-pink-900/50 dark:text-pink-300" },
  { bg: "bg-lime-50 text-lime-800 border-lime-100 hover:bg-lime-100/60 hover:border-lime-200 dark:bg-lime-950/20 dark:text-lime-300 dark:border-lime-900/30", iconBg: "bg-lime-100 text-lime-700 dark:bg-lime-900/50 dark:text-lime-300" },
  { bg: "bg-purple-50 text-purple-800 border-purple-100 hover:bg-purple-100/60 hover:border-purple-200 dark:bg-purple-950/20 dark:text-purple-300 dark:border-purple-900/30", iconBg: "bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300" },
  { bg: "bg-orange-50 text-orange-800 border-orange-100 hover:bg-orange-100/60 hover:border-orange-200 dark:bg-orange-950/20 dark:text-orange-300 dark:border-orange-900/30", iconBg: "bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-300" },
  { bg: "bg-teal-50 text-teal-800 border-teal-100 hover:bg-teal-100/60 hover:border-teal-200 dark:bg-teal-950/20 dark:text-teal-300 dark:border-teal-900/30", iconBg: "bg-teal-100 text-teal-700 dark:bg-teal-900/50 dark:text-teal-300" },
  { bg: "bg-sky-50 text-sky-800 border-sky-100 hover:bg-sky-100/60 hover:border-sky-200 dark:bg-sky-950/20 dark:text-sky-300 dark:border-sky-900/30", iconBg: "bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300" },
  { bg: "bg-red-50 text-red-800 border-red-100 hover:bg-red-100/60 hover:border-red-200 dark:bg-red-950/20 dark:text-red-300 dark:border-red-900/30", iconBg: "bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300" },
  { bg: "bg-fuchsia-50 text-fuchsia-800 border-fuchsia-100 hover:bg-fuchsia-100/60 hover:border-fuchsia-200 dark:bg-fuchsia-950/20 dark:text-fuchsia-300 dark:border-fuchsia-900/30", iconBg: "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/50 dark:text-fuchsia-300" },
  { bg: "bg-blue-50 text-blue-800 border-blue-100 hover:bg-blue-100/60 hover:border-blue-200 dark:bg-blue-950/20 dark:text-blue-300 dark:border-blue-900/30", iconBg: "bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300" },
  { bg: "bg-stone-50 text-stone-800 border-stone-100 hover:bg-stone-100/60 hover:border-stone-200 dark:bg-stone-950/20 dark:text-stone-300 dark:border-stone-900/30", iconBg: "bg-stone-100 text-stone-700 dark:bg-stone-900/50 dark:text-stone-300" }
];

// Keyword -> palette index, so related codes (e.g. "24x7_security", "cctv_surveillance")
// still land on a stable, feature-appropriate color instead of colliding via hash.
const AMENITY_KEYWORD_COLORS = [
  [["pool", "swim"], 0],
  [["gym", "fitness"], 1],
  [["secur", "guard"], 2],
  [["cctv", "camera", "surveill"], 15],
  [["lift", "elevator"], 3],
  [["power", "backup", "generator"], 4],
  [["park"], 5],
  [["club"], 6],
  [["garden", "park_area", "landscap"], 7],
  [["kid", "play"], 8],
  [["rain", "water"], 9],
  [["vaastu", "vastu"], 10],
  [["wifi", "internet"], 11],
  [["servant", "maid"], 12],
  [["solar"], 4],
  [["gas"], 13],
  [["temple", "worship"], 13],
  [["school", "education"], 7],
  [["hospital", "medical", "clinic"], 12],
  [["metro", "transit", "station"], 7],
  [["sofa", "furnitur"], 14],
  [["bed"], 5],
  [["curtain"], 8]
];

const getAmenityStyle = (id, label = "") => {
  const key = `${id} ${label}`.toLowerCase();
  for (const [keywords, idx] of AMENITY_KEYWORD_COLORS) {
    if (keywords.some((k) => key.includes(k))) return AMENITY_PALETTE[idx];
  }
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0;
  return AMENITY_PALETTE[Math.abs(hash) % AMENITY_PALETTE.length];
};

// Amenities are stored against a `group_name` in the master table
// ("general", "society", "furniture"). The raw slug is not presentable, so it
// maps to a bilingual heading here; an unseen group falls back to its own
// slug title-cased rather than being dropped.
const AMENITY_GROUP_LABELS = {
  general: { en: "General", ta: "பொது" },
  society: { en: "Society & Community", ta: "குடியிருப்பு" },
  furniture: { en: "Furniture & Fittings", ta: "மரச்சாமான்கள்" },
};

// Groups are rendered in this order so the page reads the same on every
// listing regardless of the order codes happen to arrive in.
const AMENITY_GROUP_ORDER = ["general", "society", "furniture"];

const amenityGroupLabel = (group) =>
  AMENITY_GROUP_LABELS[group] || {
    en: String(group || "Other").replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    ta: "",
  };

/**
 * Buckets the listing's amenity codes by their master `group_name`, dropping
 * codes the master list doesn't know and groups that end up empty. Returns
 * `[{ group, label, items }]` in AMENITY_GROUP_ORDER, with any unrecognised
 * group appended alphabetically after the known ones.
 */
function groupAmenities(codes, amenMap) {
  const buckets = new Map();
  for (const code of codes || []) {
    const a = amenMap[code];
    if (!a) continue;
    const group = a.group_name || a.groupName || "other";
    if (!buckets.has(group)) buckets.set(group, []);
    buckets.get(group).push({ code, ...a });
  }
  const rank = (g) => {
    const i = AMENITY_GROUP_ORDER.indexOf(g);
    return i === -1 ? AMENITY_GROUP_ORDER.length : i;
  };
  return [...buckets.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([group, items]) => ({ group, label: amenityGroupLabel(group), items }));
}

export default function PropertyDetails() {
  const { slug } = useParams();
  const p = useProperty(slug);
  useDocumentTitle(p === null ? "Property Not Found" : p?.title);
  const similar = useSimilar(p, 4);
  const agent = useAgent(p?.agentId);
  const fav = useFavoritesStore();
  const cmp = useCompareStore();
  const toast = useUiStore((s) => s.showToast);
  const { user, isSuperAdmin, isAgent } = useAuth();
  const isProject = p?.listingType === "project";
  // Every preferred location of a Wanted post (one entry for other listings).
  const wantedLocations = locationsOf(p);
  const canManagePlots = !!p && isProject && (isSuperAdmin || (isAgent && p.userId != null && Number(p.userId) === Number(user?.id)));

  const [amenities, setAmenities] = useState([]);
  useEffect(() => { api.get("/master/amenities").then(setAmenities).catch(() => {}); }, []);
  const amenMap = useMemo(() => Object.fromEntries(amenities.map((a) => [a.code, a])), [amenities]);
  // Amenities render under a heading per master `group_name` rather than as
  // one flat grid.
  const amenityGroups = useMemo(() => groupAmenities(p?.amenities, amenMap), [p?.amenities, amenMap]);
  // Facing is stored on the listing as a plain English string ("North-West",
  // or "East, North" for a Wanted post), so its Tamil has to be resolved back
  // through the master list — see facingPair().
  const facingRows = usePropertyFacing();
  // Area unit is stored as its short code ("sqft"); the master row carries the
  // spelled-out English and Tamil names.
  const areaUnitRows = useAreaUnits();
  const areaUnitPair = pairFromMaster(areaUnitRows, p?.areaUnit, ["code", "name"]);

  const [enquiry, setEnquiry] = useState(null); // null | "contact" | "visit" | "whatsapp"

  const mapQuery = useMemo(() => {
    if (!p) return null;
    if (p.mapLat && p.mapLng) return `${p.mapLat},${p.mapLng}`;
    return null;
  }, [p]);

  const displayPrice = useMemo(() => formatListingPrice(p), [p]);
  // A project priced per sq.ft / acre / ground, restated per cent.
  const centPrice = isProject ? formatCentPrice(p) : null;
  const contactLinks = useMemo(() => (p ? listingContactLinks(p, agent?.phone) : null), [p, agent?.phone]);
  // The share text, details image and photos are prepared up front so the
  // Share button can share straight from the click (see useShareBundle).
  const shareText = useMemo(() => (p ? listingShareText(p, {
    // The share text is Tamil, so master values go in by their Tamil name.
    amenityNames: amenityGroups.flatMap((g) => g.items.map((a) => tamilOf(a) || a.label)).filter(Boolean),
    facingTa: p.facing ? facingPair(facingRows, p.facing).ta || undefined : undefined,
    areaUnitTa: areaUnitPair.ta || undefined,
    contactPhone: contactLinks?.tel?.replace(/^tel:/, ""),
    url: listingPageUrl("property", p.slug),
  }) : ""), [p, amenityGroups, contactLinks, facingRows, areaUnitPair.ta]);
  const shareFiles = useShareBundle(shareText, p?.images, p?.publicId || p?.slug);

  if (p === undefined) {
    return (
      <Container className="py-16">
        <div className="animate-pulse space-y-4">
          <div className="h-6 w-1/3 bg-surface-muted rounded" />
          <div className="h-64 w-full bg-surface-muted rounded-xl" />
        </div>
      </Container>
    );
  }

  if (!p) {
    return (
      <Container className="py-16">
        <EmptyState
          title="Property not found"
          description="This listing may have been removed."
          action={<Link to="/buy" className="btn-primary btn-md">Browse Buy</Link>}
        />
      </Container>
    );
  }

  const isFav = fav.has(p.id);
  const isCmp = cmp.has(p.id);
  return (
    <div className="bg-surface-muted/40 pb-20">
      <Container className="pt-5">
        <nav className="flex flex-wrap items-center gap-1 text-sm text-ink-secondary">
          <Link to="/" className="hover:text-brand">Home</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <Link to={LISTING_INDEX[p.listingType] || "/buy"} className="hover:text-brand">Property</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="font-mono text-ink">{p.publicId || p.id}</span>
        </nav>
      </Container>

      <Container className="mt-3 grid grid-cols-1 items-start gap-5 sm:mt-4 sm:gap-8 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4 sm:space-y-6">
          <section className="card p-4 sm:p-5">
            {/* Tags wrap on the left; the ID stays pinned top-right so it
                lines up with the first row of tags at any width. */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
              <ListingPurposeTag listing={p} size="lg" />
              {p.rera && <Badge tone="accent" icon={<ShieldCheck className="w-3 h-3" />}>RERA</Badge>}
              {p.verified && <Badge tone="success" icon={<ShieldCheck className="w-3 h-3" />}>Verified</Badge>}
              {p.possessionStatus && (
                <Badge tone={POSSESSION_TONE[p.possessionStatus] || "warning"}>{p.possessionStatus}</Badge>
              )}
              {p.type && (
                <Badge tone="neutral">
                  <BilingualField row={p} field="type" inline />
                </Badge>
              )}
              {p.subcategory && (
                <Badge tone="neutral">
                  <BilingualField row={p} field="subcategory" inline />
                </Badge>
              )}
              </div>
              {p.publicId && (
                <span className="shrink-0 whitespace-nowrap rounded-md border border-brand/30 bg-brand-light px-2 py-0.5 font-mono text-xs font-bold text-brand sm:px-2.5 sm:py-1 sm:text-sm">
                  ID: {p.publicId}
                </span>
              )}
            </div>

            <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <h1 className="text-2xl font-bold text-ink md:text-3xl">{p.title}</h1>
                {isProject && p.builder && (
                  <div className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-brand">
                    <Building2 className="h-4 w-4" />
                    <span>by {p.builder}</span>
                  </div>
                )}
                {/* Location sits directly under the title. The master
                    locality/city/district line is bilingual; the street
                    address is free text the poster typed, so it renders as-is
                    on its own line beneath. */}
                <div className="mt-2 flex items-start gap-1.5 text-sm text-ink-secondary">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                  <div className="min-w-0">
                    {/* A Wanted post can name several preferred locations,
                        across cities and districts — each shows as a chip. */}
                    {wantedLocations.length > 1 ? (
                      <>
                        <div>Preferred locations</div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {wantedLocations.map((l) => (
                            <span key={formatLocation(l)} className="rounded-full border border-brand/20 bg-brand-light px-2.5 py-0.5 text-xs font-semibold text-brand">
                              {formatLocation(l)}
                            </span>
                          ))}
                        </div>
                      </>
                    ) : (
                      <BilingualJoin row={p} fields={["locality", "city", "district"]} />
                    )}
                    {p.address && <div className="text-ink-muted">{p.address}</div>}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Heart className={isFav ? "h-4 w-4 fill-danger text-danger" : "h-4 w-4"} />}
                  onClick={() => {
                    fav.toggle(p.id);
                    toast(isFav ? "Removed" : "Saved", "success");
                  }}
                >
                  {isFav ? "Saved" : "Save"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Layers className="h-4 w-4" />}
                  onClick={() => {
                    cmp.toggle(p.id);
                    toast(isCmp ? "Removed" : "Added to compare", "success");
                  }}
                >
                  {isCmp ? "In Compare" : "Compare"}
                </Button>
                <ShareButton title={p.title} text={shareText} files={shareFiles} url={window.location.href} />
              </div>
            </div>

            <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
              <div>
                <div className="inline-flex items-baseline gap-1.5 whitespace-nowrap text-3xl font-bold text-brand-accentDark">
                  <span>{displayPrice.amount}</span>
                  {displayPrice.suffix && <span className="text-base font-normal text-ink-muted">{displayPrice.suffix}</span>}
                </div>
                {p.pricePerSqft && <div className="mt-1 text-sm text-ink-secondary">{formatINR(p.pricePerSqft)} / sqft</div>}
                {/* Unit price under a per-site price range; when there is no
                    range it is already the headline price above. */}
                {isProject && p.unitPrice && displayPrice.label !== "Unit price" && (
                  <div className="mt-1 text-sm font-semibold text-ink-secondary">Unit price: {formatUnitPrice(p)}</div>
                )}
                {centPrice && <div className="mt-1 text-sm font-semibold text-brand">≈ {centPrice}</div>}
              </div>

            </div>
          </section>

          <PropertyGallery images={p.images} title={p.title} tag={<ListingPurposeTag listing={p} size="lg" />} />

          {p.videoUrl && <VideoSection url={p.videoUrl} title={p.title} isProject={isProject} />}

          {p.listingType === "jv" && p.jv ? (
            <JvDetails jv={p.jv} />
          ) : p.listingType === "pg" && p.pg ? (
            <PgDetails pg={p.pg} />
          ) : isProject ? (
            <section className="card p-4 sm:p-5">
              <h2 className="text-lg font-bold text-ink mb-4">Project Overview</h2>
              <dl className={FACT_GRID}>
                <Fact label="Project Type" value={p.type ? <BilingualField row={p} field="type" /> : null} />
                <Fact label="Developer" value={p.builder} icon={<Building2 className="h-3.5 w-3.5" />} />
                <Fact label="Sizes" value={formatArea(p.areaMin, p.areaMax, p.areaUnit)} />
                <Fact label="Unit Price" value={formatUnitPrice(p)} icon={<Wallet className="h-3.5 w-3.5" />} />
                <Fact label="Price / Cent" value={centPrice} />
                <Fact label="Price / sqft" value={p.pricePerSqft ? formatINR(p.pricePerSqft) : null} />
                <Fact label="Total Land Area" value={p.totalLandArea ? `${p.totalLandArea} ${p.areaUnit || "sqft"}` : null} />
                <Fact label="Total Units" value={p.totalUnits ?? null} icon={<Package className="h-3.5 w-3.5" />} />
                <Fact label="Available Units" value={p.availableUnits ?? null} />
                <Fact label="Launch Date" value={p.launchDate ? new Date(p.launchDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : null} icon={<Calendar className="h-3.5 w-3.5" />} />
                <Fact label="Possession Status" value={p.possessionStatus ? <BilingualText pair={{ en: p.possessionStatus, ta: POSSESSION_TA[p.possessionStatus] || "" }} /> : null} />
                {p.possession && <Fact label="Possession" value={formatPossession(p.possession, p.possessionStatus)} icon={<Calendar className="h-3.5 w-3.5" />} />}
                <Fact label="Payment Plan" value={p.paymentPlan} icon={<Wallet className="h-3.5 w-3.5" />} />
                <Fact label="Home Loan" value={p.loanAvailable ? "Available" : null} icon={<PiggyBank className="h-3.5 w-3.5" />} />
                {p.rera && <Fact label="RERA" value={p.rera} icon={<ShieldCheck className="h-3.5 w-3.5" />} />}
              </dl>
            </section>
          ) : (
            <section className="card p-4 sm:p-5">
              <h2 className="text-lg font-bold text-ink mb-4">Overview</h2>
              <dl className={FACT_GRID}>
                <Fact label="Type" value={p.type ? <BilingualField row={p} field="type" /> : null} />
                <Fact label="Sub-Category" value={p.subcategory ? <BilingualField row={p} field="subcategory" /> : null} />
                <Fact
                  label="Area"
                  value={
                    <BilingualText
                      pair={{
                        en: formatArea(p.areaMin, p.areaMax, p.areaUnit),
                        // Only the unit is master data; the numbers are the
                        // listing's own, so the Tamil line repeats them and
                        // swaps just the unit for its translated name.
                        ta: areaUnitPair.ta
                          ? formatArea(p.areaMin, p.areaMax, areaUnitPair.ta)
                          : "",
                      }}
                    />
                  }
                />
                <Fact label="Dimensions (L × W)" value={formatDimensions(p.plotLength, p.plotWidth)} />
                <Fact
                  label="Facing"
                  value={p.facing ? <BilingualText pair={facingPair(facingRows, p.facing)} /> : null}
                  icon={<Compass className="h-3.5 w-3.5" />}
                />
                <Fact
                  label="Furnishing"
                  value={p.furnishing ? <BilingualText pair={{ en: p.furnishing, ta: FURNISHING_TA[p.furnishing] || "" }} /> : null}
                />
                <Fact
                  label="Possession Status"
                  value={p.possessionStatus ? <BilingualText pair={{ en: p.possessionStatus, ta: POSSESSION_TA[p.possessionStatus] || "" }} /> : null}
                />
                <Fact label="Age of Property" value={formatPropertyAge(p)} />
                {p.listingType === "rent" && p.rentOrLease !== "lease" && p.maintenanceIncluded !== null && (
                  <Fact
                    label="Maintenance"
                    value={p.maintenanceIncluded ? "Included" : (p.maintenanceAmount > 0 ? `${formatINR(p.maintenanceAmount)}/mo extra` : "Extra")}
                  />
                )}
                {p.rera && <Fact label="RERA" value={p.rera} />}
              </dl>
            </section>
          )}

          {isProject && p.towers?.length > 0 && <TowerDetails towers={p.towers} amenMap={amenMap} />}

          {amenityGroups.length > 0 && (
            <section className="card p-4 sm:p-5">
              <h2 className="text-lg font-bold text-ink">Amenities</h2>
              <div className="mt-4 space-y-6">
                {amenityGroups.map(({ group, label, items }) => (
                  <div key={group}>
                    <BilingualText
                      pair={label}
                      as="h3"
                      inline
                      className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink-muted"
                    />
                    {/* Single-line chips that wrap as a row: each amenity
                        keeps English · Tamil on one line and sizes to its
                        text, so rows pack evenly from phone to desktop
                        instead of uneven two-line grid tiles. */}
                    <ul className="flex flex-wrap gap-2 sm:gap-2.5">
                      {items.map((a) => {
                        const Icon = LucideIcons[a.icon] || LucideIcons.Check;
                        const style = getAmenityStyle(a.code, a.label);
                        return (
                          <li
                            key={a.code}
                            title={a.label_ta ? `${a.label} · ${a.label_ta}` : a.label}
                            className={`inline-flex max-w-full items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs font-semibold transition-colors sm:text-sm ${style.bg}`}
                          >
                            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full sm:h-7 sm:w-7 ${style.iconBg}`}>
                              <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={2.5} />
                            </span>
                            <BilingualText
                              pair={{ en: a.label, ta: a.label_ta || "" }}
                              inline
                              className="min-w-0 break-words"
                              taClassName="font-medium"
                            />
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Plot map is for layouts; tower-based apartments list their units above. */}
          {isProject && !p.towers?.length && <PlotMap project={p} canManage={canManagePlots} />}

        
          <section className="card p-4 sm:p-5">
            <div className="mb-4">
              <h2 className="text-lg font-bold text-ink">
                {wantedLocations.length > 1 ? `Preferred Locations (${wantedLocations.length})` : "Location & Neighborhood"}
              </h2>
              <p className="text-xs text-ink-secondary mt-0.5">
                {wantedLocations.length > 1
                  ? "The buyer is open to any of these areas"
                  : "Explore transit points, schools, and conveniences around the area"}
              </p>
            </div>

            {/* A Wanted post with several locations gets one card per area —
                a single joined line was unreadable past two entries. */}
            {wantedLocations.length > 1 && (
              <ul className="mb-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {wantedLocations.map((l, i) => (
                  <li
                    key={formatLocation(l)}
                    className={cn(
                      "flex items-start gap-3 rounded-xl border p-3",
                      i === 0 ? "border-brand/30 bg-brand-light/60" : "border-line bg-surface-muted/50"
                    )}
                  >
                    <span className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold",
                      i === 0 ? "bg-brand text-white" : "bg-white text-brand border border-line"
                    )}>
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-bold text-ink">{l.city}</span>
                        {i === 0 && (
                          <span className="rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">Primary</span>
                        )}
                      </div>
                      <div className="truncate text-xs text-ink-secondary">{l.locality || "Any locality"}</div>
                      <div className="truncate text-xs text-ink-muted">{l.district}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className={cn(
              "rounded-xl border border-line bg-surface-muted/50 p-3 mb-5 flex-wrap items-center justify-between gap-3 text-sm text-ink-secondary",
              wantedLocations.length > 1 && !p.address && !mapQuery ? "hidden" : "flex"
            )}>
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-light text-brand">
                  <MapPin className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  {wantedLocations.length > 1 ? (
                    <div className="font-semibold text-ink">{formatLocation(wantedLocations[0])}</div>
                  ) : (
                    <BilingualJoin row={p} fields={["locality", "city"]} className="font-semibold text-ink" />
                  )}
                  <div className="text-xs text-ink-muted truncate mt-1">{p.address}</div>
                </div>
              </div>
              {mapQuery && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-xs font-bold text-brand hover:underline"
                >
                  View on Google Maps
                  <ChevronRight className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            {mapQuery && (
              <div className="mb-5 overflow-hidden rounded-xl border border-line">
                <ListingMap lat={Number(p.mapLat)} lng={Number(p.mapLng)} />
              </div>
            )}

            {/* Nearby landmarks typed by whoever posted the listing, stored as
                "<place> - <distance> <unit>". The name takes the flexible
                column and may wrap; the distance is its own non-wrapping
                column, so "1 KM" never splits across lines and every row
                lines up regardless of how long the place name is. */}
            {p.nearbyAreas?.length > 0 ? (
              <div>
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Nearby Connectivity
                </h3>
                <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {p.nearbyAreas.map((entry) => {
                    const { place, distance } = splitNearby(entry);
                    return (
                      <li
                        key={entry}
                        className="flex items-center gap-3 rounded-xl border border-orange-100 bg-orange-50/60 px-4 py-3"
                      >
                        <MapPin className="h-4 w-4 shrink-0 text-orange-500" />
                        <span className="min-w-0 flex-1 text-sm font-semibold leading-snug text-ink">{place}</span>
                        {distance && (
                          <span className="shrink-0 whitespace-nowrap text-sm font-bold text-orange-700">{distance}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : wantedLocations.length > 1 ? null : (
              <p className="rounded-xl border border-dashed border-line bg-surface-muted/30 p-6 text-center text-sm text-ink-muted">
                No nearby landmarks were listed for this property.
              </p>
            )}
          </section>

          <section className="card p-4 sm:p-5">
            <h2 className="text-lg font-bold text-ink">About this {isProject ? "project" : "property"}</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-secondary">{p.description || "No description provided."}</p>
          </section>

          {/* The "About Us" text the poster wrote about the developer or
              promoter. Saved since the project form first had it, but the
              page never showed it. */}
          {isProject && p.aboutUs?.trim() && (
            <section className="card p-4 sm:p-5">
              <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
                <Building2 className="h-5 w-5 text-brand" />
                {p.builder ? `About ${p.builder}` : "About the Developer"}
              </h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-secondary">{p.aboutUs}</p>
            </section>
          )}

          {!isProject && similar.length > 0 && (
            <section>
              <h2 className="text-lg font-bold text-ink mb-3">Similar properties in {p.city}</h2>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {similar.map((s) => <PropertyCard key={s.id} property={s} compact />)}
              </div>
            </section>
          )}
        </div>

        <aside className="h-max space-y-4 xl:sticky xl:top-24">
          <div id="listing-contact-card" className="card p-4 sm:p-5">
            <div className="text-xs uppercase tracking-wide text-ink-muted">{displayPrice.label}</div>
            <div className="mt-1 flex items-baseline flex-nowrap whitespace-nowrap text-2xl font-extrabold text-ink leading-tight overflow-hidden">
              <span className="truncate">{displayPrice.amount}</span>
              {displayPrice.suffix && <span className="ml-1 text-sm font-normal text-ink-muted shrink-0">{displayPrice.suffix}</span>}
            </div>
            {p.listingType === "pg" && p.pg?.availableBeds != null && (
              <div className="mt-1 text-xs font-semibold text-emerald-700">{p.pg.availableBeds} bed{p.pg.availableBeds === 1 ? "" : "s"} available</div>
            )}
            {p.listingType === "rent" && p.rentOrLease !== "lease" && p.securityDeposit > 0 && (
              <div className="mt-1 text-xs text-ink-muted">Security deposit: {formatINR(p.securityDeposit)}</div>
            )}
            {p.listingType === "rent" && p.rentOrLease !== "lease" && p.maintenanceIncluded !== null && (
              <div className="mt-1 flex items-center gap-1 text-xs text-ink-muted">
                {p.maintenanceIncluded ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    Maintenance included
                  </>
                ) : (
                  <>
                    <XCircle className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                    Maintenance extra{p.maintenanceAmount > 0 ? ` — ${formatINR(p.maintenanceAmount)}/mo` : ""}
                  </>
                )}
              </div>
            )}
            {p.pricePerSqft && (
              <div className="mt-1 text-xs text-ink-muted">
                {formatINR(p.pricePerSqft)}/sqft
              </div>
            )}
            {isProject && p.unitPrice && displayPrice.label !== "Unit price" && (
              <div className="mt-1 text-xs font-semibold text-ink-secondary">Unit price: {formatUnitPrice(p)}</div>
            )}
            {centPrice && <div className="mt-1 text-xs font-semibold text-brand">≈ {centPrice}</div>}

            {/* Call opens the dialer and WhatsApp opens the chat directly.
                The enquiry form is only a fallback for a listing with no
                usable phone number on file. */}
            <div className="mt-5 space-y-2.5">
              {contactLinks?.tel ? (
                <a href={contactLinks.tel} className={CONTACT_BTN}>
                  <Phone className="h-4 w-4" />
                  Call
                </a>
              ) : (
                <button type="button" onClick={() => setEnquiry("contact")} className={CONTACT_BTN}>
                  <Phone className="h-4 w-4" />
                  {isProject ? "Contact Builder" : "Contact Owner"}
                </button>
              )}

              {contactLinks?.whatsapp ? (
                <a href={contactLinks.whatsapp} target="_blank" rel="noopener noreferrer" className={WHATSAPP_BTN}>
                  <MessageSquare className="h-4 w-4" />
                  WhatsApp
                </a>
              ) : (
                <button type="button" onClick={() => setEnquiry("whatsapp")} className={WHATSAPP_BTN}>
                  <MessageSquare className="h-4 w-4" />
                  WhatsApp Enquiry
                </button>
              )}
            </div>

            <p className="mt-4 text-center text-[11px] text-ink-muted">
              Free enquiry &middot; No spam &middot; Verified listings
            </p>
          </div>

          <ListingPartnerCard agentId={p.agentId} />
        </aside>
      </Container>

      <MobileContactBar
        price={displayPrice}
        contactLinks={contactLinks}
        onEnquiry={setEnquiry}
        contactLabel={isProject ? "Contact Builder" : "Contact Owner"}
      />

      <EnquiryModal
        open={enquiry !== null}
        onClose={() => setEnquiry(null)}
        listingType={p.listingType === "project" ? "project" : "property"}
        listingId={p.id}
        listingTitle={p.title}
        intent={enquiry || "contact"}
        ownerPhone={agent?.phone}
      />
    </div>
  );
}

/** "School & Colleges - 3 km" -> { place: "School & Colleges", distance: "3 KM" }. */
/**
 * Phones and tablets: price + Call + WhatsApp pinned above the bottom tab bar,
 * because the contact card sits below every section in the single column.
 * It shows only while that card is still further down the page, so it never
 * covers the card itself or the footer once the visitor has scrolled past.
 */
function MobileContactBar({ price, contactLinks, onEnquiry, contactLabel }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const card = document.getElementById("listing-contact-card");
    if (!card || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => {
      setShow(!e.isIntersecting && e.boundingClientRect.top > 0);
    });
    io.observe(card);
    return () => io.disconnect();
  }, []);

  const btn = "flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-bold transition active:scale-[0.98]";
  return (
    <div
      className={cn(
        // MobileNav (lg:hidden) is 55px tall; from lg up it's gone, and from
        // xl the contact card is a sticky sidebar, so the bar isn't needed.
        "fixed inset-x-0 bottom-[55px] z-20 border-t border-line bg-white/95 px-4 py-2.5 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur transition-transform duration-200 lg:bottom-0 xl:hidden",
        show ? "translate-y-0" : "pointer-events-none translate-y-[calc(100%+60px)]"
      )}
      aria-hidden={!show}
    >
      <div className="mx-auto flex max-w-3xl items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[10px] font-semibold uppercase tracking-wide text-ink-muted">{price.label}</div>
          <div className="truncate text-base font-extrabold leading-tight text-ink">
            {price.amount}
            {price.suffix && <span className="ml-0.5 text-xs font-normal text-ink-muted">{price.suffix}</span>}
          </div>
        </div>
        <div className="ml-auto flex shrink-0 gap-2">
          {contactLinks?.tel ? (
            <a href={contactLinks.tel} tabIndex={show ? 0 : -1} className={cn(btn, "bg-brand text-white hover:bg-brand-dark hover:text-white")}>
              <Phone className="h-4 w-4" /> Call
            </a>
          ) : (
            <button type="button" tabIndex={show ? 0 : -1} onClick={() => onEnquiry("contact")} className={cn(btn, "bg-brand text-white hover:bg-brand-dark")}>
              <Phone className="h-4 w-4" /> <span className="max-w-[7rem] truncate">{contactLabel}</span>
            </button>
          )}
          {contactLinks?.whatsapp ? (
            <a href={contactLinks.whatsapp} target="_blank" rel="noopener noreferrer" tabIndex={show ? 0 : -1}
              className={cn(btn, "border-2 border-[#25D366] bg-white text-[#128C4A] hover:bg-[#25D366] hover:text-white")}>
              <MessageSquare className="h-4 w-4" /> WhatsApp
            </a>
          ) : (
            <button type="button" tabIndex={show ? 0 : -1} onClick={() => onEnquiry("whatsapp")}
              className={cn(btn, "border-2 border-[#25D366] bg-white text-[#128C4A] hover:bg-[#25D366] hover:text-white")}>
              <MessageSquare className="h-4 w-4" /> WhatsApp
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function splitNearby(entry) {
  const m = String(entry).match(/^(.*?)\s+-\s+([\d.]+\s*(?:km|m))$/i);
  if (!m) return { place: String(entry).trim(), distance: null };
  return { place: m[1].trim(), distance: m[2].replace(/\s*(km|m)$/i, (_, u) => ` ${u.toUpperCase()}`) };
}

/**
 * YouTube video ID from any of the link shapes posters paste: watch?v=,
 * youtu.be/, /shorts/, /embed/, /live/. Null when it isn't a YouTube link.
 */
function youtubeId(url) {
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    const host = u.hostname.replace(/^(www\.|m\.)/, "");
    if (host === "youtu.be") return u.pathname.slice(1).split("/")[0] || null;
    if (host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
      if (u.searchParams.get("v")) return u.searchParams.get("v");
      const m = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]{6,})/);
      return m ? m[1] : null;
    }
  } catch {
    // Unparseable — fall through to the plain link.
  }
  return null;
}

function VideoSection({ url, title, isProject }) {
  const id = youtubeId(url);
  const href = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  return (
    <section className="card p-4 sm:p-5">
      <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-ink">
        <Play className="h-5 w-5 text-brand" />
        {isProject ? "Project Video" : "Property Video"}
      </h2>
      {id ? (
        <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-line bg-black">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${id}?rel=0`}
            title={`${title} video`}
            className="absolute inset-0 h-full w-full"
            loading="lazy"
            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      ) : (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-xl bg-brand-light px-4 py-2 text-sm font-bold text-brand hover:bg-brand-light/70"
        >
          <Play className="h-4 w-4" />
          Watch video
        </a>
      )}
    </section>
  );
}

const UNIT_LABEL = { "1bhk": "1 BHK", "2bhk": "2 BHK", "3bhk": "3 BHK", "4bhk": "4 BHK", penthouse: "Penthouse" };

/** Apartment project: one card per tower, one row per unit type and size. */
function TowerDetails({ towers, amenMap }) {
  const sqft = (n) => (n ? `${Number(n).toLocaleString("en-IN")} sqft` : "—");
  return (
    <section className="card p-4 sm:p-5">
      <h2 className="text-lg font-bold text-ink mb-4">Towers &amp; Units</h2>
      <div className="space-y-4">
        {towers.map((t) => (
          <div key={t.name} className="rounded-xl border border-line">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line bg-surface-muted/50 px-4 py-3">
              <div className="font-bold text-ink">{t.name}</div>
              {t.totalFloors ? <div className="text-xs text-ink-muted">{t.totalFloors} floors</div> : null}
            </div>
            <div className="divide-y divide-line">
              {(t.units || []).map((u, ui) => (
                <div key={`${u.type}-${ui}`} className="px-4 py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="font-semibold text-ink">
                      {UNIT_LABEL[u.type] || u.type}
                      {/* A tower can list several sizes of one type — name each by its area. */}
                      {t.units.filter((x) => x.type === u.type).length > 1 && (u.builtUpArea || u.carpetArea) ? (
                        <span className="ml-1.5 text-sm font-medium text-ink-muted">· {sqft(u.builtUpArea || u.carpetArea)}</span>
                      ) : null}
                    </div>
                    {u.price ? (
                      <div className="text-base font-extrabold text-ink">
                        {formatINR(u.price)}
                        {u.negotiable && <span className="ml-1.5 text-xs font-semibold text-emerald-700">Negotiable</span>}
                      </div>
                    ) : null}
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-4">
                    <div><dt className="text-ink-muted">Available</dt><dd className="font-semibold text-emerald-700">{u.available ?? 0}</dd></div>
                    <div><dt className="text-ink-muted">Sold</dt><dd className="font-semibold text-ink">{u.sold ?? 0}</dd></div>
                    <div><dt className="text-ink-muted">Carpet area</dt><dd className="font-semibold text-ink">{sqft(u.carpetArea)}</dd></div>
                    <div><dt className="text-ink-muted">Built-up area</dt><dd className="font-semibold text-ink">{sqft(u.builtUpArea)}</dd></div>
                    {u.possessionStatus && <div><dt className="text-ink-muted">Possession</dt><dd className="font-semibold text-ink">{u.possessionStatus}</dd></div>}
                    {u.availableFrom && <div><dt className="text-ink-muted">Available from</dt><dd className="font-semibold text-ink">{new Date(u.availableFrom).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</dd></div>}
                    {u.loanAssistance && <div><dt className="text-ink-muted">Loan</dt><dd className="font-semibold text-ink">Assistance available</dd></div>}
                  </dl>
                  {[...(u.furniture || []), ...(u.amenities || [])].length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {[...(u.furniture || []), ...(u.amenities || [])].map((c) => (
                        <span key={c} className="rounded-full bg-surface-muted px-2.5 py-1 text-xs font-medium text-ink-secondary">
                          {amenMap[c]?.label || c.replace(/^furn_/, "").replace(/_/g, " ")}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Joint Venture overview: land, project types, JV terms and road access. */
function JvDetails({ jv }) {
  const pairs = (kind, values) =>
    (values || []).length
      ? <BilingualText pair={{ en: values.map((v) => jvLabel(kind, v)).join(", "), ta: values.map((v) => jvTa(kind, v)).filter(Boolean).join(", ") }} />
      : null;
  return (
    <section className="card p-4 sm:p-5">
      <h2 className="text-lg font-bold text-ink mb-4">Joint Venture Overview</h2>
      <dl className={FACT_GRID}>
        <Fact label="Property Type" value={pairs("landType", jv.landType ? [jv.landType] : [])} />
        <Fact label="Project Type" value={pairs("projectTypes", jv.projectTypes)} />
        <Fact label="Land Area" value={formatLandArea(jv)} />
        <Fact label="JV Terms" value={jvTermsText(jv) || null} />
        <Fact label="Built-up Share (Owner : Developer)" value={shareRatio(jv.ownerBuiltupShare)} />
        <Fact label="Profit Share (Owner : Developer)" value={shareRatio(jv.ownerProfitShare)} />
        <Fact label="Road Width" value={formatRoadWidth(jv)} />
        <Fact label="Landmark" value={jv.landmark} icon={<MapPin className="h-3.5 w-3.5" />} />
      </dl>
    </section>
  );
}

/** PG / Hostel overview + one row per sharing option. */
function PgDetails({ pg }) {
  const pairs = (kind, values) =>
    (values || []).length
      ? <BilingualText pair={{ en: values.map((v) => pgLabel(kind, v)).join(", "), ta: values.map((v) => pgTa(kind, v)).filter(Boolean).join(", ") }} />
      : null;
  return (
    <>
      <section className="card p-4 sm:p-5">
        <h2 className="text-lg font-bold text-ink mb-4">PG / Hostel Overview</h2>
        <dl className={FACT_GRID}>
          <Fact label="PG For" value={pairs("pgFor", pg.pgFor)} />
          <Fact label="Best Suited For" value={pairs("suitedFor", pg.suitedFor)} />
          <Fact label="Food" value={pg.food?.available ? (pairs("meals", pg.food.meals) || "Provided") : "Not provided"} />
          <Fact label="Common Access" value={pairs("commonAreas", pg.commonAreas)} />
          <Fact label="No. of Beds" value={pg.totalBeds ?? null} />
          <Fact label="Available Beds" value={pg.availableBeds ?? null} />
        </dl>
      </section>
      {pg.sharing?.length > 0 && (
        <section className="card p-4 sm:p-5">
          <h2 className="text-lg font-bold text-ink mb-4">Sharing Options</h2>
          <div className="space-y-3">
            {pg.sharing.map((s) => (
              <div key={s.type} className="rounded-xl border border-line p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="font-bold text-ink">
                    <BilingualText pair={{ en: pgLabel("sharing", s.type), ta: pgTa("sharing", s.type) }} />
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-extrabold text-ink">{formatINR(s.rent)}<span className="ml-1 text-xs font-normal text-ink-muted">/mo</span></div>
                    {s.deposit > 0 && <div className="text-xs text-ink-muted">Deposit: {formatINR(s.deposit)}</div>}
                  </div>
                </div>
                {s.amenities?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {s.amenities.map((a) => (
                      <span key={a} className="rounded-full bg-surface-muted px-2.5 py-1 text-xs font-medium text-ink-secondary">
                        {pgLabel("roomAmenities", a)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

/** Overview grid: two columns on phones, three from md. Rows split by hairlines. */
const FACT_GRID = "grid grid-cols-2 gap-x-4 gap-y-5 md:grid-cols-3";

/* Tinted icon tiles for the facts, so each reads at a glance. */
const TONES = {
  blue: "bg-blue-50 text-blue-600 ring-blue-100",
  emerald: "bg-emerald-50 text-emerald-600 ring-emerald-100",
  amber: "bg-amber-50 text-amber-600 ring-amber-100",
  violet: "bg-violet-50 text-violet-600 ring-violet-100",
  rose: "bg-rose-50 text-rose-600 ring-rose-100",
  cyan: "bg-cyan-50 text-cyan-600 ring-cyan-100",
  orange: "bg-orange-50 text-orange-600 ring-orange-100",
  teal: "bg-teal-50 text-teal-600 ring-teal-100",
  indigo: "bg-indigo-50 text-indigo-600 ring-indigo-100",
  slate: "bg-slate-100 text-slate-600 ring-slate-200",
};

/** Icon + tone per fact label; unknown labels fall back to a neutral dot. */
const FACT_ICONS = {
  "Type": ["Home", "blue"],
  "Property Type": ["Home", "blue"],
  "Project Type": ["Building2", "blue"],
  "Sub-Category": ["Tags", "indigo"],
  "Area": ["Maximize2", "teal"],
  "Sizes": ["Maximize2", "teal"],
  "Land Area": ["LandPlot", "teal"],
  "Total Land Area": ["LandPlot", "teal"],
  "Dimensions (L × W)": ["Ruler", "cyan"],
  "Facing": ["Compass", "orange"],
  "Furnishing": ["Sofa", "violet"],
  "Possession Status": ["KeyRound", "emerald"],
  "Possession": ["CalendarCheck", "emerald"],
  "Age of Property": ["Hourglass", "amber"],
  "Maintenance": ["Wrench", "slate"],
  "RERA": ["ShieldCheck", "emerald"],
  "Developer": ["HardHat", "orange"],
  "Unit Price": ["IndianRupee", "rose"],
  "Price / Cent": ["Calculator", "rose"],
  "Price / sqft": ["Calculator", "rose"],
  "Total Units": ["Building", "indigo"],
  "Available Units": ["DoorOpen", "emerald"],
  "Launch Date": ["CalendarDays", "violet"],
  "Payment Plan": ["Wallet", "amber"],
  "Home Loan": ["PiggyBank", "rose"],
  "JV Terms": ["Handshake", "indigo"],
  "Built-up Share (Owner : Developer)": ["PieChart", "violet"],
  "Profit Share (Owner : Developer)": ["Percent", "rose"],
  "Road Width": ["Route", "slate"],
  "Landmark": ["MapPin", "orange"],
  "PG For": ["Users", "blue"],
  "Best Suited For": ["UserCheck", "violet"],
  "Food": ["Utensils", "orange"],
  "Common Access": ["Sofa", "teal"],
  "No. of Beds": ["BedDouble", "indigo"],
  "Available Beds": ["BedSingle", "emerald"],
};

function Fact({ label, value }) {
  if (value === null || value === undefined || value === "" || value === "-") return null;
  const [iconName, tone] = FACT_ICONS[label] || ["Circle", "slate"];
  const Icon = LucideIcons[iconName] || LucideIcons.Circle;
  return (
    <div className="flex min-w-0 items-start gap-2.5 sm:gap-3">
      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 sm:h-9 sm:w-9 sm:rounded-xl", TONES[tone])}>
        <Icon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" strokeWidth={2.2} />
      </span>
      <div className="min-w-0">
        <dt className="text-xs text-ink-muted">{label}</dt>
        <dd className="mt-0.5 break-words text-sm font-semibold leading-snug text-ink">{value}</dd>
      </div>
    </div>
  );
}

