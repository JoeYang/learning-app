import type { AttributeValue } from "@aws-sdk/client-dynamodb";
import { describe, expect, it, vi } from "vitest";
import { DynamoStore } from "../dynamo-store";
import { StoreError } from "../store";
import { FakeDynamo } from "../testing/fake-dynamo";
import { sampleManifest } from "../testing/sample";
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

const manifest = (
  id: string,
  version = 1,
  over: Record<string, unknown> = {},
) => sampleManifest({ id, version, ...over });

/** An item row written by hand, as a record that something else left. */
function setItem(
  fake: FakeDynamo,
  id: string,
  fields: Record<string, AttributeValue | undefined>,
): void {
  fake.rows.set(`ITEM|${id}`, {
    pk: { S: "ITEM" },
    sk: { S: id },
    ...(Object.fromEntries(
      Object.entries(fields).filter(([, value]) => value !== undefined),
    ) as Record<string, AttributeValue>),
  });
}

describe("DynamoOwnerStore.putLiveItem", () => {
  it("makes a new item live: the record is the one the phone's index reads", async () => {
    const { store, study, fake } = setup();
    const m = manifest("a-1", 1);
    expect(await store.putLiveItem(m, at)).toEqual({ result: "live" });
    const row = fake.rows.get("ITEM|a-1");
    expect(JSON.parse(row?.manifest?.S ?? "")).toEqual(m);
    expect(row?.publishedAt?.S).toBe(at);
    expect(row?.version?.N).toBe("1");
    expect(row?.retired).toBeUndefined();
    expect(await study.listItems()).toEqual([{ manifest: m, publishedAt: at }]);
  });

  it("replaces the live version with a higher one, and the time is the new one", async () => {
    const { store, study } = setup();
    await store.putLiveItem(manifest("a-1", 1), at);
    const later = "2026-12-06T01:00:00.000Z";
    const v3 = manifest("a-1", 3, { title: "Version three" });
    expect(await store.putLiveItem(v3, later)).toEqual({ result: "live" });
    expect(await study.listItems()).toEqual([
      { manifest: v3, publishedAt: later },
    ]);
  });

  it.each([
    ["the same version", 2],
    ["a lower version", 1],
  ])(
    "refuses %s, says the stored version, and changes nothing",
    async (_n, version) => {
      const { store, fake } = setup();
      await store.putLiveItem(manifest("a-1", 2), at);
      const before = structuredClone(fake.rows.get("ITEM|a-1"));
      expect(
        await store.putLiveItem(
          manifest("a-1", version),
          "2026-12-07T00:00:00.000Z",
        ),
      ).toEqual({ result: "conflict", version: 2 });
      expect(fake.rows.get("ITEM|a-1")).toEqual(before);
    },
  );

  it("keeps each item on its own: a version of one does not stop another", async () => {
    const { store, study } = setup();
    await store.putLiveItem(manifest("a-1", 5), at);
    expect(await store.putLiveItem(manifest("b-1", 1), at)).toEqual({
      result: "live",
    });
    expect((await study.listItems()).map((i) => i.manifest.id).sort()).toEqual([
      "a-1",
      "b-1",
    ]);
  });

  it("makes a retired item live again when its version is higher", async () => {
    const { store, study, fake } = setup();
    await store.putLiveItem(manifest("a-1", 1), at);
    setItem(fake, "a-1", {
      ...fake.rows.get("ITEM|a-1"),
      retired: { BOOL: true },
      retiredAt: { S: "2026-12-05T02:00:00.000Z" },
    });
    expect(await study.listItems()).toEqual([]);
    expect(await store.putLiveItem(manifest("a-1", 2), at)).toEqual({
      result: "live",
    });
    expect((await study.listItems()).map((i) => i.manifest.version)).toEqual([
      2,
    ]);
    expect(fake.rows.get("ITEM|a-1")?.retired).toBeUndefined();
    expect((await store.readItem("a-1"))?.retiredAt).toBeNull();
  });

  it("leaves a retired item retired when the version is not higher", async () => {
    const { store, study, fake } = setup();
    await store.putLiveItem(manifest("a-1", 2), at);
    setItem(fake, "a-1", {
      ...fake.rows.get("ITEM|a-1"),
      retired: { BOOL: true },
      retiredAt: { S: "2026-12-05T02:00:00.000Z" },
    });
    expect(await store.putLiveItem(manifest("a-1", 2), at)).toEqual({
      result: "conflict",
      version: 2,
    });
    expect(await study.listItems()).toEqual([]);
  });

  it("lets exactly one of 10 puts of the same version win", async () => {
    const { store } = setup();
    const answers = await Promise.all(
      Array.from({ length: 10 }, () =>
        store.putLiveItem(manifest("a-1", 1), at),
      ),
    );
    expect(answers.filter((a) => a.result === "live")).toHaveLength(1);
    expect(answers.filter((a) => a.result === "conflict")).toHaveLength(9);
  });

  it("ends at the highest version when versions arrive at once, in any order", async () => {
    const { store } = setup();
    const order = [4, 1, 7, 3, 8, 2, 6, 5];
    await Promise.all(
      order.map((v) => store.putLiveItem(manifest("a-1", v), at)),
    );
    expect((await store.readItem("a-1"))?.manifest.version).toBe(8);
  });

  it("says the version of the manifest when the record has no version of its own, which is then never lower", async () => {
    const { store, fake } = setup();
    setItem(fake, "a-1", {
      manifest: { S: JSON.stringify(manifest("a-1", 1)) },
      publishedAt: { S: at },
    });
    expect(await store.putLiveItem(manifest("a-1", 2), at)).toEqual({
      result: "conflict",
      version: 1,
    });
  });

  it("is a StoreError when the table is down, and when the read that follows a refusal fails", async () => {
    const { store, fake } = setup();
    fake.failWith = new Error("down");
    await expect(store.putLiveItem(manifest("a-1"), at)).rejects.toBeInstanceOf(
      StoreError,
    );
    fake.failWith = undefined;
    await store.putLiveItem(manifest("a-1"), at);
    fake.failAfter = 1;
    await expect(store.putLiveItem(manifest("a-1"), at)).rejects.toBeInstanceOf(
      StoreError,
    );
  });

  it("writes nothing when the table fails", async () => {
    const { store, fake } = setup();
    fake.failWith = new Error("down");
    await store.putLiveItem(manifest("a-1"), at).catch(() => undefined);
    fake.failWith = undefined;
    expect(fake.rows.has("ITEM|a-1")).toBe(false);
  });
});

describe("DynamoOwnerStore.readItem", () => {
  it("is undefined for an item that is not there", async () => {
    const { store } = setup();
    expect(await store.readItem("a-1")).toBeUndefined();
  });

  it("gives the live record, with no retirement", async () => {
    const { store } = setup();
    const m = manifest("a-1", 2);
    await store.putLiveItem(m, at);
    expect(await store.readItem("a-1")).toEqual({
      manifest: m,
      publishedAt: at,
      retiredAt: null,
    });
  });

  it("gives a retired record with the time it was retired", async () => {
    const { store, fake } = setup();
    await store.putLiveItem(manifest("a-1", 1), at);
    setItem(fake, "a-1", {
      ...fake.rows.get("ITEM|a-1"),
      retired: { BOOL: true },
      retiredAt: { S: "2026-12-05T02:00:00.000Z" },
    });
    expect((await store.readItem("a-1"))?.retiredAt).toBe(
      "2026-12-05T02:00:00.000Z",
    );
  });

  it("takes the time it was published as the time it was retired, for a record that says only that it is retired", async () => {
    const { store, fake } = setup();
    setItem(fake, "a-1", {
      manifest: { S: JSON.stringify(manifest("a-1", 1)) },
      publishedAt: { S: at },
      retired: { BOOL: true },
    });
    expect((await store.readItem("a-1"))?.retiredAt).toBe(at);
  });

  it.each([
    ["a manifest that is not JSON", { manifest: { S: "{oops" } }],
    ["a manifest that fails the schema", { manifest: { S: '{"id":"a-1"}' } }],
    [
      "a manifest of another id",
      { manifest: { S: JSON.stringify(sampleManifest({ id: "zzz" })) } },
    ],
    ["a time that is not a time", { publishedAt: { S: "yesterday" } }],
    ["no time", { publishedAt: undefined }],
  ])("is undefined and logged by id for %s", async (_name, over) => {
    const { store, fake, log } = setup();
    setItem(fake, "a-1", {
      manifest: { S: JSON.stringify(manifest("a-1", 1)) },
      publishedAt: { S: at },
      ...over,
    });
    expect(await store.readItem("a-1")).toBeUndefined();
    expect(log).toHaveBeenCalledOnce();
    expect(String(log.mock.calls[0]?.[0])).toContain("a-1");
  });

  it("reads consistently, and is a StoreError when the table is down", async () => {
    const { store, fake } = setup();
    await store.readItem("a-1");
    expect(fake.sent).toEqual(["GetItemCommand"]);
    fake.failWith = new Error("down");
    await expect(store.readItem("a-1")).rejects.toBeInstanceOf(StoreError);
  });
});

describe("DynamoOwnerStore.listAllItems", () => {
  it("is empty before anything is published", async () => {
    const { store } = setup();
    expect(await store.listAllItems()).toEqual([]);
  });

  it("lists live and retired items, each with its manifest and times", async () => {
    const { store, fake } = setup();
    await store.putLiveItem(manifest("a-1", 1), at);
    await store.putLiveItem(manifest("b-1", 3), "2026-12-06T00:00:00.000Z");
    setItem(fake, "b-1", {
      ...fake.rows.get("ITEM|b-1"),
      retired: { BOOL: true },
      retiredAt: { S: "2026-12-07T00:00:00.000Z" },
    });
    const items = await store.listAllItems();
    expect(items.map((i) => i.manifest.id).sort()).toEqual(["a-1", "b-1"]);
    expect(items.find((i) => i.manifest.id === "a-1")).toEqual({
      manifest: manifest("a-1", 1),
      publishedAt: at,
      retiredAt: null,
    });
    expect(items.find((i) => i.manifest.id === "b-1")?.retiredAt).toBe(
      "2026-12-07T00:00:00.000Z",
    );
  });

  it("reads every page of items, and nothing but items", async () => {
    const { store, fake } = setup();
    for (let n = 0; n < 12; n++) {
      await store.putLiveItem(manifest(`item-${String(n)}`, 1), at);
    }
    setItem(fake, "x", {});
    fake.rows.set("TOPICS|revision", {
      pk: { S: "TOPICS" },
      sk: { S: "revision" },
    });
    fake.pageSize = 5;
    const items = await store.listAllItems();
    expect(items).toHaveLength(12);
    expect(
      fake.sent.filter((name) => name === "QueryCommand").length,
    ).toBeGreaterThan(2);
  });

  it("leaves out a damaged record, logs its id, and lists the rest", async () => {
    const { store, fake, log } = setup();
    await store.putLiveItem(manifest("a-1", 1), at);
    setItem(fake, "broken", {
      manifest: { S: "{oops" },
      publishedAt: { S: at },
    });
    expect((await store.listAllItems()).map((i) => i.manifest.id)).toEqual([
      "a-1",
    ]);
    expect(String(log.mock.calls[0]?.[0])).toContain("broken");
  });

  it("is a StoreError when the table is down, and when it fails on a later page", async () => {
    const { store, fake } = setup();
    for (let n = 0; n < 6; n++) {
      await store.putLiveItem(manifest(`item-${String(n)}`, 1), at);
    }
    fake.failWith = new Error("down");
    await expect(store.listAllItems()).rejects.toBeInstanceOf(StoreError);
    fake.failWith = undefined;
    fake.pageSize = 2;
    fake.failAfter = 1;
    await expect(store.listAllItems()).rejects.toBeInstanceOf(StoreError);
  });
});
