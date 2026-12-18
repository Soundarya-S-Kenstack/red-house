import { Link, useParams } from "react-router-dom";
import { Check, ChevronRight, Mail, MapPin, Phone, Share2, Star } from "lucide-react";
import Container from "../components/common/Container";
import Button from "../components/common/Button";
import Badge from "../components/common/Badge";
import PropertyGallery from "../components/property/PropertyGallery";
import EmptyState from "../components/common/EmptyState";
import ListingPartnerCard from "../components/agent/ListingPartnerCard";
import { useService } from "../hooks/useListings";
import { formatINR } from "../lib/format";
import { useUiStore } from "../store/useUiStore";
import { shareLink } from "../lib/share";
import { BilingualField, BilingualJoin } from "../components/common/Bilingual";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function ServiceDetails() {
  const { slug } = useParams();
  const s = useService(slug);
  useDocumentTitle(s === null ? "Service Not Found" : s?.businessName);
  const toast = useUiStore((st) => st.showToast);

  const share = () => shareLink({ title: s?.businessName, toast });

  if (s === undefined) {
    return (
      <Container className="py-16">
        <div className="animate-pulse space-y-4">
          <div className="h-6 w-1/3 bg-surface-muted rounded" />
          <div className="h-64 w-full bg-surface-muted rounded-xl" />
        </div>
      </Container>
    );
  }

  if (!s) {
    return (
      <Container className="py-16">
        <EmptyState title="Service not found" description="This listing may have been removed." action={<Link to="/services" className="btn-primary btn-md">Browse Services</Link>} />
      </Container>
    );
  }

  return (
    <div className="bg-surface-muted/40 pb-20">
      <Container className="pt-5">
        <nav className="flex flex-wrap items-center gap-1 text-sm text-ink-secondary">
          <Link to="/" className="hover:text-brand">Home</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <Link to="/services" className="hover:text-brand">Services</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-ink">{s.businessName}</span>
        </nav>
      </Container>

      <Container className="mt-3 grid grid-cols-1 items-start gap-5 sm:mt-4 sm:gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4 sm:space-y-6">
          <section className="card p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
              {s.category && (
                <Badge tone="accent">
                  <BilingualField row={s} field={s.subcategory ? "subcategory" : "category"} inline />
                </Badge>
              )}
              {s.yearsExperience && <Badge tone="success" icon={<Star className="w-3 h-3" />}>{s.yearsExperience}+ yrs experience</Badge>}
            </div>
            <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <h1 className="text-2xl font-bold text-ink md:text-3xl">{s.businessName}</h1>
                {s.publicId && <p className="mt-0.5 text-xs font-mono text-ink-muted">ID: {s.publicId}</p>}
                <div className="mt-2 inline-flex items-start gap-1.5 text-sm text-ink-secondary">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                  {s.locality || s.city || s.district
                    ? <BilingualJoin row={s} fields={["locality", "city", "district"]} className="min-w-0" />
                    : <span>Tamil Nadu</span>}
                </div>
              </div>
              <Button variant="outline" size="sm" leftIcon={<Share2 className="h-4 w-4" />} onClick={share}>Share</Button>
            </div>
          </section>

          {/* The poster's uploaded photos, same gallery + lightbox as a property. */}
          <PropertyGallery images={Array.isArray(s.images) ? s.images : []} title={s.businessName} />

          <section className="card p-4 sm:p-5">
            <h2 className="text-lg font-bold text-ink">About this service</h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-secondary">{s.description || "No description provided."}</p>
          </section>

          {s.features?.length > 0 && (
            <section className="card p-4 sm:p-5">
              <h2 className="mb-3 text-lg font-bold text-ink">Features</h2>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                {s.features.map((f, i) => (
                  <div key={i} className="flex items-center justify-between border-b border-line pb-2">
                    <dt className="text-ink-muted">{f.key}</dt>
                    <dd className="font-medium text-ink flex items-center gap-1"><Check className="w-3.5 h-3.5 text-success" />{f.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {s.pricingPlans?.length > 0 && (
            <section className="card p-4 sm:p-5">
              <h2 className="mb-4 text-lg font-bold text-ink">Pricing Plans</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {s.pricingPlans.map((plan) => (
                  <div key={plan.id} className="rounded-xl border border-line p-4">
                    <div className="font-semibold text-ink">{plan.name}</div>
                    <div className="mt-1 text-xl font-bold text-brand-accentDark">{formatINR(plan.price)}</div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="h-max space-y-4 lg:sticky lg:top-24">
          <div className="card p-4 sm:p-5">
            <div className="text-xs uppercase tracking-wide text-ink-muted">Contact</div>
            <div className="mt-3 space-y-2.5">
              {s.contactPhone && (
                <a href={`tel:${s.contactPhone}`} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-bold text-white hover:bg-brand-dark transition">
                  <Phone className="h-4 w-4" /> {s.contactPhone}
                </a>
              )}
              {s.contactEmail && (
                <a href={`mailto:${s.contactEmail}`} className="flex w-full items-center justify-center gap-2 rounded-xl border border-line px-5 py-3 text-sm font-bold text-ink hover:bg-surface-muted transition">
                  <Mail className="h-4 w-4" /> Email
                </a>
              )}
            </div>
          </div>
          <ListingPartnerCard agentId={s.agentId} />
        </aside>
      </Container>
    </div>
  );
}
