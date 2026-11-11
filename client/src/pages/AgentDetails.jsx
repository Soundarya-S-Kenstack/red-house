import { Link, useParams } from "react-router-dom";
import { Mail, MapPin, MessageCircle, Phone, QrCode, Star } from "lucide-react";
import Container from "../components/common/Container";
import Button from "../components/common/Button";
import EmptyState from "../components/common/EmptyState";
import ErrorState from "../components/common/ErrorState";
import Skeleton from "../components/common/Skeleton";
import Avatar from "../components/common/Avatar";
import PropertyCard from "../components/property/PropertyCard";
import ProductCard from "../components/property/ProductCard";
import ServiceCard from "../components/property/ServiceCard";
import { useAgent, useAllProjects, useAllProperties, useCatalogStatus } from "../hooks/useProperties";
import { useAllProducts, useAllServices } from "../hooks/useListings";
import Modal from "../components/common/Modal";
import { ProfileQrPanel } from "../components/agent/AgentProfileQr";
import { agentProfileUrl } from "../lib/agentProfile";
import { useMemo, useState } from "react";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

const ownedBy = (rows, agentId) => rows.filter((r) => String(r.agentId) === String(agentId));

export default function AgentDetails() {
  const { id } = useParams();
  const agent = useAgent(id);
  useDocumentTitle(agent === null ? "Channel Partner Not Found" : agent?.name);
  const props = useAllProperties();
  const projects = useAllProjects();
  const products = useAllProducts();
  const services = useAllServices();
  const { error, retry } = useCatalogStatus("agents");
  const listings = useMemo(() => ownedBy(props, id).slice(0, 12), [props, id]);
  const agentProjects = useMemo(() => ownedBy(projects, id), [projects, id]);
  const agentProducts = useMemo(() => ownedBy(products, id), [products, id]);
  const agentServices = useMemo(() => ownedBy(services, id), [services, id]);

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
    <Container className="py-8">
      <div className="card p-6 flex flex-col md:flex-row items-center gap-6">
        <Avatar src={agent.avatar} alt={agent.name} className="w-28 h-28 ring-4 ring-brand-light" />
        <div className="flex-1 text-center md:text-left">
          <div className="flex items-center justify-center md:justify-start gap-2">
            <h1 className="text-2xl font-bold">{agent.name}</h1>
            <button onClick={share} className="p-1.5 rounded-full hover:bg-[#25D366]/10 text-[#128C4A]" aria-label="Share profile on WhatsApp"><MessageCircle className="w-4 h-4" /></button>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-center md:justify-start gap-3 text-sm">
            <span className="inline-flex items-center gap-1 text-brand-accent"><Star className="w-4 h-4 fill-brand-accent" /> {agent.rating}</span>
            <span className="inline-flex items-center gap-1 text-ink-secondary"><MapPin className="w-4 h-4" /> {[...new Set([agent.city, agent.district].filter(Boolean))].join(", ") || "Tamil Nadu"}</span>
            <span className="text-ink-secondary">{agent.listings} listings · {agent.specialization}</span>
          </div>
          <p className="mt-3 text-sm text-ink-secondary">{agent.bio}</p>
        </div>
        <div className="flex flex-col gap-2 w-full md:w-auto">
          <a href={`tel:${agent.phone}`} className="btn-primary btn-md"><Phone className="w-4 h-4" /> {agent.phone}</a>
          <a href={`mailto:${agent.email}`} className="btn-outline btn-md"><Mail className="w-4 h-4" /> Email</a>
          <Button
            variant="outline"
            className="border-[#25D366] text-[#128C4A] hover:bg-[#25D366] hover:text-white"
            leftIcon={<MessageCircle className="w-4 h-4" />}
            onClick={share}
          >
            Share on WhatsApp
          </Button>
          <Button variant="outline" leftIcon={<QrCode className="w-4 h-4" />} onClick={() => setQrOpen(true)}>QR Code</Button>
        </div>
      </div>
      <Modal open={qrOpen} onClose={() => setQrOpen(false)} title="Profile QR Code" size="sm">
        <p className="text-sm text-ink-secondary mb-4 text-center">Scan to open {agent.name}&apos;s Red House profile.</p>
        <ProfileQrPanel agent={agent} showLinkActions={false} />
      </Modal>
      <h2 className="text-xl font-bold mt-8 mb-4">Listings by {agent.name}</h2>
      {listings.length ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {listings.map((p) => <PropertyCard key={p.id} property={p} compact />)}
        </div>
      ) : <EmptyState title="No listings" />}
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
    </Container>
  );
}
