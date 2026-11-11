import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { api } from "../../lib/api";

export default function AdBanner() {
  const [ad, setAd] = useState(null);

  // No dismiss control any more, so the old
  // `below_search_ad_dismissed` sessionStorage check is gone too — leaving it
  // would keep the ad permanently hidden for anyone who dismissed it before.
  useEffect(() => {
    api.get("/advertisements?placement=below_search")
      .then((res) => {
        const activeAds = Array.isArray(res) ? res : res?.data || [];
        if (activeAds.length > 0) setAd(activeAds[0]);
      })
      .catch(() => {});
  }, []);

  if (!ad) return null;

  const Wrapper = ad.link_url ? "a" : "div";
  const wrapperProps = ad.link_url
    ? { href: ad.link_url, target: "_blank", rel: "noopener noreferrer" }
    : {};

  return (
    <div className="w-full mt-4 relative">
      <Wrapper
        {...wrapperProps}
        className="relative block w-full overflow-hidden rounded-2xl border border-amber-200 shadow-sm"
      >
        {ad.image_url ? (
          <img
            src={ad.image_url}
            alt={ad.title || "Advertisement"}
            className="w-full h-auto max-h-[220px] object-contain bg-slate-50"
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
    </div>
  );
}
