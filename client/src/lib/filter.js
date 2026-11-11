import { locationsOf } from "./wantedLocations";

export const defaultFilters = {
  q: "",
  district: [],
  city: [],
  locality: [],
  type: [],
  subcategory: [],
  listingType: null,
  // Only meaningful when listingType === "wanted": is the requirement to buy
  // or to rent? Mirrors the properties table's `wanted_for` column.
  wantedFor: null,
  // Product/service catalog filters. `category` is their own master-table
  // category (not a property category); `condition` is products-only.
  category: [],
  condition: null,
  bhk: [],
  minPrice: null,
  maxPrice: null,
  minArea: null,
  maxArea: null,
  amenities: [],
  possession: [],
  furnishing: [],
  postedBy: [],
  reraOnly: false,
  verifiedOnly: false,
  sort: "relevance",
};

export function applyFilters(list, f) {
  return list.filter((p) => {
    if (f.listingType && p.listingType !== f.listingType) return false;
    if (f.wantedFor && p.wantedFor !== f.wantedFor) return false;
    if (f.q) {
      const q = f.q.toLowerCase();
      const places = locationsOf(p).map((l) => `${l.locality || ""} ${l.city} ${l.district}`).join(" ");
      const hay = `${p.title} ${p.locality} ${p.city} ${p.district} ${places} ${p.type}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    // A Wanted post matches any of its preferred locations, not just the first.
    const locs = locationsOf(p);
    if (f.district?.length && !f.district.includes(p.district) && !locs.some((l) => f.district.includes(l.district))) return false;
    if (f.city?.length && !f.city.includes(p.city) && !locs.some((l) => f.city.includes(l.city))) return false;
    if (f.locality?.length && !f.locality.includes(p.locality) && !locs.some((l) => f.locality.includes(l.locality))) return false;
    if (f.type?.length && !f.type.includes(p.type)) return false;
    if (f.subcategory?.length && !f.subcategory.includes(p.subcategory)) return false;
    if (f.category?.length && !f.category.includes(p.category)) return false;
    if (f.condition && p.condition !== f.condition) return false;
    if (f.bhk?.length && !(p.bhk || []).some((b) => f.bhk.includes(String(b)) || f.bhk.includes(b))) return false;
    if (f.minPrice != null && (p.priceMax ?? p.priceMin) < f.minPrice) return false;
    if (f.maxPrice != null && (p.priceMin ?? p.priceMax) > f.maxPrice) return false;
    if (f.minArea != null && (p.areaMax ?? p.areaMin) < f.minArea) return false;
    if (f.maxArea != null && (p.areaMin ?? p.areaMax) > f.maxArea) return false;
    if (f.amenities?.length && !f.amenities.every((a) => (p.amenities || []).includes(a))) return false;
    if (f.possession?.length && !f.possession.includes(p.possessionStatus)) return false;
    if (f.furnishing?.length && !f.furnishing.includes(p.furnishing)) return false;
    if (f.postedBy?.length && !f.postedBy.includes(p.postedBy)) return false;
    if (f.reraOnly && !p.rera) return false;
    if (f.verifiedOnly && !p.verified) return false;
    return true;
  });
}

export function applySort(list, sort) {
  const arr = [...list];
  switch (sort) {
    case "priceAsc":  arr.sort((a, b) => (a.priceMin ?? 0) - (b.priceMin ?? 0)); break;
    case "priceDesc": arr.sort((a, b) => (b.priceMin ?? 0) - (a.priceMin ?? 0)); break;
    case "newest":    arr.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)); break;
    case "areaAsc":   arr.sort((a, b) => (a.areaMin ?? 0) - (b.areaMin ?? 0)); break;
    case "areaDesc":  arr.sort((a, b) => (b.areaMin ?? 0) - (a.areaMin ?? 0)); break;
    default: arr.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
  }
  return arr;
}

export function filtersToQuery(f) {
  const p = new URLSearchParams();
  const set = (k, v) => {
    if (v == null) return;
    if (Array.isArray(v)) { if (v.length) p.set(k, v.join(",")); }
    else if (typeof v === "boolean") { if (v) p.set(k, "1"); }
    else if (v !== "" && v !== "relevance") p.set(k, String(v));
  };
  // listingType/wantedFor must round-trip: the results page writes filters
  // back to the URL, so anything not serialized here is stripped on the next
  // render — which is what silently turned /buy?listingType=wanted into /buy.
  set("listingType", f.listingType);
  set("wantedFor", f.wantedFor);
  set("q", f.q);
  set("district", f.district);
  set("city", f.city);
  set("locality", f.locality);
  set("type", f.type);
  set("subcategory", f.subcategory);
  set("category", f.category);
  set("condition", f.condition);
  set("bhk", f.bhk);
  set("minPrice", f.minPrice);
  set("maxPrice", f.maxPrice);
  set("minArea", f.minArea);
  set("maxArea", f.maxArea);
  set("amenities", f.amenities);
  set("possession", f.possession);
  set("furnishing", f.furnishing);
  set("postedBy", f.postedBy);
  set("reraOnly", f.reraOnly);
  set("verifiedOnly", f.verifiedOnly);
  set("sort", f.sort);
  return p.toString();
}

export function queryToFilters(qs) {
  const p = new URLSearchParams(qs);
  const arr = (k) => (p.get(k) ? p.get(k).split(",") : []);
  const num = (k) => (p.get(k) ? Number(p.get(k)) : null);
  return {
    ...defaultFilters,
    listingType: p.get("listingType") || null,
    wantedFor: p.get("wantedFor") || null,
    q: p.get("q") || "",
    district: arr("district"),
    city: arr("city"),
    locality: arr("locality"),
    type: arr("type"),
    subcategory: arr("subcategory"),
    category: arr("category"),
    condition: p.get("condition") || null,
    bhk: arr("bhk"),
    minPrice: num("minPrice"),
    maxPrice: num("maxPrice"),
    minArea: num("minArea"),
    maxArea: num("maxArea"),
    amenities: arr("amenities"),
    possession: arr("possession"),
    furnishing: arr("furnishing"),
    postedBy: arr("postedBy"),
    reraOnly: p.get("reraOnly") === "1",
    verifiedOnly: p.get("verifiedOnly") === "1",
    sort: p.get("sort") || "relevance",
  };
}
