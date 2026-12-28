import {
  PlusCircle, Globe, List, QrCode, Calculator, Compass,
  LayoutDashboard, Settings, Megaphone, Clapperboard,
} from "lucide-react";

/**
 * The Channel Partner panel's only menu: the partner home tiles and the
 * desktop sidebar both render this list, so they always show the same eight
 * options. Order follows the partner's own sketch: Posting · Website /
 * Listing · QR Code / EMI · Compass / Dashboard · Setting.
 *
 * Posting opens the listing-type chooser as a modal over the partner panel
 * (AgentShell / AgentOfferings intercept key "post"); `to` stays as the
 * fallback page. Not the My Listings table, which partners kept landing on.
 *
 * `to: null` on Website is filled in by `partnerMenu(agentId)`.
 */
const PARTNER_MENU = [
  { key: "post",      to: "/post-property",        label: "Posting",   ta: "போஸ்டிங்",   icon: PlusCircle,      tone: "text-blue-600 bg-blue-50" },
  { key: "website",   to: null,                     label: "Website",   ta: "வெப்சைட்",   icon: Globe,           tone: "text-indigo-600 bg-indigo-50" },
  { key: "listing",   to: "/agent/listings",        label: "Listing",   ta: "லிஸ்டிங்",   icon: List,            tone: "text-emerald-600 bg-emerald-50" },
  { key: "qr",        to: "/agent/qr",              label: "QR Code",   ta: "QR கோட்",    icon: QrCode,          tone: "text-violet-600 bg-violet-50" },
  { key: "emi",       to: "/agent/emi-calculator",  label: "EMI",       ta: "இஎம்ஐ",      icon: Calculator,      tone: "text-amber-600 bg-amber-50" },
  { key: "compass",   to: "/agent/compass",         label: "Compass",   ta: "திசைகாட்டி", icon: Compass,         tone: "text-rose-600 bg-rose-50" },
  { key: "dashboard", to: "/agent/report",          label: "Dashboard", ta: "டாஷ்போர்டு", icon: LayoutDashboard, tone: "text-sky-600 bg-sky-50" },
  { key: "settings",  to: "/agent/settings",        label: "Setting",   ta: "அமைப்புகள்", icon: Settings,        tone: "text-slate-700 bg-slate-100" },
  { key: "shorts",    to: "/agent/shorts",          label: "Shorts",    ta: "ஷார்ட்ஸ்",    icon: Clapperboard,    tone: "text-red-600 bg-red-50" },
  { key: "advertisements", to: "/agent/advertisements", label: "Advertisements", ta: "விளம்பரங்கள்", icon: Megaphone, tone: "text-orange-600 bg-orange-50" },
];

/** The menu with "Website" pointing at the partner's public profile page. */
export function partnerMenu(agentId) {
  return PARTNER_MENU.map((t) =>
    t.key === "website" ? { ...t, to: agentId ? `/agents/${agentId}` : "/agent/settings" } : t
  );
}
