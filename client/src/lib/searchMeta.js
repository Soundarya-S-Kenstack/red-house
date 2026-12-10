/** Constants shared by the search pickers and the /search page. */

// Label dressing for known categories. Anything the DB returns that isn't in
// here still renders (via the fallback below) — this is cosmetic only, not
// the source of which categories exist.
// `category` is a fixed enum on the listing tables rather than a master row,
// so unlike types and localities its Tamil has no database column to come
// from and lives here alongside the English label.
export const CATEGORY_META = {
  residential: { label: "Residential", ta: "குடியிருப்பு" },
  commercial: { label: "Commercial", ta: "வணிக" },
};

/** An empty District → City → Locality selection. */
export const emptyLoc = { districtId: "", district: "", cityId: "", city: "", areaId: "", locality: "" };

/** Tab values the search popup accepts (?tab= on /search). */
export const SEARCH_TABS = ["buy", "rent", "wanted", "project", "jv", "pg", "product", "service"];

/*
 * Apartments are posted and searched only as a Project type (Layout /
 * Apartment), never as a standalone property type under Sell / Rent / Wanted.
 * The property_types master still holds "Apartment" (and misspelt
 * "Appartment" rows under both categories), so public lists drop them here.
 * Admin forms keep the full list so older apartment listings stay editable.
 */
const isApartmentName = (name) =>
  /^ap+art?ments?$/.test(String(name ?? "").toLowerCase().replace(/[^a-z]/g, ""));

/** Drops apartment entries from master rows ({name}) or entries ({value,label}). */
export const withoutApartments = (rows) =>
  (Array.isArray(rows) ? rows : []).filter((r) => !isApartmentName(r?.name ?? r?.value ?? r?.label ?? r));
