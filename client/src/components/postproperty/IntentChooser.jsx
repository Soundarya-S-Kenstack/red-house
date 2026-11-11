import { Building2, KeyRound, SearchCheck, ArrowRight, Sparkles } from "lucide-react";
import { cn } from "../../lib/cn";

const options = [
  {
    id: "sell",
    icon: Building2,
    badge: "Popular",
    badgeColor: "bg-blue-100 text-blue-700",
    accent: "from-blue-600 to-indigo-600",
    title: "Sell",
    desc: "List your residential or commercial property for sale to thousands of verified buyers.",
  },
  {
    id: "rent",
    icon: KeyRound,
    badge: "High Demand",
    badgeColor: "bg-emerald-100 text-emerald-700",
    accent: "from-emerald-600 to-teal-600",
    title: "Rent / Lease",
    desc: "Find reliable tenants. Set monthly rent, security deposit, and tenant preferences.",
  },
  {
    id: "wanted",
    icon: SearchCheck,
    badge: "Instant Live",
    badgeColor: "bg-amber-100 text-amber-700",
    accent: "from-amber-600 to-orange-600",
    title: "Wanted",
    desc: "Tell owners & agents what you're looking for to receive direct matching offers.",
  },
];

export default function IntentChooser({ onSelect }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
      {options.map((o) => {
        const Icon = o.icon;
        return (
          <button
            key={o.id}
            type="button"
            onClick={() => onSelect(o.id)}
            className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-7 text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-blue-500/50 hover:shadow-xl hover:shadow-blue-500/10 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className={cn(
                  "flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-md transition-transform duration-300 group-hover:scale-110",
                  o.accent
                )}>
                  <Icon className="h-6 w-6" />
                </div>
                <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider", o.badgeColor)}>
                  <Sparkles className="h-3 w-3" /> {o.badge}
                </span>
              </div>

              <div>
                <h3 className="text-xl font-bold text-slate-900 group-hover:text-blue-600 transition-colors">
                  {o.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {o.desc}
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-2 text-sm font-bold text-blue-600 transition-all group-hover:translate-x-1">
              <span>Start Listing</span>
              <ArrowRight className="h-4 w-4" />
            </div>
          </button>
        );
      })}
    </div>
  );
}
