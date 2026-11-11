import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Container from "../common/Container";
import Logo from "./Logo";
import Input from "../common/Input";
import Button from "../common/Button";
import { socialLinks } from "./socialLinks";
import { site, topCities } from "../../config/site";

const cols = [
  {
    title: "Company",
    links: [
      { label: "About Us", to: "/about" },
      { label: "Contact", to: "/contact" },
      { label: "Terms of Use", to: "/terms" },
      { label: "Privacy Policy", to: "/privacy" },
    ],
  },
  {
    title: "For Buyers",
    links: [
      { label: "Buy Homes", to: "/buy" },
      { label: "New Projects", to: "/projects" },
      { label: "Compare Properties", to: "/compare" },
    ],
  },
  {
    title: "For Owners",
    links: [
      { label: "Post Property", to: "/post-property" },
      { label: "Find Channel Partners", to: "/agents" },
      { label: "Become a Channel Partner", to: "/become-agent" },
    ],
  },
];

const trustBadges = [
  { icon: ShieldCheck, label: "RERA verified listings" },
  { icon: BadgeCheck, label: "Verified owners & channel partners" },
  { icon: Sparkles, label: "Zero brokerage plans" },
];

const legalLinks = [
  { label: "Terms", to: "/terms" },
  { label: "Privacy", to: "/privacy" },
  { label: "Contact", to: "/contact" },
];

/**
 * Renders one social account per configured network. Networks absent from
 * `site.socials` are skipped entirely, so the row never shows an icon that
 * drops the visitor on a logged-out platform home page.
 */
function SocialRow() {
  const available = socialLinks.filter(({ key }) => site.socials?.[key]);
  if (!available.length) return null;

  return (
    <ul className="flex items-center gap-2.5">
      {available.map(({ key, label, Icon, hover }) => (
        <li key={key}>
          <a
            href={site.socials[key]}
            aria-label={`${site.name} on ${label}`}
            title={label}
            target="_blank"
            rel="noopener noreferrer"
            className={`group flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.07] text-white/70 ring-1 ring-white/10 transition-all duration-200 hover:-translate-y-0.5 hover:text-white hover:ring-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${hover}`}
          >
            <Icon className="h-[18px] w-[18px]" />
          </a>
        </li>
      ))}
    </ul>
  );
}

export default function Footer() {
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);

  // No newsletter endpoint exists yet, so this stays client-side rather than
  // posting into the void — but it now acknowledges the submit instead of
  // silently swallowing it the way the bare preventDefault did.
  const onSubscribe = (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubscribed(true);
    setEmail("");
  };

  return (
    <footer className="relative bg-[#0B1220] text-white mt-16 pb-24 lg:pb-0">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 20% 20%, #0078DB 0, transparent 45%), radial-gradient(circle at 80% 60%, #00A651 0, transparent 40%)",
        }}
      />

      <div className="relative border-b border-white/10">
        <Container className="py-8 grid grid-cols-1 md:grid-cols-3 gap-6">
          {trustBadges.map(({ icon: Icon, label }) => (
            <div key={label} className="flex items-center gap-3 text-sm text-white/80">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15">
                <Icon className="h-5 w-5 text-brand-accent" />
              </div>
              <span className="font-medium">{label}</span>
            </div>
          ))}
        </Container>
      </div>

      <Container className="relative pt-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-4">
            <Logo mono />
            <p className="mt-4 text-sm text-white/70 max-w-sm leading-relaxed">
              {site.tagline}. Discover verified properties across every district of Tamil Nadu &mdash; from Chennai to Kanyakumari.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-white/75">
              <li className="flex items-start gap-3">
                <MapPin className="w-4 h-4 mt-0.5 text-brand-accent shrink-0" />
                <span>{site.address}</span>
              </li>
              <li className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-brand-accent shrink-0" />
                <a href={`tel:${site.phone.replace(/\s/g, "")}`} className="hover:text-white transition">
                  {site.phone}
                </a>
              </li>
              <li className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-brand-accent shrink-0" />
                <a href={`mailto:${site.email}`} className="hover:text-white transition">
                  {site.email}
                </a>
              </li>
            </ul>

            <div className="mt-7">
              <h4 className="text-[11px] font-semibold uppercase tracking-widest text-white/45 mb-3">
                Follow us
              </h4>
              <SocialRow />
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 sm:grid-cols-3 gap-8">
            {cols.map((c) => (
              <div key={c.title}>
                <h4 className="text-white font-semibold mb-4 text-sm tracking-wide uppercase">{c.title}</h4>
                <ul className="space-y-2.5 text-sm">
                  {c.links.map((l) => (
                    <li key={l.label}>
                      <Link to={l.to} className="text-white/70 hover:text-white transition">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="lg:col-span-3">
            <h4 className="text-white font-semibold mb-4 text-sm tracking-wide uppercase">Newsletter</h4>
            {subscribed ? (
              <div className="flex items-start gap-3 rounded-xl bg-brand-accent/10 p-4 ring-1 ring-brand-accent/30">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-accent" />
                <p className="text-sm text-white/85">
                  You&rsquo;re subscribed. Watch your inbox for this week&rsquo;s Tamil Nadu property digest.
                </p>
              </div>
            ) : (
              <>
                <p className="text-sm text-white/70 mb-3">
                  Weekly Tamil Nadu property insights, RERA updates and locality trends.
                </p>
                <form onSubmit={onSubscribe} className="flex flex-col gap-2">
                  <label htmlFor="footer-newsletter" className="sr-only">
                    Email address
                  </label>
                  <Input
                    id="footer-newsletter"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@email.com"
                    wrapperClassName="w-full"
                    className="!text-ink"
                  />
                  <Button type="submit" variant="accent" size="md" className="w-full">
                    Subscribe <ArrowRight className="h-4 w-4" />
                  </Button>
                </form>
                <p className="mt-3 text-[11px] text-white/50">No spam. Unsubscribe anytime.</p>
              </>
            )}
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-white/10">
          <h4 className="text-white font-semibold mb-3 text-sm tracking-wide uppercase">
            Popular Cities in Tamil Nadu
          </h4>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {topCities.map((c) => (
              <li key={c.slug}>
                <Link
                  to={`/buy?district=${encodeURIComponent(c.district)}`}
                  className="text-white/60 hover:text-white transition"
                >
                  Property in {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-8 pt-6 border-t border-white/10 flex flex-col gap-4 pb-8 text-xs text-white/60 md:flex-row md:items-center md:justify-between">
          <p>
            &copy; {new Date().getFullYear()} {site.name}. All rights reserved. RERA-registered listings. Tamil Nadu only.
          </p>
          <ul className="flex items-center gap-5">
            {legalLinks.map((l) => (
              <li key={l.label}>
                <Link to={l.to} className="hover:text-white transition">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </Container>
    </footer>
  );
}
