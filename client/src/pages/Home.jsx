import { useMemo } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BadgeCheck,
  Camera,
  CircleCheck,
  Handshake,
  IndianRupee,
  MapPin,
  MapPinned,
  Megaphone,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import Container from "../components/common/Container";
import HeroBannerSlider from "../components/common/HeroBannerSlider";
import HeroSearch from "../components/search/HeroSearch";
import RecommendedProjects from "../components/property/RecommendedProjects";
import HomeCarouselSection from "../components/common/HomeCarouselSection";
import HomeShorts from "../components/home/HomeShorts";
import Testimonials from "../components/home/Testimonials";
import PropertyCard from "../components/property/PropertyCard";
import ProductCard from "../components/property/ProductCard";
import ServiceCard from "../components/property/ServiceCard";
import { useAllProperties, useCatalogStatus } from "../hooks/useProperties";
import { useAllProducts, useAllServices } from "../hooks/useListings";
import { useHeroImages } from "../hooks/useMasterData";
import { topCities } from "../config/site";
import { useLocalStorage } from "../hooks/useLocalStorage";
import AdPopup from "../components/common/AdPopup";
import AdBanner from "../components/common/AdBanner";
import heroBg from "../assets/bg.webp";
import heroBg2 from "../assets/bg-2.webp";
import heroBg3 from "../assets/bg-3.webp";

const ownerBenefits = [
  { icon: IndianRupee, title: "Zero brokerage", desc: "List free. No commission on any deal you close." },
  { icon: BadgeCheck, title: "Verified enquiries", desc: "Every buyer is phone-verified before they reach you." },
  { icon: Users, title: "Statewide reach", desc: "Seen by buyers and tenants in all 38 districts." },
];

const ownerSteps = [
  { icon: Camera, label: "Add details & photos" },
  { icon: Megaphone, label: "We publish & promote" },
  { icon: Handshake, label: "Talk to genuine buyers" },
];

const ownerStats = [
  { value: "38", label: "Districts covered" },
  { value: "4 min", label: "Average time to list" },
  { value: "100%", label: "Free for owners" },
];

// The photo backgrounds here were Unsplash hotlinks sitting behind a heavy
// black scrim — a third-party dependency on every home-page render, for stock
// imagery that illustrated nothing. Dropped in favour of light cards where the
// icon carries the visual weight and each claim is backed by a concrete stat.
const features = [
  {
    icon: BadgeCheck,
    title: "Tamil Nadu focus",
    desc: "Curated for every district — from Chennai OMR to the Kanyakumari coast.",
    stat: "38 districts",
  },
  {
    icon: ShieldCheck,
    title: "RERA verified",
    desc: "Every new project shows its RERA registration and regulatory status upfront.",
    stat: "Checked on listing",
  },
  {
    icon: MapPinned,
    title: "Local agents",
    desc: "Direct contact with partners who know your street, not just your city.",
    stat: "Street-level knowledge",
  },
  {
    icon: Sparkles,
    title: "Zero brokerage",
    desc: "Owner-to-tenant listings with no middleman and no commission cut.",
    stat: "₹0 commission",
  },
];

export default function Home() {
  const [recent] = useLocalStorage("cholan.recent", []);
  const properties = useAllProperties();
  const products = useAllProducts();
  const services = useAllServices();
  const heroImages = useHeroImages([heroBg, heroBg2, heroBg3]);

  // Real per-district counts off the catalogue already loaded above, so the
  // pills never advertise inventory that isn't there. A city with nothing
  // listed is dropped from the row entirely rather than shown as an empty
  // entry point.
  //
  // While the catalogue is still loading every count is legitimately 0, so the
  // full list is held until it arrives — filtering on the empty first render
  // would flash the section blank and then pop the chips back in.
  const { loading: propertiesLoading } = useCatalogStatus("properties");

  const visibleCities = useMemo(() => {
    const counts = {};
    for (const p of properties || []) {
      if (p?.district) counts[p.district] = (counts[p.district] || 0) + 1;
    }
    return topCities
      .map((c) => ({ ...c, count: counts[c.district] || 0 }))
      .filter((c) => propertiesLoading || c.count > 0);
  }, [properties, propertiesLoading]);

  return (
    <>
      <AdPopup />
      <section className="relative text-ink -mt-[74px] overflow-hidden">
        <HeroBannerSlider images={heroImages} />

        {/* The banner image carries the message now — no overlaid copy. The
            heading stays for screen readers and search engines, and the
            spacer keeps the banner's height so the search card still
            overlaps its bottom edge. */}
        <h1 className="sr-only">Red House Properties — search properties across Tamil Nadu</h1>
        <div className="relative z-10 h-[320px] sm:h-[400px] lg:h-[510px]" aria-hidden="true" />

        <div className="pointer-events-none absolute inset-x-0 bottom-0">
          <svg
            viewBox="0 0 1440 60"
            preserveAspectRatio="none"
            className="block w-full h-[36px] sm:h-[48px] lg:h-[60px]"
            aria-hidden="true"
          >
            <path d="M0,60 C360,10 1080,10 1440,60 L1440,60 L0,60 Z" fill="#FFFFFF" />
          </svg>
        </div>
      </section>

      {/* z-20 (not z-10) so the search bar's open dropdowns paint above the
          listing cards below. `relative z-10` creates a stacking context, so
          the dropdown's own z-40 only ever competed *inside* this container —
          the later, un-z-indexed sibling sections still won, putting card
          controls (the favourite button) on top of the open menu. */}
      <Container className="relative z-20 -mt-24 sm:-mt-28 lg:-mt-32">
        <HeroSearch />
        <AdBanner />

        {!!recent?.length && (
          <div className="mt-5 flex items-center gap-2 flex-wrap justify-center text-sm">
            <span className="text-ink-muted">Recent searches:</span>
            {recent.slice(0, 3).map((r, i) => <Link key={i} to={r.to} className="chip">{r.label}</Link>)}
            <Link to="/buy" className="chip">View all searches</Link>
          </div>
        )}
      </Container>

      <div className="container-app grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px] gap-6 lg:gap-8">
        <div className="min-w-0">
          <RecommendedProjects />
        </div>
        <aside className="lg:sticky lg:top-24 h-max lg:mt-10 pt-10 lg:pt-0 space-y-4">
          <div className="card p-5 bg-gradient-to-br from-brand-accentLight to-brand-light overflow-hidden relative">
            <div
              className="absolute inset-0 opacity-25"
              style={{ backgroundImage: "url('https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=600&q=60')", backgroundSize: "cover", backgroundPosition: "center" }}
            />
            <div className="absolute inset-0 bg-gradient-to-r from-white/85 via-white/60 to-transparent" />
            <div className="relative">
              <div className="font-bold text-ink text-base">Sell or rent faster at the right price!</div>
              <div className="text-sm text-ink-secondary mt-1">List your property now</div>
              <Link to="/post-property" className="btn-primary btn-md mt-4 inline-flex">Post Property, It&apos;s FREE</Link>
            </div>
          </div>
        </aside>
      </div>

      <div className="container-app">
        <HomeShorts />

        <HomeCarouselSection
          title="Property Listing"
          subtitle="Fresh buy &amp; rent listings across Tamil Nadu"
          viewAllLink="/buy"
          items={properties.slice(0, 10)}
          renderItem={(p) => <div className="w-[280px] max-w-[300px] flex h-full"><PropertyCard property={p} compact className="w-full" /></div>}
        />

        <HomeCarouselSection
          title="Service Listing"
          subtitle="Interior design, cleaning, legal, packers &amp; movers, and more"
          viewAllLink="/services"
          items={services.slice(0, 10)}
          renderItem={(s) => <div className="w-[240px] sm:w-[260px] flex h-full"><ServiceCard service={s} className="w-full" /></div>}
        />

        <HomeCarouselSection
          title="Product Listing"
          subtitle="Furniture, appliances, and building materials for your new home"
          viewAllLink="/products"
          items={products.slice(0, 10)}
          renderItem={(p) => <div className="w-[220px] sm:w-[240px] flex h-full"><ProductCard product={p} className="w-full" /></div>}
        />
      </div>

      {/* Hidden entirely when no city has listings — an "Explore by City"
          heading over an empty row is worse than no section. */}
      {visibleCities.length > 0 && (
      <section className="container-app py-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-ink md:text-3xl">Explore Tamil Nadu by City</h2>
            <p className="mt-1.5 text-sm text-ink-secondary">
              {/* Counting what is actually rendered: the old copy hardcoded
                  "10 top cities", which stops being true once a city drops out. */}
              {visibleCities.length} {visibleCities.length === 1 ? "city" : "cities"} with live
              listings. Every district covered.
            </p>
          </div>
          <Link
            to="/buy"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-brand-dark transition"
          >
            Browse all districts
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {/* Chips rather than photo cards: ten 4:3 images pushed the rest of the
            page below the fold and the photography carried no information the
            label didn't. The count is the useful signal, so it leads. Only
            cities with live listings appear — see visibleCities above. */}
        <ul className="mt-6 flex flex-wrap gap-2.5">
          {visibleCities.map((c) => {
            const count = c.count;
            return (
              <li key={c.slug}>
                <Link
                  to={`/buy?district=${encodeURIComponent(c.district)}`}
                  aria-label={
                    count
                      ? `${c.name} — ${count.toLocaleString("en-IN")} properties`
                      : `Browse properties in ${c.name}`
                  }
                  className="group inline-flex items-center gap-2.5 rounded-full border border-line bg-white py-2 pl-4 pr-2.5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-brand hover:bg-brand hover:shadow-pop focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
                >
                  <MapPin
                    className="h-4 w-4 shrink-0 text-brand transition-colors group-hover:text-white"
                    aria-hidden="true"
                  />
                  <span className="text-sm font-semibold text-ink transition-colors group-hover:text-white">
                    {c.name}
                  </span>
                  {count > 0 && (
                    <span
                      aria-hidden="true"
                      className="rounded-full bg-brand-light px-2 py-0.5 text-xs font-semibold tabular-nums text-brand-dark transition-colors group-hover:bg-white/20 group-hover:text-white"
                    >
                      {count.toLocaleString("en-IN")}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
      )}

      {/* ── WHY RED HOUSE ─────────────────────────────────────────────────
          Split layout: the argument on the left (sticky on desktop so it
          stays in view while the proof points scroll past), four numbered
          proof points on the right. Numbering + a stat footer per card reads
          as evidence rather than a generic icon grid. */}
      <section className="border-y border-line bg-surface-muted py-16 md:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-5 lg:sticky lg:top-28 lg:self-start">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Why Red House</p>
              <h2 className="mt-3 text-3xl font-extrabold leading-tight tracking-tight text-ink md:text-4xl">
                Built for Tamil Nadu,
                <span className="block text-brand">not adapted for it.</span>
              </h2>
              <p className="mt-4 max-w-md text-base leading-relaxed text-ink-secondary">
                Every listing, locality and channel partner on the platform is here because it
                belongs to this state &mdash; not because a national database happened to cover it.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to="/buy" className="btn-primary btn-md inline-flex items-center gap-2">
                  Browse properties
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/about"
                  className="inline-flex h-10 items-center rounded-lg px-4 text-sm font-semibold text-ink-secondary transition hover:bg-white hover:text-ink"
                >
                  About us
                </Link>
              </div>
            </div>

            <ol className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:col-span-7">
              {features.map(({ icon: Icon, title, desc, stat }, i) => (
                <li key={title} className="group flex flex-col bg-white p-6 transition-colors duration-200 hover:bg-brand-light/40 md:p-7">
                  <div className="flex items-start justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-light text-brand transition-colors duration-200 group-hover:bg-brand group-hover:text-white">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <span className="text-sm font-bold tabular-nums text-ink-muted/60" aria-hidden="true">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                  </div>
                  <h3 className="mt-5 text-lg font-bold text-ink">{title}</h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-secondary">{desc}</p>
                  <p className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-brand">
                    <CircleCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    {stat}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </Container>
      </section>

      <Testimonials />

      {/* ── OWNER CTA ─────────────────────────────────────────────────────
          Brand panel with the pitch + benefits on the left and a solid white
          "how it works" card on the right. The white card gives the primary
          action the highest contrast on the page; the steps are joined by a
          rail so they read as a sequence, not a list. */}
      <section className="container-app pb-16 md:pb-20">
        <div className="relative overflow-hidden rounded-3xl bg-brand-gradient text-white shadow-hero">
          <div className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-brand-accent/25 blur-3xl" />

          <div className="relative grid items-center gap-10 p-8 md:p-12 lg:grid-cols-12 lg:gap-14 lg:p-14">
            <div className="lg:col-span-7">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/70">For property owners</p>
              <h2 className="mt-3 text-3xl font-extrabold leading-tight tracking-tight text-white md:text-[2.75rem]">
                Own a property in Tamil Nadu?
              </h2>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-white/80 md:text-lg">
                List it free and reach thousands of buyers and tenants across the state &mdash;
                without paying a rupee in brokerage.
              </p>

              <ul className="mt-8 space-y-4">
                {ownerBenefits.map(({ icon: Icon, title, desc }) => (
                  <li key={title} className="flex gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="text-[15px] font-bold text-white">{title}</h3>
                      <p className="mt-0.5 text-sm leading-relaxed text-white/70">{desc}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl bg-white p-6 text-ink shadow-2xl md:p-8">
                <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-ink-muted">How it works</h3>
                <ol className="relative mt-6 space-y-6">
                  <span className="absolute bottom-4 left-[19px] top-4 w-px bg-line" aria-hidden="true" />
                  {ownerSteps.map(({ icon: Icon, label }, i) => (
                    <li key={label} className="relative flex items-center gap-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-light text-brand ring-4 ring-white">
                        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                      </div>
                      <div>
                        <span className="block text-[11px] font-bold uppercase tracking-wide text-brand">Step {i + 1}</span>
                        <span className="block text-[15px] font-semibold text-ink">{label}</span>
                      </div>
                    </li>
                  ))}
                </ol>

                <Link
                  to="/post-property"
                  className="btn-accent btn-lg mt-8 w-full justify-center shadow-lg transition hover:-translate-y-0.5"
                >
                  Post Property &mdash; FREE
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-ink-muted">
                  <CircleCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  No credit card. Live in under 5 minutes.
                </p>
              </div>
            </div>
          </div>

          <div className="relative border-t border-white/15 bg-black/10">
            <dl className="grid grid-cols-3 divide-x divide-white/15">
              {ownerStats.map(({ value, label }) => (
                <div key={label} className="px-4 py-5 text-center md:py-6">
                  <dt className="sr-only">{label}</dt>
                  <dd>
                    <span className="block text-2xl font-extrabold tabular-nums md:text-3xl">{value}</span>
                    <span className="mt-1 block text-[11px] font-medium uppercase tracking-wide text-white/60 md:text-xs">
                      {label}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>
    </>
  );
}
