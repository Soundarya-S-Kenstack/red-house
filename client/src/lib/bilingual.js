/**
 * Display helpers for master-data rows that carry both an English name and a
 * Tamil one (`name`/`name_ta`, or `label`/`label_ta` on amenities).
 *
 * Everything here degrades to the English value when no translation exists —
 * cities and areas outside the seeded set, and anything added before the
 * bilingual columns landed, still have a NULL Tamil name.
 */

/** The Tamil counterpart of whichever field this row uses, or "". */
export function tamilOf(row) {
  if (!row) return "";
  const ta = row.name_ta ?? row.nameTa ?? row.label_ta ?? row.labelTa;
  return typeof ta === "string" ? ta.trim() : "";
}

/** The English name of a row, whichever field it uses. */
export function englishOf(row) {
  if (!row) return "";
  return (row.name ?? row.label ?? "").trim();
}

/**
 * "English தமிழ்" for a native <option>, which can only render a plain string.
 * Falls back to the English name alone when there is no translation, so a
 * dropdown never shows a trailing separator or an empty half.
 */
export function bilingualLabel(row, separator = " ") {
  const en = englishOf(row);
  const ta = tamilOf(row);
  if (!ta || ta === en) return en;
  return `${en}${separator}${ta}`;
}

/**
 * `{ value, label }` for a Select, with the bilingual label. `valueKey` picks
 * which field becomes the option's value — the forms are inconsistent here:
 * some post the id, others post the name string.
 */
export function bilingualOption(row, valueKey = "id") {
  return {
    value: String(row?.[valueKey] ?? ""),
    label: bilingualLabel(row),
  };
}

/** Map a list of rows straight into Select options. */
export function bilingualOptions(rows, valueKey = "id") {
  return (Array.isArray(rows) ? rows : []).map((r) => bilingualOption(r, valueKey));
}

/**
 * Furnishing options are hard-coded in the wizards rather than stored in a
 * master table, so their Tamil labels live here. Values must stay exactly as
 * they are — listings persist these strings, and the filters match on them.
 */
export const FURNISHING_TA = {
  "Unfurnished": "மரச்சாமான்கள் இல்லாதது",
  "Semi-Furnished": "பகுதி மரச்சாமான்கள்",
  "Fully-Furnished": "முழு மரச்சாமான்கள்",
};

export const FURNISHING_OPTIONS = Object.entries(FURNISHING_TA).map(([value, ta]) => ({
  value,
  label: `${value} ${ta}`,
}));

/**
 * Possession status, stored as the English enum value on properties and
 * projects. "Upcoming" is for projects / layouts only — a sell or rent listing
 * is either ready or under construction.
 */
export const POSSESSION_TA = {
  "Ready to Move": "உடனடி குடியேற்றம்",
  "Under Construction": "கட்டுமானத்தில் உள்ளது",
  "Upcoming": "விரைவில் வருகிறது",
};

export const PROPERTY_POSSESSION_OPTIONS = ["Ready to Move", "Under Construction"].map((value) => ({
  value,
  label: `${value} ${POSSESSION_TA[value]}`,
}));

export const PROJECT_POSSESSION_OPTIONS = Object.entries(POSSESSION_TA).map(([value, ta]) => ({
  value,
  label: `${value} ${ta}`,
}));

/**
 * Age of property, stored as a range code on `properties.property_age`. The
 * codes must match PropertyService::PROPERTY_AGES.
 */
export const PROPERTY_AGE_LABELS = {
  "0-1": "0 - 1 year",
  "1-3": "1 - 3 years",
  "3-5": "3 - 5 years",
  "5-10": "5 - 10 years",
  "10+": "Above 10 years",
};

export const PROPERTY_AGE_OPTIONS = Object.entries(PROPERTY_AGE_LABELS).map(([value, label]) => ({ value, label }));

/**
 * Channel-partner specialization. Like furnishing, this is a free varchar on
 * `agents` rather than a master table, so there is no name_ta column to read
 * and the translations live here. Values must stay exactly as they are —
 * agent profiles persist these strings.
 */
export const SPECIALIZATION_TA = {
  "Residential": "குடியிருப்பு",
  "Commercial": "வணிக",
  "Plots": "மனைகள்",
  "Mixed": "கலவை",
};

export const SPECIALIZATION_OPTIONS = Object.entries(SPECIALIZATION_TA).map(([value, ta]) => ({
  value,
  label: `${value} ${ta}`,
}));

/**
 * Tenant type, stored as the enum `properties.tenant_type`. The value is the
 * enum key, so unlike the maps above the English label is separate from it.
 */
export const TENANT_TYPE_OPTIONS = [
  { value: "family", label: "Family Only குடும்பம் மட்டும்" },
  { value: "bachelor", label: "Bachelors Only இளைஞர்கள் மட்டும்" },
  { value: "company", label: "Company / Corporate நிறுவனம்" },
  { value: "any", label: "Any Tenants அனைவரும்" },
];

/**
 * Normalises one master value into `{ value, label, ta }`, the shape every
 * dropdown in the app renders.
 *
 * Master lists reach the UI in two shapes: id-bearing rows from the API
 * (`{ name, name_ta }`) and the bundled offline fallbacks, which are plain
 * strings. Both are accepted here so a caller never has to branch.
 *
 * `value` is always the **English** name. Listings store English master values
 * and every filter matches on them, so translating the value would silently
 * break search — only the label is bilingual.
 */
export function masterEntry(row) {
  if (row == null) return null;
  if (typeof row === "string") {
    const name = row.trim();
    return name ? { value: name, label: name, ta: "" } : null;
  }
  const name = englishOf(row);
  if (!name) return null;
  return { value: name, label: name, ta: tamilOf(row) };
}

/**
 * A master list as `{ value, label, ta }` entries, de-duplicated by English
 * name. Order is preserved — the API already sorts these, and re-sorting here
 * would fight the deliberate "All …" entries callers prepend.
 */
export function masterEntries(rows) {
  const seen = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const entry = masterEntry(row);
    if (!entry || seen.has(entry.value)) continue;
    // A later row carrying Tamil beats an earlier one without it, so a
    // duplicate name never costs a translation.
    seen.set(entry.value, entry);
  }
  return [...seen.values()];
}

/**
 * "English தமிழ்" for one entry produced by `masterEntry`, for controls that
 * can only render a flat string (a native <option>, a title attribute).
 */
export function entryLabel(entry, separator = " ") {
  if (!entry) return "";
  const { label, ta } = entry;
  return ta && ta !== label ? `${label}${separator}${ta}` : label;
}

/**
 * Tamil name of whichever row a fixed-width <select> currently has chosen, for
 * use as a subtitle under the control. Native <option> text cannot be styled or
 * wrapped, so narrow selects (area unit, price unit) show English inside the
 * control and the Tamil below it instead of widening the layout.
 *
 * Returns "" when nothing matches or the row has no translation, so the caller
 * simply renders no subtitle.
 */
export function tamilForValue(rows, selectedValue, valueKey = "code") {
  if (!Array.isArray(rows) || selectedValue == null || selectedValue === "") return "";
  const row = rows.find((r) => String(r?.[valueKey]) === String(selectedValue));
  return tamilOf(row);
}

/* ------------------------------------------------------------------ *
 * Display helpers for API rows that carry master values as a flat
 * English string plus a parallel `*Ta` key — the shape every listing
 * and detail endpoint returns:
 *
 *     { district: "Namakkal", districtTa: "நாமக்கல்" }
 *
 * These are for *master data only*. Free text a user typed (title,
 * description, address, brand) has no translation and must never be
 * run through them.
 * ------------------------------------------------------------------ */

/**
 * Reads the `{ en, ta }` pair for `key` off an API row, following the
 * `<key>` / `<key>Ta` convention. `ta` is "" when the master row has no
 * translation yet, which every renderer below treats as English-only.
 */
export function pairOf(row, key) {
  if (!row) return { en: "", ta: "" };
  const en = row[key];
  const ta = row[`${key}Ta`];
  return {
    en: typeof en === "string" ? en.trim() : en == null ? "" : String(en),
    ta: typeof ta === "string" ? ta.trim() : "",
  };
}

/** True when the pair actually has a distinct Tamil value worth showing. */
export function hasTamil({ en, ta } = {}) {
  return Boolean(ta) && ta !== en;
}

/**
 * Joins a pair into a single string for contexts that cannot render
 * markup — a native <option>, a `title` attribute, document.title, or a
 * meta description. Falls back to English alone.
 */
export function pairText(row, key, separator = " · ") {
  const pair = pairOf(row, key);
  return hasTamil(pair) ? `${pair.en}${separator}${pair.ta}` : pair.en;
}

/**
 * Joins several master values into one location-style line, in both
 * languages: "Pallipalayam, Namakkal" / "பள்ளிபாளையம், நாமக்கல்".
 *
 * The Tamil line is emitted only when at least one part has a
 * translation, and each untranslated part falls back to its English
 * name so the line never shows a hole.
 */
export function joinPairs(row, keys, separator = ", ") {
  const pairs = keys.map((k) => pairOf(row, k)).filter((p) => p.en);
  const en = pairs.map((p) => p.en).join(separator);
  const anyTamil = pairs.some((p) => hasTamil(p));
  const ta = anyTamil ? pairs.map((p) => p.ta || p.en).join(separator) : "";
  return { en, ta };
}

/**
 * Resolves a value that is stored as a plain English string rather than
 * a foreign key — `facing`, `furnishing`, `areaUnit` on properties, and
 * amenity codes — against the master list it came from.
 *
 * `rows` is the master list ({name,name_ta} or {label,label_ta}), and
 * `matchKeys` are the columns the stored value might match ("name" for
 * facing, "code" for area units and amenities).
 */
export function pairFromMaster(rows, value, matchKeys = ["name", "code", "label"]) {
  const en = value == null ? "" : String(value).trim();
  if (!en || !Array.isArray(rows)) return { en, ta: "" };
  const row = rows.find((r) =>
    matchKeys.some((k) => r?.[k] != null && String(r[k]).toLowerCase() === en.toLowerCase())
  );
  // The master row's own English name wins over the stored string, so a
  // legacy value saved as "sqft" displays as "Square Feet".
  return row ? { en: englishOf(row) || en, ta: tamilOf(row) } : { en, ta: "" };
}

/** A Wanted post may accept several facings, stored as "East, North". */
export function splitFacing(value) {
  return String(value || "").split(",").map((v) => v.trim()).filter(Boolean);
}

/** Bilingual pair for a facing value — one direction or several. */
export function facingPair(rows, value) {
  const pairs = splitFacing(value).map((v) => pairFromMaster(rows, v, ["name"]));
  return {
    en: pairs.map((x) => x.en).join(", "),
    ta: pairs.length && pairs.every((x) => x.ta) ? pairs.map((x) => x.ta).join(", ") : "",
  };
}
