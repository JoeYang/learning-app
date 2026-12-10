import { describe, expect, it, vi } from "vitest";
import { DynamoStore } from "./dynamo-store";
import { StoreError, type StudyStore } from "./store";
import { FakeDynamo } from "./testing/fake-dynamo";
import { sampleManifest } from "./testing/sample";

const table = "study-site";

function setup() {
  const fake = new FakeDynamo(table);
  const log = vi.fn();
  const store: StudyStore = new DynamoStore(fake, table, log);
  return { fake, store, log };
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
    ["listItems", (store: StudyStore) => store.listItems()],
    ["listTopics", (store: StudyStore) => store.listTopics()],
    ["listProgress", (store: StudyStore) => store.listProgress()],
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

  it("works again when the table is back", async () => {
    const { fake, store } = setup();
    fake.failWith = fault;
    await expect(store.listItems()).rejects.toBeInstanceOf(StoreError);
    fake.failWith = undefined;
    expect(await store.listItems()).toEqual([]);
  });
});
