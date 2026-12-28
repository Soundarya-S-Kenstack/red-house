import { PROPERTY_AGE_LABELS } from "./bilingual";
import { jvHeadline } from "./jv";

export function formatINR(n) {
  if (n == null || Number.isNaN(n)) return "—";
  if (n >= 1_00_00_000) return `₹ ${(n / 1_00_00_000).toFixed(2).replace(/\.00$/, "")} Cr`;
  if (n >= 1_00_000) return `₹ ${(n / 1_00_000).toFixed(2).replace(/\.00$/, "")} L`;
  if (n >= 1000) return `₹ ${(n / 1000).toFixed(1).replace(/\.0$/, "")} K`;
  return `₹ ${n}`;
}

export function formatRange(min, max, fn = formatINR) {
  if (min == null && max == null) return "—";
  if (min === max || max == null) return fn(min);
  if (min == null) return fn(max);
  const a = fn(min), b = fn(max);
  const parts = b.split(" ");
  const bUnit = parts[parts.length - 1];
  if (a.endsWith(bUnit)) {
    const aNum = a.replace(/₹\s*/, "").replace(` ${bUnit}`, "");
    const bNum = b.replace(/₹\s*/, "").replace(` ${bUnit}`, "");
    return `₹ ${aNum} – ${bNum} ${bUnit}`;
  }
  return `${a} – ${b}`;
}

/**
 * A rent/lease listing's price never lives in priceMin/priceMax — those are
 * sale-only fields, and stay null for rent/lease properties. Reading them
 * unconditionally on rent listings previously showed a bare "—" instead of
 * the actual monthly rent / lease deposit that was entered.
 *
 * @return {{label:string, amount:string, suffix:string}}
 */
export function formatListingPrice(p) {
  // A Wanted post has no asking price — the poster's budget lives in
  // budgetMin/budgetMax, which is what buyers/sellers need to see.
  if (p?.listingType === "wanted") {
    return { label: "Budget", amount: formatRange(p.budgetMin ?? null, p.budgetMax ?? null), suffix: "" };
  }
  // A Joint Venture has no asking price — its JV terms are the headline.
  if (p?.listingType === "jv") {
    return { label: "JV terms", ...jvHeadline(p.jv) };
  }
  if (p?.listingType === "pg") {
    const rents = (p.pg?.sharing || []).map((s) => s.rent).filter((n) => n > 0);
    const from = rents.length ? Math.min(...rents) : p.monthlyRent;
    return { label: rents.length > 1 ? "Rent from" : "Monthly rent", amount: formatRange(from, null), suffix: "/mo" };
  }
  if (p?.listingType === "rent") {
    if (p.rentOrLease === "lease") {
      return { label: "Lease deposit", amount: formatRange(p.leaseDeposit, null), suffix: "" };
    }
    return { label: "Monthly rent", amount: formatRange(p.monthlyRent, null), suffix: "/mo" };
  }
  // A layout shows the unit price the poster entered, never a figure worked
  // out from its sites. (Apartments are priced per flat.)
  if (pricedByUnit(p)) {
    return { label: "Unit price", amount: formatINR(p.unitPrice), suffix: `/ ${priceUnitShort(p.priceUnit)}` };
  }
  return { label: "Best price", amount: formatRange(p?.priceMin, p?.priceMax), suffix: "" };
}

/** A project whose headline is the entered unit price (layouts). */
export function pricedByUnit(p) {
  return p?.listingType === "project" && !!p.unitPrice && (!p.towers?.length || (p.priceMin == null && p.priceMax == null));
}

/** The headline price as one line: "₹ 45 L", "₹ 15 K /mo", "₹ 2.5 K / sq.ft". */
export function listingPriceText(p) {
  const { amount, suffix } = formatListingPrice(p);
  return suffix ? `${amount} ${suffix}` : amount;
}

const PRICE_UNIT_SHORT = {
  per_sqft: "sq.ft", per_sqm: "sq.m", per_cent: "cent", per_acre: "acre", per_ground: "ground",
};

/** "per_cent" -> "cent", for "₹ 1.5 L / cent". Unknown codes read sensibly. */
export function priceUnitShort(code) {
  return PRICE_UNIT_SHORT[code] || String(code || "unit").replace(/^per_/, "").replace(/_/g, " ");
}

/** "₹ 1.5 L / cent", or null when the project has no unit price. */
export function formatUnitPrice(p) {
  return p?.unitPrice ? `${formatINR(p.unitPrice)} / ${priceUnitShort(p.priceUnit)}` : null;
}

/** "1 - 3 years" from the age range code, falling back to the older exact age. */
export function formatPropertyAge(p) {
  if (p?.propertyAge) return PROPERTY_AGE_LABELS[p.propertyAge] || p.propertyAge;
  return p?.ageYears ? `${p.ageYears} yr` : null;
}

export function formatArea(min, max, unit = "sqft") {
  if (min == null) return "—";
  if (max == null || min === max) return `${min.toLocaleString("en-IN")} ${unit}`;
  return `${min.toLocaleString("en-IN")} – ${max.toLocaleString("en-IN")} ${unit}`;
}

export function formatPossession(date, status) {
  if (status === "Ready to Move") return "Ready to Move";
  if (!date) return status || "—";
  const d = new Date(date);
  return `Possession from ${d.toLocaleDateString("en-IN", { month: "short", year: "numeric" })}`;
}

export function formatBHK(bhk) {
  if (!bhk || !bhk.length) return "";
  if (bhk.length === 1) return `${bhk[0]} BHK`;
  return `${bhk.join(", ")} BHK`;
}

export function pluralize(n, sing, plur = sing + "s") {
  return `${n.toLocaleString("en-IN")} ${n === 1 ? sing : plur}`;
}

const EMI_ANNUAL_RATE = 8.5;
const EMI_TENURE_YEARS = 20;

export function calculateEmi(principal, annualRatePct = EMI_ANNUAL_RATE, years = EMI_TENURE_YEARS) {
  if (!principal || principal <= 0) return 0;
  const r = annualRatePct / 12 / 100;
  const n = years * 12;
  if (r === 0) return Math.round(principal / n);
  return Math.round((principal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1));
}

/**
 * Loan amount to start the EMI calculator with on a listing's page: its
 * lowest total price, or 0 (visitor types it) when it is priced per area. Null when a home loan doesn't apply: rent, PG, JV and Wanted posts.
 */
export function emiLoanAmount(p) {
  if (!["buy", "commercial", "plot", "project"].includes(p?.listingType)) return null;
  const perArea = p.listingType === "project" ? pricedByUnit(p) : /^per_/.test(p.priceUnit || "");
  return perArea ? 0 : p.priceMin ?? p.priceMax ?? 0;
}

/**
 * What the listing is for: Sell / Rent / Lease / Wanted / Project — the same
 * words the poster picked in the posting flow. `kind` keys the icon and
 * colour in ListingPurposeTag; `detail` qualifies a Wanted post ("To Buy").
 */
export function listingPurpose(p) {
  switch (p?.listingType) {
    case "rent":
      return p.rentOrLease === "lease"
        ? { kind: "lease", label: "Lease" }
        : { kind: "rent", label: "Rent" };
    case "wanted":
      return {
        kind: "wanted",
        label: "Wanted",
        detail: p.wantedFor === "rent_lease" ? "To Rent" : p.wantedFor === "buy" ? "To Buy" : null,
      };
    case "project":
      return { kind: "project", label: "Project" };
    case "pg":
      return { kind: "rent", label: "PG / Hostel" };
    case "jv":
      return { kind: "jv", label: "Joint Venture" };
    default:
      // buy, commercial and plot listings are all for sale.
      return { kind: "sell", label: "Sell" };
  }
}

/** "30 × 40 ft" for a land/site listing's dimensions, or null when not given. */
export function formatDimensions(length, width) {
  if (!length || !width) return null;
  const n = (v) => Number(v).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  return `${n(length)} × ${n(width)} ft`;
}

/** Land / Site / Plot types get Length & Width inputs on the posting form. */
export const isLandType = (typeName) => /\b(land|site|plot)\b/i.test(typeName || "");

export function relativeDate(iso) {
  const d = new Date(iso);
  const diff = Math.floor((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24));
  if (diff < 1) return "Today";
  if (diff < 2) return "Yesterday";
  if (diff < 7) return `${diff} days ago`;
  if (diff < 30) return `${Math.floor(diff / 7)}w ago`;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * Direct-dial / WhatsApp links for any listing, so Call opens the phone's
 * dialer and WhatsApp opens the chat straight away — no enquiry form.
 *
 * Projects carry their own contact and WhatsApp numbers; either one stands in
 * for the other. After that comes `ownerPhone` (the channel partner's number,
 * else the poster's, resolved server-side) and finally an agent phone the
 * caller already has. Returns null for a channel with no usable mobile.
 */
export function listingContactLinks(p, agentPhone) {
  // Only a real Indian mobile counts — older rows hold malformed numbers
  // (e.g. "0730576864") that would otherwise dial nowhere.
  const tenDigits = (v) => {
    const d = String(v || "").replace(/\D/g, "").slice(-10);
    return /^[6-9]\d{9}$/.test(d) ? d : null;
  };
  const fallback = tenDigits(p?.ownerPhone) || tenDigits(agentPhone);
  const call = tenDigits(p?.contactPhone) || tenDigits(p?.whatsappPhone) || fallback;
  const wa = tenDigits(p?.whatsappPhone) || tenDigits(p?.contactPhone) || fallback;
  const text = encodeURIComponent(`Hi, I'm interested in "${p?.title || "your listing"}" on Red House.`);
  return {
    tel: call ? `tel:+91${call}` : null,
    whatsapp: wa ? `https://wa.me/91${wa}?text=${text}` : null,
  };
}

/** Property sub-type (`listingType`) as panels show it. */
export const LISTING_TYPE_LABELS = {
  buy: "Sell", rent: "Rent / Lease", wanted: "Wanted", commercial: "Commercial",
  plot: "Plot", pg: "PG / Hostel", jv: "Joint Venture", project: "Project",
};

/** "Property · Joint Venture", "Project", "Product" — for panel tables. */
export function listingKindLabel(kind, listingType) {
  const k = { property: "Property", project: "Project", product: "Product", service: "Service" }[kind] || kind;
  const t = kind === "property" && listingType ? LISTING_TYPE_LABELS[listingType] || listingType : null;
  return t ? `${k} · ${t}` : k;
}

/** Every "post a listing" flow, for the agent and admin panels. */
export const POST_LINKS = [
  { to: "/post-property", label: "Property (Sell / Rent / Wanted)" },
  { to: "/post-project", label: "Project (Layout / Apartment)" },
  { to: "/post-pg", label: "PG / Hostel" },
  { to: "/post-jv", label: "Joint Venture (JV)" },
  { to: "/post-product", label: "Product" },
  { to: "/post-service", label: "Service" },
];
