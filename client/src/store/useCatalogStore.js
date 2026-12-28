import { create } from "zustand";
import { api } from "../lib/api";
import { readPersisted, removePersisted, writePersisted } from "../lib/persist";

// Shared in-memory cache for the catalogue-wide reads (properties, projects,
// products, services). The API returns the full active catalogue in
// one call (small dataset), so we fetch each list once per page load and let
// every hook that needs it read from this single cache instead of re-fetching.
const RESOURCES = {
  properties: "/properties",
  projects: "/projects",
  products: "/products",
  services: "/services",
};

// The partner list used to be kept here too; it is behind a password now, so
// drop the copy earlier visits left in this browser.
removePersisted("catalog.agents");

const initialState = {};
const initialStatus = {};
for (const key of Object.keys(RESOURCES)) {
  // Seeded from the previous visit so a reload shows listings immediately;
  // status still starts "idle", so the first `ensure` refreshes it in the
  // background and swaps in the live list.
  const saved = readPersisted(`catalog.${key}`);
  initialState[key] = Array.isArray(saved) ? saved : [];
  initialStatus[key] = "idle";
}

export const useCatalogStore = create((set, get) => {
  const load = (key) => {
    set((s) => ({ status: { ...s.status, [key]: "loading" } }));
    return api
      .get(RESOURCES[key], { limit: 500 })
      .then((data) => {
        if (Array.isArray(data)) writePersisted(`catalog.${key}`, data);
        set((s) => ({ [key]: data, status: { ...s.status, [key]: "loaded" } }));
      })
      .catch(() => set((s) => ({ status: { ...s.status, [key]: "error" } })));
  };

  // `ensure` is a no-op once a fetch has started or finished — including after
  // a failure, which is why a separate `retry` exists. Without it an error was
  // terminal for the whole session with no way back.
  const ensure = (key) => () => {
    if (get().status[key] !== "idle") return;
    load(key);
  };

  const retry = (key) => () => {
    if (get().status[key] === "loading") return;
    load(key);
  };

  // Marks a cached list stale so the next `ensure` refetches it. Publishing a
  // listing used to leave the cache untouched: `ensure` is a no-op once a list
  // has loaded, so a freshly posted product/service was missing from its
  // listing page until a full page reload. Posting flows call this on success.
  const invalidate = (key) => {
    if (!RESOURCES[key]) return;
    set((s) => ({ status: { ...s.status, [key]: "idle" } }));
  };

  const fns = {};
  for (const key of Object.keys(RESOURCES)) {
    const Key = `${key[0].toUpperCase()}${key.slice(1)}`;
    fns[`ensure${Key}`] = ensure(key);
    fns[`retry${Key}`] = retry(key);
  }

  const updateProject = (updated) =>
    set((s) => ({
      projects: s.projects.map((p) => (p.id === updated.id ? { ...p, ...updated } : p)),
    }));

  return {
    ...initialState,
    status: initialStatus,
    ...fns,
    invalidate,
    updateProject,
  };
});
