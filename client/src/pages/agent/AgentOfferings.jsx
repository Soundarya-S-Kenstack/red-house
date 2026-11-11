import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Building2, LayoutGrid, Boxes, Wrench,
  Home as HomeIcon, Calculator, Compass, Settings, UserCircle,
} from "lucide-react";
import { api } from "../../lib/api";

const BASE_TILES = [
  { to: "/agent/listings/properties", label: "Properties", icon: Building2 },
  { to: "/agent/listings/projects",   label: "Projects",   icon: LayoutGrid },
  { to: "/agent/listings/products",   label: "Products",   icon: Boxes },
  { to: "/agent/listings/services",   label: "Services",   icon: Wrench },
  { to: "/agent",                     label: "Dashboard",  icon: HomeIcon },
  { to: "/agent/emi-calculator",      label: "EMI Calculator", icon: Calculator },
  { to: "/agent/compass",             label: "Compass",    icon: Compass },
  { to: "/agent/settings",            label: "Settings",   icon: Settings },
];

export default function AgentOfferings() {
  const [agentId, setAgentId] = useState(null);

  useEffect(() => {
    api.get("/agents/me").then((d) => setAgentId(d?.id ?? null)).catch(() => setAgentId(null));
  }, []);

  const tiles = [
    ...BASE_TILES,
    { to: agentId ? `/agents/${agentId}` : "/agent/settings", label: "Agent Profile", icon: UserCircle },
  ];

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-ink">What are you offering?</h1>

      <div className="h-[80vh] grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">
        {tiles.map((t) => {
          const Icon = t.icon;
          return (
            <Link
              key={t.label}
              to={t.to}
              className="flex flex-col items-center justify-center gap-3 rounded-xl border border-line bg-white p-6 text-center hover:border-blue-300 hover:shadow-sm transition"
            >
              <Icon className="w-8 h-8 text-ink" strokeWidth={1.5} />
              <span className="text-xl sm:text-2xl font-semibold text-ink">{t.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
