import { cn } from "../../lib/cn";

const tones = {
  success: "bg-green-50 text-green-700 border-green-200",
  warning: "bg-amber-50 text-amber-700 border-amber-200",
  danger: "bg-red-50 text-red-700 border-red-200",
  info: "bg-blue-50 text-blue-700 border-blue-200",
  accent: "bg-brand-accentLight text-brand-accentDark border-brand-accent/40",
  neutral: "bg-surface-muted text-ink-secondary border-line",
};

export default function Badge({ tone = "neutral", className, children, icon }) {
  return (
    <span className={cn(
      "inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded border",
      tones[tone] || tones.neutral,
      className
    )}>
      {icon}
      {children}
    </span>
  );
}
