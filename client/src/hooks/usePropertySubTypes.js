import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { masterEntries } from "../lib/bilingual";

// Module-level caches. The master tables are small and change rarely, and
// several surfaces (hero search, the agent listings filter bar) ask for the
// same lists on the same page.
const rowsCache = {};        // category -> [{ id, name }]
const childrenCache = {};    // "category:typeName" -> [{ value, label, ta }]

const keyFor = (category, typeName) => `${category}:${typeName}`;

/** A category itself ("All Residential") has no children, by design. */
function isResolvable(category, typeName) {
  return Boolean(category) && Boolean(typeName) && typeName !== category;
}

/**
 * Resolves the sub-property (sub-category) options for a selected property
 * type. The master API only exposes children by numeric parent id, while the
 * search UI works in type *names*, so this hook keeps the id lookup in one
 * place instead of repeating the two-step fetch at every call site.
 *
 * `category` is "residential" | "commercial" | "plot"; `typeName` is a named
 * type within it ("Apartment").
 */
export function usePropertySubTypes(category, typeName) {
  // Bumped only when a fetch resolves. The list itself is derived below, so
  // an already-cached pair renders its options on the first pass without a
  // second render — and an unresolvable pair never sets state at all.
  const [, setVersion] = useState(0);

  const resolvable = isResolvable(category, typeName);
  const cacheKey = keyFor(category, typeName);

  useEffect(() => {
    if (!resolvable || childrenCache[cacheKey]) return;

    let alive = true;
    const loadRows = rowsCache[category]
      ? Promise.resolve(rowsCache[category])
      : api.get("/master/property-types", { category })
          .then((r) => {
            const rows = Array.isArray(r) ? r : [];
            rowsCache[category] = rows;
            return rows;
          })
          .catch(() => []);

    loadRows
      .then((rows) => {
        const parent = rows.find((t) => t.name === typeName);
        if (!parent) return [];
        return api.get("/master/property-types", { parentId: parent.id }).catch(() => []);
      })
      .then((children) => {
        // Kept as {value,label,ta} entries rather than bare names, so the
        // sub-property dropdown can show the Tamil the API already returns.
        childrenCache[cacheKey] = masterEntries(children);
        if (alive) setVersion((v) => v + 1);
      })
      .catch(() => {
        childrenCache[cacheKey] = [];
        if (alive) setVersion((v) => v + 1);
      });

    return () => { alive = false; };
  }, [resolvable, cacheKey, category, typeName]);

  return resolvable ? (childrenCache[cacheKey] || []) : [];
}
