import {
  RESET_ITEMS_MAX,
  studyEventSchema,
  type StudyEvent,
} from "@joes-learning-app/schema";
import { describe, expect, it, vi } from "vitest";
import { DynamoStore } from "./dynamo-store";
import { FakeDynamo } from "./testing/fake-dynamo";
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
