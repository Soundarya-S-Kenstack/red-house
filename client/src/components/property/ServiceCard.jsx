import { Link } from "react-router-dom";
import { Briefcase, MapPin, Star } from "lucide-react";
import { formatINR } from "../../lib/format";
import { cn } from "../../lib/cn";
import { BilingualField, BilingualJoin } from "../common/Bilingual";

const FALLBACK_SERVICE_IMAGE = "https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=800&q=70";

export default function ServiceCard({ service: s, compact = false, className }) {
  const startingPrice = s.pricingPlans?.length
    ? Math.min(...s.pricingPlans.map((p) => p.price))
    : null;

  const imgSrc = (Array.isArray(s?.images) && s.images[0]) || s?.image || s?.img || FALLBACK_SERVICE_IMAGE;

  return (
    <Link
      to={`/service/${s.slug}`}
      className={cn("card overflow-hidden group hover:shadow-pop transition-shadow flex flex-col h-full", className)}
    >
      <div className="relative w-full aspect-[4/3] min-h-[160px] overflow-hidden bg-surface-muted shrink-0" style={{ aspectRatio: "4 / 3" }}>
        <img
          src={imgSrc}
          alt={s.businessName}
          loading="lazy"
          onError={(e) => { e.currentTarget.src = FALLBACK_SERVICE_IMAGE; }}
          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
      </div>
      <div className="p-3 flex flex-1 flex-col justify-between">
        <div>
          <div className="text-[11px] text-ink-muted flex items-start gap-1">
            <Briefcase className="w-3 h-3 shrink-0 mt-0.5" />
            <BilingualField
              row={s}
              field={s.subcategory ? "subcategory" : "category"}
              className="min-w-0"
            />
          </div>
          <div className="mt-1 font-semibold text-sm text-ink line-clamp-1 group-hover:text-brand transition">{s.businessName}</div>
          <div className="mt-1 flex items-start gap-1 text-xs text-ink-muted">
            <MapPin className="w-3 h-3 shrink-0 mt-0.5" />
            {s.locality || s.city
              ? <BilingualJoin row={s} fields={["locality", "city"]} className="min-w-0" />
              : <span className="truncate">Tamil Nadu</span>}
          </div>
          {!compact && s.yearsExperience && (
            <div className="mt-1 flex items-center gap-1 text-xs text-ink-muted">
              <Star className="w-3 h-3 text-brand-accent fill-brand-accent shrink-0" />{s.yearsExperience}+ yrs experience
            </div>
          )}
        </div>
        {startingPrice !== null && (
          <div className="mt-3 pt-2 border-t border-line/60 text-sm font-bold text-brand-accentDark">
            From {formatINR(startingPrice)}
          </div>
        )}
      </div>
    </Link>
  );
}

