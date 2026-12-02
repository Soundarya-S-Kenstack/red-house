// Joint Venture (JV) option vocabularies. Values must match the JV_* constants
// in server/app/Services/PropertyService.php; labels carry English + Tamil.

/** What the landowner wants built on the land (multi-select). */
export const JV_PROJECT_TYPES = [
  { value: "apartment", label: "Apartment", ta: "அடுக்குமாடி" },
  { value: "layout", label: "Layout", ta: "மனைப்பிரிவு" },
  { value: "commercial", label: "Commercial", ta: "வணிகம்" },
  { value: "villa", label: "Villa", ta: "வில்லா" },
  { value: "others", label: "Others", ta: "மற்றவை" },
];

/** The land's own classification (single-select). */
export const JV_LAND_TYPES = [
  { value: "agriculture", label: "Agriculture", ta: "விவசாய நிலம்" },
  { value: "residential", label: "Residential", ta: "குடியிருப்பு" },
  { value: "commercial", label: "Commercial", ta: "வணிகம்" },
  { value: "industrial", label: "Industrial", ta: "தொழில்துறை" },
  { value: "others", label: "Others", ta: "மற்றவை" },
];

/** JV terms on offer (multi-select). */
export const JV_TERMS = [
  { value: "builtup_share", label: "Built-up Area Share", ta: "கட்டிடப் பரப்பு பங்கு" },
  { value: "profit_share", label: "Profit Share", ta: "லாபப் பங்கு" },
  { value: "negotiable", label: "Negotiable", ta: "பேசித் தீர்க்கலாம்" },
];

export const JV_AREA_UNITS = [
  { value: "acres", label: "Acre", ta: "ஏக்கர்" },
  { value: "cents", label: "Cent", ta: "சென்ட்" },
  { value: "sqft", label: "Sq.ft", ta: "சதுர அடி" },
];

export const JV_ROAD_UNITS = [
  { value: "ft", label: "Feet", ta: "அடி" },
  { value: "m", label: "Meter", ta: "மீட்டர்" },
];

const index = (list) => Object.fromEntries(list.map((o) => [o.value, o]));
const ALL = {
  projectTypes: index(JV_PROJECT_TYPES),
  landType: index(JV_LAND_TYPES),
  terms: index(JV_TERMS),
  areaUnit: index(JV_AREA_UNITS),
  roadUnit: index(JV_ROAD_UNITS),
};

/** Label for an option value, e.g. jvLabel("landType", "agriculture") → "Agriculture". */
export function jvLabel(kind, value) {
  return ALL[kind]?.[value]?.label || String(value || "").replace(/_/g, " ");
}

/** Tamil label for an option value ("" when none). */
export function jvTa(kind, value) {
  return ALL[kind]?.[value]?.ta || "";
}

const num = (n) => Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });

/** "60 : 40" — landowner : developer, from the landowner's percentage. */
export function shareRatio(ownerPct) {
  if (!(Number(ownerPct) > 0)) return null;
  return `${num(ownerPct)} : ${num(100 - Number(ownerPct))}`;
}

/**
 * Headline for cards and the price slot: the first share term with a ratio
 * ("60 : 40 built-up"), else the term names ("Profit share"), else
 * "Negotiable".
 */
export function jvHeadline(jv) {
  const terms = jv?.terms || [];
  if (terms.includes("builtup_share") && shareRatio(jv.ownerBuiltupShare)) {
    return { amount: shareRatio(jv.ownerBuiltupShare), suffix: "built-up" };
  }
  if (terms.includes("profit_share") && shareRatio(jv.ownerProfitShare)) {
    return { amount: shareRatio(jv.ownerProfitShare), suffix: "profit" };
  }
  if (terms.includes("builtup_share")) return { amount: "Built-up share", suffix: "" };
  if (terms.includes("profit_share")) return { amount: "Profit share", suffix: "" };
  return { amount: "Negotiable", suffix: "" };
}

/** Every term spelled out: "Built-up Area Share 60 : 40 · Negotiable". */
export function jvTermsText(jv) {
  return (jv?.terms || [])
    .map((t) => {
      const ratio = t === "builtup_share" ? shareRatio(jv.ownerBuiltupShare)
        : t === "profit_share" ? shareRatio(jv.ownerProfitShare) : null;
      return ratio ? `${jvLabel("terms", t)} ${ratio}` : jvLabel("terms", t);
    })
    .join(" · ");
}

/** "40 ft" / "12 m", or null. */
export function formatRoadWidth(jv) {
  if (!(Number(jv?.roadWidth) > 0)) return null;
  return `${num(jv.roadWidth)} ${jv.roadWidthUnit === "m" ? "m" : "ft"}`;
}

/** "2.5 Acre" from the JV's exact land area. */
export function formatLandArea(jv) {
  if (!(Number(jv?.landArea) > 0)) return null;
  return `${num(jv.landArea)} ${jvLabel("areaUnit", jv.landAreaUnit)}`;
}
