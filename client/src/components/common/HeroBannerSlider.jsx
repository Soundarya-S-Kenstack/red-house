import { useEffect, useState } from "react";
import { cn } from "../../lib/cn";

/**
 * Auto-scrolling crossfade banner for the hero section background.
 * Purely decorative (aria-hidden, pointer-events-none) — sits behind the
 * hero's actual content, which stays in its own stacking layer above this.
 */
export default function HeroBannerSlider({ images, interval = 5000 }) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (images.length <= 1) return;
    const id = setInterval(() => setActive((i) => (i + 1) % images.length), interval);
    return () => clearInterval(id);
  }, [images.length, interval]);

  return (
    <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
      {images.map((src, i) => (
        <div
          key={src}
          className={cn(
            "absolute inset-0 bg-center bg-cover bg-no-repeat transition-opacity duration-1000 ease-in-out",
            i === active ? "opacity-100" : "opacity-0"
          )}
          style={{ backgroundImage: `url(${src})` }}
        />
      ))}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-1.5 z-10">
        {images.map((src, i) => (
          <span
            key={src}
            className={cn(
              "h-1.5 rounded-full transition-all duration-500",
              i === active ? "w-6 bg-white" : "w-1.5 bg-white/50"
            )}
          />
        ))}
      </div>
    </div>
  );
}
