import { randomUUID } from "node:crypto";
import { feedEntrySchema, type StudyEvent } from "@joes-learning-app/schema";
import { describe, expect, it, vi } from "vitest";
import { DynamoStore } from "../dynamo-store";
import { StoreError } from "../store";
import { FakeDynamo } from "../testing/fake-dynamo";
import { answerEvent, sampleEntry } from "../testing/sample";
import { DynamoOwnerStore } from "./dynamo-owner-store";

const table = "study-site";
const at = "2026-12-05T01:00:00.000Z";

function setup() {
  const fake = new FakeDynamo(table);
  const log = vi.fn();
  const store = new DynamoOwnerStore(fake, table, log);
  const study = new DynamoStore(fake, table, log);
  return { fake, store, study, log };
}

/** An event as the phone's route stores it, received at `received`. */
const eventAt = (received: string, over: Record<string, unknown> = {}) =>
  answerEvent({ id: randomUUID(), received, ...over });

/** Stores events the way POST /api/events does. */
async function seed(study: DynamoStore, events: StudyEvent[]): Promise<void> {
  for (const event of events) {
    await study.putEvent(event);
  }
}

/** Reads every page, with the limit, and answers the events and how many pages there were. */
async function readAll(
  store: DynamoOwnerStore,
  since: string,
  limit: number,
): Promise<{ events: StudyEvent[]; pages: number }> {
  const events: StudyEvent[] = [];
  let after: string | undefined;
  let pages = 0;
  for (;;) {
    const page = await store.eventsSince(since, after, limit);
    pages += 1;
    events.push(...page.events);
    if (page.next === null) {
      return { events, pages };
    }
    after = page.next;
  }
}

const seconds = (n: number) =>
  `2026-12-04T09:30:${String(n).padStart(2, "0")}.000Z`;
const start = "1970-01-01T00:00:00.000Z";

describe("DynamoOwnerStore.eventsSince", () => {
  it("is an empty page with no next when there are no events", async () => {
    const { store } = setup();
    expect(await store.eventsSince(start, undefined, 500)).toEqual({
      events: [],
      next: null,
    });
  });

  it("gives the events received at or after the time, oldest first, as stored", async () => {
    const { store, study } = setup();
    const events = [seconds(5), seconds(1), seconds(3), seconds(2)].map((t) =>
      eventAt(t),
    );
    await seed(study, events);
    const page = await store.eventsSince(seconds(2), undefined, 500);
    expect(page.events.map((event) => event.received)).toEqual([
      seconds(2),
      seconds(3),
      seconds(5),
    ]);
    expect(page.events[0]).toEqual(events[3]);
    expect(page.next).toBeNull();
  });

  it("includes an event received at exactly the time, and not one a millisecond before", async () => {
    const { store, study } = setup();
    const before = eventAt("2026-12-04T09:30:00.122Z");
    const exact = eventAt("2026-12-04T09:30:00.123Z");
    await seed(study, [before, exact]);
    const page = await store.eventsSince(
      "2026-12-04T09:30:00.123Z",
      undefined,
      500,
    );
    expect(page.events).toEqual([exact]);
  });

  it("gives nothing but events: not the id markers, the feed or the items", async () => {
    const { store, study, fake } = setup();
    await seed(study, [eventAt(seconds(1))]);
    fake.rows.set("FEED|current", {
      pk: { S: "FEED" },
      sk: { S: "current" },
    });
    expect(
      (await store.eventsSince(start, undefined, 500)).events,
    ).toHaveLength(1);
  });

  it("reads consistently, because Claude must see the event that was just stored", async () => {
    const { store, fake } = setup();
    await store.eventsSince(start, undefined, 500);
    expect(fake.sent).toEqual(["QueryCommand"]);
  });

  it("pages by the limit with a cursor, and no event is lost or repeated between pages", async () => {
    const { store, study } = setup();
    const events = Array.from({ length: 25 }, (_, n) => eventAt(seconds(n)));
    await seed(study, events);
    const first = await store.eventsSince(start, undefined, 10);
    expect(first.events).toHaveLength(10);
    expect(first.next).toBe(`${seconds(9)}#${first.events[9]?.id ?? ""}`);
    const { events: all, pages } = await readAll(store, start, 10);
    expect(pages).toBe(3);
    expect(all.map((event) => event.id)).toEqual(events.map((e) => e.id));
  });

  it("ends a page that holds exactly the limit with no next, so that no empty page follows", async () => {
    const { store, study } = setup();
    await seed(
      study,
      Array.from({ length: 10 }, (_, n) => eventAt(seconds(n))),
    );
    const page = await store.eventsSince(start, undefined, 10);
    expect(page.events).toHaveLength(10);
    expect(page.next).toBeNull();
    expect((await readAll(store, start, 10)).pages).toBe(1);
  });

  it("loses no event when many are received at the same millisecond and a page ends among them", async () => {
    const { store, study } = setup();
    const events = Array.from({ length: 7 }, () => eventAt(seconds(4)));
    await seed(study, events);
    const { events: all, pages } = await readAll(store, start, 3);
    expect(pages).toBe(3);
    expect(new Set(all.map((event) => event.id))).toEqual(
      new Set(events.map((event) => event.id)),
    );
    expect(all).toHaveLength(7);
  });

  it("goes on after the cursor and not before it, and takes events that were stored while the owner read", async () => {
    const { store, study } = setup();
    await seed(
      study,
      Array.from({ length: 4 }, (_, n) => eventAt(seconds(n))),
    );
    const first = await store.eventsSince(start, undefined, 2);
    await seed(study, [eventAt(seconds(9))]);
    const second = await store.eventsSince(start, first.next ?? undefined, 2);
    expect(second.events.map((event) => event.received)).toEqual([
      seconds(2),
      seconds(3),
    ]);
    const third = await store.eventsSince(start, second.next ?? undefined, 2);
    expect(third.events.map((event) => event.received)).toEqual([seconds(9)]);
    expect(third.next).toBeNull();
  });

  it("starts from the time when the cursor is older than it", async () => {
    const { store, study } = setup();
    await seed(
      study,
      Array.from({ length: 5 }, (_, n) => eventAt(seconds(n))),
    );
    const old = `${seconds(0)}#${randomUUID()}`;
    const page = await store.eventsSince(seconds(3), old, 500);
    expect(page.events.map((event) => event.received)).toEqual([
      seconds(3),
      seconds(4),
    ]);
  });

  it("gives a page that is shorter than the limit, with a next, when the table cuts the page short", async () => {
    const { store, study, fake } = setup();
    const events = Array.from({ length: 9 }, (_, n) => eventAt(seconds(n)));
    await seed(study, events);
    fake.pageSize = 4;
    const first = await store.eventsSince(start, undefined, 20);
    expect(first.events).toHaveLength(4);
    expect(first.next).not.toBeNull();
    const { events: all } = await readAll(store, start, 20);
    expect(all.map((event) => event.id)).toEqual(events.map((e) => e.id));
  });

  it("leaves out an event that is damaged, logs its key, and still reads the rest", async () => {
    const { store, study, fake, log } = setup();
    await seed(study, [eventAt(seconds(1)), eventAt(seconds(3))]);
    fake.rows.set(`EVENT|${seconds(2)}#x`, {
      pk: { S: "EVENT" },
      sk: { S: `${seconds(2)}#x` },
      event: { S: "{not json" },
    });
    const page = await store.eventsSince(start, undefined, 500);
    expect(page.events.map((event) => event.received)).toEqual([
      seconds(1),
      seconds(3),
    ]);
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0]?.[0])).toContain(seconds(2));
  });

  it("leaves out an event whose key is not its own time and id", async () => {
    const { store, fake, log } = setup();
    const other = eventAt(seconds(8));
    fake.rows.set(`EVENT|${seconds(1)}#y`, {
      pk: { S: "EVENT" },
      sk: { S: `${seconds(1)}#y` },
      event: { S: JSON.stringify(other) },
    });
    expect((await store.eventsSince(start, undefined, 500)).events).toEqual([]);
    expect(log).toHaveBeenCalledOnce();
  });

  it("is a StoreError when the table is down, and when it fails on a later page", async () => {
    const { store, study, fake } = setup();
    await seed(study, [eventAt(seconds(1)), eventAt(seconds(2))]);
    fake.failAfter = 0;
    await expect(
      store.eventsSince(start, undefined, 500),
    ).rejects.toBeInstanceOf(StoreError);
    fake.failAfter = undefined;
    const first = await store.eventsSince(start, undefined, 1);
    fake.failAfter = 0;
    await expect(
      store.eventsSince(start, first.next ?? undefined, 1),
    ).rejects.toBeInstanceOf(StoreError);
  });

  it("names the kind of the fault and not its words, which can name the account", async () => {
    const { store, fake } = setup();
    fake.failWith = new Error(
      "arn:aws:dynamodb:ap-southeast-2:123456789012:table/x",
    );
    const error = await store
      .eventsSince(start, undefined, 500)
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(StoreError);
    expect((error as Error).message).not.toContain("123456789012");
  });

  it("refuses a limit that is not a whole number of 1 or more", async () => {
    const { store } = setup();
    for (const limit of [0, -1, 1.5, Number.NaN]) {
      await expect(
        store.eventsSince(start, undefined, limit),
      ).rejects.toBeInstanceOf(RangeError);
    }
  });
});

describe("DynamoOwnerStore.readFeed", () => {
  it("is version 0 with no entries and no fetch before a feed is set", async () => {
    const { store } = setup();
    expect(await store.readFeed()).toEqual({
      version: 0,
      entries: [],
      lastFetchedAt: null,
    });
  });

  it("gives the feed as it was set and the time a phone last fetched it", async () => {
    const { store, study } = setup();
    const entries = [sampleEntry("a-1", 1), sampleEntry("b-1", 2)];
    await store.setFeed(0, entries, at);
    await study.recordFetch("2026-12-05T02:00:00.000Z");
    expect(await store.readFeed()).toEqual({
      version: 1,
      entries,
      lastFetchedAt: "2026-12-05T02:00:00.000Z",
    });
  });

  it("records no fetch: it only reads, and never writes the fetch item", async () => {
    const { store, fake } = setup();
    await store.readFeed();
    await store.readFeed();
    expect(fake.sent.every((name) => name === "GetItemCommand")).toBe(true);
    expect(fake.rows.has("FEED|fetched")).toBe(false);
  });

  it("is a plain error, not a StoreError, for a feed that is damaged", async () => {
    const { store, fake } = setup();
    fake.rows.set("FEED|current", {
      pk: { S: "FEED" },
      sk: { S: "current" },
      version: { N: "2" },
      entries: { S: "{oops" },
    });
    const error = await store.readFeed().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(StoreError);
  });

  it("is a StoreError when the table is down", async () => {
    const { store, fake } = setup();
    fake.failWith = new Error("down");
    await expect(store.readFeed()).rejects.toBeInstanceOf(StoreError);
  });

  it("is a StoreError when only the fetch time cannot be read", async () => {
    const { store, fake } = setup();
    fake.failAfter = 1;
    await expect(store.readFeed()).rejects.toBeInstanceOf(StoreError);
  });

  it("reads a fetch time that is not a time as no fetch", async () => {
    const { store, fake } = setup();
    fake.rows.set("FEED|fetched", {
      pk: { S: "FEED" },
      sk: { S: "fetched" },
      fetchedAt: { S: "yesterday" },
    });
    expect((await store.readFeed()).lastFetchedAt).toBeNull();
  });
});

describe("DynamoOwnerStore.setFeed", () => {
  const entries = [sampleEntry("a-1", 1), sampleEntry("b-1", 2)];

  it("stores the first feed at version 1 when the caller read version 0", async () => {
    const { store, fake } = setup();
    expect(await store.setFeed(0, entries, at)).toEqual({
      result: "set",
      version: 1,
    });
    const row = fake.rows.get("FEED|current");
    expect(row?.version?.N).toBe("1");
    expect(JSON.parse(row?.entries?.S ?? "")).toEqual(entries);
    expect(row?.updatedAt?.S).toBe(at);
  });

  it("stores the next feed one above the version that was read", async () => {
    const { store } = setup();
    await store.setFeed(0, entries, at);
    expect(await store.setFeed(1, [sampleEntry("c-1", 1)], at)).toEqual({
      result: "set",
      version: 2,
    });
    expect((await store.readFeed()).entries.map((e) => e.item)).toEqual([
      "c-1",
    ]);
  });

  it("stores an empty feed", async () => {
    const { store } = setup();
    await store.setFeed(0, entries, at);
    expect(await store.setFeed(1, [], at)).toEqual({
      result: "set",
      version: 2,
    });
    expect((await store.readFeed()).entries).toEqual([]);
  });

  it("refuses a version that is old, says the current one, and writes nothing", async () => {
    const { store, fake } = setup();
    await store.setFeed(0, entries, at);
    await store.setFeed(1, entries, at);
    await store.setFeed(2, entries, at);
    const before = structuredClone(fake.rows.get("FEED|current"));
    expect(await store.setFeed(1, [sampleEntry("z-1", 1)], at)).toEqual({
      result: "conflict",
      version: 3,
    });
    expect(fake.rows.get("FEED|current")).toEqual(before);
  });

  it("refuses version 0 when a feed has been set, and a version ahead of the feed", async () => {
    const { store } = setup();
    await store.setFeed(0, entries, at);
    expect(await store.setFeed(0, entries, at)).toEqual({
      result: "conflict",
      version: 1,
    });
    expect(await store.setFeed(5, entries, at)).toEqual({
      result: "conflict",
      version: 1,
    });
  });

  it("refuses a version above 0 when there is no feed, and says version 0", async () => {
    const { store, fake } = setup();
    expect(await store.setFeed(4, entries, at)).toEqual({
      result: "conflict",
      version: 0,
    });
    expect(fake.rows.has("FEED|current")).toBe(false);
  });

  it("lets exactly one of two sets that read the same version win", async () => {
    const { store } = setup();
    await store.setFeed(0, entries, at);
    const answers = await Promise.all([
      store.setFeed(1, [sampleEntry("one-1", 1)], at),
      store.setFeed(1, [sampleEntry("two-1", 1)], at),
    ]);
    expect(answers.filter((a) => a.result === "set")).toHaveLength(1);
    expect(answers.filter((a) => a.result === "conflict")).toEqual([
      { result: "conflict", version: 2 },
    ]);
    expect((await store.readFeed()).version).toBe(2);
  });

  it("lets exactly one of 20 first sets win", async () => {
    const { store } = setup();
    const answers = await Promise.all(
      Array.from({ length: 20 }, (_, n) =>
        store.setFeed(0, [sampleEntry(`item-${String(n)}`, 1)], at),
      ),
    );
    expect(answers.filter((a) => a.result === "set")).toHaveLength(1);
    expect((await store.readFeed()).version).toBe(1);
  });

  it("stores entries that the phone's route reads back, and that pass the schema", async () => {
    const { store, study } = setup();
    await store.setFeed(0, entries, at);
    const read = await study.readFeed();
    expect(read).toEqual({ version: 1, entries });
    for (const entry of read.entries) {
      expect(feedEntrySchema.safeParse(entry).success).toBe(true);
    }
  });

  it("does not touch the item of the phone's fetch", async () => {
    const { store, study, fake } = setup();
    await study.recordFetch("2026-12-05T02:00:00.000Z");
    await store.setFeed(0, entries, at);
    expect(fake.rows.get("FEED|fetched")?.fetchedAt?.S).toBe(
      "2026-12-05T02:00:00.000Z",
    );
  });

  it("is a StoreError when the table is down, and when the read of the current version fails", async () => {
    const { store, fake } = setup();
    fake.failWith = new Error("down");
    await expect(store.setFeed(0, entries, at)).rejects.toBeInstanceOf(
      StoreError,
    );
    fake.failWith = undefined;
    await store.setFeed(0, entries, at);
    // The write is refused by its condition, and then the read that says why fails.
    fake.failAfter = 1;
    await expect(store.setFeed(0, entries, at)).rejects.toBeInstanceOf(
      StoreError,
    );
  });

  it("writes nothing when the table fails", async () => {
    const { store, fake } = setup();
    fake.failWith = new Error("down");
    await store.setFeed(0, entries, at).catch(() => undefined);
    fake.failWith = undefined;
    expect(fake.rows.has("FEED|current")).toBe(false);
  });
});
