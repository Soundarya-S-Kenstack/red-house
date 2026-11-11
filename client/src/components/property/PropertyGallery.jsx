import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X, Expand } from "lucide-react";
import { useScrollLock } from "../../hooks/useScrollLock";
import { cn } from "../../lib/cn";

/**
 * `tag` (a node) sits in the top-left corner of the main photo — the
 * listing's purpose tag on the property page. Used by service pages too.
 */
export default function PropertyGallery({ images = [], title = "Property", tag = null }) {
  const [idx, setIdx] = useState(0);
  const [open, setOpen] = useState(false);
  const prev = useCallback(() => setIdx((i) => (i - 1 + images.length) % images.length), [images.length]);
  const next = useCallback(() => setIdx((i) => (i + 1) % images.length), [images.length]);

  // The lightbox had no keyboard support and no scroll lock — Escape did
  // nothing and the page scrolled behind the overlay.
  useScrollLock(open);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
      else if (e.key === "ArrowLeft") prev();
      else if (e.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, prev, next]);

  if (!images.length) return null;

  return (
    <>
      <div className="grid grid-cols-4 gap-2 h-[260px] sm:h-[380px] rounded-2xl overflow-hidden">
        <div className={cn("col-span-4 relative bg-surface-muted group", images.length > 1 && "sm:col-span-3")}>
          <button type="button" onClick={() => { setIdx(0); setOpen(true); }} className="block h-full w-full" aria-label={`Open ${title} photos`}>
            <img src={images[0]} alt={`${title} — main photo`} className="w-full h-full object-cover" />
          </button>
          {tag && <div className="absolute top-3 left-3">{tag}</div>}
          <button onClick={() => { setIdx(0); setOpen(true); }} className="absolute bottom-3 right-3 bg-white/90 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-card inline-flex items-center gap-1">
            <Expand className="w-3.5 h-3.5" /> {images.length > 1 ? `View all ${images.length} photos` : "View photo"}
          </button>
        </div>
        {images.length > 1 && <div className="col-span-1 hidden sm:grid grid-rows-3 gap-2">
          {images.slice(1, 4).map((im, i) => (
            <button key={i} onClick={() => { setIdx(i + 1); setOpen(true); }} className="relative overflow-hidden bg-surface-muted">
              <img src={im} alt={`View ${i + 2}`} className="w-full h-full object-cover" />
              {i === 2 && images.length > 4 && (
                <div className="absolute inset-0 bg-black/50 flex items-center justify-center text-white font-semibold">+{images.length - 4}</div>
              )}
            </button>
          ))}
        </div>}
      </div>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${title} — photo ${idx + 1} of ${images.length}`}
          className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          {/* 44px targets — these are the primary gallery controls on touch,
              and were previously ~40px with tight padding. */}
          <button
            aria-label="Close gallery"
            className="absolute top-4 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
            onClick={() => setOpen(false)}
          >
            <X className="w-5 h-5" />
          </button>
          <button
            aria-label="Previous photo"
            className="absolute left-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
            onClick={(e) => { e.stopPropagation(); prev(); }}
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <img
            src={images[idx]}
            alt={`${title} — photo ${idx + 1} of ${images.length}`}
            className="max-h-[85vh] max-w-full object-contain rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            aria-label="Next photo"
            className="absolute right-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
            onClick={(e) => { e.stopPropagation(); next(); }}
          >
            <ChevronRight className="w-6 h-6" />
          </button>
          <div className="absolute bottom-4 text-white/70 text-xs">{idx + 1} / {images.length}</div>
        </div>
      )}
    </>
  );
}
