import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BadgeCheck, MapPin, Star } from "lucide-react";
import Container from "../common/Container";

/**
 * Home-page customer stories.
 *
 * One story at a time, told properly: a headline outcome, the customer's own
 * words, and the numbers behind it. A selector lists every customer so the
 * reader can move between stories at their own pace — nothing auto-scrolls.
 */
const STORIES = [
  {
    name: "Ramya S.",
    role: "Home buyer",
    city: "Chennai",
    property: "2 BHK apartment, Adyar",
    headline: "Our first home, found in two weeks.",
    quote:
      "We had been searching for months across three different portals. On Red House every project showed its RERA number upfront, so we could shortlist with confidence and booked our flat in Adyar within two weeks.",
    metrics: [
      { value: "14 days", label: "Search to booking" },
      { value: "3", label: "Projects shortlisted" },
      { value: "RERA", label: "Verified project" },
    ],
  },
  {
    name: "Balaji R.",
    role: "Seller",
    city: "Coimbatore",
    property: "3 BHK apartment, RS Puram",
    headline: "Sold in 18 days, at my asking price.",
    quote:
      "The local channel partner knew RS Puram street by street and brought only serious buyers to the door. We closed at the price I listed — no haggling over brokerage, no hidden charges.",
    metrics: [
      { value: "18 days", label: "Listing to sale" },
      { value: "27", label: "Verified enquiries" },
      { value: "100%", label: "Of asking price" },
    ],
  },
  {
    name: "Karthik M.",
    role: "Tenant",
    city: "Madurai",
    property: "2 BHK rental, Anna Nagar",
    headline: "Rented straight from the owner. Zero brokerage.",
    quote:
      "We spoke directly with the owner of an Anna Nagar flat, visited the same evening and moved in ten days later. Not paying a broker's month of rent saved us close to forty thousand rupees.",
    metrics: [
      { value: "₹40k", label: "Saved on brokerage" },
      { value: "10 days", label: "Enquiry to move-in" },
      { value: "Direct", label: "Owner contact" },
    ],
  },
  {
    name: "Meena K.",
    role: "Plot buyer",
    city: "Tiruchirappalli",
    property: "DTCP plot, Srirangam",
    headline: "Side-by-side comparison made the decision easy.",
    quote:
      "I compared three Srirangam plots on price per sq.ft, approvals and road access on a single screen. It saved us weekends of site visits, and we only travelled to see the one we finally bought.",
    metrics: [
      { value: "3", label: "Plots compared" },
      { value: "1", label: "Site visit needed" },
      { value: "DTCP", label: "Approved layout" },
    ],
  },
  {
    name: "Suresh V.",
    role: "Owner",
    city: "Vellore",
    property: "Residential plot, Katpadi",
    headline: "Twelve qualified enquiries in the first week.",
    quote:
      "Listing my plot took under five minutes and cost nothing. Every caller had already been phone-verified, so I spent my time talking to genuine buyers instead of filtering out time-pass calls.",
    metrics: [
      { value: "12", label: "Enquiries in week one" },
      { value: "5 min", label: "Time to list" },
      { value: "₹0", label: "Listing fee" },
    ],
  },
  {
    name: "Divya P.",
    role: "Home buyer",
    city: "Salem",
    property: "Independent house, Fairlands",
    headline: "What we saw online is what we saw on site.",
    quote:
      "Photos, pricing and plot dimensions matched exactly when we visited. That kind of honesty is rare in this market — it's the reason we recommended Red House to two of our relatives.",
    metrics: [
      { value: "4", label: "Homes visited" },
      { value: "0", label: "Surprises on site" },
      { value: "5 / 5", label: "Rating given" },
    ],
  },
];

const SUMMARY = [
  { value: "4.8", suffix: "/5", label: "Average rating" },
  { value: "12,000+", label: "Deals closed" },
  { value: "38", label: "Districts served" },
];

function initials(name) {
  return name
    .split(/\s+/)
    .map((p) => p.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function Stars({ className = "h-4 w-4" }) {
  return (
    <span className="flex gap-0.5 text-amber-400" aria-label="Rated 5 out of 5">
      {[...Array(5)].map((_, n) => (
        <Star key={n} className={`${className} fill-amber-400`} aria-hidden="true" />
      ))}
    </span>
  );
}

export default function Testimonials() {
  const [active, setActive] = useState(0);
  const tabRefs = useRef([]);
  const story = STORIES[active];
  const count = STORIES.length;

  const go = (i, focus = false) => {
    const next = (i + count) % count;
    setActive(next);
    if (focus) tabRefs.current[next]?.focus();
  };

  // Roving tabindex per the WAI-ARIA tabs pattern: arrows move between
  // customers, Home/End jump to the ends.
  const onKeyDown = (e) => {
    const map = { ArrowDown: active + 1, ArrowRight: active + 1, ArrowUp: active - 1, ArrowLeft: active - 1, Home: 0, End: count - 1 };
    if (e.key in map) {
      e.preventDefault();
      go(map[e.key], true);
    }
  };

  return (
    <section className="py-16 md:py-24" aria-labelledby="stories-heading">
      <Container>
        {/* Header */}
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Customer stories</p>
            <h2 id="stories-heading" className="mt-3 text-3xl font-extrabold leading-tight tracking-tight text-ink md:text-4xl">
              Trusted by families across Tamil Nadu
            </h2>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-ink-secondary">
              Buyers, sellers, owners and tenants on what changed when they moved their search to Red House.
            </p>
          </div>

          <dl className="grid grid-cols-3 gap-6 lg:col-span-5 lg:justify-items-end">
            {SUMMARY.map(({ value, suffix, label }) => (
              <div key={label} className="lg:text-right">
                <dt className="text-xs font-medium text-ink-muted">{label}</dt>
                <dd className="mt-1 text-2xl font-extrabold tabular-nums tracking-tight text-ink md:text-3xl">
                  {value}
                  {suffix && <span className="text-base font-semibold text-ink-muted">{suffix}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Story panel */}
        <div className="mt-10 overflow-hidden rounded-3xl border border-line bg-white shadow-card lg:grid lg:grid-cols-12">
          {/* Customer selector */}
          <div
            role="tablist"
            aria-label="Choose a customer story"
            aria-orientation="vertical"
            onKeyDown={onKeyDown}
            className="flex gap-2 overflow-x-auto border-b border-line bg-surface-muted/70 p-3 lg:col-span-4 lg:flex-col lg:gap-1 lg:overflow-visible lg:border-b-0 lg:border-r lg:p-4"
          >
            {STORIES.map((s, i) => {
              const selected = i === active;
              return (
                <button
                  key={s.name}
                  ref={(el) => (tabRefs.current[i] = el)}
                  role="tab"
                  id={`story-tab-${i}`}
                  aria-selected={selected}
                  aria-controls="story-panel"
                  tabIndex={selected ? 0 : -1}
                  onClick={() => go(i)}
                  className={`group relative flex shrink-0 items-center gap-3 rounded-xl px-3 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand lg:w-full ${
                    selected ? "bg-white shadow-sm ring-1 ring-line" : "hover:bg-white/70"
                  }`}
                >
                  <span
                    className={`absolute inset-y-3 left-0 hidden w-[3px] rounded-full lg:block ${selected ? "bg-brand" : "bg-transparent"}`}
                    aria-hidden="true"
                  />
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold transition-colors ${
                      selected ? "bg-brand text-white" : "bg-white text-ink-secondary ring-1 ring-line"
                    }`}
                    aria-hidden="true"
                  >
                    {initials(s.name)}
                  </span>
                  <span className="min-w-0">
                    <span className={`block truncate text-sm font-bold ${selected ? "text-ink" : "text-ink-secondary"}`}>{s.name}</span>
                    <span className="block truncate text-xs text-ink-muted">
                      {s.role} · {s.city}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active story */}
          <div
            role="tabpanel"
            id="story-panel"
            aria-labelledby={`story-tab-${active}`}
            className="flex flex-col p-7 md:p-10 lg:col-span-8 lg:p-12"
          >
            <div key={active} className="flex flex-1 flex-col animate-fade-up motion-reduce:animate-none">
              <div className="flex flex-wrap items-center gap-3">
                <Stars />
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                  <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Verified {s_role(story.role)}
                </span>
              </div>

              <h3 className="mt-6 text-2xl font-extrabold leading-snug tracking-tight text-ink md:text-[1.75rem]">
                {story.headline}
              </h3>
              <blockquote className="mt-4 max-w-2xl text-base leading-relaxed text-ink-secondary md:text-lg">
                &ldquo;{story.quote}&rdquo;
              </blockquote>

              <dl className="mt-8 grid grid-cols-3 divide-x divide-line rounded-2xl border border-line">
                {story.metrics.map(({ value, label }) => (
                  <div key={label} className="px-4 py-4 md:px-6">
                    <dt className="text-[11px] font-medium uppercase tracking-wide text-ink-muted md:text-xs">{label}</dt>
                    <dd className="mt-1 text-lg font-extrabold tabular-nums text-ink md:text-2xl">{value}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-light text-sm font-bold text-brand-dark" aria-hidden="true">
                    {initials(story.name)}
                  </span>
                  <div>
                    <p className="text-sm font-bold text-ink">
                      {story.name} <span className="font-medium text-ink-muted">· {story.role}</span>
                    </p>
                    <p className="flex items-center gap-1 text-xs text-ink-muted">
                      <MapPin className="h-3 w-3" aria-hidden="true" />
                      {story.property}, {story.city}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold tabular-nums text-ink-muted" aria-live="polite">
                    {String(active + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
                  </span>
                  <button
                    type="button"
                    onClick={() => go(active - 1)}
                    aria-label="Previous story"
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-line text-ink-secondary transition hover:border-brand hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => go(active + 1)}
                    aria-label="Next story"
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-brand text-white transition hover:bg-brand-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}

/** "Home buyer" → "buyer", "Plot buyer" → "buyer", "Owner" → "owner". */
function s_role(role) {
  return role.split(" ").pop().toLowerCase();
}
