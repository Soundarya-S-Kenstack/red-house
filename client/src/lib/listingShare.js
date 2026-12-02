import { useEffect, useState } from "react";
import { UNITS_PER_CENT, formatPossession } from "./format";
import { FURNISHING_TA, POSSESSION_TA } from "./bilingual";
import { buildSharePoster } from "./sharePoster";
import { api, ApiError } from "./api";
import { formatLocation, locationsOf } from "./wantedLocations";
import { jvLabel, jvTa, shareRatio } from "./jv";

/** Photos attached per share — enough to show the listing without flooding the chat. */
const MAX_SHARE_IMAGES = 5;
// One shared empty list, so hooks depending on "no photos yet" stay stable.
const NO_FILES = [];


/**
 * Public page for a listing — mirrors the SPA's detail routes and the
 * server's WhatsAppService::listingUrl, so shared links never 404.
 */
export function listingPageUrl(kind, slug) {
  if (!slug || typeof window === "undefined") return "";
  const path = kind === "product" ? "/product/" : kind === "service" ? "/service/" : "/property/";
  return `${window.location.origin}${path}${slug}`;
}

/** "₹ 45 லட்சம்", "₹ 1.2 கோடி" — formatINR() in Tamil (mirrors WhatsAppService::inr). */
export function formatINRTa(n) {
  if (n == null || Number.isNaN(Number(n))) return null;
  const v = Number(n);
  const fmt = (x, dp) => String(Number(x.toFixed(dp)));
  if (v >= 1_00_00_000) return `₹ ${fmt(v / 1_00_00_000, 2)} கோடி`;
  if (v >= 1_00_000) return `₹ ${fmt(v / 1_00_000, 2)} லட்சம்`;
  if (v >= 1000) return `₹ ${fmt(v / 1000, 1)} ஆயிரம்`;
  return `₹ ${v}`;
}

const rangeTa = (min, max) => {
  if (min == null && max == null) return null;
  if (min == null || max == null || Number(min) === Number(max)) return formatINRTa(min ?? max);
  return `${formatINRTa(min)} – ${formatINRTa(max)}`;
};

const CATEGORY_TA = { residential: "குடியிருப்பு", commercial: "வணிகம்", plot: "மனை" };
const PRICE_UNIT_TA = { per_sqft: "சதுர அடி", per_sqm: "சதுர மீட்டர்", per_cent: "சென்ட்", per_acre: "ஏக்கர்", per_ground: "கிரவுண்ட்" };
const PROPERTY_AGE_TA = { "0-1": "0 - 1 ஆண்டு", "1-3": "1 - 3 ஆண்டுகள்", "3-5": "3 - 5 ஆண்டுகள்", "5-10": "5 - 10 ஆண்டுகள்", "10+": "10 ஆண்டுகளுக்கு மேல்" };
const num = (n) => Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const unitPriceTa = (p) => (p.unitPrice ? `${formatINRTa(p.unitPrice)} / ${PRICE_UNIT_TA[p.priceUnit] || "யூனிட்"}` : null);

function jvTermsTa(jv) {
  return (jv?.terms || [])
    .map((t) => {
      const ratio = t === "builtup_share" ? shareRatio(jv.ownerBuiltupShare)
        : t === "profit_share" ? shareRatio(jv.ownerProfitShare) : null;
      const label = jvTa("terms", t) || jvLabel("terms", t);
      return ratio ? `${label} ${ratio}` : label;
    })
    .filter(Boolean)
    .join(" · ");
}

/** The headline price line in Tamil, or null (mirrors WhatsAppService::postPrice). */
function priceLineTa(p) {
  switch (p.listingType) {
    case "jv": {
      const terms = jvTermsTa(p.jv);
      return terms ? `*JV விதிமுறைகள்:* ${terms}` : null;
    }
    case "wanted": {
      const v = rangeTa(p.budgetMin, p.budgetMax);
      return v ? `*பட்ஜெட்:* ${v}` : null;
    }
    case "pg": {
      const rents = (p.pg?.sharing || []).map((s) => s.rent).filter((n) => n > 0);
      const from = rents.length ? Math.min(...rents) : p.monthlyRent;
      return from ? `*${rents.length > 1 ? "வாடகை முதல்" : "மாத வாடகை"}:* ${formatINRTa(from)}` : null;
    }
    case "rent":
      if (p.rentOrLease === "lease") return p.leaseDeposit ? `*குத்தகை முன்பணம்:* ${formatINRTa(p.leaseDeposit)}` : null;
      return p.monthlyRent ? `*மாத வாடகை:* ${formatINRTa(p.monthlyRent)}` : null;
    default: {
      if (p.listingType === "project" && p.priceMin == null && p.priceMax == null && p.unitPrice) {
        return `*யூனிட் விலை:* ${unitPriceTa(p)}`;
      }
      const v = rangeTa(p.priceMin, p.priceMax);
      return v ? `*சிறந்த விலை:* ${v}` : null;
    }
  }
}

function purposeTa(p) {
  switch (p.listingType) {
    case "rent": return p.rentOrLease === "lease" ? "குத்தகை" : "வாடகை";
    case "wanted": return p.wantedFor === "rent_lease" ? "தேவை (வாடகைக்கு)" : p.wantedFor === "buy" ? "தேவை (வாங்க)" : "தேவை";
    case "project": return "திட்டம்";
    case "pg": return "PG / விடுதி";
    case "jv": return "கூட்டு முயற்சி (JV)";
    default: return "விற்பனை";
  }
}

/**
 * The full listing as a WhatsApp message, in Tamil: headline, price,
 * location, the Overview facts, amenities, description and the page link —
 * the same wording as the server's WhatsApp post
 * (WhatsAppService::listingPostText). Master values use their Tamil names
 * where the listing carries them (typeTa, cityTa, …) or the caller passes
 * them (facingTa, areaUnitTa, Tamil amenityNames); title, description and
 * address are the poster's own text and go out as typed.
 *
 * `*text*` is WhatsApp bold. No emoji: WhatsApp Desktop/Web turns emoji
 * passed through a wa.me link into "?" boxes.
 */
export function listingShareText(p, { amenityNames = [], contactPhone, url, facingTa, areaUnitTa } = {}) {
  if (!p) return "";
  const isProject = p.listingType === "project";

  const lines = [`*${p.title}*`];
  const category = p.subcategory
    ? (p.subcategoryTa || p.subcategory)
    : (p.categoryTa || CATEGORY_TA[p.category] || null);
  const tags = [...new Set([purposeTa(p), p.typeTa || p.type, category].filter(Boolean))];
  if (tags.length) lines.push(tags.join(" · "));
  if (isProject && p.builder) lines.push(`கட்டுநர்: ${p.builder}`);
  const price = priceLineTa(p);
  if (price) lines.push("", price);

  const many = locationsOf(p);
  const place = many.length > 1
    ? many.map((l) => formatLocation(l)).join(" · ")
    : [...new Set([p.localityTa || p.locality, p.cityTa || p.city, p.districtTa || p.district].filter(Boolean))].join(", ");
  if (place) lines.push(`*${many.length > 1 ? "இடங்கள்" : "இடம்"}:* ${place}`);
  if (p.address) lines.push(p.address);

  const unit = areaUnitTa || p.areaUnitTa || p.areaUnit || "sqft";
  const area = p.areaMin != null
    ? `${num(p.areaMin)}${p.areaMax != null && Number(p.areaMax) !== Number(p.areaMin) ? ` – ${num(p.areaMax)}` : ""} ${unit}`
    : null;
  const perSqft = p.pricePerSqft ? formatINRTa(p.pricePerSqft) : null;
  const status = p.possessionStatus ? (POSSESSION_TA[p.possessionStatus] || p.possessionStatus) : null;
  const perCent = UNITS_PER_CENT[p.priceUnit];
  let facts = isProject
    ? [
        ["அளவுகள்", area],
        ["யூனிட் விலை", unitPriceTa(p)],
        ["விலை / சென்ட்", p.unitPrice && perCent ? formatINRTa(Math.round(p.unitPrice * perCent)) : null],
        ["விலை / சதுர அடி", perSqft],
        ["மொத்த நிலப்பரப்பு", p.totalLandArea ? `${p.totalLandArea} ${unit}` : null],
        ["மொத்த யூனிட்கள்", p.totalUnits],
        ["கிடைக்கும் யூனிட்கள்", p.availableUnits],
        ["அறிமுக தேதி", p.launchDate ? new Date(p.launchDate).toLocaleDateString("ta-IN", { day: "numeric", month: "short", year: "numeric" }) : null],
        ["ஒப்படைப்பு", status || (p.possession ? formatPossession(p.possession, p.possessionStatus) : null)],
        ["கட்டணத் திட்டம்", p.paymentPlan],
        ["வீட்டுக் கடன்", p.loanAvailable ? "கிடைக்கும்" : null],
        ["RERA", p.rera],
      ]
    : [
        ["பரப்பளவு", area],
        ["அளவு (நீளம் × அகலம்)", p.plotLength && p.plotWidth ? `${num(p.plotLength)} × ${num(p.plotWidth)} அடி` : null],
        ["விலை / சதுர அடி", perSqft],
        ["திசை", p.facing ? (facingTa || p.facing) : null],
        ["ஃபர்னிஷிங்", p.furnishing ? (FURNISHING_TA[p.furnishing] || p.furnishing) : null],
        ["தளம்", p.floor],
        ["கட்டிட வயது", p.propertyAge ? (PROPERTY_AGE_TA[p.propertyAge] || p.propertyAge) : p.ageYears ? `${p.ageYears} ஆண்டு` : null],
        ["நிலை", status],
        ["RERA", p.rera],
      ];
  if (p.listingType === "jv" && p.jv) {
    const jv = p.jv;
    facts = [
      ["பரப்பளவு", Number(jv.landArea) > 0 ? `${num(jv.landArea)} ${jvTa("areaUnit", jv.landAreaUnit) || jv.landAreaUnit || ""}`.trim() : area],
      ["சொத்து வகை", jvTa("landType", jv.landType) || null],
      ["திட்ட வகை", (jv.projectTypes || []).map((v) => jvTa("projectTypes", v) || jvLabel("projectTypes", v)).join(", ")],
      ["சாலை அகலம்", Number(jv.roadWidth) > 0 ? `${num(jv.roadWidth)} ${jv.roadWidthUnit === "m" ? "மீட்டர்" : "அடி"}` : null],
      ["அடையாளம்", jv.landmark],
    ];
  }
  const filled = facts.filter(([, v]) => v != null && v !== "" && v !== "—");
  if (filled.length) {
    lines.push("", isProject ? "*திட்ட விவரங்கள்*" : "*விவரங்கள்*");
    filled.forEach(([label, v]) => lines.push(`• ${label}: ${v}`));
  }

  if (amenityNames.length) lines.push("", "*வசதிகள்*", amenityNames.join(", "));
  if (p.description?.trim()) lines.push("", "*விளக்கம்*", p.description.trim());
  if (url) lines.push("", `*பார்க்க:* ${url}`);
  if (contactPhone) lines.push("", `*தொடர்புக்கு:* ${contactPhone}`);
  if (p.publicId) lines.push(`ஐடி: ${p.publicId}`);

  return lines.join("\n");
}

/**
 * Download a listing's photos (up to MAX_SHARE_IMAGES) as File objects for
 * navigator.share. Photos that can't be fetched (offline, no CORS header) are
 * skipped, so this never rejects.
 */
export async function fetchShareFiles(images) {
  const urls = (images || []).filter(Boolean).slice(0, MAX_SHARE_IMAGES);
  if (!urls.length || !navigator.canShare) return [];
  const list = await Promise.all(urls.map(async (url, i) => {
    try {
      // no-store: a copy cached by the gallery <img> (or from before the
      // CORS header existed) carries no CORS header and would be blocked.
      const res = await fetch(url, { mode: "cors", cache: "no-store" });
      if (!res.ok) return null;
      const blob = await res.blob();
      if (!blob.type.startsWith("image/")) return null;
      const ext = blob.type.split("/")[1]?.replace("jpeg", "jpg") || "jpg";
      return new File([blob], `photo-${i + 1}.${ext}`, { type: blob.type });
    } catch {
      return null;
    }
  }));
  return list.filter(Boolean);
}

/**
 * fetchShareFiles ahead of time, so the Share click can call navigator.share
 * straight away: Safari rejects a share that runs after an await on the
 * network, because the click's user activation has expired by then.
 */
export function useShareFiles(images) {
  // Files are stored with the image set they belong to, so a stale set from a
  // previous listing is never handed out.
  const [loaded, setLoaded] = useState({ key: "", files: NO_FILES });
  const key = (images || []).slice(0, MAX_SHARE_IMAGES).join("|");

  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    fetchShareFiles(key.split("|")).then((files) => {
      if (!cancelled) setLoaded({ key, files });
    });
    return () => { cancelled = true; };
  }, [key]);

  return loaded.key === key ? loaded.files : NO_FILES;
}

/**
 * Phones share through the share sheet, which keeps the caption (Android).
 * Computers can't: WhatsApp Desktop keeps the photos but drops the text, so
 * there the post is sent to the user's own WhatsApp to forward instead.
 */
export const IS_PHONE = typeof navigator !== "undefined"
  && (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    // iPadOS reports itself as a Mac; touch support gives it away.
    || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));

/**
 * Send the listing (photos with the details as the caption) to the signed-in
 * user's own WhatsApp through the WhatsApp API, to forward to clients from
 * there. Forwarding keeps each photo and its caption together.
 */
export async function sendListingToMyWhatsApp({ kind, slug, toast }) {
  toast?.("Sending to your WhatsApp…", "info");
  try {
    const res = await api.post("/share/whatsapp/me", { kind, slug });
    toast?.(`Sent to your WhatsApp${res?.phone ? ` (${res.phone})` : ""}. Forward it to your client from there.`, "success");
    return true;
  } catch (err) {
    toast?.(err instanceof ApiError ? err.message : "Couldn't send on WhatsApp. Please try again.", "danger");
    return false;
  }
}

/**
 * The files to share: a generated post image carrying the details (see
 * sharePoster.js) followed by the listing's photos. WhatsApp Desktop and iOS
 * drop the caption when several photos are shared, so without the post image
 * only the photos would arrive.
 */
export async function shareFilesWithPoster(text, photos, name) {
  const poster = text ? await buildSharePoster(text, photos[0] || null, name) : null;
  return poster ? [poster, ...photos] : photos;
}

/** shareFilesWithPoster, prepared ahead of the click (see useShareFiles). */
export function useShareBundle(text, images, name) {
  const photos = useShareFiles(images);
  const [bundle, setBundle] = useState({ key: null, files: [] });

  useEffect(() => {
    if (!text || !navigator.canShare) return undefined;
    let cancelled = false;
    shareFilesWithPoster(text, photos, name).then((files) => {
      if (!cancelled) setBundle({ key: { text, photos }, files });
    });
    return () => { cancelled = true; };
  }, [text, photos, name]);

  const ready = bundle.key && bundle.key.text === text && bundle.key.photos === photos;
  return ready ? bundle.files : photos;
}

/**
 * Share a listing to WhatsApp with its details and photos.
 *
 *  - Where the browser can share files (phones, and Chrome/Edge on Windows),
 *    the share sheet opens with the photos attached and the details as the
 *    caption; WhatsApp is picked there. A browser can't hand files to
 *    WhatsApp any other way.
 *  - Otherwise WhatsApp opens directly with the full details pre-filled
 *    (text only: a wa.me link can't carry photos).
 *
 * The recipient is picked in WhatsApp, as with any share.
 */
export async function shareListing({ title, text, files = [] }) {
  if (files.length && navigator.canShare?.({ files })) {
    try {
      await navigator.share({ title, text, files });
      return true;
    } catch (err) {
      if (err?.name === "AbortError") return false;
      // Fall through to WhatsApp with the text.
    }
  }

  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  return true;
}
