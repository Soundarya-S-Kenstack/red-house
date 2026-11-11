/**
 * Lightweight dependency-free SVG charts for the admin dashboard.
 *  - ProgressRing: a single-value donut used inside the solid KPI cards.
 *  - Donut: a multi-segment ring for the listings breakdown.
 *  - LineChart: a multi-line chart for the platform history/overview.
 * Both are pure presentational SVG (no chart library).
 */
import { useEffect, useRef, useState } from "react";

/**
 * Single progress ring. `value`/`max` set the filled arc. Colors default to a
 * translucent white track + solid white arc so it reads on a colored KPI card.
 */
export function ProgressRing({
  value = 0,
  max = 100,
  size = 56,
  stroke = 7,
  track = "rgba(255,255,255,.25)",
  color = "#fff",
  children,
}) {
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const offset = circumference * (1 - pct);
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={circumference} strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset .6s ease" }}
        />
      </svg>
      {children != null && (
        <span className="absolute inset-0 flex items-center justify-center text-xs font-bold">
          {children}
        </span>
      )}
    </div>
  );
}

/**
 * Classic filled donut w/ external segment labels + leader lines.
 * `segments` = [{ value, color, label }]. Each slice sized by share of total.
 * External label shows value + % near the slice midpoint, connected by a
 * short polyline. Total shown in center via `children`.
 */
function annularSectorPath(cx, cy, rOuter, rInner, startAngle, endAngle) {
  const p = (r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const [x1, y1] = p(rOuter, startAngle);
  const [x2, y2] = p(rOuter, endAngle);
  const [x3, y3] = p(rInner, endAngle);
  const [x4, y4] = p(rInner, startAngle);
  const large = endAngle - startAngle > Math.PI ? 1 : 0;
  return [
    `M ${x1} ${y1}`,
    `A ${rOuter} ${rOuter} 0 ${large} 1 ${x2} ${y2}`,
    `L ${x3} ${y3}`,
    `A ${rInner} ${rInner} 0 ${large} 0 ${x4} ${y4}`,
    "Z",
  ].join(" ");
}

export function Donut({ segments = [], size = 300, stroke = 48, children }) {
  const cx = size / 2;
  const cy = size / 2;
  const total = segments.reduce((s, seg) => s + (seg.value || 0), 0);

  // Ring geometry — reserve room for outside labels.
  const rOuter = size / 2 - 36;
  const rInner = rOuter - stroke;
  const gapAngle = 0;

  const rLabel = rOuter + 20;

  const [play, setPlay] = useState(false);
  const [hoverIdx, setHoverIdx] = useState(null);
  useEffect(() => {
    const t = requestAnimationFrame(() => setPlay(true));
    return () => cancelAnimationFrame(t);
  }, [total]);

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="overflow-visible"
      >
        <defs>
          <filter id="donut-slice-shadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="2" stdDeviation="2" floodOpacity="0.15" />
          </filter>
          <filter id="donut-slice-hover" x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow dx="0" dy="6" stdDeviation="6" floodOpacity="0.32" />
          </filter>
        </defs>

        {/* Track ring */}
        <circle cx={cx} cy={cy} r={(rOuter + rInner) / 2} fill="none" stroke="#F1F5F9" strokeWidth={stroke} />

        {total > 0 && (() => {
          let acc = 0;
          // Pre-compute geometry for each segment.
          const items = segments.map((seg, i) => {
            const frac = (seg.value || 0) / total;
            if (frac <= 0) { acc += frac; return null; }

            const startAngle = -Math.PI / 2 + acc * 2 * Math.PI + gapAngle / 2;
            const endAngle = -Math.PI / 2 + (acc + frac) * 2 * Math.PI - gapAngle / 2;
            const midAngle = (startAngle + endAngle) / 2;
            acc += frac;

            const d = annularSectorPath(cx, cy, rOuter, rInner, startAngle, endAngle);
            const labelX = cx + Math.cos(midAngle) * rLabel;
            const labelY = cy + Math.sin(midAngle) * rLabel;
            const leaderStartX = cx + Math.cos(midAngle) * (rOuter + 4);
            const leaderStartY = cy + Math.sin(midAngle) * (rOuter + 4);
            const leaderEndX = cx + Math.cos(midAngle) * (rLabel - 6);
            const leaderEndY = cy + Math.sin(midAngle) * (rLabel - 6);
            const textAnchor = Math.cos(midAngle) > 0.15 ? "start" : Math.cos(midAngle) < -0.15 ? "end" : "middle";
            const pct = Math.round(frac * 100);
            return { seg, i, d, frac, labelX, labelY, leaderStartX, leaderStartY, leaderEndX, leaderEndY, textAnchor, pct };
          }).filter(Boolean);

          // Reorder so hovered slice renders last (on top — Z elevation).
          const ordered = [...items].sort((a, b) => {
            if (a.i === hoverIdx) return 1;
            if (b.i === hoverIdx) return -1;
            return 0;
          });

          return ordered.map(({ seg, i, d, frac, labelX, labelY, leaderStartX, leaderStartY, leaderEndX, leaderEndY, textAnchor, pct }) => {
            const isHover = hoverIdx === i;
            return (
              <g key={i}>
                <path
                  d={d}
                  fill={seg.color}
                  filter={isHover ? "url(#donut-slice-hover)" : "url(#donut-slice-shadow)"}
                  onMouseEnter={() => setHoverIdx(i)}
                  onMouseLeave={() => setHoverIdx(null)}
                  style={{
                    cursor: "pointer",
                    transformOrigin: `${cx}px ${cy}px`,
                    transform: play ? (isHover ? "scale(1.06)" : "scale(1)") : "scale(0.6)",
                    opacity: play ? 1 : 0,
                    transition: `transform 300ms cubic-bezier(.34,1.56,.64,1), opacity 500ms ease ${i * 110}ms`,
                  }}
                >
                  <title>{`${seg.label}: ${seg.value} (${pct}%)`}</title>
                </path>

                {frac >= 0.03 && (
                  <g style={{ opacity: play ? 1 : 0, transition: `opacity 400ms ease ${500 + i * 110}ms`, pointerEvents: "none" }}>
                    <polyline
                      points={`${leaderStartX},${leaderStartY} ${leaderEndX},${leaderEndY}`}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={1.6}
                    />
                    <text x={labelX} y={labelY - 2} textAnchor={textAnchor}
                      className="text-[12px] font-extrabold fill-ink tabular-nums">
                      {seg.value}
                    </text>
                    <text x={labelX} y={labelY + 11} textAnchor={textAnchor}
                      className="text-[10px] font-bold fill-[#8492A8] tabular-nums">
                      {pct}%
                    </text>
                  </g>
                )}
              </g>
            );
          });
        })()}
      </svg>
      {children != null && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          {children}
        </div>
      )}
    </div>
  );
}

/**
 * Multi-series filled area chart.
 * `series` = [{ key, label, color, values: number[] }] where every series has
 * the same length. `labels` = X-axis category labels (same length as values).
 * Renders one smooth gradient area + line per series, layered back-to-front
 * from largest total → smallest so smaller areas sit on top.
 */
export function AreaChart({ series = [], labels = [], height = 240 }) {
  const wrapRef = useRef(null);
  const [svgWidth, setSvgWidth] = useState(640);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width;
      if (w && w > 0) setSvgWidth(Math.round(w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (!series.length || !labels.length) return null;

  const svgHeight = height;
  const padL = 44, padR = 20, padT = 24, padB = 44;
  const chartW = svgWidth - padL - padR;
  const chartH = svgHeight - padT - padB;

  const maxVal = Math.max(1, ...series.flatMap((s) => s.values));
  const niceMax = Math.ceil(maxVal / 10) * 10 || 10;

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

  const [play, setPlay] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setPlay(true));
    return () => cancelAnimationFrame(t);
  }, [labels.length, niceMax, series.length]);

  const gridTicks = 4;
  const yTicks = Array.from({ length: gridTicks + 1 }, (_, i) =>
    Math.round((niceMax / gridTicks) * i)
  );

  // Draw largest total first (behind), smallest last (in front).
  const ordered = [...series]
    .map((s) => ({ ...s, total: s.values.reduce((a, b) => a + b, 0) }))
    .sort((a, b) => b.total - a.total);

  return (
    <div ref={wrapRef} className="w-full select-none" style={{ height }}>
      <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} width="100%" height="100%" preserveAspectRatio="none" className="overflow-visible">
        <defs>
          {ordered.map((s) => (
            <linearGradient key={s.key} id={`area-grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity="0.42" />
              <stop offset="100%" stopColor={s.color} stopOpacity="0.02" />
            </linearGradient>
          ))}
        </defs>

        {/* Grid + Y labels */}
        {yTicks.map((v) => {
          const y = getY(v);
          return (
            <g key={v}>
              <line x1={padL} y1={y} x2={svgWidth - padR} y2={y}
                stroke="#E5EAF2" strokeWidth={1}
                strokeDasharray={v === 0 ? "0" : "4 4"} />
              <text x={padL - 10} y={y + 4} textAnchor="end"
                className="text-[11px] fill-[#8492A8] font-semibold">{v}</text>
            </g>
          );
        })}

        {/* One area + line per series (staggered draw-in) */}
        {ordered.map((s, si) => {
          const pts = s.values.map((v, i) => [getX(i), getY(v)]);
          const linePath = smoothPath(pts);
          const areaPath = `${linePath} L ${pts[pts.length - 1][0]} ${padT + chartH} L ${pts[0][0]} ${padT + chartH} Z`;
          const delay = si * 180;

          return (
            <g key={s.key}>
              <path d={areaPath} fill={`url(#area-grad-${s.key})`}
                style={{
                  opacity: play ? 1 : 0,
                  transition: `opacity 700ms ease ${delay + 250}ms`,
                }}
              />
              <path d={linePath} fill="none" stroke={s.color} strokeWidth={2.25}
                strokeLinecap="round" strokeLinejoin="round"
                pathLength={1}
                strokeDasharray={1}
                strokeDashoffset={play ? 0 : 1}
                style={{ transition: `stroke-dashoffset 1100ms cubic-bezier(.65,.02,.35,1) ${delay}ms` }}
              />
              {/* endpoint dot */}
              {pts.length > 0 && (
                <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={4}
                  fill="#fff" stroke={s.color} strokeWidth={2}
                  style={{
                    opacity: play ? 1 : 0,
                    transition: `opacity 400ms ease ${delay + 900}ms`,
                  }}
                />
              )}
            </g>
          );
        })}

        {/* X-axis labels */}
        {labels.map((label, i) => (
          <text key={i} x={getX(i)} y={svgHeight - padB + 22}
            textAnchor="middle" className="text-[11px] font-semibold fill-[#4B5A72]">
            {label}
          </text>
        ))}
      </svg>
    </div>
  );
}

/**
 * Custom lightweight SVG LineChart for Platform Overview.
 */
export function LineChart({ data = [], height = 180 }) {
  if (!data || data.length === 0) return null;

  // Scale height and maxVal
  const keys = ["listings", "enquiries", "users", "agents"];
  const maxVal = 100;

  // Dimensions inside the container
  const paddingLeft = 32;
  const paddingRight = 12;
  const paddingTop = 16;
  const paddingBottom = 24;

  const svgWidth = 600;
  const svgHeight = 200;

  const chartWidth = svgWidth - paddingLeft - paddingRight;
  const chartHeight = svgHeight - paddingTop - paddingBottom;

  const xStep = chartWidth / (data.length - 1);
  const getY = (val) => {
    const pct = Math.min(maxVal, Math.max(0, val)) / maxVal;
    return svgHeight - paddingBottom - pct * chartHeight;
  };

  const paths = {
    listings: "",
    enquiries: "",
    users: "",
    agents: "",
  };

  const colors = {
    listings: "#059669",  // green-600
    enquiries: "#2563EB", // blue-600
    users: "#7C3AED",     // purple-600
    agents: "#EA580C",    // orange-600
  };

  keys.forEach((key) => {
    let path = "";
    data.forEach((item, index) => {
      const x = paddingLeft + index * xStep;
      const y = getY(item[key] || 0);
      if (index === 0) {
        path += `M ${x} ${y}`;
      } else {
        path += ` L ${x} ${y}`;
      }
    });
    paths[key] = path;
  });

  const gridLines = [0, 25, 50, 75, 100];

  return (
    <div className="w-full select-none" style={{ height }}>
      <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} width="100%" height="100%" className="overflow-visible">
        {/* Horizontal Grid lines & Y-axis labels */}
        {gridLines.map((val) => {
          const y = getY(val);
          return (
            <g key={val} className="opacity-60">
              <line
                x1={paddingLeft}
                y1={y}
                x2={svgWidth - paddingRight}
                y2={y}
                stroke="#E5EAF2"
                strokeWidth={1}
                strokeDasharray={val === 0 ? "0" : "4 4"}
              />
              <text
                x={paddingLeft - 8}
                y={y + 3}
                textAnchor="end"
                className="text-[10px] fill-[#8492A8] font-medium"
              >
                {val}
              </text>
            </g>
          );
        })}

        {/* X-axis labels */}
        {data.map((item, index) => {
          const x = paddingLeft + index * xStep;
          return (
            <text
              key={index}
              x={x}
              y={svgHeight - 4}
              textAnchor="middle"
              className="text-[10px] fill-[#8492A8] font-medium"
            >
              {item.label}
            </text>
          );
        })}

        {/* Lines */}
        {keys.map((key) => (
          <path
            key={key}
            d={paths[key]}
            fill="none"
            stroke={colors[key]}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}

        {/* Data points */}
        {keys.map((key) =>
          data.map((item, index) => {
            const x = paddingLeft + index * xStep;
            const y = getY(item[key] || 0);
            return (
              <circle
                key={`${key}-${index}`}
                cx={x}
                cy={y}
                r={3}
                fill="#FFFFFF"
                stroke={colors[key]}
                strokeWidth={1.5}
                className="transition-all duration-200 hover:r-4"
              />
            );
          })
        )}
      </svg>
    </div>
  );
}
