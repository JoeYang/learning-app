import { isDeepStrictEqual } from "node:util";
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

/** One phase that lists the item. */
const phase = (item: string) => [{ title: "One", items: [item] }];

function setup() {
  const fake = new FakeDynamo(table);
  const log = vi.fn();
  const store = new DynamoOwnerStore(fake, table, log);
  const study = new DynamoStore(fake, table, log);
  return { fake, store, study, log };
}

/** Three live items, a-1, b-1 and c-1. */
async function seed(store: DynamoOwnerStore): Promise<void> {
  for (const id of ["a-1", "b-1", "c-1"]) {
    await store.putLiveItem(sampleManifest({ id, version: 1 }), published);
  }
}

describe("DynamoOwnerStore.retireItem", () => {
  it("is not-found for an item that does not exist, and writes nothing", async () => {
    const { store, fake } = setup();
    expect(await store.retireItem("nope-1", at)).toBe("not-found");
    expect(fake.rows.size).toBe(0);
  });

  it("retires an item: it leaves the phone's index", async () => {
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

  it("is `retired` again, with nothing changed, for an item that is already retired", async () => {
    const { store, fake } = setup();
    await seed(store);
    await store.retireItem("a-1", at);
    const before = structuredClone([...fake.rows]);
    fake.sent.length = 0;
    expect(await store.retireItem("a-1", "2026-12-09T00:00:00.000Z")).toBe(
      "retired",
    );
    expect([...fake.rows]).toEqual(before);
    expect(fake.rows.get("ITEM|a-1")?.retiredAt?.S).toBe(at);
    expect(
      fake.sent.filter((name) => name === "TransactWriteItemsCommand"),
    ).toEqual([]);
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

  it("leaves the item unchanged when the transaction is cancelled, and says conflict after 3 tries", async () => {
    const { store, study, fake } = setup();
    await seed(store);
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
    await seed(store);
    fake.failWith = new Error("down");
    await expect(store.retireItem("a-1", at)).rejects.toBeInstanceOf(
      StoreError,
    );
    fake.failWith = undefined;
    // Three reads work (the topics revision, the item, the topics), and the transaction
    // fails.
    fake.failAfter = 3;
    await expect(store.retireItem("a-1", at)).rejects.toBeInstanceOf(
      StoreError,
    );
    fake.failAfter = undefined;
    expect(fake.rows.get("ITEM|a-1")?.retired).toBeUndefined();
  });

  it("reads only the revision, the item and the topics, and writes only the item and the revision", async () => {
    const { store, fake } = setup();
    await seed(store);
    const before = new Map(structuredClone([...fake.rows]));
    fake.sent.length = 0;
    expect(await store.retireItem("a-1", at)).toBe("retired");
    expect(fake.sent).toEqual([
      "GetItemCommand",
      "GetItemCommand",
      "QueryCommand",
      "TransactWriteItemsCommand",
    ]);
    const changed = [...fake.rows]
      .filter(([key, row]) => !isDeepStrictEqual(before.get(key), row))
      .map(([key]) => key);
    expect(changed.sort()).toEqual(["ITEM|a-1", "TOPICS|revision"]);
  });
});

describe("DynamoOwnerStore.retireItem, and the topics", () => {
  it("is held by the live topics that list the item, and changes nothing", async () => {
    const { store, fake } = setup();
    await seed(store);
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
    await seed(store);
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
    await seed(writer);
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

describe("DynamoOwnerStore.retireItem, when the topics change under it", () => {
  /** A client that runs a hook once, each time a transaction is about to be sent. */
  function racing(fake: FakeDynamo) {
    const hooks: (() => Promise<unknown>)[] = [];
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

  it("reads again and retires, when a topic of other items is published meanwhile", async () => {
    const fake = new FakeDynamo(table);
    const { client, hooks } = racing(fake);
    const store = new DynamoOwnerStore(client as never, table, vi.fn());
    const writer = new DynamoOwnerStore(fake, table, vi.fn());
    await seed(writer);
    // While the retire is about to write, a topic that lists another item goes live.
    hooks.push(() =>
      putTopic(writer, sampleTopic({ id: "t-1", phases: phase("b-1") }), at),
    );
    expect(await store.retireItem("a-1", at)).toBe("retired");
    expect(fake.rows.get("ITEM|a-1")?.retired?.BOOL).toBe(true);
    expect(await store.topicsRevision()).toBe(2);
    expect(hooks).toHaveLength(0);
  });

  it("is a conflict after the third lost race, with the item still live", async () => {
    const fake = new FakeDynamo(table);
    const { client, hooks } = racing(fake);
    const store = new DynamoOwnerStore(client as never, table, vi.fn());
    const writer = new DynamoOwnerStore(fake, table, vi.fn());
    await seed(writer);
    for (const id of ["t-1", "t-2", "t-3"]) {
      hooks.push(() =>
        putTopic(writer, sampleTopic({ id, phases: phase("b-1") }), at),
      );
    }
    expect(await store.retireItem("a-1", at)).toBe("conflict");
    expect(fake.rows.get("ITEM|a-1")?.retired).toBeUndefined();
    expect(hooks).toHaveLength(0);
  });

  it("retires one item once when two retires of it arrive at once", async () => {
    const { store, fake } = setup();
    await seed(store);
    const answers = await Promise.all([
      store.retireItem("a-1", at),
      store.retireItem("a-1", "2026-12-05T02:00:00.000Z"),
    ]);
    expect(answers).toEqual(["retired", "retired"]);
    expect(await store.topicsRevision()).toBe(1);
    expect(fake.rows.get("ITEM|a-1")?.retiredAt?.S).toMatch(
      /^2026-12-05T0[12]:00:00\.000Z$/,
    );
  });

  it("retires both when two different items are retired at once", async () => {
    const { store, study } = setup();
    await seed(store);
    const answers = await Promise.all([
      store.retireItem("a-1", at),
      store.retireItem("b-1", at),
    ]);
    expect(answers).toEqual(["retired", "retired"]);
    expect((await study.listItems()).map((i) => i.manifest.id)).toEqual([
      "c-1",
    ]);
  });
});
