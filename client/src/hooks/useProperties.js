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

export function useAllAgents() {
  const agents = useCatalogStore((s) => s.agents);
  const ensureAgents = useCatalogStore((s) => s.ensureAgents);
  useEffect(() => { ensureAgents(); }, [ensureAgents]);
  return agents;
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

/**
 * undefined while loading, null once loaded with no match — mirrors
 * useProperty. Returning null during load made AgentDetails render a
 * definitive "Agent not found" on every visit before the data arrived.
 */
export function useAgent(id) {
  const agents = useAllAgents();
  const status = useCatalogStore((s) => s.status);
  // The catalogue holds only the top 100 agents by rating, so a newer agent
  // (e.g. one whose profile QR code was just scanned) is fetched on its own.
  const [direct, setDirect] = useState({ id: null, agent: undefined });

  const fromCatalog = useMemo(() => agents.find((a) => String(a.id) === String(id)), [agents, id]);
  const catalogDone = !(status.agents === "idle" || status.agents === "loading");
  const needsFetch = !fromCatalog && catalogDone && id != null;

  useEffect(() => {
    if (!needsFetch) return undefined;
    let cancelled = false;
    api.get(`/agents/${encodeURIComponent(id)}`)
      .then((agent) => { if (!cancelled) setDirect({ id, agent: agent || null }); })
      .catch(() => { if (!cancelled) setDirect({ id, agent: null }); });
    return () => { cancelled = true; };
  }, [needsFetch, id]);

  if (fromCatalog) return fromCatalog;
  if (!catalogDone) return undefined;
  if (id == null) return null;
  return String(direct.id) === String(id) ? direct.agent : undefined;
}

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
