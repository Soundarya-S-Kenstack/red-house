/**
 * Preferred locations of a Wanted post — each one a district + city with an
 * optional locality, so a buyer can be open to "Anna Nagar, Chennai" and
 * "RS Puram, Coimbatore" at once.
 *
 * The API keeps the first location in the listing's own district / city /
 * locality fields (filters, agent matching and older screens read those) and
 * the full list in `preferredLocations`. Posts made before multi-city support
 * only have `localities` (several areas of one city); `locationsOf` folds both
 * shapes into one list so display code needn't care which it got.
 */

export const MAX_LOCATIONS = 10;

/** The location being composed in the picker, before "Add location". */
export const emptyDraft = { districtId: "", district: "", cityId: "", city: "", locality: "" };

const norm = (s) => String(s || "").trim().toLowerCase();

export const sameLocation = (a, b) =>
  norm(a.district) === norm(b.district) && norm(a.city) === norm(b.city) && norm(a.locality) === norm(b.locality);

/** "Anna Nagar, Chennai" — the district is dropped when it repeats the city. */
export function formatLocation(l, { withDistrict = true } = {}) {
  const parts = [l.locality, l.city];
  if (withDistrict && norm(l.district) !== norm(l.city)) parts.push(l.district);
  return parts.filter(Boolean).join(", ");
}

/** Every location of a listing, primary first. */
export function locationsOf(p) {
  if (!p) return [];
  if (Array.isArray(p.preferredLocations) && p.preferredLocations.length) return p.preferredLocations;
  const base = { district: p.district || "", city: p.city || "" };
  if (Array.isArray(p.localities) && p.localities.length > 1) {
    return p.localities.map((locality) => ({ ...base, locality }));
  }
  return p.city ? [{ ...base, locality: p.locality || "" }] : [];
}

/**
 * Form fields derived from the location list: the primary location goes in
 * district / city / locality, and the localities sharing its city fill the
 * legacy `localities` list.
 */
export function primaryFields(list) {
  const first = list[0];
  if (!first) return { district: "", city: "", locality: "", localities: [] };
  const sameCity = list.filter((l) => norm(l.district) === norm(first.district) && norm(l.city) === norm(first.city));
  return {
    district: first.district,
    city: first.city,
    locality: first.locality || "",
    localities: sameCity.map((l) => l.locality).filter(Boolean),
  };
}

/**
 * The list with the picker's half-finished entry folded in: a buyer who picks
 * a district and city but never presses "Add" still means that location.
 */
export function withDraft(list, draft) {
  if (!draft?.district || !draft?.city) return list;
  const loc = { district: draft.district, city: draft.city, locality: draft.locality || "" };
  if (list.some((l) => sameLocation(l, loc)) || list.length >= MAX_LOCATIONS) return list;
  return [...list, loc];
}

/**
 * Request fields for POST/PUT /properties. The lists are always sent (even
 * with one entry) so an edit that drops back to a single location clears the
 * stored list; the server only stores a list of two or more.
 */
export function locationPayload(list) {
  const p = primaryFields(list);
  return {
    district: p.district,
    city: p.city,
    locality: p.locality || undefined,
    localities: p.localities,
    preferredLocations: list.map((l) => ({ district: l.district, city: l.city, locality: l.locality || undefined })),
  };
}
