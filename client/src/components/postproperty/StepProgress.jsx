import { Check } from "lucide-react";
import { cn } from "../../lib/cn";

/**
 * Modern step indicator supporting two layouts:
 *   variant="pill"   — compact top ribbon of numbered pills (default, mobile-friendly)
 *   variant="stack"  — vertical timeline used inside the sticky sidebar on desktop
 */
export default function StepProgress({ steps, current, variant = "pill" }) {
  if (variant === "stack") {
    return (
      <ol className="relative space-y-4">
        {steps.map((s, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <li key={s} className="flex items-start gap-3 relative">
              {i < steps.length - 1 && (
                <span className={cn("absolute left-[15px] top-8 w-px h-6", done ? "bg-brand" : "bg-line")} />
              )}
              <div className={cn(
                "w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-bold shrink-0 border-2 transition",
                done   ? "bg-brand border-brand text-white"
                : active ? "bg-white border-brand text-brand ring-4 ring-brand-light"
                         : "bg-white border-line text-ink-muted"
              )}>
                {done ? <Check className="w-4 h-4" strokeWidth={3} /> : i + 1}
              </div>
              <div className="pt-1">
                <div className={cn("text-[13px] font-bold leading-tight", active ? "text-brand-dark" : done ? "text-ink" : "text-ink-muted")}>
                  {s}
                </div>
                <div className={cn("text-[11px] mt-0.5 font-medium", active ? "text-brand" : "text-ink-muted")}>
                  {done ? "Completed" : active ? "In progress" : "Upcoming"}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    );
  }

  // Pill (default) — horizontal, compact, wraps on small screens.
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
      {steps.map((s, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <div key={s} className="flex items-center gap-1.5 shrink-0">
            <div className={cn(
              "flex items-center gap-1.5 h-8 pl-1 pr-3 rounded-full text-xs font-bold border transition whitespace-nowrap",
              done   ? "border-brand bg-brand text-white"
              : active ? "border-brand bg-brand-light text-brand-dark"
                       : "border-line bg-white text-ink-muted"
            )}>
              <span className={cn(
                "w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-extrabold",
                done   ? "bg-white text-brand"
                : active ? "bg-brand text-white"
                         : "bg-surface-muted text-ink-muted"
              )}>
                {done ? <Check className="w-3.5 h-3.5" strokeWidth={3} /> : i + 1}
              </span>
              {s}
            </div>
            {i < steps.length - 1 && (
              <span className={cn("w-3 h-px shrink-0", done ? "bg-brand" : "bg-line")} />
            )}
          </div>
        );
      })}
    </div>
  );
}
