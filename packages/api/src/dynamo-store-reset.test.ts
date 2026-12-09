import {
  RESET_ITEMS_MAX,
  studyEventSchema,
  type StudyEvent,
} from "@joes-learning-app/schema";
import { describe, expect, it, vi } from "vitest";
import { DynamoStore } from "./dynamo-store";
import { StoreError } from "./store";
import { FakeDynamo } from "./testing/fake-dynamo";
import { anotherTopicWrite, writeBetween } from "./testing/interleave";
import { doneEvent, sampleTopic } from "./testing/sample";

const table = "study-site";
const at = "2026-12-05T10:00:00.000Z";
const later = "2026-12-05T10:05:00.000Z";

function setup() {
  const fake = new FakeDynamo(table);
  const log = vi.fn();
  return { fake, log, store: new DynamoStore(fake, table, log) };
}

/** A topic as the owner API stores it, with its items in phases of up to 50. */
function setTopic(
  fake: FakeDynamo,
  id: string,
  items: readonly string[],
  retired = false,
): void {
  const phases = [];
  for (let i = 0; i < items.length; i += 50) {
    phases.push({
      title: `Part ${String(i / 50 + 1)}`,
      items: items.slice(i, i + 50),
    });
  }
  fake.rows.set(`TOPIC|${id}`, {
    pk: { S: "TOPIC" },
    sk: { S: id },
    topic: { S: JSON.stringify(sampleTopic({ id, phases })) },
    publishedAt: { S: "2026-12-04T08:00:00.000Z" },
    version: { N: "1" },
    ...(retired ? { retired: { BOOL: true }, retiredAt: { S: at } } : {}),
  });
}

function setRevision(fake: FakeDynamo, version: number): void {
  fake.rows.set("TOPICS|revision", {
    pk: { S: "TOPICS" },
    sk: { S: "revision" },
    version: { N: String(version) },
  });
}

/** The stored events of the table, as the owner reads them. */
function events(fake: FakeDynamo): StudyEvent[] {
  return [...fake.rows.values()]
    .filter((row) => row.pk?.S === "EVENT")
    .map((row) => studyEventSchema.parse(JSON.parse(row.event?.S ?? "")));
}

const itemsOf = (n: number) =>
  Array.from({ length: n }, (_, i) => `item-${String(i + 1).padStart(2, "0")}`);

describe("DynamoStore.resetTopic", () => {
  it("writes one reset event per item, each with a fresh id and session, in one transaction", async () => {
    const { fake, store } = setup();
    setTopic(fake, "t-1", ["a-1", "b-1", "c-1"]);
    setRevision(fake, 4);
    expect(await store.resetTopic("t-1", at)).toEqual({
      result: "reset",
      items: ["a-1", "b-1", "c-1"],
    });
    expect(
      fake.sent.filter((name) => name === "TransactWriteItemsCommand"),
    ).toHaveLength(1);
    const resets = events(fake);
    expect(resets.map((event) => event.item).sort()).toEqual([
      "a-1",
      "b-1",
      "c-1",
    ]);
    for (const event of resets) {
      expect(event).toMatchObject({
        type: "reset",
        at,
        received: at,
        data: {},
      });
      expect(fake.rows.get(`ID|${event.id}`)?.ref?.S).toBe(`${at}#${event.id}`);
    }
    expect(new Set(resets.map((event) => event.id)).size).toBe(3);
    expect(new Set(resets.map((event) => event.session)).size).toBe(3);
  });

  it("resets the progress row of each item, and moves the topics revision on, in the same transaction", async () => {
    const { fake, store } = setup();
    setTopic(fake, "t-1", ["a-1", "b-1"]);
    setRevision(fake, 4);
    await store.putEvent(doneEvent({ item: "a-1" }));
    await store.resetTopic("t-1", at);
    expect(await store.listProgress()).toEqual([
      { item: "a-1", done: 0, lastDoneAt: null, resetAt: at },
      { item: "b-1", done: 0, lastDoneAt: null, resetAt: at },
    ]);
    expect(fake.rows.get("TOPICS|revision")?.version?.N).toBe("5");
  });

  it("shows progress before and after a reset, and counts what comes after it", async () => {
    const { fake, store } = setup();
    setTopic(fake, "t-1", ["a-1"]);
    await store.putEvent(doneEvent({ item: "a-1" }));
    await store.putEvent(
      doneEvent({ item: "a-1", received: "2026-12-05T09:00:00.000Z" }),
    );
    expect(await store.listProgress()).toEqual([
      {
        item: "a-1",
        done: 2,
        lastDoneAt: "2026-12-05T09:00:00.000Z",
        resetAt: null,
      },
    ]);
    await store.resetTopic("t-1", at);
    expect(await store.listProgress()).toEqual([
      { item: "a-1", done: 0, lastDoneAt: null, resetAt: at },
    ]);
    // A done the phone made before the reset, sent from a tunnel: it reached the server after it.
    await store.putEvent(
      doneEvent({
        item: "a-1",
        at: "2026-12-05T09:30:00.000Z",
        received: later,
      }),
    );
    expect(await store.listProgress()).toEqual([
      { item: "a-1", done: 1, lastDoneAt: later, resetAt: at },
    ]);
  });

  it("keeps every event from before the reset, as history", async () => {
    const { fake, store } = setup();
    setTopic(fake, "t-1", ["a-1"]);
    const done = doneEvent({ item: "a-1" });
    await store.putEvent(done);
    await store.resetTopic("t-1", at);
    expect(
      events(fake)
        .map((event) => event.type)
        .sort(),
    ).toEqual(["done", "reset"]);
    expect(await store.putEvent({ ...done, received: later })).toBe("already");
    expect((await store.listProgress())[0]?.done).toBe(0);
  });

  it(`resets a topic of ${String(RESET_ITEMS_MAX)} items, the most one transaction holds`, async () => {
    const { fake, store } = setup();
    setTopic(fake, "big", itemsOf(RESET_ITEMS_MAX));
    const result = await store.resetTopic("big", at);
    expect(result).toEqual({
      result: "reset",
      items: itemsOf(RESET_ITEMS_MAX),
    });
    expect(events(fake)).toHaveLength(RESET_ITEMS_MAX);
  });

  it(`refuses a topic of ${String(RESET_ITEMS_MAX + 1)} items, and writes nothing`, async () => {
    const { fake, store } = setup();
    setTopic(fake, "big", itemsOf(RESET_ITEMS_MAX + 1));
    const before = new Map(fake.rows);
    expect(await store.resetTopic("big", at)).toEqual({
      result: "too-many",
      items: RESET_ITEMS_MAX + 1,
    });
    expect(fake.rows).toEqual(before);
    expect(fake.sent).not.toContain("TransactWriteItemsCommand");
  });

  it.each([
    ["no topic of that id", () => undefined],
    [
      "a retired topic",
      (fake: FakeDynamo) => {
        setTopic(fake, "t-1", ["a-1"], true);
      },
    ],
    [
      "a damaged topic",
      (fake: FakeDynamo) => {
        fake.rows.set("TOPIC|t-1", {
          pk: { S: "TOPIC" },
          sk: { S: "t-1" },
          topic: { S: "{not json" },
          publishedAt: { S: at },
        });
      },
    ],
  ])("is not-found for %s, and writes nothing", async (_name, make) => {
    const { fake, store } = setup();
    make(fake);
    setRevision(fake, 2);
    const before = new Map(fake.rows);
    expect(await store.resetTopic("t-1", at)).toEqual({
      result: "not-found",
    });
    expect(fake.rows).toEqual(before);
  });
});

describe("DynamoStore.resetTopic when something changes under it", () => {
  it("is stale when another topic write moved the revision between its read and its write, and writes nothing", async () => {
    const fake = new FakeDynamo(table);
    setTopic(fake, "t-1", ["a-1"]);
    setRevision(fake, 3);
    const store = new DynamoStore(
      writeBetween(fake, anotherTopicWrite(fake, table, at), 1),
      table,
      vi.fn(),
    );
    expect(await store.resetTopic("t-1", at)).toEqual({ result: "stale" });
    expect(events(fake)).toEqual([]);
    expect(fake.rows.has("PROGRESS|a-1")).toBe(false);
    // The other write landed, and moved the revision once; the reset moved nothing.
    expect(fake.rows.has("TOPIC|other-1")).toBe(true);
    expect(fake.rows.get("TOPICS|revision")?.version?.N).toBe("4");
  });

  it("is stale when a progress row holds a later server time, and writes nothing", async () => {
    const { fake, store } = setup();
    setTopic(fake, "t-1", ["a-1", "b-1"]);
    await store.putEvent(doneEvent({ item: "b-1", received: later }));
    expect(await store.resetTopic("t-1", at)).toEqual({ result: "stale" });
    expect(events(fake).map((event) => event.type)).toEqual(["done"]);
    expect(fake.rows.has("PROGRESS|a-1")).toBe(false);
  });

  it("is stale when it clashes with another transaction", async () => {
    const { fake, store } = setup();
    setTopic(fake, "t-1", ["a-1"]);
    fake.cancelTransactions = [
      { Code: "None" },
      { Code: "None" },
      { Code: "TransactionConflict" },
      { Code: "None" },
    ];
    expect(await store.resetTopic("t-1", at)).toEqual({ result: "stale" });
  });

  it.each([
    ["the done is written first", "done"],
    ["the reset is written first", "reset"],
    ["both are sent at once", "together"],
  ])(
    "gives one answer to a reset and a done in the same millisecond when %s: the done is kept and not counted",
    async (_name, order) => {
      const { fake, store } = setup();
      setTopic(fake, "t-1", ["a-1"]);
      const done = doneEvent({ item: "a-1", received: at });
      if (order === "done") {
        expect(await store.putEvent(done)).toBe("stored");
        expect((await store.resetTopic("t-1", at)).result).toBe("reset");
      } else if (order === "reset") {
        expect((await store.resetTopic("t-1", at)).result).toBe("reset");
        expect(await store.putEvent(done)).toBe("stored");
      } else {
        const [stored, reset] = await Promise.all([
          store.putEvent(done),
          store.resetTopic("t-1", at),
        ]);
        expect([stored, reset.result]).toEqual(["stored", "reset"]);
      }
      expect(await store.listProgress()).toEqual([
        { item: "a-1", done: 0, lastDoneAt: null, resetAt: at },
      ]);
      expect(
        events(fake)
          .map((event) => event.type)
          .sort(),
      ).toEqual(["done", "reset"]);
    },
  );
});

describe("DynamoStore.resetTopic when the table fails", () => {
  it.each([
    ["at the revision", 0],
    ["at the topic", 1],
    ["at the write", 2],
  ])(
    "is a StoreError when the table is down %s, and writes nothing",
    async (_name, failAfter) => {
      const { fake, store } = setup();
      setTopic(fake, "t-1", ["a-1"]);
      const before = new Map(fake.rows);
      fake.failAfter = failAfter;
      await expect(store.resetTopic("t-1", at)).rejects.toBeInstanceOf(
        StoreError,
      );
      expect(fake.rows).toEqual(before);
    },
  );

  it("is a StoreError, not stale, when the write is throttled, and writes nothing", async () => {
    const { fake, store } = setup();
    setTopic(fake, "t-1", ["a-1"]);
    fake.cancelTransactions = [
      { Code: "None" },
      { Code: "None" },
      { Code: "ThrottlingError" },
      { Code: "None" },
    ];
    await expect(store.resetTopic("t-1", at)).rejects.toBeInstanceOf(
      StoreError,
    );
    expect(events(fake)).toEqual([]);
  });

  it("is a plain Error, so a 500, when the topics revision is damaged", async () => {
    const { fake, store } = setup();
    setTopic(fake, "t-1", ["a-1"]);
    fake.rows.set("TOPICS|revision", {
      pk: { S: "TOPICS" },
      sk: { S: "revision" },
      version: { N: "x" },
    });
    const error = await store
      .resetTopic("t-1", at)
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(StoreError);
    expect(events(fake)).toEqual([]);
  });
});
