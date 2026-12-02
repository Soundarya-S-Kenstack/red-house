import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api";
import { cn } from "../../lib/cn";
import { partnerMenu } from "../../lib/partnerMenu";
import { useUiStore } from "../../store/useUiStore";

/**
 * Channel Partner home grid — the eight partner options as big bilingual
 * tiles, two per row, so the panel works one-handed on a phone. The list
 * lives in lib/partnerMenu.js and is shared with the desktop sidebar.
 */

export default function AgentOfferings() {
  const [agentId, setAgentId] = useState(null);

  useEffect(() => {
    api.get("/agents/me").then((d) => setAgentId(d?.id ?? null)).catch(() => setAgentId(null));
  }, []);

  // "Website" is the partner's public profile page — their mini-site.
  const tiles = partnerMenu(agentId);
  const openAgentPost = useUiStore((s) => s.openAgentPost);

  return (
    <div className="space-y-4">
      <h1 className="sr-only">Channel Partner home</h1>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {tiles.map((t) => {
          const Icon = t.icon;
          return (
            <Link
              key={t.key}
              to={t.to}
              // "Posting" opens the listing-type chooser modal (AgentShell).
              onClick={t.key === "post" ? (e) => { e.preventDefault(); openAgentPost(); } : undefined}
              className="flex min-h-[132px] sm:min-h-[160px] flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-line bg-white p-4 text-center shadow-sm transition hover:border-blue-400 hover:shadow-md active:scale-[0.98]"
            >
              <span className={cn("flex h-12 w-12 items-center justify-center rounded-xl", t.tone)}>
                <Icon className="h-6 w-6" strokeWidth={2} />
              </span>
              <span className="leading-tight">
                <span className="block text-lg sm:text-xl font-bold text-ink">{t.label}</span>
                <span lang="ta" className="block mt-0.5 text-sm font-semibold text-ink-secondary">{t.ta}</span>
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
