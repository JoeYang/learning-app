import { feedSchema, type Feed } from "@joes-learning-app/schema";
import { describe, expect, it, vi } from "vitest";
import { DynamoStore } from "./dynamo-store";
import { getFeed } from "./feed";
import { FakeDynamo } from "./testing/fake-dynamo";
import { sampleEntry } from "./testing/sample";

const table = "study-site";
const first = new Date("2026-12-04T09:00:00.000Z");

function setup(now: () => Date = () => first) {
  const fake = new FakeDynamo(table);
  const store = new DynamoStore(fake, table);
  const log = vi.fn();
  return { fake, log, get: () => getFeed({ store, now, log }) };
}

/** The feed item as the owner API will write it. */
function setFeed(fake: FakeDynamo, version: number, entries: unknown): void {
  fake.rows.set("FEED|current", {
    pk: { S: "FEED" },
    sk: { S: "current" },
    version: { N: String(version) },
    entries: { S: JSON.stringify(entries) },
  });
}

describe("GET /api/feed", () => {
  it("is version 0 with no entries before a feed is set, and says it was fetched now", async () => {
    const { get } = setup();
    const answer = await get();
    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({
      version: 0,
      entries: [],
      lastFetchedAt: "2026-12-04T09:00:00.000Z",
    });
  });

  it("answers the feed that was set, with its version and its entries in order", async () => {
    const { fake, get } = setup();
    const entries = [sampleEntry("b-1", 1), sampleEntry("a-1", 2)];
    setFeed(fake, 41, entries);
    const answer = await get();
    expect(answer.body).toEqual({
      version: 41,
      entries,
      lastFetchedAt: "2026-12-04T09:00:00.000Z",
    });
  });

  it("answers in the shape the schema defines", async () => {
    const { fake, get } = setup();
    setFeed(fake, 2, [sampleEntry("a-1", 1)]);
    const feed: Feed = feedSchema.parse((await get()).body);
    expect(feed.entries).toHaveLength(1);
  });

  it("records the time of the fetch", async () => {
    const { fake, get } = setup();
    await get();
    expect(fake.rows.get("FEED|fetched")?.fetchedAt).toEqual({
      S: "2026-12-04T09:00:00.000Z",
    });
  });

  it("records each fetch: two fetches leave the later time, and each answer has its own", async () => {
    let n = 0;
    const { fake, get } = setup(
      () => new Date(first.getTime() + 3_600_000 * n++),
    );
    const one = await get();
    const two = await get();
    expect(one.body.lastFetchedAt).toBe("2026-12-04T09:00:00.000Z");
    expect(two.body.lastFetchedAt).toBe("2026-12-04T10:00:00.000Z");
    expect(fake.rows.get("FEED|fetched")?.fetchedAt).toEqual({
      S: "2026-12-04T10:00:00.000Z",
    });
  });

  it("records the fetch before it reads the feed, and reads the clock once", async () => {
    let calls = 0;
    const { fake, get } = setup(() => {
      calls += 1;
      return first;
    });
    await get();
    expect(calls).toBe(1);
    expect(fake.sent).toEqual(["PutItemCommand", "GetItemCommand"]);
  });

  it("never changes the feed itself", async () => {
    const { fake, get } = setup();
    setFeed(fake, 5, [sampleEntry("a-1", 1)]);
    const before = structuredClone(fake.rows.get("FEED|current"));
    await get();
    expect(fake.rows.get("FEED|current")).toEqual(before);
  });
});

describe("GET /api/feed when the store fails", () => {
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

  it("is a 503 when the fetch was recorded but the feed cannot be read", async () => {
    const { fake, get } = setup();
    fake.failAfter = 1;
    expect((await get()).status).toBe(503);
  });

  it("works again when the store is back", async () => {
    const { fake, get } = setup();
    fake.failWith = down;
    await get();
    fake.failWith = undefined;
    expect((await get()).status).toBe(200);
  });

  it("does not turn a damaged feed into a 503: the fault goes up to be a 500", async () => {
    const { fake, get } = setup();
    fake.rows.set("FEED|current", {
      pk: { S: "FEED" },
      sk: { S: "current" },
      version: { N: "2" },
      entries: { S: "{oops" },
    });
    await expect(get()).rejects.toThrow(/damaged/);
  });
});
