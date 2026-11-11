import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef } from "react";
import PropertyCard from "./PropertyCard";
import { useAllProjects } from "../../hooks/useProperties";

export default function RecommendedProjects() {
  const projects = useAllProjects();
  const ref = useRef(null);
  const scroll = (dir) => ref.current?.scrollBy({ left: dir * 340, behavior: "smooth" });
  const items = [...projects]
    .sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0))
    .slice(0, 10);
  return (
    <section className="py-10">
      <div className="mb-5">
        <h2 className="text-2xl font-bold text-ink">Recommended Projects</h2>
        <p className="text-sm text-ink-secondary">The most searched projects across Tamil Nadu</p>
      </div>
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
        <div ref={ref} className="flex gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-2">
          {items.map((p) => (
            <div key={p.id} className="min-w-[280px] max-w-[300px] snap-start">
              <PropertyCard property={p} compact />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
