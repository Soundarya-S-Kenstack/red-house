import Badge from "../common/Badge";
import { cn } from "../../lib/cn";

/**
 * Text-only tabs, each with its own accent drawn from a blue-family ramp
 * (indigo → brand blue → cyan → teal). The row previously rendered every
 * label in the same grey, which read as plain and gave no cue that the tabs
 * are different destinations.
 *
 * Hues are deliberately kept within ~200°–260° so the row still reads as one
 * blue theme rather than a rainbow — only the active tab shows its full
 * colour (text, underline and a soft tinted pill), while inactive tabs stay
 * muted and pick their colour up on hover.
 *
 * `value` stays "buy" (the route/query contract the rest of the app is built
 * on); only the visible label is "Sell".
 *
 * Colours are inline styles, not Tailwind classes: class names must exist as
 * complete literals at build time, so `text-[${t.color}]` would be purged.
 */
// Each colour clears 4.5:1 (WCAG AA for normal text) against both its own
// tint and white — the lighter mid-tones these were picked from (#0891B2,
// #0D9488 …) only reached ~3.5:1, which is too low for 12–16px labels.
const tabs = [
  { value: "buy",     label: "Sell",     color: "#4F46E5", tint: "#EEF2FF" }, // indigo
  { value: "rent",    label: "Rent / Lease", color: "#2563EB", tint: "#EFF6FF" }, // blue
  { value: "wanted",  label: "Wanted",   color: "#0059A8", tint: "#EAF6FF" }, // brand dark
  { value: "project", label: "Projects", color: "#0369A1", tint: "#E0F2FE" }, // sky
  { value: "jv",      label: "JV",       color: "#6D28D9", tint: "#F5F3FF" }, // violet
  { value: "pg",      label: "PG / Hostel", color: "#BE185D", tint: "#FDF2F8" }, // pink
  { value: "product", label: "Products", color: "#0E7490", tint: "#ECFEFF" }, // cyan
  { value: "service", label: "Services", color: "#0F766E", tint: "#F0FDFA" }, // teal
];

// `square` drops the corner rounding — for the search popup, where the tabs
// sit under a header rather than at a card's rounded top edge.
export default function SearchTabs({ value, onChange, square = false }) {
  const last = tabs.length - 1;

  return (
    <div className="grid grid-cols-4 grid-rows-2 md:flex md:h-[68px] md:items-center md:overflow-x-auto md:no-scrollbar">
      {tabs.map((t, i) => {
        const active = value === t.value;

        // The tab strip sits in the search card's rounded top corners, and
        // the card must stay overflow-visible so open dropdowns aren't
        // clipped — so it can't clip these itself. The corner tabs therefore
        // round their own outer edges to match the card's 24px radius, or a
        // selected first/last tab paints a square block over them.
        //
        // Mobile is a 4-col × 2-row grid: the top corners belong to tabs 0
        // and 3, and nothing rounds at the bottom (the fields sit below).
        // Desktop is a single row, so only the true first and last tabs do.
        const corners = square ? "" : [
          i === 0 ? "rounded-tl-[23px]" : "",
          // Top-right on mobile only; on desktop that corner moves to the
          // final tab, so tab 2 must give it back.
          i === 3 ? "rounded-tr-[23px] md:rounded-tr-none" : "",
          i === last ? "md:rounded-tr-[23px]" : "",
        ].filter(Boolean).join(" ");

        return (
          <button
            key={t.value}
            onClick={() => onChange?.(t.value)}
            style={{
              color: active ? t.color : undefined,
              backgroundColor: active ? t.tint : undefined,
              // Drives the hover colour without a stylesheet rule, so each
              // tab can hint at its own accent before being selected.
              "--tab-color": t.color,
            }}
            className={cn(
              "relative flex h-[52px] items-center justify-center whitespace-nowrap px-1.5 text-[11px] font-semibold transition-colors min-[400px]:text-xs sm:text-sm",
              "md:h-full md:min-w-0 md:flex-1 md:px-3 md:text-[15px]",
              corners,
              active
                ? "font-bold"
                : "text-ink-secondary hover:text-[var(--tab-color)] hover:bg-surface-muted"
            )}
          >
            <span className="relative inline-flex items-start">
              {t.label}
              {t.dot && <span className="ml-0.5 -mt-0.5 h-1.5 w-1.5 rounded-full bg-danger" />}
            </span>
            {t.post && <Badge tone="success" className="!px-2 !py-1 text-[11px]">FREE</Badge>}
            {active && (
              <span
                className="absolute bottom-0 left-3 right-3 md:left-5 md:right-5 h-0.5 rounded-full"
                style={{ backgroundColor: t.color }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
