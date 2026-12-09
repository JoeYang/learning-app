import type { AttributeValue } from "@aws-sdk/client-dynamodb";
import { describe, expect, it, vi } from "vitest";
import { StoreError } from "../store";
import { FakeDynamo } from "../testing/fake-dynamo";
import { putTopic } from "../testing/owner-world";
import { sampleManifest, sampleTopic } from "../testing/sample";
import { DynamoOwnerStore } from "./dynamo-owner-store";

const table = "study-site";
const at = "2026-12-05T01:00:00.000Z";
const later = "2026-12-06T01:00:00.000Z";

function setup() {
  const fake = new FakeDynamo(table);
  const log = vi.fn();
  const store = new DynamoOwnerStore(fake, table, log);
  return { fake, store, log };
}

const topic = (id: string, version = 1, over: Record<string, unknown> = {}) =>
  sampleTopic({ id, version, ...over });

/** A topic row written by hand, as a record that something else left. */
function setTopic(
  fake: FakeDynamo,
  id: string,
  fields: Record<string, AttributeValue | undefined>,
): void {
  fake.rows.set(`TOPIC|${id}`, {
    pk: { S: "TOPIC" },
    sk: { S: id },
    ...(Object.fromEntries(
      Object.entries(fields).filter(([, value]) => value !== undefined),
    ) as Record<string, AttributeValue>),
  });
}

/** Marks a stored topic retired, as a retire would. */
function retireByHand(fake: FakeDynamo, id: string, when = later): void {
  setTopic(fake, id, {
    ...fake.rows.get(`TOPIC|${id}`),
    retired: { BOOL: true },
    retiredAt: { S: when },
  });
}

describe("DynamoOwnerStore.putLiveTopic", () => {
  it("makes a new topic live in a TOPIC row of its own", async () => {
    const { store, fake } = setup();
    const t = topic("t-1", 1);
    expect(await putTopic(store, t, at)).toEqual({ result: "live" });
    const row = fake.rows.get("TOPIC|t-1");
    expect(JSON.parse(row?.topic?.S ?? "")).toEqual(t);
    expect(row?.publishedAt?.S).toBe(at);
    expect(row?.version?.N).toBe("1");
    expect(row?.retired).toBeUndefined();
    expect(await store.readTopic("t-1")).toEqual({
      topic: t,
      publishedAt: at,
      retiredAt: null,
    });
  });

  it("replaces the live version with a higher one, and the time is the new one", async () => {
    const { store } = setup();
    await putTopic(store, topic("t-1", 1), at);
    const v3 = topic("t-1", 3, { title: "Version three" });
    expect(await putTopic(store, v3, later)).toEqual({ result: "live" });
    expect(await store.readTopic("t-1")).toEqual({
      topic: v3,
      publishedAt: later,
      retiredAt: null,
    });
  });

  it.each([
    ["the same version", 2],
    ["a lower version", 1],
  ])(
    "refuses %s, says the stored version, and changes nothing",
    async (_n, version) => {
      const { store, fake } = setup();
      await putTopic(store, topic("t-1", 2), at);
      const before = structuredClone(fake.rows.get("TOPIC|t-1"));
      expect(await putTopic(store, topic("t-1", version), later)).toEqual({
        result: "conflict",
        version: 2,
      });
      expect(fake.rows.get("TOPIC|t-1")).toEqual(before);
    },
  );

  it("keeps topics apart from items: an item of the same id is not touched", async () => {
    const { store, fake } = setup();
    await store.putLiveItem(sampleManifest({ id: "same-1", version: 5 }), at);
    expect(await putTopic(store, topic("same-1", 1), at)).toEqual({
      result: "live",
    });
    expect((await store.readItem("same-1"))?.manifest.version).toBe(5);
    expect(fake.rows.has("TOPIC|same-1")).toBe(true);
  });

  it("makes a retired topic live again at a higher version, and not at the same one", async () => {
    const { store, fake } = setup();
    await putTopic(store, topic("t-1", 1), at);
    retireByHand(fake, "t-1");
    expect(await putTopic(store, topic("t-1", 1), later)).toEqual({
      result: "conflict",
      version: 1,
    });
    expect(await putTopic(store, topic("t-1", 2), later)).toEqual({
      result: "live",
    });
    expect(fake.rows.get("TOPIC|t-1")?.retired).toBeUndefined();
    expect((await store.readTopic("t-1"))?.retiredAt).toBeNull();
  });

  it("lets exactly one of 10 puts of the same version win", async () => {
    const { store } = setup();
    const answers = await Promise.all(
      Array.from({ length: 10 }, () => putTopic(store, topic("t-1"), at)),
    );
    expect(answers.filter((a) => a.result === "live")).toHaveLength(1);
    expect(answers.filter((a) => a.result === "conflict")).toHaveLength(9);
  });

  it("says the version inside the topic when the row has none of its own", async () => {
    const { store, fake } = setup();
    setTopic(fake, "t-1", {
      topic: { S: JSON.stringify(topic("t-1", 4)) },
      publishedAt: { S: at },
    });
    expect(await putTopic(store, topic("t-1", 5), at)).toEqual({
      result: "conflict",
      version: 4,
    });
  });

  it("is a StoreError when the table is down, and writes nothing", async () => {
    const { store, fake } = setup();
    fake.failWith = new Error("down");
    await expect(putTopic(store, topic("t-1"), at)).rejects.toBeInstanceOf(
      StoreError,
    );
    fake.failWith = undefined;
    expect(fake.rows.has("TOPIC|t-1")).toBe(false);
  });
});

describe("DynamoOwnerStore: the topics revision", () => {
  it("is 0 before any topic is written, and each topic put moves it on by one, in the same write", async () => {
    const { store, fake } = setup();
    expect(await store.topicsRevision()).toBe(0);
    await putTopic(store, topic("t-1"), at);
    expect(await store.topicsRevision()).toBe(1);
    expect(fake.rows.get("TOPICS|revision")?.version?.N).toBe("1");
    await putTopic(store, topic("t-2"), at);
    expect(await store.topicsRevision()).toBe(2);
    expect(
      fake.sent.filter((name) => name === "TransactWriteItemsCommand"),
    ).toHaveLength(2);
    expect(fake.sent).not.toContain("PutItemCommand");
  });

  it("is stale at a revision that is not the one there now, and writes nothing", async () => {
    const { store, fake } = setup();
    await putTopic(store, topic("t-1"), at);
    const before = structuredClone([...fake.rows]);
    for (const revision of [0, 5]) {
      expect(await store.putLiveTopic(topic("t-2"), at, revision)).toEqual({
        result: "stale",
      });
    }
    expect([...fake.rows]).toEqual(before);
  });

  it("says conflict, not stale, for a version that is not above the stored one", async () => {
    const { store } = setup();
    await putTopic(store, topic("t-1", 2), at);
    expect(await store.putLiveTopic(topic("t-1", 2), at, 0)).toEqual({
      result: "conflict",
      version: 2,
    });
  });

  it("lets one of two puts at the same revision win, even of two different topics", async () => {
    const { store } = setup();
    const answers = await Promise.all([
      store.putLiveTopic(topic("t-1"), at, 0),
      store.putLiveTopic(topic("t-2"), at, 0),
    ]);
    expect(answers.map((answer) => answer.result).sort()).toEqual([
      "live",
      "stale",
    ]);
    expect(await store.topicsRevision()).toBe(1);
  });

  it("is a plain error, not a fault of the table, when the stored revision is damaged", async () => {
    const { store, fake } = setup();
    fake.rows.set("TOPICS|revision", {
      pk: { S: "TOPICS" },
      sk: { S: "revision" },
      version: { S: "seven" },
    });
    const error: unknown = await store
      .topicsRevision()
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(StoreError);
  });

  it("is a StoreError when the table is down", async () => {
    const { store, fake } = setup();
    fake.failWith = new Error("down");
    await expect(store.topicsRevision()).rejects.toBeInstanceOf(StoreError);
    await expect(
      store.putLiveTopic(topic("t-1"), at, 0),
    ).rejects.toBeInstanceOf(StoreError);
  });
});

describe("DynamoOwnerStore.readTopic", () => {
  it("is undefined for a topic that is not there", async () => {
    const { store } = setup();
    expect(await store.readTopic("t-1")).toBeUndefined();
  });

  it("gives a retired record with the time it was retired, or the time it was published when none is kept", async () => {
    const { store, fake } = setup();
    await putTopic(store, topic("t-1"), at);
    retireByHand(fake, "t-1");
    expect((await store.readTopic("t-1"))?.retiredAt).toBe(later);
    setTopic(fake, "t-2", {
      topic: { S: JSON.stringify(topic("t-2")) },
      publishedAt: { S: at },
      retired: { BOOL: true },
    });
    expect((await store.readTopic("t-2"))?.retiredAt).toBe(at);
  });

  it.each([
    ["a topic that is not JSON", { topic: { S: "{oops" } }],
    ["a topic that fails the schema", { topic: { S: '{"id":"t-1"}' } }],
    ["a topic of another id", { topic: { S: JSON.stringify(topic("zzz")) } }],
    ["a time that is not a time", { publishedAt: { S: "yesterday" } }],
    ["no time", { publishedAt: undefined }],
  ])("is undefined and logged by id for %s", async (_name, over) => {
    const { store, fake, log } = setup();
    setTopic(fake, "t-1", {
      topic: { S: JSON.stringify(topic("t-1")) },
      publishedAt: { S: at },
      ...over,
    });
    expect(await store.readTopic("t-1")).toBeUndefined();
    expect(log).toHaveBeenCalledOnce();
    expect(String(log.mock.calls[0]?.[0])).toContain("topic");
    expect(String(log.mock.calls[0]?.[0])).toContain("t-1");
  });

  it("reads consistently, and is a StoreError when the table is down", async () => {
    const { store, fake } = setup();
    await store.readTopic("t-1");
    expect(fake.sent).toEqual(["GetItemCommand"]);
    fake.failWith = new Error("down");
    await expect(store.readTopic("t-1")).rejects.toBeInstanceOf(StoreError);
  });
});

describe("DynamoOwnerStore.listAllTopics", () => {
  it("is empty before any topic is published", async () => {
    const { store } = setup();
    expect(await store.listAllTopics()).toEqual([]);
  });

  it("lists live and retired topics, each with its times, and no item", async () => {
    const { store, fake } = setup();
    await store.putLiveItem(sampleManifest({ id: "a-1" }), at);
    await putTopic(store, topic("t-1"), at);
    await putTopic(store, topic("t-2", 2), at);
    retireByHand(fake, "t-2");
    const topics = await store.listAllTopics();
    expect(topics.map((t) => t.topic.id).sort()).toEqual(["t-1", "t-2"]);
    expect(topics.find((t) => t.topic.id === "t-1")?.retiredAt).toBeNull();
    expect(topics.find((t) => t.topic.id === "t-2")?.retiredAt).toBe(later);
  });

  it("reads every page, and leaves out a damaged record with its id logged", async () => {
    const { store, fake, log } = setup();
    for (let n = 0; n < 7; n++) {
      await putTopic(store, topic(`t-${String(n)}`), at);
    }
    setTopic(fake, "broken", { topic: { S: "{oops" }, publishedAt: { S: at } });
    fake.pageSize = 3;
    expect(await store.listAllTopics()).toHaveLength(7);
    expect(fake.sent.filter((n) => n === "QueryCommand").length).toBe(3);
    expect(String(log.mock.calls[0]?.[0])).toContain("broken");
  });

  it("is a StoreError when the table is down, and when it fails on a later page", async () => {
    const { store, fake } = setup();
    for (let n = 0; n < 6; n++) {
      await putTopic(store, topic(`t-${String(n)}`), at);
    }
    fake.failWith = new Error("down");
    await expect(store.listAllTopics()).rejects.toBeInstanceOf(StoreError);
    fake.failWith = undefined;
    fake.pageSize = 2;
    fake.failAfter = 1;
    await expect(store.listAllTopics()).rejects.toBeInstanceOf(StoreError);
  });
});

describe("DynamoOwnerStore.retireTopic", () => {
  it("marks a live topic retired at the time given, and keeps the topic", async () => {
    const { store, fake } = setup();
    await putTopic(store, topic("t-1", 2), at);
    expect(await store.retireTopic("t-1", later)).toBe("retired");
    const row = fake.rows.get("TOPIC|t-1");
    expect(row?.retired?.BOOL).toBe(true);
    expect(row?.retiredAt?.S).toBe(later);
    expect(await store.readTopic("t-1")).toEqual({
      topic: topic("t-1", 2),
      publishedAt: at,
      retiredAt: later,
    });
  });

  it("changes nothing for a topic that is already retired, and keeps the first time", async () => {
    const { store, fake } = setup();
    await putTopic(store, topic("t-1"), at);
    await store.retireTopic("t-1", later);
    const before = structuredClone(fake.rows.get("TOPIC|t-1"));
    fake.sent.length = 0;
    expect(await store.retireTopic("t-1", "2026-12-07T00:00:00.000Z")).toBe(
      "retired",
    );
    expect(fake.rows.get("TOPIC|t-1")).toEqual(before);
    // The topics revision and the topic are read; nothing is written.
    expect(fake.sent).toEqual(["GetItemCommand", "GetItemCommand"]);
  });

  it("does not mark a topic that was retired after it was read, even when the revision did not move", async () => {
    const fake = new FakeDynamo(table);
    const writer = new DynamoOwnerStore(fake, table, vi.fn());
    await putTopic(writer, topic("t-1"), at);
    // Just before the write, the row says retired, and the revision is as it was read: only
    // the topic's own condition can stop the mark.
    const hooks = [
      () => {
        retireByHand(fake, "t-1", "2026-12-05T09:00:00.000Z");
        return Promise.resolve();
      },
    ];
    const client = {
      async send(command: { constructor: { name: string } }) {
        if (command.constructor.name === "TransactWriteItemsCommand") {
          await hooks.shift()?.();
        }
        return (fake as unknown as { send(c: unknown): Promise<unknown> }).send(
          command,
        );
      },
    };
    const store = new DynamoOwnerStore(client as never, table, vi.fn());
    expect(await store.retireTopic("t-1", later)).toBe("retired");
    expect(fake.rows.get("TOPIC|t-1")?.retiredAt?.S).toBe(
      "2026-12-05T09:00:00.000Z",
    );
    expect(await store.topicsRevision()).toBe(1);
  });

  it("keeps the first time when two retires arrive at once: the later write is refused, and both say retired", async () => {
    const { store, fake } = setup();
    await putTopic(store, topic("t-1"), at);
    // Both read the topic live before either writes; the first write wins.
    const answers = await Promise.all([
      store.retireTopic("t-1", later),
      store.retireTopic("t-1", "2026-12-07T00:00:00.000Z"),
    ]);
    expect(answers).toEqual(["retired", "retired"]);
    expect(fake.rows.get("TOPIC|t-1")?.retiredAt?.S).toBe(later);
  });

  it("is not-found for a topic that is not there, and writes no row", async () => {
    const { store, fake } = setup();
    await store.putLiveItem(sampleManifest({ id: "t-1" }), at);
    expect(await store.retireTopic("t-1", later)).toBe("not-found");
    expect(fake.rows.has("TOPIC|t-1")).toBe(false);
    expect((await store.readItem("t-1"))?.retiredAt).toBeNull();
  });

  it("touches no item that the topic lists", async () => {
    const { store, fake } = setup();
    await store.putLiveItem(sampleManifest({ id: "java-observer-1" }), at);
    const item = structuredClone(fake.rows.get("ITEM|java-observer-1"));
    await putTopic(store, topic("t-1"), at);
    await store.retireTopic("t-1", later);
    expect(fake.rows.get("ITEM|java-observer-1")).toEqual(item);
  });

  it("is a StoreError when the table is down, at the read or at the write, and changes nothing", async () => {
    const { store, fake } = setup();
    await putTopic(store, topic("t-1"), at);
    const before = structuredClone(fake.rows.get("TOPIC|t-1"));
    fake.failWith = new Error("down");
    await expect(store.retireTopic("t-1", later)).rejects.toBeInstanceOf(
      StoreError,
    );
    fake.failWith = undefined;
    // The topics revision and the topic are read, and the write fails.
    fake.failAfter = 2;
    await expect(store.retireTopic("t-1", later)).rejects.toBeInstanceOf(
      StoreError,
    );
    fake.failAfter = undefined;
    expect(fake.rows.get("TOPIC|t-1")).toEqual(before);
  });

  it("moves the topics revision on in the same write", async () => {
    const { store, fake } = setup();
    await putTopic(store, topic("t-1"), at);
    fake.sent.length = 0;
    await store.retireTopic("t-1", later);
    expect(await store.topicsRevision()).toBe(2);
    expect(fake.sent).toContain("TransactWriteItemsCommand");
  });

  it("reads again when the topics moved under it, and is a conflict, with the topic live, after the third time", async () => {
    const fake = new FakeDynamo(table);
    const writer = new DynamoOwnerStore(fake, table, vi.fn());
    await putTopic(writer, topic("t-1"), at);
    const hooks = ["x-1", "x-2", "x-3", "x-4"].map(
      (id) => () => putTopic(writer, topic(id), at),
    );
    const client = {
      async send(command: { constructor: { name: string } }) {
        if (command.constructor.name === "TransactWriteItemsCommand") {
          await hooks.shift()?.();
        }
        return (fake as unknown as { send(c: unknown): Promise<unknown> }).send(
          command,
        );
      },
    };
    const store = new DynamoOwnerStore(client as never, table, vi.fn());
    expect(await store.retireTopic("t-1", later)).toBe("conflict");
    expect((await writer.readTopic("t-1"))?.retiredAt).toBeNull();
    hooks.length = 0;
    expect(await store.retireTopic("t-1", later)).toBe("retired");
  });
});
