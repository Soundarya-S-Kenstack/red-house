import { Link } from "react-router-dom";
import { useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Bath, BedDouble, Calendar, ChevronDown, Heart, Layers, MapPin, Maximize2, MessageCircle, Phone, ShieldCheck, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import Button from "../common/Button";
import { EnquiryForm } from "./EnquiryModal";

const CONTACT_COPY = {
  title: "Contact Owner",
  lead: "Share your details and the owner will get back to you.",
  defaultMessage: "",
  cta: "Send enquiry",
};
import { formatArea, formatListingPrice, formatPossession, listingContactLinks } from "../../lib/format";
import { useCatalogStore } from "../../store/useCatalogStore";
import ListingPurposeTag from "./ListingPurposeTag";
import { useFavoritesStore } from "../../store/useFavoritesStore";
import { useCompareStore, COMPARE_MAX } from "../../store/useCompareStore";
import { useUiStore } from "../../store/useUiStore";
import { cn } from "../../lib/cn";
import { BilingualJoin } from "../common/Bilingual";
import { formatLocation, locationsOf } from "../../lib/wantedLocations";

function buildDescription(p) {
  if (p.description) return p.description;
  const bhk = p.bhk?.length ? p.bhk.join("/") + " BHK" : p.type;
  const area = (p.areaMin || p.areaMax) ? formatArea(p.areaMin, p.areaMax, p.areaUnit) : null;
  const priceInfo = formatListingPrice(p);
  const price = priceInfo.suffix ? `${priceInfo.amount} ${priceInfo.suffix}` : priceInfo.amount;
  const location = [p.locality, p.city].filter(Boolean).join(", ");
  const parts = [
    `This well-known project offers ${bhk} ${p.type?.toLowerCase() || "homes"} in ${location}.`,
    area ? `With a super built-up area of ${area},` : "",
    `the properties are available at a price range of ${price}.`,
    p.rera ? "RERA registered with full compliance." : "",
    p.verified ? "Verified listing for peace of mind." : "",
    "Close attention has been paid to every detail for comfortable living, including gated community, car parking, 24/7 power backup and landscaped gardens.",
  ].filter(Boolean);
  return parts.join(" ");
}

const FALLBACK_PROPERTY_IMAGE = "https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=800&q=70";

export default function PropertyCard({ property: p, className, compact = false, variant = "vertical" }) {
  const fav = useFavoritesStore();
  const cmp = useCompareStore();
  const isFav = fav.has(p?.id);
  const isCmp = cmp.has(p?.id);
  const toast = useUiStore((s) => s.showToast);
  const setHovered = useUiStore((s) => s.setHovered);
  const [descOpen, setDescOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const description = buildDescription(p);
  const priceDisplay = formatListingPrice(p);
  // Call / WhatsApp open the dialer or chat directly instead of the enquiry
  // form. The channel partner's phone from the already-cached agents list (no
  // fetch per card) backs up the server-resolved ownerPhone.
  const agentPhone = useCatalogStore((s) =>
    p?.agentId != null ? s.agents.find((a) => String(a.id) === String(p.agentId))?.phone : null
  );
  const directLinks = p ? listingContactLinks(p, agentPhone) : null;

  const imgSrc = (Array.isArray(p?.images) && p.images[0]) || p?.image || p?.img || FALLBACK_PROPERTY_IMAGE;

  // Card sits inside a <Link>; stop nav before opening panel.
  const onContact = (e) => {
    e.preventDefault(); e.stopPropagation();
    setContactOpen((v) => !v);
  };
  const closeContact = () => setContactOpen(false);

  const contactModal = createPortal(
    <AnimatePresence>
      {contactOpen && (
        <motion.div
          key="contact-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[999] flex items-center justify-center p-4"
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); closeContact(); }}
          style={{ backgroundColor: "rgba(0,0,0,0.45)", backdropFilter: "blur(4px)" }}
        >
          <motion.div
            key="contact-modal-dialog"
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 16 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl border border-line overflow-hidden"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
          >
            {/* Modal header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-line">
              <div>
                <div className="font-bold text-ink">{CONTACT_COPY.title}</div>
                <div className="text-xs text-ink-muted mt-0.5 truncate max-w-[280px]">{p.title}</div>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); closeContact(); }}
                className="ml-3 h-8 w-8 shrink-0 rounded-full bg-surface-muted hover:bg-line flex items-center justify-center text-ink-secondary hover:text-ink transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {/* Modal body */}
            <div className="p-5">
              <EnquiryForm
                onClose={closeContact}
                copy={CONTACT_COPY}
                intent="contact"
                listingType={p.listingType === "project" ? "project" : "property"}
                listingId={p.id}
                listingTitle={p.title}
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );

  const onFav = (e) => {
    e.preventDefault(); e.stopPropagation();
    fav.toggle(p.id);
    toast(isFav ? "Removed from favorites" : "Saved to favorites", "success");
  };
  const onCmp = (e) => {
    e.preventDefault(); e.stopPropagation();
    if (!isCmp && cmp.ids.length >= COMPARE_MAX) return toast(`Compare limit: ${COMPARE_MAX}`, "warning");
    cmp.toggle(p.id);
    toast(isCmp ? "Removed from compare" : "Added to compare", "success");
  };

  const statusTone = p.possessionStatus === "Ready to Move"
    ? "bg-brand-accent text-white"
    : p.possessionStatus === "Upcoming"
      ? "bg-brand text-white"
      : "bg-white/95 text-ink";

  if (variant === "horizontal") {
    return (
      <motion.div
        whileHover={{ y: -2 }}
        transition={{ type: "spring", stiffness: 260, damping: 22 }}
        onMouseEnter={() => setHovered(p.id)}
        onMouseLeave={() => setHovered(null)}
        className={cn("card overflow-hidden group hover:shadow-pop transition-shadow", className)}
      >
        <div className="flex flex-col sm:flex-row">
          <Link to={`/property/${p.slug}`} className="relative block sm:w-[280px] md:w-[320px] lg:w-[340px] shrink-0">
            <div className="relative w-full aspect-[16/11] sm:aspect-auto sm:h-full min-h-[180px] overflow-hidden bg-surface-muted">
              <img
                src={imgSrc}
                alt={p.title}
                loading="lazy"
                onError={(e) => { e.currentTarget.src = FALLBACK_PROPERTY_IMAGE; }}
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/35 to-transparent z-10" />
              {p.publicId && <IdChip id={p.publicId} />}

              {/* Purpose (Sell / Rent / Wanted) always sits top-left; possession
                  status, when given, stacks underneath it. */}
              <div className="absolute top-3 left-3 z-10 flex flex-col items-start gap-1.5">
                <ListingPurposeTag listing={p} />
                {p.possessionStatus && (
                  <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm backdrop-blur", statusTone)}>
                    {p.possessionStatus}
                  </span>
                )}
              </div>

              <button
                aria-label={isFav ? "Remove favorite" : "Save"}
                onClick={onFav}
                className="absolute top-3 right-3 h-9 w-9 rounded-full bg-white/95 shadow flex items-center justify-center transition hover:bg-white active:scale-95 z-10"
              >
                <Heart className={cn("w-4 h-4", isFav ? "fill-danger text-danger" : "text-ink-secondary")} />
              </button>
            </div>
          </Link>

          <div className="flex flex-1 flex-col justify-between p-5 min-w-0">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link to={`/property/${p.slug}`} className="block group/title">
                    <h3 className="text-lg font-bold text-ink line-clamp-1 flex items-center gap-1.5 group-hover/title:text-brand transition">
                      <span className="truncate">{p.title}</span>
                      {p.verified && <ShieldCheck className="w-4 h-4 text-brand-accent shrink-0" aria-label="Verified" />}
                    </h3>
                  </Link>
                  <div className="mt-1.5 text-sm text-ink-muted flex items-start gap-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <CardLocation p={p} />
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-xl font-bold text-ink leading-none whitespace-nowrap">
                    {priceDisplay.amount}
                    {priceDisplay.suffix && <span className="text-ink-muted text-xs font-normal ml-1">{priceDisplay.suffix}</span>}
                  </div>
                  {p.rera && (
                    <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-brand-accentDark">
                      <ShieldCheck className="w-3 h-3" /> RERA
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 text-sm text-ink-secondary">
                {p.bhk?.length ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-light text-brand-dark px-3 py-1 text-xs font-medium">
                    <BedDouble className="w-3.5 h-3.5" /> {p.bhk.join("/")} BHK
                  </span>
                ) : null}
                {p.bathrooms ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-accentLight text-brand-accentDark px-3 py-1 text-xs font-medium">
                    <Bath className="w-3.5 h-3.5" /> {p.bathrooms} Baths
                  </span>
                ) : null}
                {(p.areaMin || p.areaMax) ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted text-ink px-3 py-1 text-xs font-medium">
                    <Maximize2 className="w-3.5 h-3.5" /> {formatArea(p.areaMin, p.areaMax, p.areaUnit)}
                  </span>
                ) : null}
              </div>

              <div className="mt-4 border-t border-line pt-3">
                {!descOpen ? (
                  <button
                    type="button"
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); setDescOpen(true); }}
                    className="group/desc flex w-full items-center gap-2 text-left"
                  >
                    <span className="text-sm text-ink-secondary truncate flex-1">{description}</span>
                    <ChevronDown className="w-4 h-4 shrink-0 text-ink-muted transition group-hover/desc:text-brand" />
                  </button>
                ) : (
                  <div className="rounded-xl border border-line bg-surface-muted/60 p-4 relative">
                    <button
                      type="button"
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); setDescOpen(false); }}
                      aria-label="Collapse description"
                      className="absolute top-3 right-3 text-ink-muted hover:text-brand"
                    >
                      <ChevronDown className="w-4 h-4 rotate-180" />
                    </button>
                    <p className="text-sm leading-relaxed text-ink-secondary pr-6">{description}</p>
                    <Link
                      to={`/property/${p.slug}`}
                      className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand hover:text-brand-dark"
                    >
                      View all details <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-5">
              <ContactButtons links={directLinks} onContact={onContact} />
              <Link to={`/property/${p.slug}`} className="btn-outline btn-sm">View Details</Link>
              <button
                aria-label={isCmp ? "Remove from compare" : "Add to compare"}
                title={isCmp ? "Remove from compare" : "Add to compare"}
                onClick={onCmp}
                className={cn(
                  "ml-auto h-9 w-9 rounded-lg border flex items-center justify-center transition",
                  isCmp
                    ? "border-brand bg-brand-light text-brand"
                    : "border-line text-ink-secondary hover:border-brand hover:text-brand"
                )}
              >
                <Layers className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
        {contactModal}
      </motion.div>
    );
  }

  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ type: "spring", stiffness: 260, damping: 22 }}
      onMouseEnter={() => setHovered(p.id)}
      onMouseLeave={() => setHovered(null)}
      className={cn("card overflow-hidden group hover:shadow-pop transition-shadow flex flex-col h-full", className)}
    >
      <Link to={`/property/${p.slug}`} className="block flex flex-col flex-1">
        <div className="relative w-full aspect-[16/11] min-h-[180px] overflow-hidden bg-surface-muted shrink-0" style={{ aspectRatio: "16 / 11" }}>
          <img
            src={imgSrc}
            alt={p.title}
            loading="lazy"
            onError={(e) => { e.currentTarget.src = FALLBACK_PROPERTY_IMAGE; }}
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/35 to-transparent z-10" />
          {p.publicId && <IdChip id={p.publicId} />}

          {/* Purpose (Sell / Rent / Wanted) always sits top-left; possession
              status, when given, stacks underneath it. */}
          <div className="absolute top-3 left-3 z-10 flex flex-col items-start gap-1.5">
            <ListingPurposeTag listing={p} />
            {p.possessionStatus && (
              <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm backdrop-blur", statusTone)}>
                {p.possessionStatus}
              </span>
            )}
          </div>

          <button
            aria-label={isFav ? "Remove favorite" : "Save"}
            onClick={onFav}
            className="absolute top-3 right-3 h-9 w-9 rounded-full bg-white/95 shadow flex items-center justify-center transition hover:bg-white active:scale-95 z-10"
          >
            <Heart className={cn("w-4 h-4", isFav ? "fill-danger text-danger" : "text-ink-secondary")} />
          </button>
        </div>

        <div className="p-4 flex flex-1 flex-col justify-between">
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <div className="inline-flex items-baseline gap-1 whitespace-nowrap text-lg font-bold text-ink leading-none">
                <span>{priceDisplay.amount}</span>
                {priceDisplay.suffix && <span className="ml-1 text-ink-muted text-xs font-normal">{priceDisplay.suffix}</span>}
              </div>
              {p.rera && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-brand-accentDark">
                  <ShieldCheck className="w-3 h-3" /> RERA
                </span>
              )}
            </div>

            <h3 className="mt-2 font-semibold text-ink line-clamp-1 flex items-center gap-1.5 group-hover:text-brand transition">
              <span className="truncate">{p.title}</span>
              {p.verified && <ShieldCheck className="w-4 h-4 text-brand-accent shrink-0" aria-label="Verified" />}
            </h3>

            <div className="mt-1 text-xs text-ink-muted flex items-start gap-1">
              <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <CardLocation p={p} />
            </div>

            <div className="mt-3 flex items-center gap-4 text-xs text-ink-secondary">
              {p.bhk?.length ? (
                <span className="inline-flex items-center gap-1">
                  <BedDouble className="w-3.5 h-3.5 shrink-0" /> {p.bhk.join("/")} BHK
                </span>
              ) : null}
              {p.bathrooms ? (
                <span className="inline-flex items-center gap-1">
                  <Bath className="w-3.5 h-3.5 shrink-0" /> {p.bathrooms}
                </span>
              ) : null}
              {!compact && (p.areaMin || p.areaMax) ? (
                <span className="inline-flex items-center gap-1">
                  <Maximize2 className="w-3.5 h-3.5 shrink-0" /> {formatArea(p.areaMin, p.areaMax, p.areaUnit)}
                </span>
              ) : null}
            </div>
          </div>

          {/* Same expand-on-click description as the horizontal (/buy) card,
              so home-page cards carry the listing summary too. Collapsed it's
              a single truncated line, which keeps the fixed-height carousel
              cards aligned; expanding pushes only that card taller. */}
          <div className="mt-3 pt-2 border-t border-line/60">
            {!descOpen ? (
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setDescOpen(true); }}
                className="group/desc flex w-full items-center gap-1.5 text-left"
              >
                <span className="flex-1 truncate text-xs text-ink-secondary">{description}</span>
                <ChevronDown className="w-3.5 h-3.5 shrink-0 text-ink-muted transition group-hover/desc:text-brand" />
              </button>
            ) : (
              <div className="relative rounded-lg bg-surface-muted/60 p-2.5">
                <button
                  type="button"
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); setDescOpen(false); }}
                  aria-label="Collapse description"
                  className="absolute top-2 right-2 text-ink-muted hover:text-brand"
                >
                  <ChevronDown className="w-3.5 h-3.5 rotate-180" />
                </button>
                <p className="pr-5 text-xs leading-relaxed text-ink-secondary">{description}</p>
              </div>
            )}
          </div>

          <div className="mt-2 pt-2 border-t border-line/60 text-[11px] text-ink-muted inline-flex items-center gap-1">
            <Calendar className="w-3 h-3 shrink-0" />
            {formatPossession(p.possession, p.possessionStatus)}
          </div>
        </div>
      </Link>

      <div className="px-4 pb-4 flex items-center gap-2">
        <ContactButtons links={directLinks} onContact={onContact} stretch />
        <button
          aria-label={isCmp ? "Remove from compare" : "Add to compare"}
          title={isCmp ? "Remove from compare" : "Add to compare"}
          onClick={onCmp}
          className={cn(
            "h-9 w-9 rounded-lg border flex items-center justify-center transition",
            isCmp
              ? "border-brand bg-brand-light text-brand"
              : "border-line text-ink-secondary hover:border-brand hover:text-brand"
          )}
        >
          <Layers className="w-4 h-4" />
        </button>
      </div>
      {contactModal}
    </motion.div>
  );
}

/**
 * Direct Call (dialer) and WhatsApp (chat) links. "Contact" — the enquiry
 * form — only appears for a listing with no usable phone number.
 */
function ContactButtons({ links, onContact, stretch = false }) {
  const stop = (e) => e.stopPropagation();
  if (!links?.tel && !links?.whatsapp) {
    return <Button variant="primary" size="sm" className={stretch ? "flex-1" : undefined} onClick={onContact}>Contact</Button>;
  }
  return (
    <>
      {links.tel ? (
        <a href={links.tel} onClick={stop} className={cn("btn-primary btn-sm", stretch && "flex-1")}>
          <Phone className="h-3.5 w-3.5" /> Call
        </a>
      ) : (
        <Button variant="primary" size="sm" className={stretch ? "flex-1" : undefined} onClick={onContact}>Contact</Button>
      )}
      {links.whatsapp && (
        <a
          href={links.whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          onClick={stop}
          aria-label="Chat on WhatsApp"
          className={cn(
            "btn btn-sm border border-[#25D366] bg-white text-[#128C4A] hover:bg-[#25D366] hover:text-white",
            stretch && "flex-1"
          )}
        >
          <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
        </a>
      )}
    </>
  );
}

/**
 * Location line for a card. A Wanted post with several preferred locations
 * shows the first plus a "+N more" count (full list in the tooltip) so the
 * card keeps one line.
 */
function CardLocation({ p }) {
  const all = locationsOf(p);
  if (all.length < 2) return <BilingualJoin row={p} fields={["locality", "city"]} className="min-w-0" />;
  return (
    <span className="min-w-0" title={all.map((l) => formatLocation(l)).join(" · ")}>
      {formatLocation(all[0], { withDistrict: false })}
      <span className="font-semibold text-brand"> +{all.length - 1} more</span>
    </span>
  );
}

/** Public listing ID ("A0134"), bottom-left of the card photo. */
function IdChip({ id }) {
  return (
    <span className="absolute bottom-2.5 left-3 z-10 rounded-md bg-black/60 px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wide text-white backdrop-blur-sm">
      ID: {id}
    </span>
  );
}
