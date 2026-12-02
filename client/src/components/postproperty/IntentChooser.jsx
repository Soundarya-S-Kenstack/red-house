import { useNavigate } from "react-router-dom";
import {
  Building2, KeyRound, SearchCheck, ArrowRight, LayoutGrid,
  Handshake, BedDouble, Boxes, Wrench,
} from "lucide-react";
import { cn } from "../../lib/cn";

/**
 * Everything a partner can post, in one grid. Sell / Rent / Wanted run their
 * wizard inline on this page (`id` → onSelect); the rest have their own post
 * pages (`to`).
 */
const options = [
  {
    id: "sell",
    icon: Building2,
    accent: "from-blue-600 to-indigo-600",
    title: "Sell",
    ta: "விற்பனை",
    desc: "List your residential or commercial property for sale to verified buyers.",
  },
  {
    id: "rent",
    icon: KeyRound,
    accent: "from-emerald-600 to-teal-600",
    title: "Rent / Lease",
    ta: "வாடகை / குத்தகை",
    desc: "Find reliable tenants. Set rent, deposit and tenant preferences.",
  },
  {
    id: "wanted",
    icon: SearchCheck,
    accent: "from-amber-600 to-orange-600",
    title: "Wanted",
    ta: "தேவை",
    desc: "Tell owners & partners what you're looking for and get matching offers.",
  },
  {
    to: "/post-project",
    icon: LayoutGrid,
    accent: "from-sky-600 to-blue-700",
    title: "Project",
    ta: "திட்டம்",
    desc: "Layouts, plotted developments and apartment projects.",
  },
  {
    to: "/post-jv",
    icon: Handshake,
    accent: "from-violet-600 to-purple-700",
    title: "JV",
    ta: "கூட்டு முயற்சி",
    desc: "Offer land for a joint venture with builders and developers.",
  },
  {
    to: "/post-pg",
    icon: BedDouble,
    accent: "from-rose-500 to-pink-600",
    title: "PG / Hostel",
    ta: "பிஜி / விடுதி",
    desc: "Rooms and beds for students and working professionals.",
  },
  {
    to: "/post-product",
    icon: Boxes,
    accent: "from-cyan-600 to-teal-700",
    title: "Product",
    ta: "பொருள்",
    desc: "Sell building materials, furniture and home products.",
  },
  {
    to: "/post-service",
    icon: Wrench,
    accent: "from-slate-600 to-slate-800",
    title: "Service",
    ta: "சேவை",
    desc: "List your home service — plumbing, interiors, legal and more.",
  },
];

export default function IntentChooser({ onSelect }) {
  const navigate = useNavigate();

  return (
    <div className="grid grid-cols-3 gap-2.5 sm:gap-5">
      {options.map((o) => {
        const Icon = o.icon;
        return (
          <button
            key={o.id || o.to}
            type="button"
            onClick={() => (o.to ? navigate(o.to) : onSelect(o.id))}
            className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-3 sm:p-6 text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-blue-500/50 hover:shadow-xl hover:shadow-blue-500/10 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <div className="space-y-3 sm:space-y-4">
              <div className={cn(
                "flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-md transition-transform duration-300 group-hover:scale-110",
                o.accent
              )}>
                <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>

              <div>
                <h3 className="text-sm sm:text-xl font-bold text-slate-900 group-hover:text-blue-600 transition-colors leading-tight">
                  {o.title}
                </h3>
                <div lang="ta" className="mt-0.5 text-[11px] sm:text-sm font-medium text-slate-500 leading-snug">{o.ta}</div>
                <p className="hidden sm:block mt-2 text-sm leading-relaxed text-slate-600">
                  {o.desc}
                </p>
              </div>
            </div>

            <div className="mt-3 sm:mt-6 hidden sm:flex items-center gap-1.5 text-xs sm:text-sm font-bold text-blue-600 transition-all group-hover:translate-x-1">
              <span>Post now</span>
              <ArrowRight className="h-4 w-4" />
            </div>
          </button>
        );
      })}
    </div>
  );
}
