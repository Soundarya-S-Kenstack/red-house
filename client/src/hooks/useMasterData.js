import { useEffect, useState } from "react";
import { api, onMasterVersionChange } from "../lib/api";
import { masterEntries } from "../lib/bilingual";
import { readPersisted, writePersisted } from "../lib/persist";
import { withoutApartments } from "../lib/searchMeta";

/**
 * Master reference data for the search filters.
 *
 * The filters used to read src/data/*.json directly while listings are created
 * against the database master tables. A district added through the admin panel
 * therefore appeared in the posting wizard but NOT in search — making newly
 * added locations unsearchable. cholan_server_requirements.md is explicit that
 * location values must come from the Master Location APIs.
 *
 * There is deliberately no bundled fallback. The JSON copies in src/data were
 * rendered on first paint and swapped for the API response once it arrived,
 * so a dropdown opened early (or on a failed request) showed a stale static
 * list — different types, no Tamil — and changed again on refresh. Lists now
 * start empty and fill from the database only.
 */

// Module-level cache: these lists are small and change rarely, and several
// filter surfaces mount at once (sidebar + drawer).
const cache = {};
// One request per key, shared by every component that mounts while it's in
// flight. The homepage mounts several consumers of the same list at once, and
// each firing its own request pushed the page's burst past the live host's
// MySQL connection limit — the overflow requests 500'd and left dropdowns empty.
const inFlight = {};

// An admin edit bumps the master version (see lib/api.js); forget the in-memory
// lists so the next mount refetches under the new cache-busting URL instead of
// serving the pre-edit copy for the rest of the session.
onMasterVersionChange(() => {
  for (const key of Object.keys(cache)) delete cache[key];
});

const RETRY_DELAYS_MS = [700, 2000];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchWithRetry(path) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await api.get(path);
    } catch (e) {
      // 4xx won't change on retry; 5xx and network errors (status 0) might.
      const retryable = !e?.status || e.status >= 500;
      if (!retryable || attempt >= RETRY_DELAYS_MS.length) throw e;
      await wait(RETRY_DELAYS_MS[attempt]);
    }
  }
}

function loadMaster(key, path, normalize) {
  if (!inFlight[key]) {
    inFlight[key] = fetchWithRetry(path)
      .then((res) => {
        // normalize() returns null/empty when the response is unusable; the
        // list then stays empty and the next mount retries.
        const normalized = normalize(res);
        const usable = Array.isArray(normalized) ? normalized.length > 0 : Boolean(normalized);
        if (usable) {
          cache[key] = normalized;
          writePersisted(`master.${key}`, normalized);
        }
        return usable ? normalized : null;
      })
      .finally(() => { delete inFlight[key]; });
  }
  return inFlight[key];
}

function useMaster(key, path, fallback, normalize) {
  // The copy saved on the last visit renders straight away; `cache` only fills
  // from a live fetch, so the effect below still refreshes it once per load.
  const [data, setData] = useState(() => cache[key] ?? readPersisted(`master.${key}`) ?? fallback);

  useEffect(() => {
    if (cache[key]) return;
    let alive = true;
    loadMaster(key, path, normalize)
      .then((normalized) => { if (alive && normalized) setData(normalized); })
      .catch(() => {}); // not cached, so the next mount retries
    return () => { alive = false; };
  }, [key, path, normalize]);

  return data;
}

/**
 * Master rows as `{ value, label, ta }` entries. These lists used to be
 * flattened to bare name strings here, which threw `name_ta` away before it
 * could ever reach a dropdown — so every type and sub-type rendered
 * English-only no matter what the API returned.
 *
 * `value` stays the English name, which is what listings store and every
 * filter matches on; only the label carries the translation.
 */
const toEntries = (rows) => masterEntries(rows);

/** Districts as {value,label,ta}, live from /master/districts. */
export function useDistricts() {
  return useMaster("districts", "/master/districts", [], toEntries);
}

/** Raw district rows (with `id`), for pickers that cascade into cities by id. */
export function useDistrictRows() {
  return useMaster("districtRows", "/master/districts", [], (rows) => (Array.isArray(rows) ? rows : []));
}

/**
 * Property types keyed by category — { residential: [entries], commercial: [],
 * plot: [] } — each entry `{ value, label, ta }`.
 */
export function usePropertyTypes() {
  return useMaster("propertyTypes", "/master/property-types", {}, (res) => {
    if (!res || Array.isArray(res)) return null;
    const grouped = {};
    for (const [category, rows] of Object.entries(res)) {
      // Apartments are a Project type only — never a standalone property type.
      const entries = withoutApartments(toEntries(rows));
      if (entries.length) grouped[category] = entries;
    }
    return Object.keys(grouped).length ? grouped : null;
  });
}

/** Amenities as {id, label} — the filter store matches on id. */
export function useAmenities() {
  return useMaster("amenities", "/master/amenities", [], (rows) =>
    Array.isArray(rows)
      ? rows.filter((r) => r?.id != null).map((r) => ({ id: r.id, label: r.label ?? r.name }))
      : []
  );
}

/**
 * Homepage hero background image URLs, in display order. `fallback` (the
 * bundled build-time images) is passed in by the caller rather than baked
 * in here, since this hook lives with location/type master data that has no
 * concept of images.
 */
export function useHeroImages(fallback) {
  return useMaster("heroImages", "/hero-images", fallback, (res) => {
    const rows = Array.isArray(res) ? res : (res?.data || []);
    return rows.map((r) => r.image_url ?? r.imageUrl).filter(Boolean);
  });
}

/**
 * Lookup tables whose values properties store as a plain English string
 * rather than a foreign key (`facing`, `furnishing`, `area_unit`), plus
 * amenity codes. The display layer resolves the stored string back to its
 * master row via `pairFromMaster` so the Tamil name can be shown.
 *
 * These share the module-level cache above, so the many cards on a listing
 * page resolve their labels from a single fetch each rather than one per card.
 */
const passthrough = (rows) => (Array.isArray(rows) ? rows : []);

/** Project types as {id, name, name_ta}, from the `project_types` master table. */
export function useProjectTypes() {
  return useMaster("projectTypes", "/master/project-types", [], passthrough);
}

/** Compass directions as {id, name, name_ta}. */
export function usePropertyFacing() {
  return useMaster("propertyFacing", "/master/property-facing", [], passthrough);
}

/** Area units as {id, code, name, name_ta} — code is what listings store. */
export function useAreaUnits() {
  return useMaster("areaUnits", "/master/area-units", [], passthrough);
}

/** Price units as {id, code, name, name_ta}. */
export function usePriceUnits() {
  return useMaster("priceUnits", "/master/price-units", [], passthrough);
}

/**
 * Product units as {id, code, name, name_ta}. Unlike area/price units, the
 * `products.unit` column stores the English `name` ("per piece"), not the
 * code — the column predates this lookup and the public product pages read it
 * straight through, so callers match on `name`.
 */
export function useProductUnits() {
  return useMaster("productUnits", "/master/product-units", [], passthrough);
}

/**
 * Amenities with their Tamil labels intact. `useAmenities` above narrows each
 * row to {id, label} for the filter store, which drops label_ta — the display
 * layer needs the full row, so it reads this one instead.
 */
export function useAmenityRows() {
  return useMaster("amenityRows", "/master/amenities", [], passthrough);
}
