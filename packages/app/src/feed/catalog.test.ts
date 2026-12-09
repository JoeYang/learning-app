import type {
  ItemsIndex,
  ProgressIndex,
  TopicsIndex,
} from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { withSaved } from "../content/saved-source";
import {
  ContentError,
  fromNetwork,
  type ContentSource,
} from "../content/source";
import { MemoryStore } from "../store/memory-store";
import type { SessionStore } from "../store/types";
import { deckManifest, quizManifest, sessionState } from "../testing/fixtures";
import {
  feedOf,
  indexOf,
  memorySaved,
  progressOf,
  topicsOf,
} from "../testing/offline";
import { loadCatalog, type CatalogRoute } from "./catalog";

const NOW = new Date("2026-12-07T09:00:00.000Z");
const a = deckManifest({ id: "a", title: "Item a" });
const b = quizManifest({ id: "b", title: "Item b" });
const c = deckManifest({ id: "c", title: "Item c" });
const items = indexOf([a, b, c]);
const topics = topicsOf([["t-1", ["a", "b"]]]);
const progress = progressOf(["a"]);

interface Answers {
  items: () => Promise<ItemsIndex>;
  topics: () => Promise<TopicsIndex>;
  progress: () => Promise<ProgressIndex>;
}

/** The network: each route answers, unless `over` says otherwise. */
function network(over: Partial<Answers> = {}): ContentSource {
  return {
    feed: () => Promise.resolve(feedOf(1, [])),
    items: over.items ?? (() => Promise.resolve(items)),
    topics: over.topics ?? (() => Promise.resolve(topics)),
    progress: over.progress ?? (() => Promise.resolve(progress)),
    entry: () => Promise.reject(new Error("not used")),
  };
}

const fail =
  (kind: ConstructorParameters<typeof ContentError>[0], status?: number) =>
  () =>
    Promise.reject(
      new ContentError(kind, `failed: ${kind}`, {
        ...(status === undefined ? {} : { status }),
      }),
    );

const sessions = (): Promise<SessionStore> =>
  Promise.resolve(new MemoryStore());

/** Loads the catalog from `source` alone, as the app does without the offline layer. */
const load = (
  source: ContentSource,
  store: Promise<Pick<SessionStore, "peekCurrent">> = sessions(),
  waiting: readonly string[] = [],
) =>
  loadCatalog({
    source: fromNetwork(source),
    store,
    waitingDone: () => Promise.resolve(waiting),
  });

/** Loads the catalog through the copies on the phone, as the page does. */
function loadSaved(
  source: ContentSource,
  copies: { items?: boolean; topics?: boolean; progress?: boolean } = {},
) {
  const store = memorySaved();
  if (copies.items === true) store.state.index = indexOf([a, b]);
  if (copies.topics === true) store.state.topics = topicsOf([["old", ["a"]]]);
  if (copies.progress === true) store.state.progress = progressOf(["b"]);
  const saved = withSaved(source, store, () => NOW);
  return loadCatalog({
    source: saved.answers,
    store: sessions(),
    waitingDone: () => Promise.resolve([]),
  });
}

const allCopies = { items: true, topics: true, progress: true };

describe("loadCatalog: the server answers", () => {
  it("builds the catalog from the three routes, this phone's outbox and its current session, and it is fresh", async () => {
    const store = new MemoryStore();
    await store.save(
      sessionState({
        id: "6f1c2b3a-4d5e-4f60-8a7b-000000000002",
        manifest: c,
      }),
      [],
    );
    const data = await load(network(), Promise.resolve(store), ["b"]);
    expect(data.status).toBe("ready");
    if (data.status !== "ready") return;
    expect(data.fromCopy).toBe(false);
    expect(data.catalog.topics[0]).toMatchObject({
      done: 2,
      total: 2,
      state: "finished",
    });
    expect(
      data.catalog.other.map((i) => [i.manifest.id, i.halfFinished]),
    ).toEqual([["c", true]]);
  });

  it("does not count a session finished on this phone with no done waiting: Finish sends none, and a refused done has left the outbox", async () => {
    const store = new MemoryStore();
    await store.save(
      sessionState({
        id: "6f1c2b3a-4d5e-4f60-8a7b-000000000001",
        manifest: b,
        step: "done",
        finishedAt: "2026-12-06T09:00:00.000Z",
      }),
      [],
    );
    const data = await load(network(), Promise.resolve(store), []);
    expect(data.status === "ready" && data.catalog.topics[0]).toMatchObject({
      done: 1,
      state: "in-progress",
    });
  });

  it("reads the outbox before it asks for the progress, so that a done sent in between is counted by one or the other", async () => {
    const order: string[] = [];
    const data = await loadCatalog({
      source: fromNetwork(
        network({
          progress: () => {
            order.push("progress");
            return Promise.resolve(progress);
          },
        }),
      ),
      store: sessions(),
      waitingDone: () => {
        order.push("outbox");
        return Promise.resolve([]);
      },
    });
    expect(data.status).toBe("ready");
    expect(order).toEqual(["outbox", "progress"]);
  });

  it("counts no waiting done, and is still ready, when the outbox cannot be read", async () => {
    const data = await loadCatalog({
      source: fromNetwork(
        network({ progress: () => Promise.resolve({ progress: [] }) }),
      ),
      store: sessions(),
      waitingDone: () => Promise.reject(new Error("no IndexedDB")),
    });
    expect(data.status === "ready" && data.catalog.topics[0]?.done).toBe(0);
  });

  it("is ready with the topic's missing ids when a topic lists an item the index does not have", async () => {
    const data = await load(
      network({
        topics: () => Promise.resolve(topicsOf([["t-1", ["a", "gone"]]])),
      }),
    );
    expect(data.status === "ready" && data.catalog.topics[0]).toMatchObject({
      missing: ["gone"],
      total: 1,
    });
  });

  it("is ready with nothing half-finished when the current session cannot be read", async () => {
    const broken: Pick<SessionStore, "peekCurrent"> = {
      peekCurrent: () => Promise.reject(new Error("no IndexedDB")),
    };
    const data = await load(network(), Promise.resolve(broken));
    expect(data.status === "ready" && data.catalog.topics[0]?.done).toBe(1);
    const unopened = await load(network(), Promise.reject(new Error("closed")));
    expect(unopened.status).toBe("ready");
  });
});

const routes: readonly CatalogRoute[] = ["items", "topics", "progress"];

describe.each(routes)("loadCatalog: %s fails alone", (route) => {
  it("is failed, naming the route, for a 503 of the server", async () => {
    const data = await load(network({ [route]: fail("status", 503) }));
    expect(data).toMatchObject({
      status: "failed",
      route,
      error: { kind: "status", status: 503 },
    });
  });

  it("is failed, naming the route, for an answer that is not JSON or not the schema", async () => {
    const data = await load(network({ [route]: fail("invalid") }));
    expect(data).toMatchObject({
      status: "failed",
      route,
      error: { kind: "invalid" },
    });
  });

  it("is failed, naming the route, when the server is too slow and there is no copy", async () => {
    const data = await loadSaved(network({ [route]: fail("timeout") }));
    expect(data).toMatchObject({
      status: "failed",
      route,
      error: { kind: "timeout" },
    });
  });

  it("is failed with a status error, in words, for an error that is not a ContentError", async () => {
    const data = await load(
      network({ [route]: () => Promise.reject(new RangeError("odd")) }),
    );
    expect(data).toMatchObject({
      status: "failed",
      route,
      error: { kind: "status" },
    });
    expect(data.status === "failed" && data.error.message).toMatch(
      /could not be loaded/,
    );
  });

  it("does not show the copy for a 503: a fault of the server is not hidden behind old data", async () => {
    const data = await loadSaved(
      network({ [route]: fail("status", 503) }),
      allCopies,
    );
    expect(data).toMatchObject({ status: "failed", route });
  });
});

describe("loadCatalog: more than one route fails", () => {
  it("names the first of items, topics and progress", async () => {
    const data = await load(
      network({ topics: fail("status", 500), progress: fail("invalid") }),
    );
    expect(data).toMatchObject({ status: "failed", route: "topics" });
  });
});

describe("loadCatalog: offline", () => {
  it("shows the last fetched copy, marked as the copy, when there is no signal", async () => {
    const offline = network({
      items: fail("offline"),
      topics: fail("offline"),
      progress: fail("offline"),
    });
    const data = await loadSaved(offline, allCopies);
    expect(data.status).toBe("ready");
    if (data.status !== "ready") return;
    expect(data.fromCopy).toBe(true);
    expect(data.catalog.topics.map((t) => t.topic.id)).toEqual(["old"]);
    expect(data.catalog.other.map((i) => [i.manifest.id, i.done])).toEqual([
      ["b", true],
    ]);
  });

  it.each(routes)(
    "marks the catalog as the copy when only %s came from the copy",
    async (route) => {
      const data = await loadSaved(
        network({ [route]: fail("timeout") }),
        allCopies,
      );
      expect(data).toMatchObject({ status: "ready", fromCopy: true });
    },
  );

  it("counts a done that the sender settled between two loads: the second load asks for its own progress", async () => {
    // Home's load reads the outbox while a's done waits there, then asks for the progress. The
    // sender settles the done. Library's load reads an empty outbox, then asks for the progress:
    // it must not join Home's request, which the server answered before it stored the done.
    let outbox: readonly string[] = ["a"];
    const asked: ((answer: ProgressIndex) => void)[] = [];
    const saved = withSaved(
      network({
        progress: () =>
          new Promise<ProgressIndex>((resolve) => {
            asked.push(resolve);
          }),
      }),
      memorySaved(),
      () => NOW,
    );
    const load = () =>
      loadCatalog({
        source: saved.answers,
        store: sessions(),
        waitingDone: () => Promise.resolve(outbox),
      });
    const home = load();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(asked).toHaveLength(1);
    outbox = [];
    const library = load();
    await new Promise((resolve) => setTimeout(resolve, 0));
    asked[0]?.({ progress: [] });
    asked[1]?.(progressOf(["a"]));
    const doneOfA = (data: Awaited<ReturnType<typeof load>>) =>
      data.status === "ready" &&
      data.catalog.topics[0]?.phases[0]?.items[0]?.done;
    expect(doneOfA(await home)).toBe(true);
    expect(doneOfA(await library)).toBe(true);
  });

  it("stays marked as the copy when another caller's items come back fresh before the topics answer", async () => {
    const store = memorySaved();
    store.state.index = indexOf([a, b]);
    let itemsCalls = 0;
    let answerTopics = (): void => undefined;
    const topicsLater = new Promise<void>((resolve) => {
      answerTopics = resolve;
    });
    const saved = withSaved(
      network({
        // The catalog's call times out and the copy answers; the next caller's is fresh.
        items: () => {
          itemsCalls += 1;
          return itemsCalls === 1 ? fail("timeout")() : Promise.resolve(items);
        },
        topics: () => topicsLater.then(() => topics),
      }),
      store,
      () => NOW,
    );
    const loading = loadCatalog({
      source: saved.answers,
      store: sessions(),
      waitingDone: () => Promise.resolve([]),
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(itemsCalls).toBe(1);
    // The sync round, or the feed, asks for the items and gets them fresh.
    expect(await saved.items()).toEqual(items);
    expect(saved.servedFromCopy()).toBe(false);
    answerTopics();
    const data = await loading;
    expect(data).toMatchObject({ status: "ready", fromCopy: true });
    expect(
      data.status === "ready" && data.catalog.other.map((i) => i.manifest.id),
    ).toEqual([]);
  });

  it("is not marked as the copy when every route answered", async () => {
    const data = await loadSaved(network(), allCopies);
    expect(data).toMatchObject({ status: "ready", fromCopy: false });
  });

  it("is failed, naming the route, when there is no signal and no copy at all", async () => {
    const offline = network({
      items: fail("offline"),
      topics: fail("offline"),
      progress: fail("offline"),
    });
    expect(await loadSaved(offline)).toMatchObject({
      status: "failed",
      route: "items",
      error: { kind: "offline" },
    });
  });

  it.each(routes)(
    "is failed, naming %s, when that route has no copy and the others do",
    async (route) => {
      const offline = network({
        items: fail("offline"),
        topics: fail("offline"),
        progress: fail("offline"),
      });
      const data = await loadSaved(offline, { ...allCopies, [route]: false });
      expect(data).toMatchObject({
        status: "failed",
        route,
        error: { kind: "offline" },
      });
    },
  );

  it("is failed as signed out when the login ran out and there is no copy", async () => {
    const data = await loadSaved(network({ progress: fail("signed-out") }));
    expect(data).toMatchObject({
      status: "failed",
      route: "progress",
      error: { kind: "signed-out" },
    });
  });
});
