import { feedEntrySchema, type FeedEntry } from "@joes-learning-app/schema";
import { describe, expect, it, vi } from "vitest";
import { DynamoStore } from "../dynamo-store";
import { StoreError } from "../store";
import { FakeDynamo } from "../testing/fake-dynamo";
import { putTopic } from "../testing/owner-world";
import { answerEvent, sampleManifest, sampleTopic } from "../testing/sample";
import { DynamoOwnerStore } from "./dynamo-owner-store";

const table = "study-site";
const published = "2026-12-04T08:00:00.000Z";
const at = "2026-12-05T01:00:00.000Z";

/** A card of the feed, with the warm-up questions given as `[item, q]`. */
function card(
  item: string,
  rank: number,
  warmup: [string, string][] = [],
): FeedEntry {
  return feedEntrySchema.parse({
    item,
    rank,
    why: `You are due for ${item}.`,
    warmup: warmup.map(([from, q]) => ({ item: from, q })),
  });
}

/** One phase that lists the item. */
const phase = (item: string) => [{ title: "One", items: [item] }];

function setup() {
  const fake = new FakeDynamo(table);
  const log = vi.fn();
  const store = new DynamoOwnerStore(fake, table, log);
  const study = new DynamoStore(fake, table, log);
  return { fake, store, study, log };
}

/** Three live items, a-1, b-1 and c-1, and a feed that names them. */
async function seed(
  store: DynamoOwnerStore,
  entries: FeedEntry[] = [],
): Promise<void> {
  for (const id of ["a-1", "b-1", "c-1"]) {
    await store.putLiveItem(sampleManifest({ id, version: 1 }), published);
  }
  if (entries.length > 0) {
    await store.setFeed(0, entries, published);
  }
}

describe("DynamoOwnerStore.retireItem", () => {
  it("is not-found for an item that does not exist, and writes nothing", async () => {
    const { store, fake } = setup();
    expect(await store.retireItem("nope-1", at)).toBe("not-found");
    expect(fake.rows.size).toBe(0);
  });

  it("retires an item that no feed names: it leaves the phone's index, and the feed is not touched", async () => {
    const { store, study, fake } = setup();
    await seed(store);
    expect(await study.listItems()).toHaveLength(3);
    expect(await store.retireItem("a-1", at)).toBe("retired");
    expect((await study.listItems()).map((i) => i.manifest.id).sort()).toEqual([
      "b-1",
      "c-1",
    ]);
    const row = fake.rows.get("ITEM|a-1");
    expect(row?.retired?.BOOL).toBe(true);
    expect(row?.retiredAt?.S).toBe(at);
    expect(fake.rows.has("FEED|current")).toBe(false);
    expect((await store.readItem("a-1"))?.retiredAt).toBe(at);
  });

  it("keeps the record whole when it retires: its manifest, its time and its version stay", async () => {
    const { store, fake } = setup();
    await seed(store);
    const before = fake.rows.get("ITEM|a-1");
    await store.retireItem("a-1", at);
    const after = fake.rows.get("ITEM|a-1");
    expect(after?.manifest).toEqual(before?.manifest);
    expect(after?.publishedAt).toEqual(before?.publishedAt);
    expect(after?.version).toEqual(before?.version);
  });

  it("takes the item's entry out of the feed, in the same transaction, at the next version", async () => {
    const { store, study, fake } = setup();
    await seed(store, [card("a-1", 1), card("b-1", 2), card("c-1", 5)]);
    fake.sent.length = 0;
    expect(await store.retireItem("b-1", at)).toBe("retired");
    expect(
      fake.sent.filter((name) => name === "TransactWriteItemsCommand"),
    ).toHaveLength(1);
    expect(await study.readFeed()).toEqual({
      version: 2,
      entries: [card("a-1", 1), card("c-1", 5)],
    });
    expect(fake.rows.get("ITEM|b-1")?.retired?.BOOL).toBe(true);
  });

  it("takes the item's warm-up questions out of other entries, and keeps the other warm-ups", async () => {
    const { store, study } = setup();
    await seed(store, [
      card("a-1", 1, [
        ["b-1", "q-1"],
        ["c-1", "q-2"],
      ]),
      card("c-1", 2, [["b-1", "q-3"]]),
    ]);
    await store.retireItem("b-1", at);
    expect(await study.readFeed()).toEqual({
      version: 2,
      entries: [card("a-1", 1, [["c-1", "q-2"]]), card("c-1", 2)],
    });
  });

  it("takes out both an entry and warm-ups of the item in one write", async () => {
    const { store, study } = setup();
    await seed(store, [
      card("a-1", 1, [["b-1", "q-1"]]),
      card("b-1", 2),
      card("c-1", 3, [["b-1", "q-2"]]),
    ]);
    await store.retireItem("b-1", at);
    expect(await study.readFeed()).toEqual({
      version: 2,
      entries: [card("a-1", 1), card("c-1", 3)],
    });
  });

  it("leaves the feed alone, at its version, when it does not name the item", async () => {
    const { store, study, fake } = setup();
    await seed(store, [card("a-1", 1), card("b-1", 2)]);
    const feed = structuredClone(fake.rows.get("FEED|current"));
    await store.retireItem("c-1", at);
    expect((await study.readFeed()).version).toBe(1);
    expect(fake.rows.get("FEED|current")).toEqual(feed);
  });

  it("empties the feed when its only entry is retired", async () => {
    const { store, study } = setup();
    await seed(store, [card("a-1", 1)]);
    await store.retireItem("a-1", at);
    expect(await study.readFeed()).toEqual({ version: 2, entries: [] });
  });

  it("is `retired` again, with nothing changed, for an item that is already retired", async () => {
    const { store, study, fake } = setup();
    await seed(store, [card("a-1", 1), card("b-1", 2)]);
    await store.retireItem("a-1", at);
    const before = structuredClone([...fake.rows]);
    fake.sent.length = 0;
    expect(await store.retireItem("a-1", "2026-12-09T00:00:00.000Z")).toBe(
      "retired",
    );
    expect([...fake.rows]).toEqual(before);
    expect(fake.rows.get("ITEM|a-1")?.retiredAt?.S).toBe(at);
    expect((await study.readFeed()).version).toBe(2);
  });

  it("cleans a feed that still names an item that is already retired, and keeps the time it was retired", async () => {
    const { store, study, fake } = setup();
    await seed(store, [card("a-1", 1), card("b-1", 2)]);
    await store.retireItem("a-1", at);
    // Something else put the item back into the feed.
    await store.setFeed(2, [card("a-1", 1), card("b-1", 2)], at);
    expect(await store.retireItem("a-1", "2026-12-09T00:00:00.000Z")).toBe(
      "retired",
    );
    expect((await study.readFeed()).entries).toEqual([card("b-1", 2)]);
    expect(fake.rows.get("ITEM|a-1")?.retiredAt?.S).toBe(at);
  });

  it("keeps the results: the events of a retired item stay where they are", async () => {
    const { store, study, fake } = setup();
    await seed(store);
    await study.putEvent(
      answerEvent({ item: "a-1", received: "2026-12-04T09:30:00.123Z" }),
    );
    const events = [...fake.rows.keys()].filter((key) =>
      key.startsWith("EVENT|"),
    );
    await store.retireItem("a-1", at);
    expect([...fake.rows.keys()].filter((k) => k.startsWith("EVENT|"))).toEqual(
      events,
    );
    const page = await store.eventsSince(
      "1970-01-01T00:00:00.000Z",
      undefined,
      10,
    );
    expect(page.events.map((event) => event.item)).toEqual(["a-1"]);
  });

  it("leaves the feed and the item both unchanged when the transaction is cancelled, and says conflict after 3 tries", async () => {
    const { store, study, fake } = setup();
    await seed(store, [card("a-1", 1), card("b-1", 2)]);
    const before = structuredClone([...fake.rows]);
    fake.sent.length = 0;
    fake.cancelTransactions = [
      { Code: "TransactionConflict" },
      { Code: "TransactionConflict" },
    ];
    expect(await store.retireItem("a-1", at)).toBe("conflict");
    expect(
      fake.sent.filter((n) => n === "TransactWriteItemsCommand"),
    ).toHaveLength(3);
    fake.cancelTransactions = undefined;
    expect([...fake.rows]).toEqual(before);
    expect(await study.listItems()).toHaveLength(3);
  });

  it("is a StoreError when the table is down, and when the write fails after the reads", async () => {
    const { store, fake } = setup();
    await seed(store, [card("a-1", 1)]);
    fake.failWith = new Error("down");
    await expect(store.retireItem("a-1", at)).rejects.toBeInstanceOf(
      StoreError,
    );
    fake.failWith = undefined;
    // Four reads work (the topics revision, the item, the topics, the feed), and the
    // transaction fails.
    fake.failAfter = 4;
    await expect(store.retireItem("a-1", at)).rejects.toBeInstanceOf(
      StoreError,
    );
    fake.failAfter = undefined;
    expect(fake.rows.get("ITEM|a-1")?.retired).toBeUndefined();
    expect(
      JSON.parse(fake.rows.get("FEED|current")?.entries?.S ?? ""),
    ).toHaveLength(1);
  });

  it("is a StoreError when the write of an item that no feed names fails", async () => {
    const { store, fake } = setup();
    await seed(store);
    fake.failAfter = 4;
    await expect(store.retireItem("a-1", at)).rejects.toBeInstanceOf(
      StoreError,
    );
    expect(fake.rows.get("ITEM|a-1")?.retired).toBeUndefined();
  });

  it("is a plain error, and retires nothing, when the stored feed is damaged", async () => {
    const { store, fake } = setup();
    await seed(store);
    fake.rows.set("FEED|current", {
      pk: { S: "FEED" },
      sk: { S: "current" },
      version: { N: "3" },
      entries: { S: "{oops" },
    });
    const error = await store.retireItem("a-1", at).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(StoreError);
    expect(fake.rows.get("ITEM|a-1")?.retired).toBeUndefined();
  });
});

describe("DynamoOwnerStore.retireItem, and the topics", () => {
  it("is held by the live topics that list the item, and changes nothing", async () => {
    const { store, fake } = setup();
    await seed(store, [card("a-1", 1)]);
    await putTopic(store, sampleTopic({ id: "t-1", phases: phase("a-1") }), at);
    await putTopic(store, sampleTopic({ id: "t-2", phases: phase("b-1") }), at);
    await putTopic(store, sampleTopic({ id: "old", phases: phase("c-1") }), at);
    await store.retireTopic("old", at);
    const before = structuredClone([...fake.rows]);
    expect(await store.retireItem("a-1", at)).toEqual({ heldBy: ["t-1"] });
    expect([...fake.rows]).toEqual(before);
    expect(await store.retireItem("c-1", at)).toBe("retired");
  });

  it("moves the topics revision on in the same write", async () => {
    const { store, fake } = setup();
    await seed(store, [card("a-1", 1)]);
    expect(await store.topicsRevision()).toBe(0);
    fake.sent.length = 0;
    await store.retireItem("a-1", at);
    expect(await store.topicsRevision()).toBe(1);
    expect(
      fake.sent.filter((name) => name === "TransactWriteItemsCommand"),
    ).toHaveLength(1);
  });

  it("sees a topic that took the item between its check and its write, and retires nothing", async () => {
    const fake = new FakeDynamo(table);
    const writer = new DynamoOwnerStore(fake, table, vi.fn());
    await seed(writer, [card("a-1", 1)]);
    const hooks = [
      () =>
        putTopic(writer, sampleTopic({ id: "t-1", phases: phase("a-1") }), at),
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
    expect(await store.retireItem("a-1", at)).toEqual({ heldBy: ["t-1"] });
    expect(fake.rows.get("ITEM|a-1")?.retired).toBeUndefined();
    expect(hooks).toHaveLength(0);
  });
});

describe("DynamoOwnerStore.retireItem, when the feed changes under it", () => {
  /** A client that runs `before` once the first time a transaction is about to be sent. */
  function racing(fake: FakeDynamo) {
    const hooks: (() => Promise<void>)[] = [];
    const client = {
      async send(command: { constructor: { name: string } }) {
        if (
          command.constructor.name === "TransactWriteItemsCommand" &&
          hooks.length > 0
        ) {
          await hooks.shift()?.();
        }
        return (fake as unknown as { send(c: unknown): Promise<unknown> }).send(
          command,
        );
      },
    };
    return { client, hooks };
  }

  it("reads again and writes the feed that is there now, when the race is lost once", async () => {
    const fake = new FakeDynamo(table);
    const { client, hooks } = racing(fake);
    const store = new DynamoOwnerStore(client as never, table, vi.fn());
    const writer = new DynamoOwnerStore(fake, table, vi.fn());
    await seed(writer, [card("a-1", 1), card("b-1", 2)]);
    // While the retire is about to write, Claude sets a newer feed that still names a-1.
    hooks.push(async () => {
      await writer.setFeed(
        1,
        [card("a-1", 1), card("b-1", 2), card("c-1", 3)],
        at,
      );
    });
    expect(await store.retireItem("a-1", at)).toBe("retired");
    expect(await new DynamoStore(fake, table, vi.fn()).readFeed()).toEqual({
      version: 3,
      entries: [card("b-1", 2), card("c-1", 3)],
    });
    expect(fake.rows.get("ITEM|a-1")?.retired?.BOOL).toBe(true);
  });

  it("is a conflict after the third lost race, with the item still live", async () => {
    const fake = new FakeDynamo(table);
    const { client, hooks } = racing(fake);
    const store = new DynamoOwnerStore(client as never, table, vi.fn());
    const writer = new DynamoOwnerStore(fake, table, vi.fn());
    await seed(writer, [card("a-1", 1), card("b-1", 2)]);
    for (const version of [1, 2, 3]) {
      hooks.push(async () => {
        await writer.setFeed(version, [card("a-1", 1), card("b-1", 2)], at);
      });
    }
    expect(await store.retireItem("a-1", at)).toBe("conflict");
    expect(fake.rows.get("ITEM|a-1")?.retired).toBeUndefined();
    expect(hooks).toHaveLength(0);
  });

  it("retires one item once when two retires of it arrive at once", async () => {
    const { store, study, fake } = setup();
    await seed(store, [card("a-1", 1), card("b-1", 2)]);
    const answers = await Promise.all([
      store.retireItem("a-1", at),
      store.retireItem("a-1", "2026-12-05T02:00:00.000Z"),
    ]);
    expect(answers).toEqual(["retired", "retired"]);
    expect(await study.readFeed()).toEqual({
      version: 2,
      entries: [card("b-1", 2)],
    });
    expect(fake.rows.get("ITEM|a-1")?.retiredAt?.S).toMatch(
      /^2026-12-05T0[12]:00:00\.000Z$/,
    );
  });

  it("takes both out of the feed when two different items are retired at once", async () => {
    const { store, study } = setup();
    await seed(store, [card("a-1", 1), card("b-1", 2), card("c-1", 3)]);
    const answers = await Promise.all([
      store.retireItem("a-1", at),
      store.retireItem("b-1", at),
    ]);
    expect(answers).toEqual(["retired", "retired"]);
    expect(await study.readFeed()).toEqual({
      version: 3,
      entries: [card("c-1", 3)],
    });
    expect((await study.listItems()).map((i) => i.manifest.id)).toEqual([
      "c-1",
    ]);
  });
});
