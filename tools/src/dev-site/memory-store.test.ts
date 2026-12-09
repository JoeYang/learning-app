import {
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

  it("has no topic to reset, and changes nothing", async () => {
    const store = new MemoryStore();
    await store.putEvent(answer());
    expect(await store.resetTopic()).toEqual({ result: "not-found" });
    expect((await store.listProgress())[0]?.done).toBe(1);
  });

  it("counts a done stored again once", async () => {
    const store = new MemoryStore();
    await store.putEvent(answer());
    await store.putEvent(answer({ received: "2026-12-07T11:00:00.000Z" }));
    expect((await store.listProgress())[0]?.done).toBe(1);
  });
});
