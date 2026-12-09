import { createHash } from "node:crypto";
import {
  OWNER_TOKEN_HEADER,
  feedSchema,
  ownerItemsSchema,
  resultsPageSchema,
  setFeedAnswerSchema,
  type StudyEvent,
} from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  answerEvent,
  doneEvent,
  idN,
  minutesPast9,
  ratingEvent,
  resetEvent,
} from "./events";
import { FakeApi } from "./fake-api";
import { deckManifest, quizManifest } from "./items";

let fake: FakeApi;
beforeEach(async () => {
  fake = await FakeApi.start({ pageSize: 3 });
});
afterEach(async () => {
  await fake.stop();
});

const cookie = (): string =>
  Object.entries(fake.cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");

function get(path: string): Promise<Response> {
  return fetch(`${fake.url}${path}`, {
    headers: { cookie: cookie(), [OWNER_TOKEN_HEADER]: fake.token },
  });
}

function post(path: string, body: unknown): Promise<Response> {
  const text = JSON.stringify(body);
  return fetch(`${fake.url}${path}`, {
    method: "POST",
    headers: {
      cookie: cookie(),
      [OWNER_TOKEN_HEADER]: fake.token,
      "content-type": "application/json",
      "x-amz-content-sha256": createHash("sha256").update(text).digest("hex"),
    },
    body: text,
  });
}

function retire(id: string, at: string): void {
  const item = fake.store.items.get(id);
  if (item === undefined) {
    throw new Error(`the test set up no item ${id}`);
  }
  item.retiredAt = at;
}

function publishAll(): void {
  for (const manifest of [quizManifest(), deckManifest()]) {
    fake.store.items.set(manifest.id, {
      manifest,
      publishedAt: minutesPast9(0),
      retiredAt: null,
    });
  }
}

describe("GET /api/owner/results", () => {
  const seed = (): StudyEvent[] => {
    const events = [5, 1, 3, 2, 4, 6, 7].map((n) =>
      answerEvent({ id: idN(n), received: minutesPast9(n) }),
    );
    fake.store.events.push(...events);
    return events;
  };

  it("answers an empty page when there are no events", async () => {
    const page = resultsPageSchema.parse(
      await (await get("/api/owner/results")).json(),
    );
    expect(page).toEqual({ events: [], next: null });
  });

  it("answers the events oldest first, a page at a time, with a cursor to the next", async () => {
    seed();
    const first = resultsPageSchema.parse(
      await (await get("/api/owner/results")).json(),
    );
    expect(first.events.map((e) => e.id)).toEqual([idN(1), idN(2), idN(3)]);
    expect(first.next).toBe(`${minutesPast9(3)}#${idN(3)}`);
    const second = resultsPageSchema.parse(
      await (
        await get(
          `/api/owner/results?after=${encodeURIComponent(first.next ?? "")}`,
        )
      ).json(),
    );
    expect(second.events.map((e) => e.id)).toEqual([idN(4), idN(5), idN(6)]);
    const third = resultsPageSchema.parse(
      await (
        await get(
          `/api/owner/results?after=${encodeURIComponent(second.next ?? "")}`,
        )
      ).json(),
    );
    expect(third.events.map((e) => e.id)).toEqual([idN(7)]);
    expect(third.next).toBeNull();
  });

  it("starts at `since`, by the server's time", async () => {
    seed();
    const page = resultsPageSchema.parse(
      await (
        await get(
          `/api/owner/results?since=${encodeURIComponent(minutesPast9(6))}`,
        )
      ).json(),
    );
    expect(page.events.map((e) => e.id)).toEqual([idN(6), idN(7)]);
  });

  it("keeps `since` when a cursor is given, as the API does", async () => {
    seed();
    const cursor = encodeURIComponent(`${minutesPast9(2)}#${idN(2)}`);
    const since = encodeURIComponent(minutesPast9(1));
    const page = resultsPageSchema.parse(
      await (
        await get(`/api/owner/results?since=${since}&after=${cursor}`)
      ).json(),
    );
    expect(page.events.map((e) => e.id)).toEqual([idN(3), idN(4), idN(5)]);
  });

  it("orders events with the same time by id", async () => {
    fake.store.events.push(
      answerEvent({ id: idN(9), received: minutesPast9(1) }),
      answerEvent({ id: idN(8), received: minutesPast9(1) }),
    );
    const page = resultsPageSchema.parse(
      await (await get("/api/owner/results")).json(),
    );
    expect(page.events.map((e) => e.id)).toEqual([idN(8), idN(9)]);
  });

  it.each(["?since=yesterday", "?after=nope", "?other=1"])(
    "answers 400 to the query %s",
    async (query) => {
      expect((await get(`/api/owner/results${query}`)).status).toBe(400);
    },
  );
});

describe("GET and POST /api/owner/feed", () => {
  it("answers version 0 and no entries before a feed is set", async () => {
    const feed = feedSchema.parse(await (await get("/api/owner/feed")).json());
    expect(feed).toEqual({ version: 0, entries: [], lastFetchedAt: null });
  });

  it("answers the time a phone last fetched it", async () => {
    fake.store.fetchedAt = minutesPast9(3);
    const feed = feedSchema.parse(await (await get("/api/owner/feed")).json());
    expect(feed.lastFetchedAt).toBe(minutesPast9(3));
  });

  it("stores a feed at the next version, and answers it", async () => {
    publishAll();
    const entries = [
      {
        item: "java-observer-1",
        rank: 1,
        why: "Start here.",
        warmup: [{ item: "java-observer-deck", q: "obs-3" }],
      },
    ];
    const answer = await post("/api/owner/feed", { version: 0, entries });
    expect(answer.status).toBe(200);
    expect(setFeedAnswerSchema.parse(await answer.json())).toEqual({
      version: 1,
    });
    const feed = feedSchema.parse(await (await get("/api/owner/feed")).json());
    expect(feed.version).toBe(1);
    expect(feed.entries).toEqual(entries);
  });

  it("answers 409 with the current version when the version is old", async () => {
    fake.store.feed = { version: 4, entries: [] };
    const answer = await post("/api/owner/feed", { version: 2, entries: [] });
    expect(answer.status).toBe(409);
    expect(await answer.json()).toMatchObject({ version: 4 });
  });

  it("answers 400 and lists each entry that names an item or a question that is not there", async () => {
    publishAll();
    retire("java-observer-deck", minutesPast9(1));
    const answer = await post("/api/owner/feed", {
      version: 0,
      entries: [
        { item: "no-such-item", rank: 1, why: "x", warmup: [] },
        {
          item: "java-observer-1",
          rank: 2,
          why: "x",
          warmup: [
            { item: "java-observer-deck", q: "obs-3" },
            { item: "java-observer-1b", q: "obs-3" },
          ],
        },
      ],
    });
    expect(answer.status).toBe(400);
    const body = (await answer.json()) as { problems: string[] };
    expect(body.problems).toHaveLength(3);
    expect(body.problems[0]).toContain("entries.0.item");
  });

  it("answers 400 to a body that is not a feed", async () => {
    expect((await post("/api/owner/feed", { version: "x" })).status).toBe(400);
  });
});

describe("GET /api/owner/items", () => {
  it("lists every item, retired ones too, with the scores of their events", async () => {
    publishAll();
    retire("java-observer-deck", minutesPast9(9));
    fake.store.events.push(
      answerEvent({ received: minutesPast9(1), correct: true, firstTry: true }),
      answerEvent({
        received: minutesPast9(2),
        correct: true,
        firstTry: false,
      }),
      answerEvent({
        received: minutesPast9(3),
        correct: false,
        firstTry: false,
      }),
      doneEvent({ received: minutesPast9(4) }),
      ratingEvent({ received: minutesPast9(5), rating: "too-hard" }),
    );
    const list = ownerItemsSchema.parse(
      await (await get("/api/owner/items")).json(),
    );
    expect(list.items.map((i) => [i.id, i.retired])).toEqual([
      ["java-observer-1", false],
      ["java-observer-deck", true],
    ]);
    expect(list.items[0]?.scores).toEqual({
      answers: 3,
      correct: 2,
      firstTryCorrect: 1,
      sessions: 1,
      done: 1,
      lastRating: "too-hard",
      resets: 0,
    });
    expect(list.items[0]?.resetAt).toBeNull();
    expect(list.items[0]?.firstStudiedAt).toBe(minutesPast9(1));
    expect(list.items[0]?.lastStudiedAt).toBe(minutesPast9(5));
    expect(list.items[1]?.scores.answers).toBe(0);
    expect(list.items[1]?.firstStudiedAt).toBeNull();
  });

  it("counts the scores after the latest reset, and shows the resets, as the API does", async () => {
    publishAll();
    fake.store.events.push(
      answerEvent({ received: minutesPast9(1) }),
      resetEvent({ received: minutesPast9(2) }),
      doneEvent({ received: minutesPast9(2) }),
      answerEvent({ received: minutesPast9(3), correct: false }),
    );
    const list = ownerItemsSchema.parse(
      await (await get("/api/owner/items")).json(),
    );
    expect(list.items[0]).toMatchObject({
      firstStudiedAt: minutesPast9(1),
      lastStudiedAt: minutesPast9(3),
      resetAt: minutesPast9(2),
      scores: {
        answers: 1,
        correct: 0,
        firstTryCorrect: 0,
        sessions: 1,
        done: 0,
        lastRating: null,
        resets: 1,
      },
    });
  });

  it("keeps the items of one track with ?track=", async () => {
    publishAll();
    fake.store.items.set("other-1", {
      manifest: quizManifest({ id: "other-1", track: "Rust" }),
      publishedAt: minutesPast9(0),
      retiredAt: null,
    });
    const list = ownerItemsSchema.parse(
      await (await get("/api/owner/items?track=Rust")).json(),
    );
    expect(list.items.map((i) => i.id)).toEqual(["other-1"]);
  });

  it("answers 400 to another parameter", async () => {
    expect((await get("/api/owner/items?x=1")).status).toBe(400);
  });
});
