import { describe, expect, it, vi } from "vitest";
import { DynamoStore } from "./dynamo-store";
import { StoreError, type StudyStore } from "./store";
import { FakeDynamo } from "./testing/fake-dynamo";
import { sampleEntry, sampleManifest } from "./testing/sample";

const table = "study-site";

function setup() {
  const fake = new FakeDynamo(table);
  const log = vi.fn();
  const store: StudyStore = new DynamoStore(fake, table, log);
  return { fake, store, log };
}

/** The feed item as the owner API will write it. */
function setFeed(fake: FakeDynamo, version: number, entries: unknown): void {
  fake.rows.set("FEED|current", {
    pk: { S: "FEED" },
    sk: { S: "current" },
    version: { N: String(version) },
    entries: {
      S: typeof entries === "string" ? entries : JSON.stringify(entries),
    },
  });
}

/** An item as the owner API will write it on publish. */
function setItem(
  fake: FakeDynamo,
  id: string,
  over: Record<string, unknown> = {},
): void {
  const fields: Record<string, unknown> = {
    manifest: JSON.stringify(sampleManifest({ id })),
    publishedAt: "2026-12-04T08:00:00.000Z",
    ...over,
  };
  fake.rows.set(`ITEM|${id}`, {
    pk: { S: "ITEM" },
    sk: { S: id },
    ...Object.fromEntries(
      Object.entries(fields).flatMap(([name, value]) =>
        value === undefined
          ? []
          : [
              [
                name,
                typeof value === "boolean"
                  ? { BOOL: value }
                  : { S: value as string },
              ],
            ],
      ),
    ),
  });
}

describe("DynamoStore.readFeed", () => {
  it("is version 0 with no entries when no feed has been set", async () => {
    const { fake, store } = setup();
    expect(await store.readFeed()).toEqual({ version: 0, entries: [] });
    expect(fake.sent).toEqual(["GetItemCommand"]);
  });

  it("reads the feed that was set, in order, with its version", async () => {
    const { fake, store } = setup();
    const entries = [sampleEntry("b-1", 1), sampleEntry("a-1", 2)];
    setFeed(fake, 41, entries);
    expect(await store.readFeed()).toEqual({ version: 41, entries });
  });

  it("reads a feed that was set empty", async () => {
    const { fake, store } = setup();
    setFeed(fake, 7, []);
    expect(await store.readFeed()).toEqual({ version: 7, entries: [] });
  });

  it("ignores the item that holds the time of the last fetch", async () => {
    const { fake, store } = setup();
    setFeed(fake, 3, []);
    await store.recordFetch("2026-12-04T09:00:00.000Z");
    expect(await store.readFeed()).toEqual({ version: 3, entries: [] });
  });

  it.each([
    ["entries that are not JSON", "{oops"],
    ["entries that are not a list", '{"a":1}'],
    [
      "entries with the same rank twice",
      [sampleEntry("a-1", 1), sampleEntry("b-1", 1)],
    ],
    ["an entry that is not valid", [{ item: "a-1" }]],
  ])(
    "throws a plain error, not a StoreError, for %s",
    async (_name, entries) => {
      const { fake, store } = setup();
      setFeed(fake, 2, entries);
      const error = await store.readFeed().catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(Error);
      expect(error).not.toBeInstanceOf(StoreError);
    },
  );

  it.each([["-1"], ["1.5"], ["abc"]])(
    "throws a plain error for a version of %s",
    async (version) => {
      const { fake, store } = setup();
      setFeed(fake, 0, []);
      fake.rows.set("FEED|current", {
        pk: { S: "FEED" },
        sk: { S: "current" },
        version: { N: version },
        entries: { S: "[]" },
      });
      const error = await store.readFeed().catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(Error);
      expect(error).not.toBeInstanceOf(StoreError);
    },
  );

  it("throws a plain error for a feed with no version or no entries", async () => {
    const { fake, store } = setup();
    fake.rows.set("FEED|current", { pk: { S: "FEED" }, sk: { S: "current" } });
    await expect(store.readFeed()).rejects.not.toBeInstanceOf(StoreError);
    await expect(store.readFeed()).rejects.toBeInstanceOf(Error);
  });

  it("does not put the stored text in the error", async () => {
    const { fake, store } = setup();
    setFeed(fake, 2, "secret-text{");
    const error = await store.readFeed().catch((caught: unknown) => caught);
    expect((error as Error).message).not.toContain("secret-text");
  });
});

describe("DynamoStore.recordFetch", () => {
  it("writes the time of the fetch to FEED fetched", async () => {
    const { fake, store } = setup();
    await store.recordFetch("2026-12-04T09:00:00.000Z");
    expect(fake.rows.get("FEED|fetched")).toEqual({
      pk: { S: "FEED" },
      sk: { S: "fetched" },
      fetchedAt: { S: "2026-12-04T09:00:00.000Z" },
    });
  });

  it("keeps the latest of the times it was given, whatever order they arrive in", async () => {
    const { fake, store } = setup();
    await store.recordFetch("2026-12-04T09:00:00.000Z");
    await store.recordFetch("2026-12-04T10:00:00.000Z");
    await store.recordFetch("2026-12-04T09:30:00.000Z");
    await store.recordFetch("2026-12-04T10:00:00.000Z");
    expect(fake.rows.get("FEED|fetched")?.fetchedAt).toEqual({
      S: "2026-12-04T10:00:00.000Z",
    });
  });

  it("never touches the feed item, so it cannot race with the owner setting the feed", async () => {
    const { fake, store } = setup();
    setFeed(fake, 5, []);
    const before = structuredClone(fake.rows.get("FEED|current"));
    await store.recordFetch("2026-12-04T09:00:00.000Z");
    expect(fake.rows.get("FEED|current")).toEqual(before);
    expect(fake.sent).toEqual(["PutItemCommand"]);
  });
});

describe("DynamoStore.listItems", () => {
  it("is an empty list when nothing has been published", async () => {
    const { store } = setup();
    expect(await store.listItems()).toEqual([]);
  });

  it("lists each item with its manifest and the time it was published", async () => {
    const { fake, store } = setup();
    setItem(fake, "a-1");
    setItem(fake, "b-1", { publishedAt: "2026-12-05T08:00:00.000Z" });
    expect(await store.listItems()).toEqual([
      {
        manifest: sampleManifest({ id: "a-1" }),
        publishedAt: "2026-12-04T08:00:00.000Z",
      },
      {
        manifest: sampleManifest({ id: "b-1" }),
        publishedAt: "2026-12-05T08:00:00.000Z",
      },
    ]);
  });

  it("leaves out an item that is retired, and keeps one that is not", async () => {
    const { fake, store, log } = setup();
    setItem(fake, "a-1", { retired: true });
    setItem(fake, "b-1", { retired: false });
    setItem(fake, "c-1");
    expect((await store.listItems()).map((item) => item.manifest.id)).toEqual([
      "b-1",
      "c-1",
    ]);
    expect(log).not.toHaveBeenCalled();
  });

  it("does not list what else the table holds", async () => {
    const { fake, store } = setup();
    setItem(fake, "a-1");
    setFeed(fake, 1, []);
    fake.rows.set("TRY|all#1", { pk: { S: "TRY" }, sk: { S: "all#1" } });
    expect(await store.listItems()).toHaveLength(1);
  });

  it("reads every page, also when the last full page is followed by an empty one", async () => {
    for (const count of [5, 6]) {
      const { fake, store } = setup();
      fake.pageSize = 2;
      for (let n = 0; n < count; n++) {
        setItem(fake, `item-${String(n)}`);
      }
      expect(await store.listItems()).toHaveLength(count);
    }
  });

  it.each([
    ["a manifest that is not JSON", { manifest: "{oops" }],
    [
      "a manifest that is not valid",
      { manifest: JSON.stringify({ id: "bad-1" }) },
    ],
    ["no manifest", { manifest: undefined }],
    [
      "a manifest of another id",
      { manifest: JSON.stringify(sampleManifest({ id: "other-1" })) },
    ],
    ["no publishedAt", { publishedAt: undefined }],
    ["a publishedAt that is not a UTC time", { publishedAt: "yesterday" }],
  ])("leaves out an item with %s, and logs its id", async (_name, over) => {
    const { fake, store, log } = setup();
    setItem(fake, "bad-1", over);
    setItem(fake, "good-1");
    expect((await store.listItems()).map((item) => item.manifest.id)).toEqual([
      "good-1",
    ]);
    expect(log).toHaveBeenCalledOnce();
    expect(String(log.mock.calls[0]?.[0])).toContain("bad-1");
  });

  it("does not put what is stored in an item in the log's message", async () => {
    const { fake, store, log } = setup();
    setItem(fake, "bad-1", { manifest: "secret-text{" });
    await store.listItems();
    expect(String(log.mock.calls[0]?.[0])).not.toContain("secret-text");
  });
});

describe("DynamoStore when the table fails", () => {
  const fault = Object.assign(new Error("connect ECONNREFUSED"), {
    code: "ECONNREFUSED",
  });

  it.each([
    ["readFeed", (store: StudyStore) => store.readFeed()],
    [
      "recordFetch",
      (store: StudyStore) => store.recordFetch("2026-12-04T09:00:00.000Z"),
    ],
    ["listItems", (store: StudyStore) => store.listItems()],
  ])("is a StoreError in %s, with the cause kept", async (_name, call) => {
    const { fake, store } = setup();
    fake.failWith = fault;
    const error = await call(store).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(StoreError);
    expect((error as StoreError).cause).toBe(fault);
  });

  it("is a StoreError, not a part of the list, when a later page fails", async () => {
    const { fake, store } = setup();
    fake.pageSize = 2;
    for (let n = 0; n < 5; n++) {
      setItem(fake, `item-${String(n)}`);
    }
    fake.failAfter = 1;
    await expect(store.listItems()).rejects.toBeInstanceOf(StoreError);
  });

  it("is a StoreError when a fetch is refused for a reason other than an older time", async () => {
    const { fake, store } = setup();
    fake.failWith = Object.assign(new Error("not allowed"), {
      name: "AccessDeniedException",
    });
    await expect(
      store.recordFetch("2026-12-04T09:00:00.000Z"),
    ).rejects.toBeInstanceOf(StoreError);
  });

  it("works again when the table is back", async () => {
    const { fake, store } = setup();
    fake.failWith = fault;
    await expect(store.readFeed()).rejects.toBeInstanceOf(StoreError);
    fake.failWith = undefined;
    expect(await store.readFeed()).toEqual({ version: 0, entries: [] });
  });
});
