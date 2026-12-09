import type {
  ProgressEntry,
  TopicsIndexEntry,
} from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { deckManifest, sessionState } from "../testing/fixtures";
import { buildCatalog, continueTarget } from "./model";
import type { Catalog, CatalogInput, CatalogTopic } from "./types";

const PUBLISHED = "2026-12-01T00:00:00.000Z";
const RESET = "2026-12-06T10:00:00.000Z";

const items = (...ids: string[]) => ({
  items: ids.map((id) => ({
    manifest: deckManifest({ id, title: `Item ${id}` }),
    publishedAt: PUBLISHED,
  })),
});

/** A topic of `phases`, each `[title, ids]`. */
const topic = (
  id: string,
  phases: [string, string[]][],
  over: Record<string, unknown> = {},
): TopicsIndexEntry => ({
  topic: {
    id,
    version: 1,
    title: `Topic ${id}`,
    summary: "About it.",
    screen: "phone",
    phases: phases.map(([title, ids]) => ({ title, items: ids })),
    ...over,
  },
  publishedAt: PUBLISHED,
});

/** The server's progress of an item: `done` dones since the reset at `resetAt`. */
const progress = (
  item: string,
  done: number,
  resetAt: string | null = null,
): ProgressEntry => ({
  item,
  done,
  lastDoneAt: done === 0 ? null : "2026-12-06T12:00:00.000Z",
  resetAt,
});

let sessions = 0;
/** A session of `item` on this phone, finished at `finishedAt` (or not finished, with null). */
const session = (item: string, finishedAt: string | null) =>
  sessionState({
    id: `6f1c2b3a-4d5e-4f60-8a7b-${String(++sessions).padStart(12, "0")}`,
    manifest: deckManifest({ id: item }),
    step: finishedAt === null ? "main" : "done",
    finishedAt,
  });

const build = (over: Partial<CatalogInput> = {}): Catalog =>
  buildCatalog({
    items: items("a", "b", "c", "d"),
    topics: { topics: [topic("t-1", [["One", ["a", "b"]]])] },
    progress: { progress: [] },
    waitingDone: [],
    current: null,
    ...over,
  });

const ids = (list: readonly { manifest: { id: string } }[]) =>
  list.map((i) => i.manifest.id);

/** Each phase of the topic as `[title, ids]`. */
const phasesOf = (t: CatalogTopic | undefined) =>
  t?.phases.map((p) => [p.title, ids(p.items)]);

/** The first topic, and whether each of its items is done. */
const doneOf = (catalog: Catalog) =>
  Object.fromEntries(
    (catalog.topics[0]?.phases ?? [])
      .flatMap((p) => p.items)
      .map((i) => [i.manifest.id, i.done]),
  );

describe("buildCatalog: the groups", () => {
  it("groups a topic's live items by phase, in the topic's order and not the index's", () => {
    const catalog = build({
      topics: {
        topics: [
          topic("t-1", [
            ["First", ["b", "a"]],
            ["Second", ["c"]],
          ]),
        ],
      },
    });
    expect(phasesOf(catalog.topics[0])).toEqual([
      ["First", ["b", "a"]],
      ["Second", ["c"]],
    ]);
    expect(catalog.topics[0]?.topic.id).toBe("t-1");
    expect(catalog.topics[0]?.publishedAt).toBe(PUBLISHED);
  });

  it("puts the live items in no topic under Other, in the order of the index", () => {
    expect(ids(build().other)).toEqual(["c", "d"]);
  });

  it("puts every item under Other when there is no topic", () => {
    const catalog = build({ topics: { topics: [] } });
    expect(catalog.topics).toEqual([]);
    expect(ids(catalog.other)).toEqual(["a", "b", "c", "d"]);
  });

  it("keeps the topics in the server's order", () => {
    const catalog = build({
      topics: {
        topics: [topic("t-2", [["P", ["c"]]]), topic("t-1", [["P", ["a"]]])],
      },
    });
    expect(catalog.topics.map((t) => t.topic.id)).toEqual(["t-2", "t-1"]);
  });

  it("has nothing at all with no item and no topic", () => {
    expect(build({ items: { items: [] }, topics: { topics: [] } })).toEqual({
      topics: [],
      other: [],
    });
  });
});

describe("buildCatalog: ids that are not live items", () => {
  it("leaves out a retired id, counts it nowhere, and names it in missing", () => {
    const catalog = build({
      topics: { topics: [topic("t-1", [["P", ["a", "gone", "b"]]])] },
    });
    expect(phasesOf(catalog.topics[0])).toEqual([["P", ["a", "b"]]]);
    expect(catalog.topics[0]?.missing).toEqual(["gone"]);
    expect(catalog.topics[0]?.total).toBe(2);
  });

  it("leaves out a phase that has no live item, and keeps the others in order", () => {
    const catalog = build({
      topics: {
        topics: [
          topic("t-1", [
            ["One", ["a"]],
            ["Gone", ["x", "y"]],
            ["Three", ["b"]],
          ]),
        ],
      },
    });
    expect(phasesOf(catalog.topics[0])).toEqual([
      ["One", ["a"]],
      ["Three", ["b"]],
    ]);
    expect(catalog.topics[0]?.missing).toEqual(["x", "y"]);
  });

  it("keeps a topic with no live item as 0 of 0, new and not finished, with every id missing", () => {
    const catalog = build({
      topics: { topics: [topic("t-1", [["P", ["x", "y"]]])] },
    });
    expect(catalog.topics[0]).toMatchObject({
      phases: [],
      missing: ["x", "y"],
      done: 0,
      total: 0,
      state: "new",
    });
  });

  it("gives an item that two topics list to the first only, as the server keeps it in one", () => {
    const catalog = build({
      topics: {
        topics: [
          topic("t-1", [["P", ["a"]]]),
          topic("t-2", [["P", ["a", "b"]]]),
        ],
      },
    });
    expect(phasesOf(catalog.topics[0])).toEqual([["P", ["a"]]]);
    expect(phasesOf(catalog.topics[1])).toEqual([["P", ["b"]]]);
    expect(catalog.topics[1]?.missing).toEqual([]);
    expect(ids(catalog.other)).toEqual(["c", "d"]);
  });

  it("ignores the progress, the sessions and the current session of an item that is not live", () => {
    const catalog = build({
      progress: { progress: [progress("gone", 3)] },
      waitingDone: ["gone"],
      current: session("gone", null),
    });
    expect(catalog.topics[0]).toMatchObject({
      done: 0,
      total: 2,
      state: "new",
    });
    expect(ids(catalog.other)).toEqual(["c", "d"]);
  });
});

describe("buildCatalog: done, total and in progress", () => {
  it("counts the done items of each topic against its live items", () => {
    const catalog = build({
      topics: {
        topics: [
          topic("t-1", [["P", ["a", "b", "c"]]]),
          topic("t-2", [["P", ["d"]]]),
        ],
      },
      progress: { progress: [progress("a", 1), progress("d", 2)] },
    });
    expect(catalog.topics.map((t) => [t.done, t.total])).toEqual([
      [1, 3],
      [1, 1],
    ]);
  });

  it("is new when nothing is done and no session of it is half-finished", () => {
    expect(build().topics[0]?.state).toBe("new");
  });

  it("is in progress when some items are done", () => {
    const catalog = build({ progress: { progress: [progress("a", 1)] } });
    expect(catalog.topics[0]?.state).toBe("in-progress");
  });

  it("is in progress when nothing is done but an item of it is half-finished on this phone", () => {
    const catalog = build({ current: session("b", null) });
    expect(catalog.topics[0]?.state).toBe("in-progress");
    expect(catalog.topics[0]?.phases[0]?.items[1]?.halfFinished).toBe(true);
  });

  it("is finished when every live item is done", () => {
    const catalog = build({
      progress: { progress: [progress("a", 1), progress("b", 1)] },
    });
    expect(catalog.topics[0]).toMatchObject({
      done: 2,
      total: 2,
      state: "finished",
    });
  });

  it("marks no item half-finished when the current session is finished: it waits on the done screen", () => {
    const catalog = build({
      current: session("a", "2026-12-06T09:00:00.000Z"),
    });
    const all = catalog.topics.flatMap((t) => t.phases.flatMap((p) => p.items));
    expect(all.some((i) => i.halfFinished)).toBe(false);
  });

  it("marks a half-finished item that is in no topic under Other", () => {
    const catalog = build({ current: session("d", null) });
    expect(catalog.other.map((i) => i.halfFinished)).toEqual([false, true]);
  });
});

describe("buildCatalog: the reset time", () => {
  it("gives each item the server's time of its latest reset, or null when it was never reset", () => {
    const catalog = build({
      progress: {
        progress: [progress("a", 0, RESET), progress("b", 1)],
      },
    });
    const all = catalog.topics.flatMap((t) => t.phases.flatMap((p) => p.items));
    expect(all.map((i) => [i.manifest.id, i.resetAt])).toEqual([
      ["a", RESET],
      ["b", null],
    ]);
  });

  it("gives an item with no progress entry no reset time, under Other too", () => {
    const catalog = build({
      progress: { progress: [progress("c", 0, RESET)] },
    });
    expect(catalog.other.map((i) => [i.manifest.id, i.resetAt])).toEqual([
      ["c", RESET],
      ["d", null],
    ]);
  });
});

describe("buildCatalog: the done rule", () => {
  it("counts an item done when the server says so, with no session on this phone (another device)", () => {
    const catalog = build({
      progress: { progress: [progress("a", 1, RESET)] },
    });
    expect(doneOf(catalog)).toEqual({ a: true, b: false });
  });

  it("counts a done that still waits in this phone's outbox, though the server has nothing yet", () => {
    const catalog = build({ waitingDone: ["a"] });
    expect(doneOf(catalog)).toEqual({ a: true, b: false });
  });

  it("counts a done that waits in the outbox after a reset: the server will count it when it gets it", () => {
    const catalog = build({
      progress: { progress: [progress("a", 0, RESET)] },
      waitingDone: ["a"],
    });
    expect(doneOf(catalog)).toEqual({ a: true, b: false });
  });

  it("counts a done that was sent and stored only through the server's progress", () => {
    expect(
      doneOf(build({ progress: { progress: [progress("a", 1)] } })),
    ).toEqual({ a: true, b: false });
    const resetSince = build({
      progress: { progress: [progress("a", 0, RESET)] },
    });
    expect(doneOf(resetSince)).toEqual({ a: false, b: false });
    expect(resetSince.topics[0]?.state).toBe("new");
  });

  it("does not count the current session, nor a done waiting for another item", () => {
    const catalog = build({
      waitingDone: ["c"],
      current: session("a", null),
    });
    expect(doneOf(catalog)).toEqual({ a: false, b: false });
    expect(catalog.other.map((i) => i.done)).toEqual([true, false]);
  });
});

describe("continueTarget", () => {
  const twoPhases = {
    topics: [
      topic("t-1", [
        ["One", ["b", "a"]],
        ["Two", ["d", "c"]],
      ]),
    ],
  };
  const allDone = {
    progress: { progress: ["a", "b", "c", "d"].map((id) => progress(id, 1)) },
  };
  const target = (over: Partial<CatalogInput>) => {
    const first = build({ topics: twoPhases, ...over }).topics[0];
    return first === undefined ? undefined : continueTarget(first);
  };

  it("is the half-finished item on this phone, even when an earlier item is not done", () => {
    expect(target({ current: session("c", null) })?.manifest.id).toBe("c");
  });

  it("is the first item that is not done, in phase order, when no item is half-finished", () => {
    expect(target({})?.manifest.id).toBe("b");
    const someDone = {
      progress: { progress: [progress("b", 1), progress("a", 1)] },
    };
    expect(target(someDone)?.manifest.id).toBe("d");
  });

  it("is the first item not done when the current session is finished and waits on the done screen", () => {
    const current = session("c", "2026-12-06T09:00:00.000Z");
    expect(target({ current })?.manifest.id).toBe("b");
  });

  it("is the first item not done when the half-finished item is in another topic", () => {
    const catalog = build({
      topics: {
        topics: [
          topic("t-1", [["P", ["a", "b"]]]),
          topic("t-2", [["P", ["c"]]]),
        ],
      },
      current: session("c", null),
    });
    const first = catalog.topics[0];
    expect(first && continueTarget(first)?.manifest.id).toBe("a");
  });

  it("is none for a finished topic", () => {
    expect(target(allDone)).toBeNull();
  });

  it("is the half-finished item of a finished topic: a done item started again", () => {
    expect(
      target({ ...allDone, current: session("a", null) })?.manifest.id,
    ).toBe("a");
  });

  it("is none for a topic with no live item", () => {
    const first = build({ topics: { topics: [topic("t-1", [["P", ["x"]]])] } })
      .topics[0];
    expect(first && continueTarget(first)).toBeNull();
  });
});
