import { create } from "zustand";
import { persist } from "zustand/middleware";

const MAX = 4;

export const useCompareStore = create(
  persist(
    (set, get) => ({
      ids: [],
      has: (id) => get().ids.includes(id),
      add: (id) =>
        set((s) => {
          if (s.ids.includes(id)) return s;
          if (s.ids.length >= MAX) return s;
          return { ids: [...s.ids, id] };
        }),
      remove: (id) => set((s) => ({ ids: s.ids.filter((x) => x !== id) })),
      toggle: (id) =>
        set((s) => {
          if (s.ids.includes(id)) return { ids: s.ids.filter((x) => x !== id) };
          if (s.ids.length >= MAX) return s;
          return { ids: [...s.ids, id] };
        }),
      clear: () => set({ ids: [] }),
    }),
    { name: "cholan.compare" }
  )
);

export const COMPARE_MAX = MAX;
