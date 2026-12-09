import {
  RESET_ITEMS_MAX,
  manifestSchema,
  studyEventSchema,
  topicSchema,
  type ItemsIndexEntry,
  type StudyEvent,
  type TopicsIndexEntry,
} from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { MemoryStore } from "./memory-store";

const answer = (over: Record<string, unknown> = {}): StudyEvent =>
  studyEventSchema.parse({
    id: "8d6a3a8e-3f0e-4a47-9a53-0d6c1c2f1a01",
    type: "done",
    item: "java-ll-1-object-pool",
    session: "0c7b7c0e-5b0d-4c6e-8c7e-5a5b5d5d5d01",
    at: "2026-12-07T09:00:00.000Z",
    data: {},
    received: "2026-12-07T09:00:01.000Z",
    ...over,
  });

const entry = (id: string): ItemsIndexEntry => ({
  manifest: manifestSchema.parse({
    id,
    version: 1,
    title: id,
    track: "Java",
    kind: "deck",
    minutes: 5,
    entry: "index.html",
  }),
  publishedAt: "2026-12-07T09:00:00.000Z",
});

describe("MemoryStore: events", () => {
  it("stores an event once, and says so", async () => {
    const store = new MemoryStore();
    expect(await store.putEvent(answer())).toBe("stored");
    expect(store.events()).toEqual([answer()]);
  });

  it("calls the same event again 'already', whatever its received time, and keeps one copy", async () => {
    const store = new MemoryStore();
    await store.putEvent(answer());
    const later = answer({ received: "2026-12-07T10:00:00.000Z" });
    expect(await store.putEvent(later)).toBe("already");
    expect(store.events()).toHaveLength(1);
    expect(store.events()[0]?.received).toBe("2026-12-07T09:00:01.000Z");
  });

  it("calls a different event with a used id a conflict, and keeps the first", async () => {
    const store = new MemoryStore();
    await store.putEvent(answer());
    const other = answer({ item: "java-ll-2-flyweight-codec" });
    expect(await store.putEvent(other)).toBe("conflict");
    expect(store.events()).toEqual([answer()]);
  });

  it("keeps events in the order they were stored", async () => {
    const store = new MemoryStore();
    const second = answer({ id: "8d6a3a8e-3f0e-4a47-9a53-0d6c1c2f1a02" });
    await store.putEvent(answer());
    await store.putEvent(second);
    expect(store.events().map((e) => e.id)).toEqual([
      "8d6a3a8e-3f0e-4a47-9a53-0d6c1c2f1a01",
      "8d6a3a8e-3f0e-4a47-9a53-0d6c1c2f1a02",
    ]);
  });

  it("hands out copies: changing the list it gave does not change the store", async () => {
    const store = new MemoryStore();
    await store.putEvent(answer());
    store.events().pop();
    expect(store.events()).toHaveLength(1);
  });
});

describe("MemoryStore: the feed", () => {
  it("has no feed set: version 0 and no entries, so that the app's own order shows", async () => {
    const store = new MemoryStore();
    expect(await store.readFeed()).toEqual({ version: 0, entries: [] });
  });

  it("notes the time of the last fetch, and has none before one", async () => {
    const store = new MemoryStore();
    expect(store.lastFetchedAt()).toBeNull();
    await store.recordFetch("2026-12-07T09:00:00.000Z");
    expect(store.lastFetchedAt()).toBe("2026-12-07T09:00:00.000Z");
  });
});

describe("MemoryStore: items", () => {
  it("lists nothing before it is given any", async () => {
    expect(await new MemoryStore().listItems()).toEqual([]);
  });

  it("lists the items it was given, and a later call replaces them all", async () => {
    const store = new MemoryStore();
    store.setItems([entry("a-1"), entry("b-1")]);
    expect((await store.listItems()).map((i) => i.manifest.id)).toEqual([
      "a-1",
      "b-1",
    ]);
    store.setItems([entry("c-1")]);
    expect((await store.listItems()).map((i) => i.manifest.id)).toEqual([
      "c-1",
    ]);
  });

  it("hands out copies of the list", async () => {
    const store = new MemoryStore();
    store.setItems([entry("a-1")]);
    (await store.listItems()).pop();
    expect(await store.listItems()).toHaveLength(1);
  });
});

const topic = (id: string, ...items: string[]): TopicsIndexEntry => ({
  topic: topicSchema.parse({
    id,
    version: 1,
    title: id,
    summary: "About it.",
    screen: "phone",
    phases: [{ title: "First", items }],
  }),
  publishedAt: "2026-12-07T09:00:00.000Z",
});

describe("MemoryStore: topics", () => {
  it("lists no topic before it is given any", async () => {
    const store = new MemoryStore();
    store.setItems([entry("a-1")]);
    expect(await store.listTopics()).toEqual([]);
  });

  it("lists the topics it was given, and a later call replaces them all", async () => {
    const store = new MemoryStore();
    store.setTopics([topic("t-1", "a-1"), topic("t-2", "b-1")]);
    expect((await store.listTopics()).map((t) => t.topic.id)).toEqual([
      "t-1",
      "t-2",
    ]);
    store.setTopics([topic("t-3", "c-1")]);
    expect((await store.listTopics()).map((t) => t.topic.id)).toEqual(["t-3"]);
  });

  it("hands out copies of the list", async () => {
    const store = new MemoryStore();
    store.setTopics([topic("t-1", "a-1")]);
    (await store.listTopics()).pop();
    expect(await store.listTopics()).toHaveLength(1);
  });
});

describe("MemoryStore: progress", () => {
  it("has none before an item is done", async () => {
    const store = new MemoryStore();
    await store.putEvent(
      answer({ type: "rating", data: { rating: "too-easy" } }),
    );
    expect(await store.listProgress()).toEqual([]);
  });

  it("counts the done events of each item, with the server's time of the last", async () => {
    const store = new MemoryStore();
    await store.putEvent(answer());
    await store.putEvent(
      answer({
        id: "8d6a3a8e-3f0e-4a47-9a53-0d6c1c2f1a02",
        at: "2026-12-01T00:00:00.000Z",
        received: "2026-12-07T10:00:00.000Z",
      }),
    );
    await store.putEvent(
      answer({ id: "8d6a3a8e-3f0e-4a47-9a53-0d6c1c2f1a03", item: "b-1" }),
    );
    expect(await store.listProgress()).toEqual([
      {
        item: "java-ll-1-object-pool",
        done: 2,
        lastDoneAt: "2026-12-07T10:00:00.000Z",
        resetAt: null,
      },
      {
        item: "b-1",
        done: 1,
        lastDoneAt: "2026-12-07T09:00:01.000Z",
        resetAt: null,
      },
    ]);
  });

  it("counts a done stored again once", async () => {
    const store = new MemoryStore();
    await store.putEvent(answer());
    await store.putEvent(answer({ received: "2026-12-07T11:00:00.000Z" }));
    expect((await store.listProgress())[0]?.done).toBe(1);
  });
});

/** A done of `item`, with its own id (`n`), that the server got at `received`. */
const done = (n: number, item: string, received: string, at = received) =>
  answer({
    id: `8d6a3a8e-3f0e-4a47-9a53-0d6c1c2f1${String(n).padStart(3, "0")}`,
    item,
    at,
    received,
  });

const T0 = "2026-12-07T09:00:00.000Z";
const RESET = "2026-12-07T10:00:00.000Z";
const LATER = "2026-12-07T11:00:00.000Z";

/** A store with the topic t-1 of the items a-1 and b-1, and a done of a-1 before the reset time. */
async function withTopic(): Promise<MemoryStore> {
  const store = new MemoryStore();
  store.setTopics([topic("t-1", "a-1", "b-1"), topic("t-2", "c-1")]);
  await store.putEvent(done(1, "a-1", T0));
  return store;
}

describe("MemoryStore: a topic reset", () => {
  it("resets each item of a live topic, in the topic's order, with one stored reset event each", async () => {
    const store = await withTopic();
    expect(await store.resetTopic("t-1", RESET)).toEqual({
      result: "reset",
      items: ["a-1", "b-1"],
    });
    const resets = store.events().filter((e) => e.type === "reset");
    expect(resets.map((e) => e.item)).toEqual(["a-1", "b-1"]);
    for (const reset of resets) {
      expect(studyEventSchema.parse(reset)).toMatchObject({
        type: "reset",
        at: RESET,
        received: RESET,
        data: {},
      });
    }
    const ids = resets.flatMap((e) => [e.id, e.session]);
    expect(new Set(ids).size).toBe(4);
  });

  it("keeps the events from before, as history", async () => {
    const store = await withTopic();
    await store.resetTopic("t-1", RESET);
    expect(store.events()[0]).toEqual(done(1, "a-1", T0));
  });

  it("starts the progress of every item of the topic at 0, and leaves other items alone", async () => {
    const store = await withTopic();
    await store.putEvent(done(2, "c-1", T0));
    await store.resetTopic("t-1", RESET);
    expect(await store.listProgress()).toEqual([
      { item: "a-1", done: 0, lastDoneAt: null, resetAt: RESET },
      { item: "b-1", done: 0, lastDoneAt: null, resetAt: RESET },
      { item: "c-1", done: 1, lastDoneAt: T0, resetAt: null },
    ]);
  });

  it("counts a done the server got after the reset, even one whose phone time is before it", async () => {
    const store = await withTopic();
    await store.resetTopic("t-1", RESET);
    await store.putEvent(done(2, "a-1", LATER, T0));
    expect((await store.listProgress())[0]).toEqual({
      item: "a-1",
      done: 1,
      lastDoneAt: LATER,
      resetAt: RESET,
    });
  });

  it("does not count a done the server got before the reset or in its millisecond, but stores it", async () => {
    const store = await withTopic();
    await store.resetTopic("t-1", RESET);
    await store.putEvent(done(2, "a-1", RESET));
    await store.putEvent(done(3, "b-1", "2026-12-07T09:59:59.999Z"));
    expect((await store.listProgress()).map((p) => [p.item, p.done])).toEqual([
      ["a-1", 0],
      ["b-1", 0],
    ]);
    expect(store.events()).toHaveLength(5);
  });

  it("counts from the latest of several resets", async () => {
    const store = await withTopic();
    await store.resetTopic("t-1", RESET);
    await store.putEvent(done(2, "a-1", "2026-12-07T10:30:00.000Z"));
    await store.resetTopic("t-1", LATER);
    expect((await store.listProgress())[0]).toEqual({
      item: "a-1",
      done: 0,
      lastDoneAt: null,
      resetAt: LATER,
    });
  });

  it("counts a done sent again after the reset once: it is the same event", async () => {
    const store = await withTopic();
    await store.resetTopic("t-1", RESET);
    await store.putEvent(done(2, "a-1", LATER));
    expect(await store.putEvent(done(2, "a-1", LATER))).toBe("already");
    expect((await store.listProgress())[0]?.done).toBe(1);
  });

  it("answers not-found for a topic that is not live, and writes nothing", async () => {
    const store = await withTopic();
    expect(await store.resetTopic("gone-1", RESET)).toEqual({
      result: "not-found",
    });
    expect(store.events()).toHaveLength(1);
    expect((await store.listProgress())[0]?.resetAt).toBeNull();
  });

  it("resets a topic of 33 items, and refuses one of 34 with its count, writing nothing", async () => {
    const store = new MemoryStore();
    const ids = (n: number) =>
      Array.from({ length: n }, (_, i) => `i-${String(i)}`);
    store.setTopics([
      topic("most-1", ...ids(RESET_ITEMS_MAX)),
      topic("over-1", ...ids(RESET_ITEMS_MAX + 1).map((id) => `o${id}`)),
    ]);
    expect(await store.resetTopic("over-1", RESET)).toEqual({
      result: "too-many",
      items: 34,
    });
    expect(store.events()).toEqual([]);
    const reset = await store.resetTopic("most-1", RESET);
    expect(reset.result === "reset" ? reset.items : []).toHaveLength(33);
  });

  it("is stale, and writes nothing, when an item already holds a later server time, as the site's row refuses", async () => {
    const store = await withTopic();
    await store.putEvent(done(2, "b-1", LATER));
    expect(await store.resetTopic("t-1", RESET)).toEqual({ result: "stale" });
    await store.resetTopic("t-2", LATER);
    expect(await store.resetTopic("t-2", RESET)).toEqual({ result: "stale" });
    expect(store.events().filter((e) => e.type === "reset")).toHaveLength(1);
  });
});
