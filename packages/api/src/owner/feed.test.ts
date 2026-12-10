import { feedSchema } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { breakTable, now, ownerWorld } from "../testing/owner-world";
import { sampleEntry } from "../testing/sample";
import { getOwnerFeed } from "./feed";

const getFeed = (w: ReturnType<typeof ownerWorld>) => getOwnerFeed(w.deps);

describe("GET /api/owner/feed", () => {
  it("is version 0 with no entries and no fetch before a feed is set", async () => {
    const w = ownerWorld();
    const answer = await getFeed(w);
    expect(answer.status).toBe(200);
    expect(feedSchema.parse(answer.body)).toEqual({
      version: 0,
      entries: [],
      lastFetchedAt: null,
    });
  });

  it("answers the feed as it was set, with its version and the time a phone last fetched it", async () => {
    const w = ownerWorld();
    const entries = [sampleEntry("a-1", 1), sampleEntry("b-1", 2)];
    await w.store.setFeed(0, entries, now.toISOString());
    await w.study.recordFetch("2026-12-12T05:00:00.000Z");
    const answer = await getFeed(w);
    expect(feedSchema.parse(answer.body)).toEqual({
      version: 1,
      entries: entries,
      lastFetchedAt: "2026-12-12T05:00:00.000Z",
    });
  });

  it("records no fetch, however often it is read", async () => {
    const w = ownerWorld();
    for (let n = 0; n < 3; n++) {
      await getFeed(w);
    }
    expect(w.fake.rows.has("FEED|fetched")).toBe(false);
    await w.study.recordFetch("2026-12-12T05:00:00.000Z");
    await getFeed(w);
    expect(w.fake.rows.get("FEED|fetched")?.fetchedAt?.S).toBe(
      "2026-12-12T05:00:00.000Z",
    );
  });

  it("is a 503, logged and saying nothing of the fault, when the table is down", async () => {
    const w = ownerWorld();
    breakTable(w.fake);
    const answer = await getFeed(w);
    expect(answer.status).toBe(503);
    expect(JSON.stringify(answer.body)).not.toContain("ECONNREFUSED");
    expect(w.log).toHaveBeenCalledOnce();
  });

  it("leaves a feed that is damaged to be a plain 500 up the line", async () => {
    const w = ownerWorld();
    w.fake.rows.set("FEED|current", {
      pk: { S: "FEED" },
      sk: { S: "current" },
      version: { N: "2" },
      entries: { S: "{oops" },
    });
    await expect(getFeed(w)).rejects.toThrow("damaged");
  });
});
