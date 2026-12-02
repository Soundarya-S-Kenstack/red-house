import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { api } from "../../lib/api";
import { cn } from "../../lib/cn";

/**
 * Below-search advertisement strip. Shows every active `below_search` ad —
 * as many as the admin uploads — rotating like the hero banner. A single ad
 * renders on its own with no slider controls.
 */
export default function AdBanner({ interval = 5000 }) {
  const [ads, setAds] = useState([]);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  // No dismiss control any more, so the old
  // `below_search_ad_dismissed` sessionStorage check is gone too — leaving it
  // would keep the ad permanently hidden for anyone who dismissed it before.
  useEffect(() => {
    api.get("/advertisements?placement=below_search")
      .then((res) => {
        const activeAds = Array.isArray(res) ? res : res?.data || [];
        setAds(activeAds);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (ads.length <= 1 || paused) return;
    const id = setInterval(() => setActive((i) => (i + 1) % ads.length), interval);
    return () => clearInterval(id);
  }, [ads.length, interval, paused]);

  if (!ads.length) return null;

  const go = (delta) => setActive((i) => (i + delta + ads.length) % ads.length);
  const many = ads.length > 1;

  return (
    <div
      className="w-full mt-4 relative"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-roledescription={many ? "carousel" : undefined}
    >
      <div className="relative w-full overflow-hidden rounded-2xl border border-amber-200 shadow-sm bg-slate-50">
        {/* Slides share one grid cell, so the strip takes the height of the
            tallest ad and crossfading never makes the page jump. */}
        <div className="grid">
          {ads.map((ad, i) => (
            <AdSlide key={ad.id ?? i} ad={ad} visible={i === active} />
          ))}
        </div>

        {many && (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Previous ad"
              className="absolute left-2 top-1/2 -translate-y-1/2 z-10 h-8 w-8 rounded-full bg-white/85 text-ink shadow flex items-center justify-center hover:bg-white"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Next ad"
              className="absolute right-2 top-1/2 -translate-y-1/2 z-10 h-8 w-8 rounded-full bg-white/85 text-ink shadow flex items-center justify-center hover:bg-white"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-10 flex gap-1.5">
              {ads.map((ad, i) => (
                <button
                  key={ad.id ?? i}
                  type="button"
                  onClick={() => setActive(i)}
                  aria-label={`Show ad ${i + 1}`}
                  className={cn(
                    "h-1.5 rounded-full transition-all duration-500",
                    i === active ? "w-6 bg-amber-600" : "w-1.5 bg-amber-600/40"
                  )}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function AdSlide({ ad, visible }) {
  const Wrapper = ad.link_url ? "a" : "div";
  const wrapperProps = ad.link_url
    ? { href: ad.link_url, target: "_blank", rel: "noopener noreferrer" }
    : {};

  return (
    <Wrapper
      {...wrapperProps}
      aria-hidden={!visible}
      tabIndex={visible ? undefined : -1}
      className={cn(
        "relative block w-full [grid-area:1/1] transition-opacity duration-700 ease-in-out",
        visible ? "opacity-100 z-[1]" : "opacity-0 pointer-events-none"
      )}
    >
      {ad.image_url ? (
        <img
          src={ad.image_url}
          alt={ad.title || "Advertisement"}
          className="w-full h-auto max-h-[220px] object-contain bg-slate-50"
          loading="lazy"
        />
      ) : (
        <div className="w-full h-24 bg-gradient-to-r from-amber-50/90 via-orange-50/70 to-amber-50/90 flex items-center px-5">
          <h5 className="font-bold text-ink text-sm">{ad.title}</h5>
        </div>
      )}

      <span className="absolute top-3 left-3 text-[10px] font-bold uppercase tracking-wider bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded shadow-sm">
        Ad
      </span>
      {ad.link_url && (
        <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 text-xs font-bold bg-amber-600 text-white px-4 py-2 rounded-xl shadow-sm">
          Explore <ExternalLink className="w-3.5 h-3.5" />
        </span>
      )}
    </Wrapper>
  );
}
