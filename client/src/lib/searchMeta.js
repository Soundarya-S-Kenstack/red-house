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
