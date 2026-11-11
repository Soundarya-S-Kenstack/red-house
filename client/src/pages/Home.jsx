import { useMemo } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BadgeCheck,
  Camera,
  CircleCheck,
  Handshake,
  Home as HomeIcon,
  IndianRupee,
  MapPin,
  MapPinned,
  Megaphone,
  Quote,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
} from "lucide-react";
import Container from "../components/common/Container";
import HeroBannerSlider from "../components/common/HeroBannerSlider";
import HeroSearch from "../components/search/HeroSearch";
import RecommendedProjects from "../components/property/RecommendedProjects";
import HomeCarouselSection from "../components/common/HomeCarouselSection";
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

const heroTrust = [
  { icon: HomeIcon, title: "Verified Listings", desc: "Quality you can trust" },
  { icon: MapPin, title: "Local Insights", desc: "Know your locality" },
  { icon: ShieldCheck, title: "Safe & Secure", desc: "Transparent deals" },
];

// Owner CTA panel. The benefits were previously one run-on sentence
// ("Zero brokerage, verified enquiries") that scanned as filler; split into
// discrete claims so each one registers.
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

// `role` and `city` were previously fused into one "Name, City" string, which
// gave the quote no attribution weight. Split so the card can show who the
// person is (buyer / seller / tenant) — the part that makes a review credible.
const testimonials = [
  { name: "Ramya", city: "Chennai", role: "Buyer", quote: "Found our first apartment in Adyar within 2 weeks. RERA verified — trust made easy." },
  { name: "Balaji", city: "Coimbatore", role: "Seller", quote: "Sold my flat in RS Puram in 18 days. Red House's local agent network is unbeatable." },
  { name: "Meena", city: "Trichy", role: "Buyer", quote: "Compare feature helped me shortlist 3 options in Srirangam. Clean UX." },
  { name: "Karthik", city: "Madurai", role: "Tenant", quote: "Zero brokerage plan saved us ₹40k on our Anna Nagar rental. Owner contacted directly." },
  { name: "Divya", city: "Salem", role: "Buyer", quote: "Filters actually match ground reality. Every listing had accurate photos and pricing." },
  { name: "Suresh", city: "Vellore", role: "Owner", quote: "Posted my plot listing free and got 12 qualified enquiries in a week. Highly recommend." },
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

        <Container className="relative z-10 pt-[132px] pb-40 lg:pt-[148px] lg:pb-48">
          <div className="max-w-2xl">
            {/* Tamil glyphs run wide: at the old 54px "பாக்கலாமா?" was ~390px
                and got clipped by the section's overflow-hidden on a 375px
                phone. 38px/46px keeps the word on one line down to 320px. */}
            <h1 className="font-extrabold text-[#042042] text-[38px] min-[400px]:text-[46px] sm:text-7xl lg:text-[88px] leading-[1.15] tracking-tight [text-shadow:4px_4px_0_rgba(0,120,219,0.35)] flex flex-col gap-3 sm:gap-4 lg:gap-5">
              <span className="block"># வீடு</span>
              <span className="block">பாக்கலாமா?</span>
            </h1>
            {/* The hero sits on an admin-uploaded photo, so the supporting copy
                gets its own frosted backdrop instead of relying on the image
                being light where the text lands. */}
            <p className="mt-5 inline-block rounded-full bg-white/80 px-3 py-1 text-sm sm:text-base font-medium text-ink-secondary backdrop-blur-sm">
              Search smarter across Tamil Nadu properties
            </p>

            <div className="mt-8 hidden sm:flex flex-wrap gap-3 sm:gap-4">
              {heroTrust.map(({ icon: Icon, title, desc }) => (
                <div key={title} className="flex items-center gap-3 rounded-full bg-white/80 py-1 pl-1 pr-4 shadow-card backdrop-blur-sm">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white ring-1 ring-line">
                    <Icon className="h-5 w-5 text-brand" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-ink leading-tight">{title}</div>
                    <div className="text-xs text-ink-secondary">{desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Container>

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

      <section className="bg-surface-muted py-16">
        <Container>
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-brand-light px-3 py-1 text-xs font-semibold uppercase tracking-wide text-brand-dark">
              <Sparkles className="h-3.5 w-3.5" />
              Why Red House
            </span>
            <h2 className="mt-4 text-2xl font-bold text-ink md:text-3xl">
              Built for Tamil Nadu, not adapted for it
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-secondary md:text-base">
              Every listing, locality and channel partner on the platform is here because it
              belongs to this state &mdash; not because a national database happened to cover it.
            </p>
          </div>

          <ul className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
            {features.map(({ icon: Icon, title, desc, stat }) => (
              <li
                key={title}
                className="group relative flex flex-col rounded-2xl border border-line bg-white p-6 shadow-card transition duration-200 hover:-translate-y-1 hover:border-brand/40 hover:shadow-pop"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-light text-brand transition-colors duration-200 group-hover:bg-brand group-hover:text-white">
                  <Icon className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-ink">{title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-secondary">{desc}</p>
                <p className="mt-4 border-t border-line pt-3 text-xs font-semibold uppercase tracking-wide text-brand">
                  {stat}
                </p>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <section className="overflow-hidden py-16">
        <div className="container-app">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-brand-accentLight px-3 py-1 text-xs font-semibold uppercase tracking-wide text-brand-accentDark">
              <Star className="h-3.5 w-3.5 fill-brand-accentDark" />
              Customer stories
            </span>
            <h2 className="mt-4 text-2xl font-bold text-ink md:text-3xl">What our customers say</h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-secondary md:text-base">
              Real buyers, sellers, owners and tenants across Tamil Nadu.
            </p>
          </div>

          <dl className="mx-auto mt-8 flex max-w-lg items-center justify-center divide-x divide-line rounded-xl border border-line bg-surface-muted">
            {[
              { value: "4.8/5", label: "Average rating" },
              { value: "12,000+", label: "Deals closed" },
              { value: "38", label: "Districts served" },
            ].map(({ value, label }) => (
              <div key={label} className="flex-1 px-4 py-3 text-center">
                <dt className="sr-only">{label}</dt>
                <dd>
                  <span className="block text-lg font-extrabold text-ink">{value}</span>
                  <span className="mt-0.5 block text-[11px] uppercase tracking-wide text-ink-muted">
                    {label}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {/* The edge masks fade to the section's own background. They were
            hardcoded `from-white`, so they showed as pale slabs whenever the
            surrounding surface was not pure white. */}
        <div className="relative mt-10">
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-surface to-transparent md:w-24" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-surface to-transparent md:w-24" />
          <div className="group flex overflow-hidden">
            {/* motion-reduce halts the scroll for users who ask the OS for less
                animation; the track then wraps so no quote is stranded. */}
            <ul className="flex shrink-0 animate-marquee gap-5 px-4 group-hover:[animation-play-state:paused] motion-reduce:animate-none motion-reduce:flex-wrap motion-reduce:justify-center">
              {[...testimonials, ...testimonials].map((t, i) => (
                <li
                  key={`${t.name}-${i}`}
                  aria-hidden={i >= testimonials.length}
                  className="w-[320px] shrink-0 md:w-[380px]"
                >
                  <figure className="flex h-full flex-col rounded-2xl border border-line bg-white p-6 shadow-card transition duration-200 hover:-translate-y-1 hover:shadow-pop">
                    <div className="flex items-center gap-0.5 text-brand-accent" aria-hidden="true">
                      {[...Array(5)].map((_, n) => (
                        <Star key={n} className="h-4 w-4 fill-brand-accent" />
                      ))}
                    </div>
                    <Quote className="mt-4 h-6 w-6 text-brand/20" aria-hidden="true" />
                    <blockquote className="mt-2 flex-1 text-sm leading-relaxed text-ink-secondary">
                      {t.quote}
                    </blockquote>
                    <figcaption className="mt-5 flex items-center gap-3 border-t border-line pt-4">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-light text-sm font-bold text-brand-dark">
                        {t.name.charAt(0)}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-ink">{t.name}</span>
                        <span className="block truncate text-xs text-ink-muted">
                          {t.role} &middot; {t.city}
                        </span>
                      </span>
                    </figcaption>
                  </figure>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="container-app pb-14">
        <div className="relative overflow-hidden rounded-2xl bg-brand-gradient text-white shadow-hero">
          <div className="pointer-events-none absolute -top-16 -right-10 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-16 -left-10 h-64 w-64 rounded-full bg-brand-accent/25 blur-3xl" />

          <div className="relative grid gap-10 p-8 md:p-12 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide backdrop-blur-sm ring-1 ring-white/25">
                <Sparkles className="h-3.5 w-3.5" />
                For Owners
              </div>
              <h2 className="mt-4 text-2xl font-extrabold leading-tight md:text-4xl">
                Own a property in Tamil Nadu?
              </h2>
              <p className="mt-3 max-w-xl text-base leading-relaxed text-white/80">
                List it free and reach thousands of buyers and tenants across the state &mdash;
                without paying a rupee in brokerage.
              </p>

              <ul className="mt-8 grid gap-5 sm:grid-cols-3">
                {ownerBenefits.map(({ icon: Icon, title, desc }) => (
                  <li key={title}>
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/20">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-3 text-sm font-semibold">{title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-white/70">{desc}</p>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-xl bg-white/10 p-6 ring-1 ring-white/20 backdrop-blur-sm">
                <h3 className="text-xs font-semibold uppercase tracking-widest text-white/60">
                  How it works
                </h3>
                <ol className="mt-4 space-y-4">
                  {ownerSteps.map(({ icon: Icon, label }, i) => (
                    <li key={label} className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/20">
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="text-sm font-medium">
                        <span className="text-white/50">{i + 1}.</span> {label}
                      </span>
                    </li>
                  ))}
                </ol>

                <Link
                  to="/post-property"
                  className="btn-accent btn-lg mt-6 w-full shadow-lg transition hover:-translate-y-0.5"
                >
                  Post Property &mdash; FREE
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-white/60">
                  <CircleCheck className="h-3.5 w-3.5" />
                  No credit card. Live in under 5 minutes.
                </p>
              </div>
            </div>
          </div>

          <div className="relative border-t border-white/15">
            <dl className="grid grid-cols-3 divide-x divide-white/15">
              {ownerStats.map(({ value, label }) => (
                <div key={label} className="px-4 py-5 text-center">
                  <dt className="sr-only">{label}</dt>
                  <dd>
                    <span className="block text-xl font-extrabold md:text-2xl">{value}</span>
                    <span className="mt-0.5 block text-[11px] uppercase tracking-wide text-white/60 md:text-xs">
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
