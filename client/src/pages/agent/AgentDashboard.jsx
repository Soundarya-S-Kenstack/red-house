import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Home, MessageSquare, Eye, Users, MapPin,
  Plus, Download, Settings, ChevronRight, MoreVertical,
  CheckCircle2, XCircle, Archive, TrendingUp
} from "lucide-react";
import { api } from "../../lib/api";
import { cn } from "../../lib/cn";
import AgentProfileQr from "../../components/agent/AgentProfileQr";
import { formatINR, listingPriceText, pricedByUnit } from "../../lib/format";

/* ---------- KPI card ---------- */
const KPI_TONES = {
  blue:   "from-blue-500 to-blue-600",
  teal:   "from-emerald-400 to-teal-500",
  orange: "from-amber-400 to-orange-500",
  pink:   "from-pink-500 to-rose-500",
};

function KpiCard({ tone, icon: Icon, label, value, hint }) {
  return (
    <div className={cn("relative overflow-hidden rounded-2xl p-5 text-white shadow-sm bg-gradient-to-br", KPI_TONES[tone])}>
      <div className="text-[13px] font-semibold text-white/90">{label}</div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <div className="w-11 h-11 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
          <Icon className="w-5 h-5" />
        </div>
        <div className="text-[36px] font-extrabold leading-none tabular-nums">{value}</div>
      </div>
      <div className="mt-3 flex items-center justify-between text-[11px]">
        <span className="text-white/85 font-medium">{hint.label}</span>
        {hint.value && <span className="font-bold text-white">{hint.value}</span>}
      </div>
    </div>
  );
}

/* ---------- Line chart ---------- */
function LineChart({ series = [], labels = [], height = 240 }) {
  const svgWidth = 640;
  const svgHeight = height;
  const padL = 40, padR = 20, padT = 24, padB = 32;
  const chartW = svgWidth - padL - padR;
  const chartH = svgHeight - padT - padB;

  const maxVal = Math.max(1, ...series.flatMap((s) => s.values));
  const niceMax = Math.ceil(maxVal / 20) * 20 || 20;

  const stepX = labels.length > 1 ? chartW / (labels.length - 1) : 0;
  const getX = (i) => padL + i * stepX;
  const getY = (v) => padT + chartH - (v / niceMax) * chartH;

  const smoothPath = (points) => {
    if (points.length < 2) return "";
    const [first, ...rest] = points;
    let path = `M ${first[0]} ${first[1]}`;
    for (let i = 0; i < rest.length; i++) {
      const [x, y] = rest[i];
      const [px, py] = points[i];
      const cx1 = px + (x - px) / 2;
      const cx2 = x - (x - px) / 2;
      path += ` C ${cx1} ${py}, ${cx2} ${y}, ${x} ${y}`;
    }
    return path;
  };

  const tickStep = niceMax / 5;
  const yTicks = [0, 1, 2, 3, 4, 5].map((i) => Math.round(i * tickStep));

  return (
    <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} width="100%" height={svgHeight} preserveAspectRatio="xMidYMid meet" className="overflow-visible">
      <defs>
        {series.map((s) => (
          <linearGradient key={s.key} id={`ag-line-${s.key}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={s.color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={s.color} stopOpacity="0.02" />
          </linearGradient>
        ))}
      </defs>

      {yTicks.map((v) => {
        const y = getY(v);
        return (
          <g key={v}>
            <line x1={padL} y1={y} x2={svgWidth - padR} y2={y} stroke="#E5EAF2" strokeWidth={1} strokeDasharray={v === 0 ? "0" : "3 4"} />
            <text x={padL - 8} y={y + 4} textAnchor="end" className="text-[10px] fill-[#94A3B8] font-semibold">{v}</text>
          </g>
        );
      })}

      {series.map((s) => {
        const pts = s.values.map((v, i) => [getX(i), getY(v)]);
        if (pts.length === 0) return null;
        const line = smoothPath(pts);
        const area = `${line} L ${pts[pts.length - 1][0]} ${padT + chartH} L ${pts[0][0]} ${padT + chartH} Z`;
        return (
          <g key={s.key}>
            <path d={area} fill={`url(#ag-line-${s.key})`} />
            <path d={line} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
            {pts.map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={3.5} fill="#fff" stroke={s.color} strokeWidth={2} />
            ))}
          </g>
        );
      })}

      {labels.map((l, i) => (
        <text key={i} x={getX(i)} y={svgHeight - 8} textAnchor="middle" className="text-[10px] fill-[#94A3B8] font-semibold">{l}</text>
      ))}
    </svg>
  );
}

/* ---------- Section card ---------- */
function SectionCard({ title, action, children, className }) {
  return (
    <div className={cn("bg-white border border-line rounded-2xl p-5", className)}>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-[15px] font-bold text-ink">{title}</h2>
        {action}
      </div>
      {children}
    </div>
  );
}

/* ---------- Empty state ---------- */
function EmptyBlock({ icon: Icon, title, hint }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-8">
      <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center text-ink-muted">
        <Icon className="w-6 h-6" />
      </div>
      <p className="mt-3 text-sm font-semibold text-ink">{title}</p>
      {hint && <p className="text-xs text-ink-muted mt-1">{hint}</p>}
    </div>
  );
}

/* ---------- Build weekly enquiry buckets from real leads ---------- */
function buildEnquirySeries(leads) {
  const weeks = 7;
  const now = Date.now();
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const labels = [];
  const enquiries = [];
  const visits = [];

  for (let i = weeks - 1; i >= 0; i--) {
    const start = now - i * weekMs;
    const end = start + weekMs;
    labels.push(new Date(start).toLocaleDateString("en-IN", { day: "numeric", month: "short" }));
    const bucket = (leads || []).filter((l) => {
      const t = new Date(l.createdAt).getTime();
      return t >= start && t < end;
    });
    enquiries.push(bucket.length);
    visits.push(bucket.filter((l) => l.siteVisitAt).length);
  }
  return { labels, enquiries, visits };
}

/* ---------- MAIN ---------- */
export default function AgentDashboard() {
  const [rows, setRows] = useState(undefined);
  const [leads, setLeads] = useState(undefined);

  useEffect(() => {
    Promise.all([
      api.get("/my-listings").catch(() => []),
      api.get("/enquiries/mine").catch(() => ({ data: [] })),
    ]).then(([l, e]) => {
      setRows(Array.isArray(l) ? l : (l?.data || []));
      setLeads(e?.data || []);
    });
  }, []);

  const stats = useMemo(() => {
    const listings = rows || [];
    const enq = leads || [];
    const byStatus = listings.reduce((acc, r) => { acc[r.status] = (acc[r.status] || 0) + 1; return acc; }, {});
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const newThisMonth = listings.filter((r) => r.createdAt && new Date(r.createdAt) >= monthStart).length;
    const enqThisMonth = enq.filter((r) => r.createdAt && new Date(r.createdAt) >= monthStart).length;
    const newEnq = enq.filter((l) => l.status === "new").length;
    return {
      total:     listings.length,
      active:    byStatus.active || 0,
      sold:      byStatus.sold || 0,
      inactive:  (byStatus.expired || 0) + (byStatus.rejected || 0),
      enquiries: enq.length,
      newEnq,
      enqThisMonth,
      newThisMonth,
      views:     listings.reduce((s, r) => s + (r.viewsCount || 0), 0),
      leads:     enq.filter((l) => l.status !== "closed").length,
      qualified: enq.filter((l) => l.status === "contacted" || l.status === "closed").length,
    };
  }, [rows, leads]);

  const loading = rows === undefined || leads === undefined;
  const enquirySeries = useMemo(() => buildEnquirySeries(leads || []), [leads]);

  const donutStatus = [
    { key: "active",   label: "Active",   value: stats.active,   color: "#3B82F6", icon: CheckCircle2 },
    { key: "sold",     label: "Sold",     value: stats.sold,     color: "#14B8A6", icon: Archive },
    { key: "inactive", label: "Inactive", value: stats.inactive, color: "#EF4444", icon: XCircle },
  ];

  const recentListings = (rows && rows.slice(0, 3)) || [];

  const quickActions = [
    { to: "/post-property",  label: "Add New Listing",     hint: "List a new property",             icon: Plus,         tone: "blue"   },
    { to: "/agent/enquiries", label: "View All Enquiries",  hint: "Manage and respond to enquiries", icon: MessageSquare, tone: "amber" },
    { to: "/agent/report",   label: "Download Report",     hint: "Get detailed analytics report",   icon: Download,     tone: "pink"   },
    { to: "/agent/settings", label: "Profile Settings",    hint: "Manage your profile and preferences", icon: Settings, tone: "emerald" },
  ];

  return (
    <div className="space-y-5">
      {/* 4 KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard tone="blue"   icon={Home}          label="Total Listings"  value={loading ? "—" : stats.total}     hint={{ label: "Active Properties", value: loading ? "" : `+${stats.newThisMonth} this month` }} />
        <KpiCard tone="teal"   icon={MessageSquare} label="Total Enquiries" value={loading ? "—" : stats.enquiries} hint={{ label: "New Enquiries",     value: loading ? "" : `+${stats.enqThisMonth} this month` }} />
        <KpiCard tone="orange" icon={Eye}           label="Property Views"  value={loading ? "—" : stats.views.toLocaleString("en-IN")} hint={{ label: "This Month", value: "" }} />
        <KpiCard tone="pink"   icon={Users}         label="Total Leads"     value={loading ? "—" : stats.leads}     hint={{ label: "Qualified Leads",   value: loading ? "" : `${stats.qualified} qualified` }} />
      </div>

      {/* MIDDLE ROW — chart (2 cols) + status donut (1 col, redesigned) */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <SectionCard title="Enquiries Overview" className="xl:col-span-2">
          <div className="flex items-center gap-4 mb-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-blue-500" /> Enquiries</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-500" /> Site Visits</span>
          </div>
          {loading ? (
            <div className="h-60 skeleton rounded-xl" />
          ) : enquirySeries.enquiries.every((v) => v === 0) ? (
            <EmptyBlock icon={TrendingUp} title="No enquiries yet" hint="Once buyers reach out, your weekly trend shows here." />
          ) : (
            <LineChart
              labels={enquirySeries.labels}
              series={[
                { key: "enq", color: "#3B82F6", values: enquirySeries.enquiries },
                { key: "vis", color: "#14B8A6", values: enquirySeries.visits },
              ]}
            />
          )}
        </SectionCard>

        {/* REDESIGNED — Listings by Status: hero total + segmented bar + 2x2 stat tiles */}
        <SectionCard
          title="Listings by Status"
          action={
            <Link to="/agent/listings" className="text-xs font-bold text-blue-600 hover:underline">View all →</Link>
          }
        >
          <StatusPanel loading={loading} total={stats.total} segments={donutStatus} />
        </SectionCard>
      </div>

      {/* BOTTOM ROW — Recent Listings + Quick Actions */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <SectionCard
          title="Recent Listings"
          className="xl:col-span-2"
          action={
            <Link to="/agent/listings" className="h-8 px-3 rounded-lg border border-line text-[11px] font-bold text-ink-secondary hover:bg-slate-50 flex items-center">
              View All
            </Link>
          }
        >
          {loading ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => <div key={i} className="h-16 skeleton rounded-xl" />)}
            </div>
          ) : recentListings.length === 0 ? (
            <EmptyBlock icon={Home} title="No listings yet" hint="Post your first listing to get started." />
          ) : (
            <div className="space-y-3">
              {recentListings.map((l) => (
                <RecentListingRow key={l.id} listing={l} />
              ))}
            </div>
          )}
        </SectionCard>

        <div className="space-y-4">
          <SectionCard title="Quick Actions">
            <div className="space-y-2">
              {quickActions.map((qa) => (
                <QuickActionRow key={qa.to} {...qa} />
              ))}
            </div>
          </SectionCard>
          <AgentProfileQr />
        </div>
      </div>
    </div>
  );
}

/* ---------- Listings-by-Status redesigned panel ---------- */
const STATUS_ROW_TONES = {
  active:   { bg: "bg-blue-50",     text: "text-blue-600",     bar: "bg-blue-500"   },
  pending:  { bg: "bg-amber-50",    text: "text-amber-600",    bar: "bg-amber-500"  },
  sold:     { bg: "bg-emerald-50",  text: "text-emerald-600",  bar: "bg-emerald-500"},
  inactive: { bg: "bg-red-50",      text: "text-red-500",      bar: "bg-red-500"    },
};

function StatusPanel({ loading, total, segments }) {
  if (loading) {
    return <div className="h-60 skeleton rounded-xl" />;
  }
  if (total === 0) {
    return <EmptyBlock icon={Home} title="No listings yet" hint="Once you post, status breakdown shows here." />;
  }

  return (
    <div className="space-y-4">
      {/* Hero total + segmented bar */}
      <div className="rounded-2xl bg-gradient-to-br from-blue-50 to-white border border-blue-100 p-4">
        <div className="flex items-baseline justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-blue-600">Total Listings</div>
            <div className="text-3xl font-extrabold text-ink tabular-nums mt-1 leading-none">{total}</div>
          </div>
          {segments.find((s) => s.key === "active") && (
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-600">Live now</div>
              <div className="text-xl font-extrabold text-ink tabular-nums mt-1 leading-none">
                {segments.find((s) => s.key === "active").value}
              </div>
            </div>
          )}
        </div>

        {/* Segmented bar */}
        <div className="mt-3 flex h-2.5 rounded-full overflow-hidden bg-slate-100">
          {segments.map((s) => {
            const pct = total ? (s.value / total) * 100 : 0;
            if (pct === 0) return null;
            return (
              <div
                key={s.key}
                className="h-full transition-all"
                style={{ width: `${pct}%`, backgroundColor: s.color }}
                title={`${s.label}: ${s.value}`}
              />
            );
          })}
        </div>
      </div>

      {/* 2x2 stat tiles */}
      <div className="grid grid-cols-2 gap-2.5">
        {segments.map((s) => {
          const tone = STATUS_ROW_TONES[s.key];
          const pct = total ? Math.round((s.value / total) * 100) : 0;
          const Icon = s.icon;
          return (
            <div key={s.key} className="rounded-xl border border-line bg-white p-3 flex items-center gap-2.5">
              <span className={cn("w-9 h-9 rounded-lg flex items-center justify-center shrink-0", tone.bg, tone.text)}>
                <Icon className="w-[18px] h-[18px]" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-lg font-extrabold text-ink tabular-nums leading-none">{s.value}</span>
                  <span className="text-[10px] font-bold text-ink-muted tabular-nums">{pct}%</span>
                </div>
                <div className={cn("text-[11px] font-bold uppercase tracking-wider mt-0.5", tone.text)}>{s.label}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Recent listing row ---------- */
const STATUS_TONE = {
  active:  "bg-emerald-50 text-emerald-600",
  pending: "bg-amber-50 text-amber-600",
  sold:    "bg-slate-100 text-ink-secondary",
  rejected: "bg-red-50 text-red-500",
  expired: "bg-slate-100 text-ink-muted",
};

function RecentListingRow({ listing }) {
  const status = listing.status || "active";
  const img = listing.image || listing.images?.[0];
  return (
    <div className="flex items-center gap-3 py-2">
      {img ? (
        <img src={img} alt="" className="w-14 h-14 rounded-lg object-cover shrink-0 bg-slate-100" />
      ) : (
        <div className="w-14 h-14 rounded-lg bg-slate-100 shrink-0 flex items-center justify-center text-ink-muted">
          <Home className="w-5 h-5" />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="text-sm font-bold text-ink truncate">{listing.title || "Untitled"}</div>
        <div className="text-xs text-ink-muted flex items-center gap-1 mt-0.5">
          <MapPin className="w-3 h-3 shrink-0" /> <span className="truncate">{listing.locality || listing.city || "—"}</span>
        </div>
        <div className="flex items-center gap-2 mt-1">
          <span className="text-[13px] font-extrabold text-blue-600">
            {pricedByUnit(listing) ? listingPriceText(listing) : listing.priceMin ? formatINR(listing.priceMin) : listing.price ? formatINR(listing.price) : "—"}
          </span>
          <span className={cn("text-[10px] font-bold px-1.5 py-0.5 rounded-full capitalize", STATUS_TONE[status] || STATUS_TONE.active)}>
            {status}
          </span>
        </div>
      </div>
      <div className="hidden sm:flex flex-col items-end gap-1 shrink-0 mr-1">
        <div className="text-xs text-ink-secondary flex items-center gap-1">
          <Eye className="w-3 h-3" /> <span className="tabular-nums font-semibold">{listing.viewsCount || 0}</span>
        </div>
        <div className="text-[10px] text-ink-muted">Views</div>
      </div>
      <div className="hidden sm:flex flex-col items-end gap-1 shrink-0 w-12">
        <div className="text-xs text-ink-secondary tabular-nums font-semibold">{listing.enquiryCount || 0}</div>
        <div className="text-[10px] text-ink-muted">Enquiries</div>
      </div>
      <button className="w-7 h-7 rounded-lg text-ink-muted hover:bg-slate-100 flex items-center justify-center shrink-0">
        <MoreVertical className="w-4 h-4" />
      </button>
    </div>
  );
}

/* ---------- Quick action row ---------- */
const QA_TONES = {
  blue:    "bg-blue-50 text-blue-600",
  amber:   "bg-amber-50 text-amber-600",
  pink:    "bg-pink-50 text-pink-600",
  emerald: "bg-emerald-50 text-emerald-600",
};

function QuickActionRow({ to, label, hint, icon: Icon, tone }) {
  return (
    <Link
      to={to}
      className="flex items-center gap-3 p-3 rounded-xl border border-line hover:border-blue-200 hover:bg-blue-50/40 transition group"
    >
      <span className={cn("w-10 h-10 rounded-lg flex items-center justify-center shrink-0", QA_TONES[tone] || QA_TONES.blue)}>
        <Icon className="w-[18px] h-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-bold text-ink truncate">{label}</div>
        <div className="text-[11px] text-ink-muted truncate">{hint}</div>
      </div>
      <ChevronRight className="w-4 h-4 text-ink-muted group-hover:text-blue-600 shrink-0 transition" />
    </Link>
  );
}
