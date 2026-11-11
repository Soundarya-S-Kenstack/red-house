import { useEffect, useMemo } from "react";
import { useCatalogStore } from "../store/useCatalogStore";

export function useAllProducts() {
  const products = useCatalogStore((s) => s.products);
  const ensureProducts = useCatalogStore((s) => s.ensureProducts);
  useEffect(() => { ensureProducts(); }, [ensureProducts]);
  return products;
}

export function useAllServices() {
  const services = useCatalogStore((s) => s.services);
  const ensureServices = useCatalogStore((s) => s.ensureServices);
  useEffect(() => { ensureServices(); }, [ensureServices]);
  return services;
}

/** Returns undefined while loading, null if not found, else the product. */
export function useProduct(slug) {
  const products = useAllProducts();
  const status = useCatalogStore((s) => s.status.products);
  return useMemo(() => {
    const found = products.find((p) => p.slug === slug) || null;
    if (found) return found;
    return status === "loading" || status === "idle" ? undefined : null;
  }, [slug, products, status]);
}

/** Returns undefined while loading, null if not found, else the service. */
export function useService(slug) {
  const services = useAllServices();
  const status = useCatalogStore((s) => s.status.services);
  return useMemo(() => {
    const found = services.find((s) => s.slug === slug) || null;
    if (found) return found;
    return status === "loading" || status === "idle" ? undefined : null;
  }, [slug, services, status]);
}
