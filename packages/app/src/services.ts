import { createContext, useContext } from "react";
import { createHttpSource } from "./content/http-source";
import type { ContentSource } from "./content/source";
import type { SessionState } from "./session/types";
import { openStore } from "./store/open-store";
import type { SessionStore } from "./store/types";

/** What the screens use from the outside, so that nothing in them reaches for a global. */
export interface Services {
  readonly source: ContentSource;
  /** Opens once. It is the IndexedDB store, or the memory store when that will not open. */
  readonly store: Promise<SessionStore>;
  readonly now: () => Date;
  readonly newId: () => string;
  /**
   * A session that could not be saved when it was started. The session screen takes it from
   * here, so that the session still runs, and says that it is not saved.
   */
  handoff: { state: SessionState | null };
}

export const ServicesContext = createContext<Services | null>(null);

export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (services === null) throw new Error("the app has no services");
  return services;
}

/** The services of the real page. */
export function createServices(): Services {
  return {
    source: createHttpSource(window.fetch.bind(window)),
    store: openStore(),
    now: () => new Date(),
    newId: () => crypto.randomUUID(),
    handoff: { state: null },
  };
}
