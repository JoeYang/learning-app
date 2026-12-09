import { useCallback, useEffect, useState } from "react";
import { fromNetwork } from "../content/source";
import { useServices } from "../services";
import { loadCatalog, type CatalogData } from "./catalog";

/**
 * Loads the catalog for a screen (`loadCatalog`): the items, the topics and the progress from
 * the server, with the copies on the phone in front, grouped by the topic model. It is
 * `loading`, then `ready` (marked `fromCopy` when it is the last fetched copy) or `failed`,
 * naming the route that failed. `retry` loads again.
 */
export function useCatalog(): { data: CatalogData; retry: () => void } {
  const services = useServices();
  const [data, setData] = useState<CatalogData>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const gone = new AbortController();
    void loadCatalog({
      source: services.offline?.source.answers ?? fromNetwork(services.source),
      store: services.store,
      waitingDone: () => services.offline?.waitingDone() ?? Promise.resolve([]),
    }).then((next) => {
      if (!gone.signal.aborted) setData(next);
    });
    return () => {
      gone.abort();
    };
  }, [services, attempt]);

  const retry = useCallback(() => {
    setData({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);
  return { data, retry };
}
