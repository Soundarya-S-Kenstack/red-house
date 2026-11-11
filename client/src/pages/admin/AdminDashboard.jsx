import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Users, BadgeCheck, ClipboardCheck, MessageSquare, Building2, Boxes, Wrench,
  LayoutGrid, Check, X, Star, Trash2, UserCog, Database, Activity, ClipboardList
} from "lucide-react";
import { adminApi } from "../../lib/adminApi";
import { relativeDate } from "../../lib/format";
import { useAuth } from "../../hooks/useAuth";
import { StatCard, QuickAction, ActivityItem, SectionHeader } from "../../components/admin/ui";
import { Donut, AreaChart } from "../../components/admin/Charts";
import { cn } from "../../lib/cn";

// Google-style palette for the donut: green / blue / yellow / red.
const KIND_META = {
  property: { label: "Properties", icon: Building2,  color: "#0F9D58" }, // Google green
  project:  { label: "Projects",   icon: LayoutGrid, color: "#4285F4" }, // Google blue
  product:  { label: "Products",   icon: Boxes,      color: "#F4B400" }, // Google yellow
  service:  { label: "Services",   icon: Wrench,     color: "#DB4437" }, // Google red
};

/** Map an audit action to a readable label + icon for the activity feed. */
function activityMeta(action) {
  const map = {
    "listing.approve": { icon: Check, tone: "accent", verb: "Listing approved" },
    "listing.reject": { icon: X, tone: "danger", verb: "Listing rejected" },
    "listing.feature": { icon: Star, tone: "warning", verb: "Listing featured" },
    "listing.delete": { icon: Trash2, tone: "danger", verb: "Listing deleted" },
    "user.status": { icon: UserCog, tone: "brand", verb: "User status changed" },
    "agent.flags": { icon: BadgeCheck, tone: "accent", verb: "Channel partner updated" },
  };
  if (map[action]) return map[action];
  if (action?.startsWith("master.")) return { icon: Database, tone: "violet", verb: "Master data updated" };
  return { icon: Activity, tone: "brand", verb: action };
}

export default function AdminDashboard() {
  const { user, has } = useAuth();
  const [stats, setStats] = useState(undefined);
  const [activity, setActivity] = useState(undefined);
  const [error, setError] = useState(null);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    adminApi.dashboard().then(setStats).catch((e) => setError(e.message));
    if (has("audit.view")) {
      adminApi.auditLogs({ limit: 4 }).then((res) => setActivity(res.data ?? [])).catch(() => setActivity([]));
    } else {
      setActivity([]);
    }
  }, []); // intentionally empty — has() is recreated each render; permissions are stable after login

  const firstName = (user?.name || "Admin").split(" ")[0];
  const totalListings = stats
    ? Object.values(stats.listings).reduce((s, c) => s + (c.total || 0), 0)
    : 0;
  // Live inventory across every listing kind. Replaces the old "Pending
  // Approvals" card — listings publish immediately, so there is no
  // moderation queue to count.
  const activeListings = stats
    ? Object.values(stats.listings).reduce((s, c) => s + (c.active || 0), 0)
    : 0;

  if (error) {
    return (
      <>
        <h1 className="text-[22px] font-bold text-ink">Dashboard</h1>
        <div className="card p-6 text-danger mt-4">{error}</div>
      </>
    );
  }

  const quickActions = [
    has("listings.view") && { to: "/admin/listings", label: "Manage Listings", icon: ClipboardCheck, tone: "green" },
    has("listings.view") && { to: "/admin/enquiries", label: "View Enquiries", icon: MessageSquare, tone: "blue" },
    has("agents.view") && { to: "/admin/agents", label: "Manage Channel Partners", icon: BadgeCheck, tone: "purple" },
    has("master.manage") && { to: "/admin/master", label: "Master Data", icon: Database, tone: "orange" },
    has("analytics.view") && { to: "/admin/reports", label: "View Reports", icon: Activity, tone: "blue" },
    has("settings.manage") && { to: "/admin/settings", label: "Settings", icon: Users, tone: "green" },
  ].filter(Boolean);

  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  // Running totals at 5-day steps over the last 30 days, from the API.
  const chartData = (stats?.trend ?? []).map((d) => ({
    ...d,
    label: new Date(`${d.date}T00:00:00`).toLocaleDateString("en-IN", { month: "short", day: "2-digit" }),
  }));
  const topAgents = stats?.topAgents ?? [];

  return (
    <div className="space-y-5">
      {/* Hero header — emerald→teal→blue gradient with city skyline */}
      <div className="relative overflow-hidden rounded-2xl text-white p-6 sm:p-7 shadow-pop bg-gradient-to-r from-emerald-600 via-teal-600 to-blue-600">
        {/* City skyline silhouette (right side, subtle white strokes) */}
        <svg
          className="pointer-events-none absolute inset-y-0 right-0 h-full w-[65%] opacity-25"
          viewBox="0 0 800 240"
          preserveAspectRatio="xMaxYMax meet"
          fill="none"
          stroke="white"
          strokeWidth="1"
          strokeLinejoin="miter"
        >
          {/* far background layer */}
          <g opacity="0.5">
            <path d="M0 240 L0 170 L30 170 L30 155 L60 155 L60 175 L95 175 L95 140 L120 140 L120 165 L150 165 L150 130 L185 130 L185 160 L215 160 L215 145 L245 145 L245 170 L275 170 L275 150 L305 150 L305 175 L340 175 L340 155 L370 155 L370 180 L400 180 L400 240 Z" />
          </g>
          {/* mid layer */}
          <g opacity="0.8">
            <path d="M40 240 L40 130 L80 130 L80 110 L120 110 L120 145 L160 145 L160 95 L200 95 L200 120 L235 120 L235 80 L270 80 L270 115 L310 115 L310 100 L345 100 L345 135 L385 135 L385 105 L420 105 L420 130 L460 130 L460 90 L495 90 L495 125 L535 125 L535 110 L575 110 L575 145 L615 145 L615 100 L655 100 L655 130 L695 130 L695 115 L735 115 L735 150 L775 150 L775 125 L800 125 L800 240 Z" />
            {/* windows on mid layer */}
            {[...Array(60)].map((_, i) => {
              const col = i % 15;
              const row = Math.floor(i / 15);
              return (
                <rect key={`m-${i}`} x={60 + col * 48} y={140 + row * 20} width="3" height="6" fill="white" opacity="0.9" />
              );
            })}
          </g>
          {/* foreground tall towers */}
          <g>
            {/* Tower 1 (needle spire) */}
            <path d="M110 240 L110 70 L125 55 L140 70 L140 240 Z" />
            <line x1="125" y1="55" x2="125" y2="30" />
            {/* Tower 2 (twin peak) */}
            <path d="M210 240 L210 60 L230 40 L250 60 L250 240 Z" />
            {/* Tower 3 (stepped) */}
            <path d="M300 240 L300 90 L320 90 L320 65 L355 65 L355 90 L375 90 L375 240 Z" />
            {/* Tower 4 (dome) */}
            <path d="M430 240 L430 85 Q447 60 465 85 L465 240 Z" />
            <line x1="447" y1="60" x2="447" y2="42" />
            {/* Tower 5 (rectangular) */}
            <path d="M520 240 L520 75 L560 75 L560 240 Z" />
            {/* Tower 6 (pointed) */}
            <path d="M600 240 L600 100 L620 80 L640 100 L640 240 Z" />
            {/* Tower 7 (block) */}
            <path d="M680 240 L680 110 L720 110 L720 240 Z" />
            {/* windows across foreground towers */}
            {[
              { x: 115, y: 100, cols: 3, rows: 8 },
              { x: 215, y: 90, cols: 4, rows: 9 },
              { x: 305, y: 105, cols: 5, rows: 8 },
              { x: 435, y: 110, cols: 4, rows: 8 },
              { x: 525, y: 90, cols: 5, rows: 9 },
              { x: 605, y: 115, cols: 3, rows: 7 },
              { x: 685, y: 125, cols: 3, rows: 6 },
            ].map((t, ti) =>
              [...Array(t.cols * t.rows)].map((_, i) => {
                const c = i % t.cols;
                const r = Math.floor(i / t.cols);
                return (
                  <rect
                    key={`f-${ti}-${i}`}
                    x={t.x + c * 8}
                    y={t.y + r * 14}
                    width="3"
                    height="6"
                    fill="white"
                    opacity="0.85"
                  />
                );
              })
            )}
          </g>
        </svg>

        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold text-white/80 uppercase tracking-widest">{today}</p>
            <h1 className="mt-1.5 text-2xl sm:text-[26px] font-extrabold tracking-tight text-white">Welcome back, {firstName} 👋</h1>
            <p className="mt-1 text-sm text-white/85">Here's what's happening across Red House today.</p>
          </div>
          {stats && (
            <div className="flex flex-wrap gap-2.5">
              <span className="inline-flex items-center gap-3 rounded-xl bg-white/15 px-4 py-2.5 backdrop-blur border border-white/20">
                <Building2 className="w-4 h-4 text-white/90" />
                <span className="leading-tight">
                  <span className="block text-xl font-extrabold tabular-nums">{totalListings}</span>
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-white/80">Total Listings</span>
                </span>
              </span>
              <span className="inline-flex items-center gap-3 rounded-xl bg-white/15 px-4 py-2.5 backdrop-blur border border-white/20">
                <Users className="w-4 h-4 text-white/90" />
                <span className="leading-tight">
                  <span className="block text-xl font-extrabold tabular-nums">{stats.users.total}</span>
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-white/80">Total Users</span>
                </span>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {!stats ? (
          [...Array(4)].map((_, i) => <div key={i} className="h-32 skeleton rounded-2xl" />)
        ) : (
          <>
            <StatCard
              tone="green"
              label="Total Users"
              value={stats.users.total}
              icon={Users}
              hint={`${stats.users.active} active`}
              trend={chartData.map((d) => d.users)}
            />
            <StatCard
              tone="blue"
              label="Channel Partners"
              value={stats.agents.total}
              icon={BadgeCheck}
              hint={`${stats.agents.verified} verified`}
              to="/admin/agents"
              trend={chartData.map((d) => d.agents)}
            />
            <StatCard
              tone="purple"
              label="Active Listings"
              value={activeListings}
              icon={Building2}
              hint={`of ${totalListings} total`}
              to="/admin/listings?status=active"
              trend={chartData.map((d) => d.listings)}
            />
            <StatCard
              tone="orange"
              label="Total Enquiries"
              value={stats.enquiries.total}
              icon={MessageSquare}
              hint={`${stats.enquiries.new} new`}
              to="/admin/enquiries"
              trend={chartData.map((d) => d.enquiries)}
            />
          </>
        )}
      </div>

      {/* Middle Row — Listings-by-type (1/3) left | Trend + Top-5 stacked (2/3) right */}
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="card p-6 xl:col-span-1">
          <SectionHeader
            title="Listings by type"
            action={<Link to="/admin/listings" className="text-xs text-admin font-bold hover:underline">View all</Link>}
          />
          {!stats ? (
            <div className="h-52 skeleton rounded-xl" />
          ) : (
            <div className="flex flex-col items-center gap-4 mt-4">
              {/* Donut w/ hover Z-elevation */}
              <div className="shrink-0">
                <Donut
                  segments={Object.entries(KIND_META).map(([kind, meta]) => ({
                    value: stats.listings[kind]?.total || 0,
                    color: meta.color,
                    label: meta.label,
                  }))}
                >
                  <span className="text-[26px] font-extrabold text-ink tabular-nums leading-none">{totalListings}</span>
                  <span className="text-[10px] text-ink-muted mt-1 font-bold uppercase tracking-wider">Total Listings</span>
                </Donut>
              </div>

              {/* Clean legend list */}
              <div className="flex flex-col divide-y divide-line/60 w-full">
                {Object.entries(KIND_META).map(([kind, meta]) => {
                  const c = stats.listings[kind] || { total: 0 };
                  const Icon = meta.icon;
                  return (
                    <Link
                      key={kind}
                      to={`/admin/listings?kind=${kind}`}
                      className="flex items-center gap-3 py-3 first:pt-0 last:pb-0 hover:opacity-80 transition"
                    >
                      <span className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0" style={{ backgroundColor: meta.color }}>
                        <Icon className="w-[18px] h-[18px]" />
                      </span>
                      <span className="text-sm font-semibold text-ink flex-1 min-w-0 truncate">{meta.label}</span>
                      <span className="text-sm font-bold text-ink tabular-nums">{c.total}</span>
                    </Link>
                  );
                })}
                <div className="pt-3 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">Total</span>
                  <span className="text-lg font-extrabold text-ink tabular-nums">{totalListings}</span>
                </div>
              </div>

            </div>
          )}
        </div>

        {/* Right column (2/3) — Trend + Top-5 stacked */}
        <div className="xl:col-span-2 flex flex-col gap-4">
          {/* 30-day trend */}
          <div className="card p-6 flex flex-col">
          <div className="flex items-center justify-between">
            <SectionHeader title="30-day listings trend" />
            {stats && (() => {
              const first = chartData[0]?.listings || 0;
              const last = chartData[chartData.length - 1]?.listings || 0;
              const delta = first === 0 ? (last > 0 ? 100 : 0) : Math.round(((last - first) / first) * 100);
              const up = delta > 0;
              const flat = delta === 0;
              return (
                <span className={cn(
                  "text-xs font-bold tabular-nums px-2.5 py-1 rounded-full",
                  flat ? "bg-slate-100 text-ink-muted"
                       : up ? "bg-emerald-50 text-emerald-600"
                            : "bg-red-50 text-red-500"
                )}>
                  {flat ? "— 0% vs start" : `${up ? "▲" : "▼"} ${Math.abs(delta)}% vs start`}
                </span>
              );
            })()}
          </div>
          {stats && (
            <div className="mt-4 flex-1">
              <AreaChart
                height={280}
                labels={chartData.map((d) => d.label)}
                series={[{
                  key: "listings",
                  label: "Total listings",
                  color: "#0F9D58",
                  values: chartData.map((d) => d.listings || 0),
                }]}
              />
            </div>
          )}
      </div>

      {/* Top 5 Channel Partners by live listings — full width, below trend */}
      <div className="card p-6 mt-4">
        <SectionHeader
          title="Top 5 Channel Partners"
          action={has("agents.view") ? <Link to="/admin/agents" className="text-xs text-admin font-bold hover:underline">View all</Link> : null}
        />
        {(() => {
          if (!stats) return <div className="mt-8 h-24 skeleton rounded-lg" />;
          if (topAgents.length === 0) {
            return <p className="mt-8 text-center text-sm text-ink-muted">No channel partner has a live listing yet.</p>;
          }
          const COLORS = ["#059669", "#2563EB", "#7C3AED", "#EA580C", "#DB2777"];
          const agents = topAgents.map((a, i) => ({ ...a, color: COLORS[i % COLORS.length] }));
          const maxListings = Math.max(...agents.map((a) => a.listings), 1);
          return (
            <div className="mt-8 space-y-3">
              {agents.map((a, i) => {
                const pct = Math.round((a.listings / maxListings) * 100);
                return (
                  <div key={a.id} className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded-full bg-slate-100 text-[11px] font-extrabold text-ink flex items-center justify-center shrink-0 tabular-nums">
                      {i + 1}
                    </span>
                    <span className="w-9 h-9 rounded-full text-white font-bold flex items-center justify-center shrink-0 text-sm" style={{ backgroundColor: a.color }}>
                      {a.name[0]}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-ink truncate">{a.name}</span>
                        <span className="text-xs font-bold text-ink tabular-nums whitespace-nowrap">
                          {a.listings} live
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-ink-muted mt-0.5">
                        <span>{[a.district, `${a.enquiries} ${a.enquiries === 1 ? "enquiry" : "enquiries"}`].filter(Boolean).join(" · ")}</span>
                      </div>
                      <div className="mt-1.5 h-1 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: a.color }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}
          </div>
        </div>
      </div>

      {/* Bottom Row — Recent Activity + Quick Actions */}
      <div className="grid gap-4 xl:grid-cols-2">
        {/* Recent Activity */}
        <div className="card p-6 flex flex-col justify-between">
          <div>
            <SectionHeader
              title="Recent Activity"
              action={null}
            />
            <div className="divide-y divide-line/60 mt-4">
              {activity === undefined ? (
                <div className="space-y-3">
                  {[...Array(4)].map((_, i) => <div key={i} className="h-12 skeleton rounded-lg" />)}
                </div>
              ) : activity.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center py-8">
                  <div className="relative w-20 h-20 mb-4">
                    <div className="absolute inset-0 rounded-2xl bg-emerald-50" />
                    <ClipboardList className="absolute inset-0 m-auto w-10 h-10 text-emerald-500" strokeWidth={1.5} />
                    <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-white border-2 border-emerald-100 flex items-center justify-center shadow-sm">
                      <Check className="w-4 h-4 text-emerald-600" strokeWidth={3} />
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-ink">No recent admin activity.</p>
                  <p className="text-xs text-ink-muted mt-1">You'll see updates here.</p>
                </div>
              ) : (
                activity.map((a) => {
                  const m = activityMeta(a.action);
                  const target = a.entityType ? `${a.entityType}${a.entityId ? ` #${a.entityId}` : ""}` : "";
                  return (
                    <ActivityItem
                      key={a.id}
                      icon={m.icon}
                      title={m.verb}
                      meta={[a.actorName, target].filter(Boolean).join(" · ")}
                      time={relativeDate(a.createdAt)}
                    />
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="card p-6">
          <SectionHeader title="Quick actions" />
          <div className="grid grid-cols-2 gap-3 mt-4">
            {quickActions.map((qa) => (
              <QuickAction key={qa.to} {...qa} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
