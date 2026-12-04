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

describe("POST /api/owner/feed: what it refuses", () => {
  it("names each entry and each warm-up that is not a live item or not a question of its item", async () => {
    const w = await world();
    await w.store.putLiveItem(sampleManifest({ id: "old-1" }), published);
    await w.store.retireItem("old-1", published);
    const answer = await setFeed(w, {
      version: 0,
      entries: [
        card("nope-1", 1),
        card("old-1", 2),
        card("a-1", 3, [
          ["b-1", "b-q1"],
          ["ghost-1", "x-q1"],
          ["b-1", "a-q1"],
          ["c-1", "c-q1"],
        ]),
      ],
    });
    expect(answer.status).toBe(400);
    expect(answer.body.problems).toEqual([
      'entries.0.item: no live item "nope-1"',
      'entries.1.item: no live item "old-1"',
      'entries.2.warmup.1.item: no live item "ghost-1"',
      'entries.2.warmup.2.q: "a-q1" is not a question of "b-1"',
      'entries.2.warmup.3.q: "c-q1" is not a question of "c-1"',
    ]);
    expect(String(answer.body.error)).toContain("5 problems");
    expect((await w.study.readFeed()).version).toBe(0);
  });

  it("says a single problem in the singular", async () => {
    const w = await world();
    const answer = await setFeed(w, { version: 0, entries: [card("zz-1", 1)] });
    expect(answer.status).toBe(400);
    expect(String(answer.body.error)).toContain("1 problem;");
  });

  it("lists at most 20 problems and says how many more there were", async () => {
    const w = await world();
    const entries = Array.from({ length: 30 }, (_, n) =>
      card(`ghost-${String(n)}`, n + 1),
    );
    const answer = await setFeed(w, { version: 0, entries });
    const problems = answer.body.problems as string[];
    expect(problems).toHaveLength(21);
    expect(problems[20]).toBe("and 10 more");
  });

  it("checks the items before it looks at the version: a bad feed is a 400 even when its version is old", async () => {
    const w = await world();
    await setFeed(w, { version: 0, entries: [card("a-1", 1)] });
    const answer = await setFeed(w, { version: 0, entries: [card("zz-1", 1)] });
    expect(answer.status).toBe(400);
  });

  it.each([
    ["no version", { entries: [] }, "version"],
    [
      "a version that is not a whole number",
      { version: 1.5, entries: [] },
      "version",
    ],
    ["a negative version", { version: -1, entries: [] }, "version"],
    ["a version that is text", { version: "1", entries: [] }, "version"],
    ["no entries", { version: 0 }, "entries"],
    ["entries that are not a list", { version: 0, entries: {} }, "entries"],
    [
      "two entries with one rank",
      { version: 0, entries: [card("a-1", 1), card("b-1", 1)] },
      "entries",
    ],
    [
      "two entries of one item",
      { version: 0, entries: [card("a-1", 1), card("a-1", 2)] },
      "entries",
    ],
    [
      "a warm-up from the entry's own item",
      { version: 0, entries: [card("a-1", 1, [["a-1", "a-q1"]])] },
      "warmup",
    ],
    [
      "a reason that is blank",
      { version: 0, entries: [card("a-1", 1, [], { why: "  " })] },
      "why",
    ],
    [
      "a reason that is too long",
      { version: 0, entries: [card("a-1", 1, [], { why: "x".repeat(281) })] },
      "why",
    ],
    [
      "an entry with a key it does not have",
      { version: 0, entries: [card("a-1", 1, [], { pinned: true })] },
      "entries",
    ],
    [
      "a key that is not allowed",
      { version: 0, entries: [], lastFetchedAt: null },
      "lastFetchedAt",
    ],
    [
      "an item that is not a slug",
      { version: 0, entries: [card("A B", 1)] },
      "item",
    ],
    ["a rank of 0", { version: 0, entries: [card("a-1", 0)] }, "rank"],
    [
      "more than 50 entries",
      {
        version: 0,
        entries: Array.from({ length: 51 }, (_, n) =>
          card(`i-${String(n)}`, n + 1),
        ),
      },
      "entries",
    ],
  ])("refuses %s with a 400 that says where", async (_name, body, where) => {
    const w = await world();
    w.fake.sent.length = 0;
    const answer = await setFeed(w, body);
    expect(answer.status).toBe(400);
    expect(JSON.stringify(answer.body)).toContain(where);
    expect(w.fake.rows.has("FEED|current")).toBe(false);
    // A body that fails its schema is refused before the table is asked anything.
    expect(w.fake.sent).toEqual([]);
  });

  it("is a 400 for an empty body, and says what to send", async () => {
    const w = await world();
    const answer = await setFeed(w, {});
    expect(answer.status).toBe(400);
    expect(JSON.stringify(answer.body)).toContain("version");
  });

  it("is a 503, writing nothing, when the table is down", async () => {
    const w = await world();
    breakTable(w.fake);
    const answer = await setFeed(w, { version: 0, entries: [card("a-1", 1)] });
    expect(answer.status).toBe(503);
    expect(JSON.stringify(answer.body)).not.toContain("ECONNREFUSED");
    w.fake.failWith = undefined;
    expect(w.fake.rows.has("FEED|current")).toBe(false);
  });

  it("is a 503, writing nothing, when the table fails between the look-up of the items and the write", async () => {
    const w = await world();
    w.fake.failAfter = 1;
    const answer = await setFeed(w, { version: 0, entries: [card("a-1", 1)] });
    expect(answer.status).toBe(503);
    w.fake.failAfter = undefined;
    expect(w.fake.rows.has("FEED|current")).toBe(false);
  });
});
