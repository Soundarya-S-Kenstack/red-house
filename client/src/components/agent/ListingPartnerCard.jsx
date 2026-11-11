import { Link } from "react-router-dom";
import Avatar from "../common/Avatar";
import { useAgent } from "../../hooks/useProperties";

/**
 * Sidebar card for the channel partner who posted a listing — shared by the
 * property/project, product and service detail pages. Renders nothing for
 * owner posts (no agentId) or while the partner is still loading.
 */
export default function ListingPartnerCard({ agentId }) {
  const agent = useAgent(agentId ?? null);
  if (!agent) return null;

  const place = [...new Set([agent.city, agent.district].filter(Boolean))].join(", ");
  const subtitle = [agent.agency, place].filter(Boolean).join(" - ");

  return (
    <div className="card p-5">
      <div className="text-xs uppercase tracking-wide text-ink-muted">Channel Partner</div>
      <div className="mt-3 flex items-center gap-3">
        <Avatar src={agent.avatar} alt={agent.name} className="h-14 w-14" />
        <div className="min-w-0">
          <div className="font-semibold">{agent.name}</div>
          {subtitle && <div className="text-xs text-ink-muted">{subtitle}</div>}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
        <div><div className="font-semibold text-ink">{agent.listings}</div><div className="text-ink-muted">Listings</div></div>
        <div><div className="font-semibold text-ink">{agent.rating}</div><div className="text-ink-muted">Rating</div></div>
        <div><div className="font-semibold text-ink">{agent.specialization}</div><div className="text-ink-muted">Focus</div></div>
      </div>
      <Link to={`/agents/${agent.id}`} className="btn-outline btn-sm mt-3 w-full">View Channel Partner Profile</Link>
    </div>
  );
}
