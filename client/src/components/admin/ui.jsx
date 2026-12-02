import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import Dropdown from "../common/Dropdown";
import Badge from "../common/Badge";
import EmptyState from "../common/EmptyState";
import ErrorState from "../common/ErrorState";
import { ProgressRing } from "./Charts";
import { cn } from "../../lib/cn";

/**
 * Dropdown filter for admin pages. `options` = [{ value, label }]. Renders the
 * shared custom listbox in the admin (green) accent; `onChange(e)` still
 * receives `e.target.value` like a native <select>.
 */
export function Select({ value, onChange, options = [], className, disabled, name, "aria-label": ariaLabel }) {
  return (
    <Dropdown
      value={value}
      onChange={onChange}
      options={options}
      disabled={disabled}
      name={name}
      tone="admin"
      aria-label={ariaLabel}
      className={className}
    />
  );
}

/** Section header for admin pages. */
export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
      <div>
        <h1 className="text-[22px] font-bold text-ink tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-ink-secondary mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

/** A lighter in-page section heading with an optional right-side action. */
export function SectionHeader({ title, action }) {
  return (
    <div className="flex items-center justify-between mb-3">
      <h2 className="font-semibold text-ink">{title}</h2>
      {action}
    </div>
  );
}

const STATUS_TONE = {
  active: "success",
  pending: "warning",
  rejected: "danger",
  expired: "neutral",
  sold: "neutral",
  draft: "neutral",
  suspended: "danger",
  new: "info",
  contacted: "warning",
  closed: "neutral",
};

// Listings publish immediately, so the stored "rejected" state now means an
// admin took a live listing down — "Unpublished" describes that, where
// "Rejected" implied a submission that was never approved.
const STATUS_LABEL = {
  rejected: "Unpublished",
};

export function StatusBadge({ value }) {
  return (
    <Badge tone={STATUS_TONE[value] || "neutral"} className="capitalize">
      {STATUS_LABEL[value] || value}
    </Badge>
  );
}

/**
 * A bordered card wrapping a horizontally-scrollable table with an advanced,
 * green-themed header. Pass `<Thead>`/`<Th>` for the head and `<Tr>`/`<Td>`
 * for the body. On small screens the table scrolls horizontally with a thin
 * green scrollbar on tablets; below 768px each row becomes a labelled card.
 */
export function TableCard({ children, className }) {
  const tableRef = useRef(null);

  // Phones show each row as a stacked card (index.css `.rt-cards`), with every
  // cell labelled by its column heading. The headings are copied onto the
  // cells as data-label here, so no page has to pass labels itself; the
  // observer relabels rows added later (paging, filtering, reloads).
  useEffect(() => {
    const table = tableRef.current;
    if (!table) return undefined;
    const label = () => {
      const heads = [...table.querySelectorAll("thead th")].map((th) => th.textContent.trim());
      table.querySelectorAll("tbody tr").forEach((tr) => {
        [...tr.children].forEach((td, i) => {
          const text = heads[i] ?? "";
          if (td.getAttribute("data-label") !== text) td.setAttribute("data-label", text);
        });
      });
    };
    label();
    const obs = new MutationObserver(label);
    obs.observe(table, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, []);

  return (
    <div className={cn("card p-1.5 overflow-hidden", className)}>
      <div className="admin-table-scroll rt-cards overflow-x-auto rounded-xl">
        <table ref={tableRef} className="w-full text-sm border-separate border-spacing-0 min-w-[640px]">{children}</table>
      </div>
    </div>
  );
}

/**
 * Table head — a soft green gradient bar with uppercase micro-labels. Sticky
 * so headers stay visible while the body scrolls vertically.
 */
export function Thead({ children }) {
  return (
    <thead>
      <tr className="bg-gradient-to-r from-admin-light to-admin-light/40 [&>th:first-child]:rounded-l-lg [&>th:last-child]:rounded-r-lg">
        {children}
      </tr>
    </thead>
  );
}

export function Th({ children, className = "" }) {
  return (
    <th className={cn(
      "px-4 py-3 text-left font-bold text-admin-dark text-[11px] uppercase tracking-wider whitespace-nowrap",
      className
    )}>
      {children}
    </th>
  );
}

/**
 * Body row — a green left-indicator grows in on hover, the row lifts to a soft
 * green tint, and a light divider separates rows. The indicator is drawn on
 * the first cell so it works inside a border-separate table.
 */
export function Tr({ children, className, ...rest }) {
  return (
    <tr
      className={cn(
        "group/row transition-colors",
        "[&>td]:border-b [&>td]:border-line/60 last:[&>td]:border-0",
        "hover:[&>td]:bg-admin-light/50",
        "[&>td:first-child]:relative",
        "[&>td:first-child]:before:absolute [&>td:first-child]:before:left-0 [&>td:first-child]:before:inset-y-1.5",
        "[&>td:first-child]:before:w-1 [&>td:first-child]:before:rounded-full [&>td:first-child]:before:bg-admin",
        "[&>td:first-child]:before:opacity-0 hover:[&>td:first-child]:before:opacity-100 [&>td:first-child]:before:transition-opacity",
        className
      )}
      {...rest}
    >
      {children}
    </tr>
  );
}

export function Td({ children, className = "" }) {
  return <td className={cn("px-4 py-3.5 align-middle text-ink", className)}>{children}</td>;
}

/** Wraps table body rows. */
export function Tbody({ children }) {
  return <tbody>{children}</tbody>;
}

/**
 * Renders loading / empty / content states for a list resource.
 * `rows === undefined` → loading; empty array → EmptyState; else children.
 */
export function DataState({ rows, empty, error, onRetry, children }) {
  if (rows === undefined && !error) {
    return (
      <div className="space-y-2">
        {[...Array(5)].map((_, i) => <div key={i} className="h-12 skeleton rounded-lg" />)}
      </div>
    );
  }
  // Without this branch a failed request rendered "No users found", making an
  // outage indistinguishable from an empty platform — with no way to retry.
  if (error) {
    return (
      <ErrorState
        title="Couldn't load this data"
        description="The request failed. This may be a connection problem or a server error."
        onRetry={onRetry}
        compact
      />
    );
  }
  if (!rows.length) {
    return <EmptyState title={empty?.title || "Nothing here"} description={empty?.description} icon={empty?.icon} />;
  }
  return children;
}

const TONE_CLS = {
  brand: "bg-brand-light text-brand-dark",
  accent: "bg-brand-accentLight text-brand-accentDark",
  warning: "bg-amber-50 text-amber-600",
  danger: "bg-red-50 text-danger",
  violet: "bg-violet-50 text-violet-600",
};

// KPI card gradients — a pure green family (no blue, no yellow/lime).
const KPI_CLS = {
  brand: "bg-gradient-to-br from-kpi-emerald to-kpi-pine",
  accent: "bg-gradient-to-br from-kpi-teal to-kpi-emerald",
  warning: "bg-gradient-to-br from-kpi-emerald to-kpi-teal",
  violet: "bg-gradient-to-br from-kpi-pine to-admin-ink",
  danger: "bg-gradient-to-br from-kpi-teal to-kpi-pine",
};

/**
 * Headline metric card — redesigned to match the reference image:
 * a clean white card with a subtle border, an emerald icon badge on the left,
 * large number metric and label next to it, with an inline colored trend indicator,
 * and a bottom row displaying details on the left and a mini sparkline chart on the right.
 */
const STAT_TONES = {
  green:  { bg: "bg-emerald-50", border: "border-emerald-100", icon: "text-emerald-600", ring: "hover:border-emerald-300" },
  blue:   { bg: "bg-blue-50",    border: "border-blue-100",    icon: "text-blue-600",    ring: "hover:border-blue-300" },
  purple: { bg: "bg-purple-50",  border: "border-purple-100",  icon: "text-purple-600",  ring: "hover:border-purple-300" },
  orange: { bg: "bg-orange-50",  border: "border-orange-100",  icon: "text-orange-600",  ring: "hover:border-orange-300" },
  red:    { bg: "bg-red-50",     border: "border-red-100",     icon: "text-red-600",     ring: "hover:border-red-300" },
};

/**
 * Build a sparkline SVG polyline from a real numeric series. Returns polyline
 * points string ("x,y x,y ...") scaled to the given viewBox (default 80×20).
 * Falls back to a flat mid-line when data is empty or has zero range.
 */
function buildSparkline(series = [], w = 80, h = 20, pad = 2) {
  if (!series.length) return { points: `0,${h / 2} ${w},${h / 2}`, delta: 0, first: 0, last: 0 };
  const min = Math.min(...series);
  const max = Math.max(...series);
  const range = max - min || 1;
  const stepX = series.length > 1 ? (w - pad * 2) / (series.length - 1) : 0;
  const points = series
    .map((v, i) => {
      const x = pad + i * stepX;
      const y = h - pad - ((v - min) / range) * (h - pad * 2);
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
  const first = series[0];
  const last = series[series.length - 1];
  const delta = first === 0 ? (last > 0 ? 100 : 0) : Math.round(((last - first) / first) * 100);
  return { points, delta, first, last };
}

export function StatCard({ label, value, icon, hint, to, tone = "green", trend = [] }) {
  const Icon = icon;
  const t = STAT_TONES[tone] || STAT_TONES.green;

  const toneHex = { green: "#059669", blue: "#2563EB", purple: "#7C3AED", orange: "#EA580C", red: "#DC2626" }[tone] || "#059669";
  const spark = buildSparkline(trend);
  const hasTrend = trend.length >= 2;

  let trendText;
  let trendColorClass;
  let sparklineColor = toneHex;
  if (!hasTrend) {
    trendText = "— no data";
    trendColorClass = "text-ink-muted";
  } else if (spark.delta > 0) {
    trendText = `▲ ${spark.delta}% vs last period`;
    trendColorClass = "text-emerald-600";
  } else if (spark.delta < 0) {
    trendText = `▼ ${Math.abs(spark.delta)}% vs last period`;
    trendColorClass = "text-red-500";
    sparklineColor = "#EF4444";
  } else {
    trendText = "— 0% vs last period";
    trendColorClass = "text-ink-muted";
  }

  const body = (
    <div className={cn(
      "card p-5 h-full bg-white border border-line rounded-2xl transition-all duration-300",
      to && cn("hover:shadow-md", t.ring)
    )}>
      <div className="flex items-center gap-3.5">
        <div className={cn("w-12 h-12 rounded-full flex items-center justify-center shrink-0", t.bg, t.icon)}>
          {Icon && <Icon className="w-5 h-5" />}
        </div>
        {/* Number value + label */}
        <div className="min-w-0 flex-1">
          <div className="text-[28px] font-bold text-ink leading-none tracking-tight tabular-nums">
            {value}
          </div>
          <div className="text-[13px] text-ink-secondary font-semibold mt-1 truncate">
            {label}
          </div>
          <div className={cn("text-[11px] font-bold mt-1 flex items-center gap-1", trendColorClass)}>
            {trendText}
          </div>
        </div>
      </div>

      {/* Bottom details + real sparkline built from trend series */}
      <div className="mt-4 pt-3 border-t border-line/60 flex items-center justify-between gap-3">
        <span className="text-xs text-ink-muted font-medium truncate">{hint}</span>
        <svg className="w-24 h-8 shrink-0" viewBox="0 0 80 20" preserveAspectRatio="none">
          {hasTrend && (
            <>
              <polygon
                points={`${spark.points} 78,20 2,20`}
                fill={sparklineColor}
                fillOpacity="0.12"
              />
              <polyline
                points={spark.points}
                fill="none"
                stroke={sparklineColor}
                strokeWidth={1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
              {trend.map((_, i) => {
                if (i !== 0 && i !== trend.length - 1) return null;
                const [x, y] = spark.points.split(" ")[i].split(",");
                return (
                  <circle key={i} cx={x} cy={y} r={1.6} fill="#fff" stroke={sparklineColor} strokeWidth={1.2} />
                );
              })}
            </>
          )}
          {!hasTrend && (
            <line x1="2" y1="10" x2="78" y2="10" stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="3 3" />
          )}
        </svg>
      </div>
    </div>
  );

  return to ? <Link to={to} className="block h-full">{body}</Link> : body;
}

const QA_TONES = {
  green:  { bg: "bg-emerald-50", icon: "text-emerald-600", hover: "hover:border-emerald-300" },
  blue:   { bg: "bg-blue-50",    icon: "text-blue-600",    hover: "hover:border-blue-300" },
  purple: { bg: "bg-purple-50",  icon: "text-purple-600",  hover: "hover:border-purple-300" },
  orange: { bg: "bg-orange-50",  icon: "text-orange-600",  hover: "hover:border-orange-300" },
};

/** Quick-action tile with per-instance color tone. */
export function QuickAction({ to, label, icon, tone = "green" }) {
  const Icon = icon;
  const t = QA_TONES[tone] || QA_TONES.green;
  return (
    <Link
      to={to}
      className={cn(
        "flex items-center gap-3 rounded-xl border border-line bg-white px-3.5 py-3 hover:shadow-sm transition-all duration-200 group",
        t.hover
      )}
    >
      <span className={cn("w-10 h-10 rounded-full flex items-center justify-center shrink-0", t.bg, t.icon)}>
        <Icon className="w-[18px] h-[18px]" />
      </span>
      <span className="text-[13px] font-semibold text-ink text-left leading-tight">
        {label}
      </span>
    </Link>
  );
}

/** Redesigned activity row: circular icon container with light green background */
export function ActivityItem({ icon, title, meta, time }) {
  const Icon = icon;
  return (
    <div className="flex items-start gap-3.5 py-3.5 first:pt-0 last:pb-0">
      <span className="mt-0.5 w-8 h-8 shrink-0 rounded-full bg-[#ECFDF5] border border-[#D1FAE5] flex items-center justify-center text-[#059669]">
        <Icon className="w-4 h-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink leading-snug">{title}</p>
        {meta && <p className="text-xs text-ink-secondary mt-0.5 truncate">{meta}</p>}
      </div>
      {time && <span className="text-xs text-ink-muted font-medium whitespace-nowrap shrink-0">{time}</span>}
    </div>
  );
}
