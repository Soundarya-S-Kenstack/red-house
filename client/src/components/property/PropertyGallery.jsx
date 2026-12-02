import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X, Expand } from "lucide-react";
import { useScrollLock } from "../../hooks/useScrollLock";
import { cn } from "../../lib/cn";

/**
 * `tag` (a node) sits in the top-left corner of the main photo — the
 * listing's purpose tag on the property page. Used by service pages too.
 */
// The main frame takes the first photo's own aspect ratio, kept within these
// bounds so a very tall or very wide upload can't blow the layout up.
const MIN_RATIO = 4 / 3; // never taller than 4:3 — square/portrait photos sit in a 4:3 frame
const MAX_RATIO = 2;     // 2:1 panorama
const clampRatio = (r) => Math.min(MAX_RATIO, Math.max(MIN_RATIO, r));

/**
 * A photo shown whole (object-contain) over a blurred copy of itself, so the
 * leftover space reads as part of the picture rather than grey bars.
 */
function FitImage({ src, alt, onLoad, className }) {
  return (
    <div className={cn("relative h-full w-full overflow-hidden bg-slate-900", className)}>
      <img src={src} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-xl" />
      <img src={src} alt={alt} onLoad={onLoad} className="relative h-full w-full object-contain" />
    </div>
  );
}

export default function PropertyGallery({ images = [], title = "Property", tag = null }) {
  const [idx, setIdx] = useState(0);
  const [open, setOpen] = useState(false);
  // Width ÷ height of the main photo, measured once it loads.
  const [ratio, setRatio] = useState(16 / 9);
  const onMainLoad = (e) => {
    const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
    if (w && h) setRatio(clampRatio(w / h));
  };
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
      {/* Row height comes from the main photo's aspect ratio; the thumbnail
          column stretches to match it. max-h keeps a square photo from
          filling the whole screen on wide displays. */}
      <div className="grid grid-cols-4 gap-2 rounded-2xl overflow-hidden">
        <div
          className={cn("col-span-4 relative w-full bg-surface-muted group max-h-[420px]", images.length > 1 && "sm:col-span-3")}
          // w-full keeps the frame full width when max-h caps its height —
          // otherwise aspect-ratio shrinks the width and leaves a gap.
          style={{ aspectRatio: ratio }}
        >
          <button type="button" onClick={() => { setIdx(0); setOpen(true); }} className="block h-full w-full" aria-label={`Open ${title} photos`}>
            <FitImage src={images[0]} alt={`${title} — main photo`} onLoad={onMainLoad} />
          </button>
          {tag && <div className="absolute top-3 left-3">{tag}</div>}
          <button onClick={() => { setIdx(0); setOpen(true); }} className="absolute bottom-3 right-3 bg-white/90 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-card inline-flex items-center gap-1">
            <Expand className="w-3.5 h-3.5" /> {images.length > 1 ? `View all ${images.length} photos` : "View photo"}
          </button>
        </div>
        {images.length > 1 && <div
          className="col-span-1 hidden sm:grid gap-2"
          // One row per side photo (up to 3), so 1–2 extra photos fill the
          // column instead of leaving an empty slot.
          style={{ gridTemplateRows: `repeat(${Math.min(images.length - 1, 3)}, minmax(0, 1fr))` }}
        >
          {images.slice(1, 4).map((im, i) => (
            <button key={i} onClick={() => { setIdx(i + 1); setOpen(true); }} className="relative overflow-hidden bg-surface-muted">
              <FitImage src={im} alt={`View ${i + 2}`} className="absolute inset-0" />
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
