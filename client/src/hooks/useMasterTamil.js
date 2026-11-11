import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";

/**
 * A name -> Tamil-name index across the master tables whose values listings
 * store as plain English strings (districts, cities, property types, and the
 * product/service category trees).
 *
 * Surfaces like the active-filter chips only ever hold the stored English
 * value — there is no row to read `name_ta` off — so they need a lookup by
 * name. Districts and property types are fetched up front because they are
 * small and always relevant; cities and areas are far too numerous to
 * preload, so their Tamil is filled in opportunistically as the cascading
 * filter lists fetch them (see `rememberMasterTamil`).
 *
 * The index is module-level, so every consumer shares one fetch and anything
 * learned by one surface is immediately available to the others.
 */
const index = new Map();
const subscribers = new Set();
let loaded = false;

function put(rows) {
  let changed = false;
  (Array.isArray(rows) ? rows : []).forEach((r) => {
    const name = typeof r?.name === "string" ? r.name.trim() : "";
    const ta = typeof r?.name_ta === "string" ? r.name_ta.trim() : "";
    if (!name || !ta || index.get(name) === ta) return;
    index.set(name, ta);
    changed = true;
  });
  if (changed) subscribers.forEach((fn) => fn());
}

/**
 * Adds master rows to the shared index. Called by the cascading filter lists
 * as they fetch cities/localities, so their Tamil names become available to
 * the chips without a second round of requests.
 */
export function rememberMasterTamil(rows) {
  put(rows);
}

function loadOnce() {
  if (loaded) return;
  loaded = true;
  api.get("/master/districts").then(put).catch(() => {});
  api.get("/master/property-types")
    .then((res) => {
      // Grouped by category: { residential: [...], commercial: [...] }.
      if (res && !Array.isArray(res)) Object.values(res).forEach(put);
      else put(res);
    })
    .catch(() => {});
  ["/master/product-categories", "/master/service-categories"].forEach((p) => {
    api.get(p).then(put).catch(() => {});
  });
}

/**
 * Returns `tamilOfName(englishName)` — "" when that name has no translation
 * yet, which every caller renders as the English value alone.
 */
export function useMasterTamil() {
  const [, setVersion] = useState(0);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    subscribers.add(bump);
    loadOnce();
    return () => { subscribers.delete(bump); };
  }, []);

  return useCallback((name) => {
    if (typeof name !== "string") return "";
    return index.get(name.trim()) || "";
  }, []);
}
