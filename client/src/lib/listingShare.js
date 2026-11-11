import { useEffect, useState } from "react";
import {
  formatArea, formatCentPrice, formatDimensions, formatINR, formatListingPrice, formatPossession,
  formatPropertyAge, formatUnitPrice, listingPurpose,
} from "./format";
import { buildSharePoster } from "./sharePoster";
import { api, ApiError } from "./api";
import { formatLocation, locationsOf } from "./wantedLocations";

/** Photos attached per share — enough to show the listing without flooding the chat. */
const MAX_SHARE_IMAGES = 5;
// One shared empty list, so hooks depending on "no photos yet" stay stable.
const NO_FILES = [];


/**
 * The full listing as a WhatsApp message: headline, price, location, the
 * Overview facts, amenities and description. No page URL is included. The
 * post is shared as its own details and photos, so it reads the same however
 * the recipient opens it.
 *
 * `*text*` is WhatsApp bold. No emoji: WhatsApp Desktop/Web turns emoji
 * passed through a wa.me link into "?" boxes.
 */
export function listingShareText(p, { amenityNames = [], contactPhone } = {}) {
  if (!p) return "";
  const isProject = p.listingType === "project";
  const price = formatListingPrice(p);
  const purpose = listingPurpose(p);

  const lines = [`*${p.title}*`];
  const tags = [purpose.detail ? `${purpose.label} (${purpose.detail})` : purpose.label, p.type, p.subcategory]
    .filter(Boolean);
  if (tags.length) lines.push(tags.join(" · "));
  if (isProject && p.builder) lines.push(`by ${p.builder}`);
  if (price.amount && price.amount !== "—") {
    lines.push("", `*${price.label}:* ${price.amount}${price.suffix ? ` ${price.suffix}` : ""}`);
  }

  const many = locationsOf(p);
  const place = many.length > 1
    ? many.map((l) => formatLocation(l)).join(" · ")
    : [...new Set([p.locality, p.city, p.district].filter(Boolean))].join(", ");
  if (place) lines.push(`*${many.length > 1 ? "Locations" : "Location"}:* ${place}`);
  if (p.address) lines.push(p.address);

  const area = p.areaMin != null ? formatArea(p.areaMin, p.areaMax, p.areaUnit || "sqft") : null;
  const facts = isProject
    ? [
        ["Sizes", area],
        ["Unit Price", formatUnitPrice(p)],
        ["Price / Cent", formatCentPrice(p)],
        ["Price / sqft", p.pricePerSqft ? formatINR(p.pricePerSqft) : null],
        ["Total Land Area", p.totalLandArea ? `${p.totalLandArea} ${p.areaUnit || "sqft"}` : null],
        ["Total Units", p.totalUnits],
        ["Available Units", p.availableUnits],
        ["Launch Date", p.launchDate ? new Date(p.launchDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : null],
        ["Possession", p.possession || p.possessionStatus ? formatPossession(p.possession, p.possessionStatus) : null],
        ["Payment Plan", p.paymentPlan],
        ["Home Loan", p.loanAvailable ? "Available" : null],
        ["RERA", p.rera],
      ]
    : [
        ["Area", area],
        ["Dimensions (L × W)", formatDimensions(p.plotLength, p.plotWidth)],
        ["Price / sqft", p.pricePerSqft ? formatINR(p.pricePerSqft) : null],
        ["Facing", p.facing],
        ["Furnishing", p.furnishing],
        ["Floor", p.floor],
        ["Age", formatPropertyAge(p)],
        ["Status", p.possessionStatus],
        ["RERA", p.rera],
      ];
  const filled = facts.filter(([, v]) => v != null && v !== "" && v !== "—");
  if (filled.length) {
    lines.push("", isProject ? "*Project Overview*" : "*Overview*");
    filled.forEach(([label, v]) => lines.push(`• ${label}: ${v}`));
  }

  if (amenityNames.length) lines.push("", "*Amenities*", amenityNames.join(", "));
  if (p.description?.trim()) lines.push("", "*Description*", p.description.trim());
  if (contactPhone) lines.push("", `*Contact:* ${contactPhone}`);
  if (p.publicId) lines.push(`ID: ${p.publicId}`);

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
