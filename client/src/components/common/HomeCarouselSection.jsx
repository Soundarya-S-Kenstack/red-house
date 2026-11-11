import { useRef } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import EmptyState from "./EmptyState";

/**
 * Generic horizontal-scroll home section, reused for the Property Listing,
 * Product Listing, and Service Listing sections (Recommended Projects uses
 * its own copy of this same pattern for the Project Listing section).
 */
export default function HomeCarouselSection({ title, subtitle, viewAllLink, items, renderItem, scrollBy = 260 }) {
  const ref = useRef(null);
  const scroll = (dir) => ref.current?.scrollBy({ left: dir * scrollBy, behavior: "smooth" });

  return (
    <section className="py-10">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-ink">{title}</h2>
          {subtitle && <p className="text-sm text-ink-secondary">{subtitle}</p>}
        </div>
        {viewAllLink && (
          <Link to={viewAllLink} className="text-sm font-semibold text-brand hover:underline whitespace-nowrap">
            View all
          </Link>
        )}
      </div>
      {items.length === 0 ? (
        <EmptyState title={`No ${title.toLowerCase()} yet`} />
      ) : (
        <div className="relative">
          <button
            onClick={() => scroll(-1)}
            className="hidden md:flex absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1/2 z-10 w-9 h-9 rounded-full border border-line bg-white shadow-md hover:bg-surface-muted items-center justify-center"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => scroll(1)}
            className="hidden md:flex absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 z-10 w-9 h-9 rounded-full border border-line bg-white shadow-md hover:bg-surface-muted items-center justify-center"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <div ref={ref} className="flex gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-2 items-stretch">
            {items.map((item) => (
              <div key={item.id} className="snap-start flex self-stretch">
                {renderItem(item)}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
