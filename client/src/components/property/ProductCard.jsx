import { Link } from "react-router-dom";
import { Tag } from "lucide-react";
import { formatINR } from "../../lib/format";
import { cn } from "../../lib/cn";
import { BilingualField } from "../common/Bilingual";

const FALLBACK_PRODUCT_IMAGE = "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=800&q=70";

export default function ProductCard({ product: p, compact = false, className }) {
  const imgSrc = (Array.isArray(p?.images) && p.images[0]) || p?.image || p?.img || FALLBACK_PRODUCT_IMAGE;

  return (
    <Link
      to={`/product/${p.slug}`}
      className={cn("card overflow-hidden group hover:shadow-pop transition-shadow flex flex-col h-full", className)}
    >
      <div className="relative w-full aspect-square min-h-[160px] overflow-hidden bg-surface-muted shrink-0" style={{ aspectRatio: "1 / 1" }}>
        <img
          src={imgSrc}
          alt={p.title}
          loading="lazy"
          onError={(e) => { e.currentTarget.src = FALLBACK_PRODUCT_IMAGE; }}
          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
        {p.condition === "Used" && (
          <span className="absolute top-2 left-2 bg-white/95 text-ink text-[10px] font-semibold px-2 py-0.5 rounded-full shadow-sm z-10">Used</span>
        )}
      </div>
      <div className="p-3 flex flex-1 flex-col justify-between">
        <div>
          <div className="text-[11px] text-ink-muted flex items-start gap-1">
            <Tag className="w-3 h-3 shrink-0 mt-0.5" />
            <BilingualField
              row={p}
              field={p.subcategory ? "subcategory" : "category"}
              className="min-w-0"
            />
          </div>
          <div className="mt-1 font-semibold text-sm text-ink line-clamp-2 leading-snug group-hover:text-brand transition">{p.title}</div>
          {p.brand && <div className="mt-0.5 text-xs text-ink-muted truncate">{p.brand}</div>}
        </div>
        <div className="mt-3 pt-2 border-t border-line/60 flex items-center gap-2">
          <span className="font-bold text-brand-accentDark text-base">{formatINR(p.discountPrice ?? p.price)}</span>
          {p.discountPrice && p.price && p.discountPrice < p.price && (
            <span className="text-xs text-ink-muted line-through">{formatINR(p.price)}</span>
          )}
          {!compact && <span className="text-[11px] text-ink-muted ml-auto">/ {p.unit}</span>}
        </div>
      </div>
    </Link>
  );
}


