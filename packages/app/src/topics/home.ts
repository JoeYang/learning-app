import type { Screen } from "@joes-learning-app/schema";
import type { CatalogData } from "../catalog/catalog";
import type { SessionState } from "../session/types";
import { linkOf } from "./item-link";
import { countOf } from "./library";
import { continueTarget } from "./model";
import { isFolded } from "./screen";
import type { CatalogTopic } from "./types";
import type { HomeRow, HomeView } from "./views";

/**
 * What Home shows on this screen, from the catalog hook's answer and this phone's current
 * session (`session`, as the session store loaded it). `loading` and `failed` pass through, so
 * that no part of the catalog shows when a route failed. From a catalog that loaded: the topics
 * in progress (started and not finished) made for this screen, in the server's order, each with
 * its done of total and Resume (`continueTarget`, opened as `linkOf` opens it); those of the
 * other screen, to fold. While a session is in progress, Resume on any topic that does not hold
 * it is disabled. The current session that no listed topic resumes is `elsewhere`, so that it
 * can still be opened: a half-finished one of an item in no topic, of an item that is not live
 * or of a finished topic studied again, and a finished one left on its done screen (it holds
 * nothing up). It reads no clock and changes nothing it is given.
 */
export function homeView(
  data: CatalogData,
  screen: Screen,
  session: SessionState | null,
): HomeView {
  if (data.status !== "ready") return data;
  const { topics, other } = data.catalog;
  const live = [
    ...topics.flatMap((t) => t.phases.flatMap((p) => p.items)),
    ...other,
  ];
  const halfFinished = session?.finishedAt === null ? session : null;
  const busy = halfFinished !== null || live.some((i) => i.halfFinished);

  const rowOf = (topic: CatalogTopic): HomeRow => {
    const target = continueTarget(topic);
    const resume = target === null ? null : linkOf(target);
    return {
      topic,
      count: countOf(topic),
      resume,
      resumeDisabled: busy && resume?.action !== "Resume",
    };
  };
  const started = topics.filter((t) => t.state === "in-progress");
  const here = started.filter((t) => !isFolded(t.topic, screen)).map(rowOf);
  const there = started.filter((t) => isFolded(t.topic, screen)).map(rowOf);
  const resumed = [...here, ...there].some(
    (r) => r.resume?.action === "Resume",
  );
  const elsewhere = resumed ? null : session;
  return {
    status: "ready",
    fromCopy: data.fromCopy,
    topics: here,
    folded: {
      screen: screen === "phone" ? "desktop" : "phone",
      topics: there,
    },
    elsewhere,
    empty: here.length === 0 && there.length === 0 && elsewhere === null,
  };
}

/**
 * The session Home shows on its own, with Resume. Once the catalog is there, it is the view's
 * `elsewhere`. When a route failed, it is the current session, whatever its item, so that it is
 * never out of reach. While the catalog loads it is none: a topic may hold it.
 */
export function sessionCardOf(
  view: HomeView,
  session: SessionState | null,
): SessionState | null {
  if (view.status === "ready") return view.elsewhere;
  return view.status === "failed" ? session : null;
}
