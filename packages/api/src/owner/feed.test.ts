import {
  feedSchema,
  setFeedAnswerSchema,
  type Manifest,
} from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import {
  breakTable,
  now,
  ownerRequest,
  ownerWorld,
} from "../testing/owner-world";
import { sampleManifest } from "../testing/sample";
import { getOwnerFeed, setOwnerFeed } from "./feed";

const published = "2026-12-04T08:00:00.000Z";

/** A deck that has questions with these ids. */
function withQuestions(id: string, questions: string[]): Manifest {
  return sampleManifest({
    id,
    questions: questions.map((q) => ({
      id: q,
      prompt: `Question ${q}?`,
      options: ["yes", "no"],
      answer: 0,
      why: "Because.",
    })),
  });
}

const card = (
  item: string,
  rank: number,
  warmup: [string, string][] = [],
  over: Record<string, unknown> = {},
) => ({
  item,
  rank,
  why: `You are due for ${item}.`,
  warmup: warmup.map(([from, q]) => ({ item: from, q })),
  ...over,
});

async function world() {
  const w = ownerWorld();
  await w.store.putLiveItem(withQuestions("a-1", ["a-q1", "a-q2"]), published);
  await w.store.putLiveItem(withQuestions("b-1", ["b-q1"]), published);
  await w.store.putLiveItem(sampleManifest({ id: "c-1" }), published);
  return w;
}

type World = ReturnType<typeof ownerWorld>;

async function setFeed(w: World, body: Record<string, unknown>) {
  return setOwnerFeed(
    ownerRequest("POST", "/api/owner/feed", { body }),
    w.deps,
  );
}

const getFeed = (w: World) => getOwnerFeed(w.deps);

describe("GET /api/owner/feed", () => {
  it("is version 0 with no entries and no fetch before a feed is set", async () => {
    const w = await world();
    const answer = await getFeed(w);
    expect(answer.status).toBe(200);
    expect(feedSchema.parse(answer.body)).toEqual({
      version: 0,
      entries: [],
      lastFetchedAt: null,
    });
  });

  it("answers the feed as it was set, with its version and the time a phone last fetched it", async () => {
    const w = await world();
    const entries = [card("a-1", 1), card("b-1", 2)];
    await setFeed(w, { version: 0, entries });
    await w.study.recordFetch("2026-12-12T05:00:00.000Z");
    const answer = await getFeed(w);
    expect(feedSchema.parse(answer.body)).toEqual({
      version: 1,
      entries: entries,
      lastFetchedAt: "2026-12-12T05:00:00.000Z",
    });
  });

  it("records no fetch, however often it is read", async () => {
    const w = await world();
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
    const w = await world();
    breakTable(w.fake);
    const answer = await getFeed(w);
    expect(answer.status).toBe(503);
    expect(JSON.stringify(answer.body)).not.toContain("ECONNREFUSED");
    expect(w.log).toHaveBeenCalledOnce();
  });

  it("leaves a feed that is damaged to be a plain 500 up the line", async () => {
    const w = await world();
    w.fake.rows.set("FEED|current", {
      pk: { S: "FEED" },
      sk: { S: "current" },
      version: { N: "2" },
      entries: { S: "{oops" },
    });
    await expect(getFeed(w)).rejects.toThrow("damaged");
  });
});

describe("POST /api/owner/feed", () => {
  it("sets the first feed at version 1, which the phone then reads", async () => {
    const w = await world();
    const entries = [card("a-1", 1), card("b-1", 2, [["a-1", "a-q1"]])];
    const answer = await setFeed(w, { version: 0, entries });
    expect(answer.status).toBe(200);
    expect(setFeedAnswerSchema.parse(answer.body)).toEqual({ version: 1 });
    expect(await w.study.readFeed()).toEqual({
      version: 1,
      entries: entries,
    });
  });

  it("sets the next feed one above the version that was read, and writes the time of the request", async () => {
    const w = await world();
    await setFeed(w, { version: 0, entries: [card("a-1", 1)] });
    const answer = await setFeed(w, { version: 1, entries: [card("b-1", 1)] });
    expect(answer.body).toEqual({ version: 2 });
    expect(w.fake.rows.get("FEED|current")?.updatedAt?.S).toBe(
      now.toISOString(),
    );
  });

  it("sets an empty feed, also when nothing is published", async () => {
    const w = ownerWorld();
    expect((await setFeed(w, { version: 0, entries: [] })).status).toBe(200);
    expect((await w.study.readFeed()).entries).toEqual([]);
  });

  it("refuses a version that is old with a 409 that says the current one, and keeps the feed", async () => {
    const w = await world();
    await setFeed(w, { version: 0, entries: [card("a-1", 1)] });
    await setFeed(w, { version: 1, entries: [card("a-1", 1), card("b-1", 2)] });
    const before = structuredClone(w.fake.rows.get("FEED|current"));
    const answer = await setFeed(w, { version: 1, entries: [card("c-1", 1)] });
    expect(answer.status).toBe(409);
    expect(answer.body).toMatchObject({ version: 2 });
    expect(JSON.stringify(answer.body)).toContain("read the feed again");
    expect(w.fake.rows.get("FEED|current")).toEqual(before);
  });

  it("refuses version 0 once a feed is set, and a version ahead of the feed", async () => {
    const w = await world();
    await setFeed(w, { version: 0, entries: [card("a-1", 1)] });
    for (const version of [0, 7]) {
      const answer = await setFeed(w, { version, entries: [] });
      expect(answer.status).toBe(409);
      expect(answer.body).toMatchObject({ version: 1 });
    }
  });

  it("lets exactly one of two sets that read the same version win", async () => {
    const w = await world();
    await setFeed(w, { version: 0, entries: [card("a-1", 1)] });
    const answers = await Promise.all([
      setFeed(w, { version: 1, entries: [card("a-1", 1), card("b-1", 2)] }),
      setFeed(w, { version: 1, entries: [card("c-1", 1)] }),
    ]);
    expect(answers.map((a) => a.status).sort()).toEqual([200, 409]);
    expect((await w.study.readFeed()).version).toBe(2);
  });
});
