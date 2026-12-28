import { useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";
import { useCatalogStore } from "../store/useCatalogStore";
import { applyFilters, applySort } from "../lib/filter";

export function useAllProperties() {
  const properties = useCatalogStore((s) => s.properties);
  const ensureProperties = useCatalogStore((s) => s.ensureProperties);
  useEffect(() => { ensureProperties(); }, [ensureProperties]);
  return properties;
}

export function useAllProjects() {
  const projects = useCatalogStore((s) => s.projects);
  const ensureProjects = useCatalogStore((s) => s.ensureProjects);
  useEffect(() => { ensureProjects(); }, [ensureProjects]);
  return projects;
}

/**
 * Load state for one or more catalogue resources, so pages can tell "still
 * loading" and "the request failed" apart from "there is genuinely nothing
 * here" — previously all three rendered as the same empty state.
 *
 * Returns { loading, error, retry } where `retry` re-runs the failed fetches.
 */
export function useCatalogStatus(...keys) {
  const status = useCatalogStore((s) => s.status);
  const store = useCatalogStore();

  // A list restored from the last visit is shown while its refresh runs, so
  // only an empty list counts as loading (and as an error, if the refresh fails).
  const empty = (k) => !store[k]?.length;
  const loading = keys.some((k) => (status[k] === "idle" || status[k] === "loading") && empty(k));
  const error = keys.some((k) => status[k] === "error" && empty(k));

  const retry = () => {
    keys.forEach((k) => {
      const fn = store[`retry${k[0].toUpperCase()}${k.slice(1)}`];
      if (fn) fn();
    });
  };

  return { loading, error, retry };
}

/**
 * Returns undefined while the catalogue is still loading, null once loaded
 * but no match was found, or the matched property/project otherwise.
 */
export function useProperty(slug) {
  const properties = useAllProperties();
  const projects = useAllProjects();
  const status = useCatalogStore((s) => s.status);

  return useMemo(() => {
    const stillLoading = status.properties === "loading" || status.properties === "idle"
      || status.projects === "loading" || status.projects === "idle";
    const found = properties.find((p) => p.slug === slug) || projects.find((p) => p.slug === slug) || null;
    if (found) return found;
    return stillLoading ? undefined : null;
  }, [slug, properties, projects, status]);
}

// Profiles already loaded on this visit, so moving between a partner's listings
// doesn't fetch the same profile again.
const agentCache = new Map();

/**
 * One partner's public profile. `agent` is undefined while loading (or after a
 * failed load, when `error` is true) and null when there is no such partner.
 */
export function useAgentStatus(id) {
  const key = id == null ? null : String(id);
  const [result, setResult] = useState({ key: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (key === null || agentCache.has(key)) return undefined;
    let cancelled = false;
    api.get(`/agents/${encodeURIComponent(key)}`)
      .then((agent) => {
        agentCache.set(key, agent);
        if (!cancelled) setResult({ key, agent });
      })
      .catch((e) => { if (!cancelled) setResult(e?.status === 404 ? { key, agent: null } : { key, error: true }); });
    return () => { cancelled = true; };
  }, [key, attempt]);

  const retry = () => { setResult({ key: null }); setAttempt((n) => n + 1); };
  if (key === null) return { agent: null, error: false, retry };
  if (agentCache.has(key)) return { agent: agentCache.get(key), error: false, retry };
  const mine = result.key === key;
  return { agent: mine ? result.agent : undefined, error: mine && !!result.error, retry };
}

/** The partner alone: undefined while loading, null when not found. */
export const useAgent = (id) => useAgentStatus(id).agent;

export function useFilteredProperties(filters, source = "auto") {
  const properties = useAllProperties();
  const projects = useAllProjects();

  return useMemo(() => {
    let list;
    if (source === "projects") list = projects;
    else if (source === "properties") list = properties;
    else {
      list = filters.listingType === "project" ? projects : properties;
    }
    const filtered = applyFilters(list, filters);
    return applySort(filtered, filters.sort);
  }, [filters, source, properties, projects]);
}

export function useSimilar(property, n = 4) {
  const properties = useAllProperties();
  return useMemo(() => {
    if (!property) return [];
    return properties
      .filter((p) => p.id !== property.id && p.city === property.city && p.listingType === property.listingType)
      .slice(0, n);
  }, [property, n, properties]);
}
