import { itemsIndexSchema, type ItemsIndex } from "@joes-learning-app/schema";
import { describe, expect, it, vi } from "vitest";
import { DynamoStore } from "./dynamo-store";
import { getItems } from "./items";
import { FakeDynamo } from "./testing/fake-dynamo";
import { sampleManifest } from "./testing/sample";

const table = "study-site";

function setup() {
  const fake = new FakeDynamo(table);
  const log = vi.fn();
  const store = new DynamoStore(fake, table, log);
  return { fake, log, get: () => getItems({ store, log }) };
}

/** An item as the owner API will write it on publish. */
function setItem(
  fake: FakeDynamo,
  id: string,
  publishedAt = "2026-12-04T08:00:00.000Z",
  retired?: boolean,
): void {
  fake.rows.set(`ITEM|${id}`, {
    pk: { S: "ITEM" },
    sk: { S: id },
    manifest: { S: JSON.stringify(sampleManifest({ id })) },
    publishedAt: { S: publishedAt },
    ...(retired === undefined ? {} : { retired: { BOOL: retired } }),
  });
}

const idsOf = (body: Record<string, unknown>) =>
  (body as ItemsIndex).items.map((item) => item.manifest.id);

describe("GET /api/items", () => {
  it("answers an empty index when nothing has been published", async () => {
    const { get } = setup();
    const answer = await get();
    expect([answer.status, answer.body]).toEqual([200, { items: [] }]);
  });

  it("answers each item as its manifest and the time it was published", async () => {
    const { fake, get } = setup();
    setItem(fake, "a-1", "2026-12-05T08:00:00.000Z");
    expect((await get()).body).toEqual({
      items: [
        {
          manifest: sampleManifest({ id: "a-1" }),
          publishedAt: "2026-12-05T08:00:00.000Z",
        },
      ],
    });
  });

  it("answers in the shape the schema defines", async () => {
    const { fake, get } = setup();
    setItem(fake, "a-1");
    expect(itemsIndexSchema.safeParse((await get()).body).success).toBe(true);
  });

  it("lists the items by the time they were published, and then by id", async () => {
    const { fake, get } = setup();
    setItem(fake, "c-1", "2026-12-04T08:00:00.000Z");
    setItem(fake, "a-1", "2026-12-06T08:00:00.000Z");
    setItem(fake, "b-2", "2026-12-05T08:00:00.000Z");
    setItem(fake, "b-1", "2026-12-05T08:00:00.000Z");
    expect(idsOf((await get()).body)).toEqual(["c-1", "b-1", "b-2", "a-1"]);
  });

  it("orders by the moment, not by the text, when times have different precision", async () => {
    const { fake, get } = setup();
    setItem(fake, "a-1", "2026-12-04T08:00:00.500Z");
    setItem(fake, "b-1", "2026-12-04T08:00:00Z");
    expect(idsOf((await get()).body)).toEqual(["b-1", "a-1"]);
  });

  it("lists every item when they come in two pages", async () => {
    const { fake, get } = setup();
    fake.pageSize = 2;
    for (const id of ["e-1", "d-1", "c-1", "b-1", "a-1"]) {
      setItem(
        fake,
        id,
        `2026-12-0${String(id.charCodeAt(0) - 96)}T08:00:00.000Z`,
      );
    }
    expect(idsOf((await get()).body)).toEqual([
      "a-1",
      "b-1",
      "c-1",
      "d-1",
      "e-1",
    ]);
    expect(fake.sent.filter((name) => name === "QueryCommand")).toHaveLength(3);
  });

  it("leaves out an item that is retired, and keeps one that is not", async () => {
    const { fake, get } = setup();
    setItem(fake, "a-1", undefined, true);
    setItem(fake, "b-1", undefined, false);
    setItem(fake, "c-1");
    expect(idsOf((await get()).body)).toEqual(["b-1", "c-1"]);
  });

  it("leaves out an item that is damaged, logs its id, and still answers the rest", async () => {
    const { fake, get, log } = setup();
    setItem(fake, "good-1");
    fake.rows.set("ITEM|bad-1", {
      pk: { S: "ITEM" },
      sk: { S: "bad-1" },
      manifest: { S: "{oops" },
      publishedAt: { S: "2026-12-04T08:00:00.000Z" },
    });
    const answer = await get();
    expect(answer.status).toBe(200);
    expect(idsOf(answer.body)).toEqual(["good-1"]);
    expect(String(log.mock.calls[0]?.[0])).toContain("bad-1");
  });

  it("does not list a feed or an event as an item", async () => {
    const { fake, get } = setup();
    setItem(fake, "a-1");
    fake.rows.set("FEED|current", {
      pk: { S: "FEED" },
      sk: { S: "current" },
      version: { N: "1" },
      entries: { S: "[]" },
    });
    expect(idsOf((await get()).body)).toEqual(["a-1"]);
  });
});

describe("GET /api/items when the store fails", () => {
  const down = Object.assign(new Error("connect ECONNREFUSED"), {
    code: "ECONNREFUSED",
  });

  it("is a 503 when the store is down, and says nothing of the fault", async () => {
    const { fake, get, log } = setup();
    fake.failWith = down;
    const answer = await get();
    expect(answer.status).toBe(503);
    expect(JSON.stringify(answer.body)).not.toContain("ECONNREFUSED");
    expect(log).toHaveBeenCalledOnce();
  });

  it("is a 503, and not a short list, when a later page fails", async () => {
    const { fake, get } = setup();
    fake.pageSize = 2;
    for (const id of ["a-1", "b-1", "c-1", "d-1", "e-1"]) {
      setItem(fake, id);
    }
    fake.failAfter = 1;
    const answer = await get();
    expect(answer.status).toBe(503);
    expect(answer.body).not.toHaveProperty("items");
  });

  it("works again when the store is back", async () => {
    const { fake, get } = setup();
    fake.failWith = down;
    await get();
    fake.failWith = undefined;
    expect((await get()).status).toBe(200);
  });
});
