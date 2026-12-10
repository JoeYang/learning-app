import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useServices } from "../services";
import { loadCatalog, type CatalogData } from "./catalog";
import { catalogDeps, createCatalogLoader } from "./catalog-loader";

/**
 * Loads the catalog for a screen: a thin wrapper of `createCatalogLoader` over `loadCatalog`
 * with the services (`catalogDeps`), where the rules are and are tested. It is `loading`, then
 * `ready` (marked `fromCopy` when it is the last fetched copy) or `failed`, naming the route
 * that failed. `retry` loads again.
 */
export function useCatalog(): { data: CatalogData; retry: () => void } {
  const services = useServices();
  const loader = useMemo(
    () => createCatalogLoader(() => loadCatalog(catalogDeps(services))),
    [services],
  );
  useEffect(() => {
    loader.start();
  }, [loader]);
  const data = useSyncExternalStore(loader.subscribe, loader.snapshot);
  return { data, retry: loader.retry };
}
