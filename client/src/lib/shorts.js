import { api } from "./api";
import { formatRange } from "./format";

/**
 * The four Shorts categories. `label`/`ta` are shown when posting; `tab`/`tabTa`
 * are the short forms on the feed's tabs. Values match ShortsService::CATEGORIES.
 */
export const SHORT_CATEGORIES = [
  { value: "sale", label: "House / Land for Sale", ta: "வீடு நிலம் விற்பனை", tab: "For Sale", tabTa: "விற்பனை" },
  { value: "rent", label: "House / Building for Rent", ta: "வீடு கட்டிடம் வாடகைக்கு", tab: "For Rent", tabTa: "வாடகைக்கு" },
  { value: "service", label: "Real Estate Services & Construction", ta: "ரியல் எஸ்டேட் சேவைகள் மற்றும் கட்டுமான பணிகள்", tab: "Services", tabTa: "சேவைகள்" },
  { value: "product", label: "Products for Sale", ta: "பொருட்கள் விற்பனை", tab: "Products", tabTa: "பொருட்கள்" },
];

/**
 * Uploads a short's video or cover: straight to S3 when the server has it set
 * up, else to the server. Returns what POST /agent/shorts expects for the file.
 */
export async function uploadShortFile(file, options = {}) {
  const { form, key } = await api.post("/uploads/short-form", { mime: file.type });
  if (form) {
    await api.uploadToStorage(form, file, options);
    return key;
  }
  const [path, field] = file.type === "video/mp4" ? ["/uploads/short-video", "video"] : ["/uploads/short-thumbnail", "image"];
  return (await api.uploadWithProgress(path, file, field, options)).url;
}

/** The category a listing's short gets; mirrors SocialPostRepository. */
export function listingCategory({ listingKind, listingType, wantedFor }) {
  const value = listingKind === "product" || listingKind === "service" ? listingKind
    : ["rent", "pg"].includes(listingType) || wantedFor === "rent_lease" ? "rent" : "sale";
  return SHORT_CATEGORIES.find((c) => c.value === value);
}

/** "₹ 18 K/month", "Budget ₹ 40 – 50 L", or null when there is no price. */
export function shortPrice(price) {
  if (!price) return null;
  return `${price.label ? `${price.label} ` : ""}${formatRange(price.min, price.max)}${price.suffix}`;
}

/** 1250 -> "1.3K" */
export const compactCount = (n) =>
  new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n || 0);

/**
 * Video props that hide the browser's own ways to save a short (menu button,
 * right-click, long-press). A deterrent only: whatever plays can be recorded.
 */
export const NO_DOWNLOAD = {
  controlsList: "nodownload",
  disablePictureInPicture: true,
  onContextMenu: (e) => e.preventDefault(),
  style: { WebkitTouchCallout: "none" },
};

export const shortName = (short) => short.title || short.caption || "Untitled short";

const GUEST_KEY = "cholan.viewer";
let guest = null;
/** A random id kept by this browser, so guests aren't shown the same shorts again. */
export function guestId() {
  if (guest) return guest;
  try { guest = localStorage.getItem(GUEST_KEY); } catch { /* storage blocked: per-visit id */ }
  if (!guest) {
    // Not crypto.randomUUID(): it is missing when the site is opened over plain http.
    guest = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
    try { localStorage.setItem(GUEST_KEY, guest); } catch { /* as above */ }
  }
  return guest;
}

// Views are sent in batches: one request per slide would be wasteful.
const COUNT_AFTER_MS = 2000;
const BATCH = 5;
let pending = new Map();

export function trackView(id, ms, done) {
  if (ms < COUNT_AFTER_MS && !done) return;
  const prev = pending.get(id);
  pending.set(id, { id, ms: Math.max(Math.round(ms), prev?.ms || 0), done: done || Boolean(prev?.done) });
  if (pending.size >= BATCH) flushViews();
}

export function flushViews() {
  if (!pending.size) return;
  const views = [...pending.values()];
  pending = new Map();
  // Losing a view is harmless, so failures aren't shown.
  api.post("/shorts/views", { viewer: guestId(), views }, { keepalive: true }).catch(() => {});
}
