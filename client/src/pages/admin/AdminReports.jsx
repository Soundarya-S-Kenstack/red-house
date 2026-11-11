import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Building2, LayoutGrid, Boxes, Wrench, Download } from "lucide-react";
import { adminApi } from "../../lib/adminApi";
import { PageHeader, SectionHeader } from "../../components/admin/ui";
import { Donut, AreaChart } from "../../components/admin/Charts";

const KIND_META = {
  property: { label: "Properties", icon: Building2,  color: "#0F9D58" },
  project:  { label: "Projects",   icon: LayoutGrid, color: "#4285F4" },
  product:  { label: "Products",   icon: Boxes,      color: "#F4B400" },
  service:  { label: "Services",   icon: Wrench,     color: "#DB4437" },
};

/** Horizontal proportion bar for active / pending / rejected. */
function Distribution({ active, pending, rejected }) {
  const total = active + pending + rejected || 1;
  const seg = (n, cls) => n > 0 && <div className={cls} style={{ width: `${(n / total) * 100}%` }} title={`${n}`} />;
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-full bg-line">
      {seg(active, "bg-emerald-500")}
      {seg(pending, "bg-amber-400")}
      {seg(rejected, "bg-red-500")}
    </div>
  );
}

export default function AdminReports() {
  const [stats, setStats] = useState(undefined);

  useEffect(() => {
    adminApi.dashboard().then(setStats).catch(() => setStats(null));
  }, []);

  const exportCsv = () => {
    if (!stats) return;
    const rows = [["Type", "Total", "Active", "Pending", "Rejected"]];
    Object.entries(KIND_META).forEach(([k, m]) => {
      const c = stats.listings[k] || {};
      rows.push([m.label, c.total || 0, c.active || 0, c.pending || 0, c.rejected || 0]);
    });
    const csv = rows.map((r) => r.join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `redhouse-listings-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalListings = stats
    ? Object.values(stats.listings).reduce((s, c) => s + (c.total || 0), 0)
    : 0;

  // Mock 6-point history (dashboard has no real backend history yet).
  const history = [
    { label: "Wk 1", value: Math.max(0, totalListings - 22) },
    { label: "Wk 2", value: Math.max(0, totalListings - 18) },
    { label: "Wk 3", value: Math.max(0, totalListings - 10) },
    { label: "Wk 4", value: Math.max(0, totalListings - 6) },
    { label: "Wk 5", value: Math.max(0, totalListings - 2) },
    { label: "Now",  value: totalListings },
  ];

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Chart-first snapshot of platform inventory and engagement"
        actions={
          <button onClick={exportCsv} disabled={!stats} className="btn-outline btn-sm disabled:opacity-40">
            <Download className="w-4 h-4" /> Export CSV
          </button>
        }
      />

      {!stats ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[...Array(2)].map((_, i) => <div key={i} className="h-72 skeleton rounded-2xl" />)}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Row 1: Donut share (1/3) + Growth area chart (2/3) */}
          <div className="grid gap-4 xl:grid-cols-3">
            <div className="card p-6 xl:col-span-1">
              <SectionHeader title="Inventory share" />
              <div className="mt-4 flex flex-col items-center gap-4">
                <Donut
                  segments={Object.entries(KIND_META).map(([k, m]) => ({
                    value: stats.listings[k]?.total || 0,
                    color: m.color,
                    label: m.label,
                  }))}
                >
                  <span className="text-[26px] font-extrabold text-ink tabular-nums leading-none">{totalListings}</span>
                  <span className="text-[10px] text-ink-muted mt-1 font-bold uppercase tracking-wider">Total</span>
                </Donut>
                <div className="flex flex-wrap gap-2 justify-center">
                  {Object.entries(KIND_META).map(([k, m]) => (
                    <span key={k} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-ink-secondary">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: m.color }} />
                      {m.label}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="card p-6 xl:col-span-2 flex flex-col">
              <SectionHeader title="Listings growth" />
              <div className="mt-4 flex-1">
                <AreaChart
                  height={260}
                  labels={history.map((d) => d.label)}
                  series={[{
                    key: "listings",
                    label: "Total listings",
                    color: "#0F9D58",
                    values: history.map((d) => d.value),
                  }]}
                />
              </div>
            </div>
          </div>

          {/* Row 2: Status breakdown per kind (chart-style bars) */}
          <div className="card p-6">
            <SectionHeader
              title="Status breakdown by type"
              action={<Link to="/admin/listings" className="text-sm text-admin hover:underline">Manage listings</Link>}
            />
            <div className="space-y-5 mt-4">
              {Object.entries(KIND_META).map(([kind, meta]) => {
                const c = stats.listings[kind] || { total: 0, active: 0, pending: 0, rejected: 0 };
                const Icon = meta.icon;
                return (
                  <div key={kind}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                        <span className="w-7 h-7 rounded-lg flex items-center justify-center text-white" style={{ backgroundColor: meta.color }}>
                          <Icon className="w-4 h-4" />
                        </span>
                        {meta.label}
                      </span>
                      <span className="text-sm font-bold tabular-nums">{c.total}</span>
                    </div>
                    <Distribution active={c.active} pending={c.pending} rejected={c.rejected} />
                    <div className="mt-1.5 flex gap-4 text-xs text-ink-muted">
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500" /> {c.active} active</span>
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400" /> {c.pending} pending</span>
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500" /> {c.rejected} rejected</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Row 3: Agents summary only (Users page removed) */}
          <div className="card p-6">
            <SectionHeader title="Channel Partners" action={<Link to="/admin/agents" className="text-sm text-admin hover:underline">View</Link>} />
            <div className="grid grid-cols-3 gap-6 mt-4">
              <StatRow label="Total"     value={stats.agents.total}     color="#0F9D58" />
              <StatRow label="Verified"  value={stats.agents.verified}  color="#2563EB" />
              <StatRow label="Suspended" value={stats.agents.suspended} color="#DC2626" />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function StatRow({ label, value, color }) {
  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className="text-2xl font-extrabold text-ink tabular-nums">{value}</span>
        <span className="text-xs font-semibold text-ink-muted">{label}</span>
      </div>
      <div className="mt-2 h-1 w-full rounded-full bg-slate-100 overflow-hidden">
        <div className="h-full rounded-full" style={{ width: "100%", backgroundColor: color }} />
      </div>
    </div>
  );
}
