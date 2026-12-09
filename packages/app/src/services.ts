import { createContext, useContext } from "react";
import { createHttpSource } from "./content/http-source";
import type { ContentSource } from "./content/source";
import { createOffline, type Offline } from "./offline/create-offline";
import type { SessionState } from "./session/types";
import { openStore } from "./store/open-store";
import type { SessionStore } from "./store/types";
import { createTopicReset, type ResetTopic } from "./topics/reset";

/** What the screens use from the outside, so that nothing in them reaches for a global. */
export interface Services {
  readonly source: ContentSource;
  /** Opens once. It is the IndexedDB store, or the memory store when that will not open. */
  readonly store: Promise<SessionStore>;
  readonly now: () => Date;
  readonly newId: () => string;
  /** Resets a topic on the server (`POST /api/topics/reset`): Discard on Home. */
  readonly resetTopic: ResetTopic;
  /**
   * A session that could not be saved when it was started. The session screen takes it from
   * here, so that the session still runs, and says that it is not saved.
   */
  readonly handoff: Handoff;
  /**
   * The offline layer: the saved copies, the outbox sender and the sync. The unit tests of the
   * logic leave it out; the page always has it.
   */
  readonly offline?: Offline;
}

/** A place for one session to wait in, between the screen that starts it and the one that runs it. */
export interface Handoff {
  put(state: SessionState): void;
  /** Takes the session, and leaves the place empty. */
  take(): SessionState | null;
}

export function createHandoff(): Handoff {
  let waiting: SessionState | null = null;
  return {
    put: (state) => {
      waiting = state;
    },
    take: () => {
      const state = waiting;
      waiting = null;
      return state;
    },
  };
}

export const ServicesContext = createContext<Services | null>(null);

export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (services === null) throw new Error("the app has no services");
  return services;
}

/** The services of the real page. */
export function createServices(): Services {
  const network = createHttpSource(window.fetch.bind(window));
  const store = openStore();
  // The saved copies sit in front of the network (design 5.3), and the sync and the outbox
  // sender start with the page.
  const offline = createOffline(network, store);
  return {
    source: offline.source,
    store,
    now: () => new Date(),
    newId: () => crypto.randomUUID(),
    resetTopic: createTopicReset(window.fetch.bind(window)),
    handoff: createHandoff(),
    offline,
  };
}
