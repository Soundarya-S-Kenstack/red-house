import { Link, useParams } from "react-router-dom";
import { Check, ChevronRight, MapPin, MessageCircle, Phone, Share2, Tag } from "lucide-react";
import Container from "../components/common/Container";
import Button from "../components/common/Button";
import Badge from "../components/common/Badge";
import EmptyState from "../components/common/EmptyState";
import ListingPartnerCard from "../components/agent/ListingPartnerCard";
import { useProduct } from "../hooks/useListings";
import { formatINR, listingContactLinks } from "../lib/format";
import { useUiStore } from "../store/useUiStore";
import { shareLink } from "../lib/share";
import { BilingualField, BilingualJoin } from "../components/common/Bilingual";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function ProductDetails() {
  const { slug } = useParams();
  const p = useProduct(slug);
  useDocumentTitle(p === null ? "Product Not Found" : p?.title);
  const toast = useUiStore((s) => s.showToast);

  const share = () => shareLink({ title: p?.title, toast });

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
        <EmptyState title="Product not found" description="This listing may have been removed." action={<Link to="/products" className="btn-primary btn-md">Browse Products</Link>} />
      </Container>
    );
  }

  // Set only when a Super Admin posted this for a customer.
  const contact = listingContactLinks(p);
  return (
    <div className="bg-surface-muted/40 pb-20">
      <Container className="pt-5">
        <nav className="flex flex-wrap items-center gap-1 text-sm text-ink-secondary">
          <Link to="/" className="hover:text-brand">Home</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <Link to="/products" className="hover:text-brand">Products</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-ink">{p.title}</span>
        </nav>
      </Container>

      <Container className="mt-3 grid grid-cols-1 items-start gap-5 sm:mt-4 sm:gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4 sm:space-y-6">
          <section className="card p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral">{p.condition}</Badge>
              {p.category && (
                <Badge tone="accent" icon={<Tag className="w-3 h-3" />}>
                  <BilingualField row={p} field={p.subcategory ? "subcategory" : "category"} inline />
                </Badge>
              )}
            </div>
            <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <h1 className="text-2xl font-bold text-ink md:text-3xl">{p.title}</h1>
                {p.publicId && <p className="mt-0.5 text-xs font-mono text-ink-muted">ID: {p.publicId}</p>}
                {p.brand && <div className="mt-1 text-sm text-ink-secondary">Brand: {p.brand}</div>}
              </div>
              <Button variant="outline" size="sm" leftIcon={<Share2 className="h-4 w-4" />} onClick={share}>Share</Button>
            </div>
            <div className="mt-5 flex items-center gap-3">
              <div className="text-3xl font-bold text-brand-accentDark">{formatINR(p.discountPrice ?? p.price)}</div>
              {p.discountPrice && p.price && p.discountPrice < p.price && (
                <div className="text-base text-ink-muted line-through">{formatINR(p.price)}</div>
              )}
              <div className="text-sm text-ink-muted">
                / <BilingualField row={p} field="unit" inline />
              </div>
            </div>
          </section>

          {p.images?.length > 0 && (
            <section className="card p-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {p.images.map((img, i) => (
                  <img key={i} src={img} alt={`${p.title} — photo ${i + 1}`} className="w-full aspect-square object-cover rounded-lg" />
                ))}
              </div>
            </section>
          )}

          <section className="card p-4 sm:p-5">
            <h2 className="text-lg font-bold text-ink">Description</h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-secondary">{p.description || "No description provided."}</p>
          </section>

          {p.items?.length > 0 && (
            <section className="card p-4 sm:p-5">
              <h2 className="mb-4 text-lg font-bold text-ink">Products</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {p.items.map((item) => (
                  <div key={item.id} className="rounded-xl border border-line p-4">
                    <div className="font-semibold text-ink">{item.name}</div>
                    {item.price > 0 && (
                      <div className="mt-1 text-xl font-bold text-brand-accentDark">{formatINR(item.price)}</div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {p.features?.length > 0 && (
            <section className="card p-4 sm:p-5">
              <h2 className="mb-3 text-lg font-bold text-ink">Specifications</h2>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                {p.features.map((f, i) => (
                  <div key={i} className="flex items-center justify-between border-b border-line pb-2">
                    <dt className="text-ink-muted">{f.key}</dt>
                    <dd className="font-medium text-ink flex items-center gap-1"><Check className="w-3.5 h-3.5 text-success" />{f.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {(p.district || p.city) && (
            <section className="card p-4 sm:p-5">
              <h2 className="mb-2 text-lg font-bold text-ink">Location</h2>
              <div className="flex items-start gap-2 text-sm text-ink-secondary">
                <MapPin className="w-4 h-4 shrink-0 mt-0.5" />
                <BilingualJoin row={p} fields={["locality", "city", "district"]} className="min-w-0" />
              </div>
            </section>
          )}
        </div>

        <aside className="h-max space-y-4 lg:sticky lg:top-24">
          <div className="card p-4 sm:p-5">
            <div className="text-xs uppercase tracking-wide text-ink-muted">Price</div>
            <div className="mt-1 text-2xl font-extrabold text-ink">{formatINR(p.discountPrice ?? p.price)}</div>
            {/* Products aren't supported by POST /enquiries (listingType is
                property|project only), so route to the contact form with the
                product prefilled rather than fake a lead submission. */}
            {contact.tel ? (
              <div className="mt-4 space-y-2.5">
                <a href={contact.tel} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-bold text-white hover:bg-brand-dark hover:text-white transition">
                  <Phone className="h-4 w-4" /> Call
                </a>
                <a href={contact.whatsapp} target="_blank" rel="noopener noreferrer" className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#25D366] bg-white px-5 py-3 text-sm font-bold text-[#128C4A] hover:bg-[#25D366] hover:text-white transition">
                  <MessageCircle className="h-4 w-4" /> WhatsApp
                </a>
              </div>
            ) : (
              <Link
                to={`/contact?subject=${encodeURIComponent(`Product enquiry: ${p.title}`)}`}
                className="mt-4 flex w-full items-center justify-center rounded-xl bg-brand px-5 py-3 text-sm font-bold text-white hover:bg-brand-dark hover:text-white transition"
              >
                Contact Seller
              </Link>
            )}
          </div>
          <ListingPartnerCard agentId={p.agentId} />
        </aside>
      </Container>
    </div>
  );
}
