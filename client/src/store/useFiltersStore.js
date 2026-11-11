import { create } from "zustand";
import { defaultFilters } from "../lib/filter";

export const useFiltersStore = create((set, get) => ({
  filters: { ...defaultFilters },
  setFilter: (k, v) => set((s) => ({ filters: { ...s.filters, [k]: v } })),
  setMany: (patch) => set((s) => ({ filters: { ...s.filters, ...patch } })),
  toggleArrayValue: (k, v) =>
    set((s) => {
      const cur = s.filters[k] || [];
      const next = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v];
      return { filters: { ...s.filters, [k]: next } };
    }),
  reset: () => set({ filters: { ...defaultFilters } }),
  hydrate: (obj) => set({ filters: { ...defaultFilters, ...obj } }),
  activeCount: () => {
    const f = get().filters;
    let n = 0;
    ["district","city","locality","type","subcategory","category","bhk","amenities","possession","furnishing","postedBy"].forEach((k) => { if ((f[k] || []).length) n += (f[k] || []).length; });
    ["minPrice","maxPrice","minArea","maxArea"].forEach((k) => { if (f[k] != null) n += 1; });
    if (f.condition) n += 1;
    if (f.wantedFor) n += 1;
    if (f.reraOnly) n += 1;
    if (f.verifiedOnly) n += 1;
    if (f.q) n += 1;
    return n;
  },
}));
