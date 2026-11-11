import { useEffect, useState } from "react";
import { X, ExternalLink, Sparkles } from "lucide-react";
import { api } from "../../lib/api";

export default function AdPopup() {
  const [ad, setAd] = useState(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Check if dismissed in session
    const dismissed = sessionStorage.getItem("hero_ad_dismissed");
    if (dismissed) return;

    api.get("/advertisements?placement=hero_popup")
      .then((res) => {
        const activeAds = Array.isArray(res) ? res : res?.data || [];
        if (activeAds.length > 0) {
          setAd(activeAds[0]);
          setVisible(true);
        }
      })
      .catch(() => {});
  }, []);

  const handleDismiss = () => {
    setVisible(false);
    sessionStorage.setItem("hero_ad_dismissed", "true");
  };

  if (!visible || !ad) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-line">
        <button
          onClick={handleDismiss}
          className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80 transition"
          aria-label="Close Ad"
        >
          <X className="w-4 h-4" />
        </button>

        {ad.image_url ? (
          <div className="relative w-full max-h-[70vh] bg-slate-100">
            <img
              src={ad.image_url}
              alt={ad.title || "Featured Sponsor"}
              className="w-full h-full max-h-[70vh] object-contain"
            />
            <span className="absolute bottom-2 left-2 bg-black/70 text-white text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded">
              Sponsored
            </span>
          </div>
        ) : (
          <div className="p-6 bg-gradient-to-br from-brand-dark to-brand text-white text-center relative">
            <Sparkles className="w-8 h-8 mx-auto mb-2 opacity-80" />
            <span className="text-[10px] uppercase font-bold tracking-widest bg-white/20 px-2 py-0.5 rounded">
              Sponsored Announcement
            </span>
          </div>
        )}

        <div className="p-5 space-y-3">
          <h4 className="font-extrabold text-ink text-lg leading-snug">{ad.title || "Special Offer"}</h4>
          {ad.content && <p className="text-xs text-ink-secondary leading-relaxed">{ad.content}</p>}

          {ad.link_url && (
            <a
              href={ad.link_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl bg-brand text-white font-bold text-sm hover:bg-brand-dark hover:text-white transition shadow-md"
            >
              Learn More <ExternalLink className="w-4 h-4" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
