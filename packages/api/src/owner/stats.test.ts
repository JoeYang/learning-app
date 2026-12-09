import { randomUUID } from "node:crypto";
import {
  ownerItemSchema,
  studyEventSchema,
  type StudyEvent,
} from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import type { ItemRecord } from "../store";
import { sampleManifest } from "../testing/sample";
import { itemStats } from "./stats";

const published = "2026-12-04T08:00:00.000Z";

const record = (
  id: string,
  over: Partial<ItemRecord> & { version?: number; track?: string } = {},
): ItemRecord => ({
  manifest: sampleManifest({
    id,
    version: over.version ?? 1,
    ...(over.track === undefined ? {} : { track: over.track }),
  }),
  publishedAt: over.publishedAt ?? published,
  retiredAt: over.retiredAt ?? null,
});

let sequence = 0;
/** An event, one second after the one before it unless `received` says otherwise. */
function event(
  type: "answer" | "done" | "rating" | "progress",
  item: string,
  data: Record<string, unknown>,
  over: Record<string, unknown> = {},
): StudyEvent {
  sequence += 1;
  const second = String(sequence % 60).padStart(2, "0");
  const minute = String(Math.floor(sequence / 60) % 60).padStart(2, "0");
  return studyEventSchema.parse({
    id: randomUUID(),
    type,
    item,
    session: randomUUID(),
    at: "2026-12-04T09:29:41.000Z",
    received: `2026-12-04T09:${minute}:${second}.000Z`,
    data,
    ...over,
  });
}

const answer = (
  item: string,
  correct: boolean,
  firstTry: boolean,
  over: Record<string, unknown> = {},
) =>
  event(
    "answer",
    item,
    { q: "q-1", choice: 0, correct, firstTry, step: "main" },
    over,
  );
const done = (item: string, over: Record<string, unknown> = {}) =>
  event("done", item, {}, over);
const rating = (
  item: string,
  value: "too-easy" | "about-right" | "too-hard",
  over: Record<string, unknown> = {},
) => event("rating", item, { rating: value }, over);

const byId = (items: ReturnType<typeof itemStats>, id: string) => {
  const found = items.find((item) => item.id === id);
  if (found === undefined) {
    throw new Error(`no item ${id}`);
  }
  return found;
};

describe("itemStats", () => {
  it("gives no items for no items, however many events there are", () => {
    expect(itemStats([], [answer("a-1", true, true)])).toEqual([]);
  });

  it("gives an item that nobody has studied no times and zero scores", () => {
    const [item] = itemStats([record("a-1")], []);
    expect(item).toEqual({
      id: "a-1",
      version: 1,
      title: "The Observer pattern",
      track: "Java design patterns",
      kind: "deck",
      retired: false,
      publishedAt: published,
      retiredAt: null,
      firstStudiedAt: null,
      lastStudiedAt: null,
      resetAt: null,
      scores: {
        answers: 0,
        correct: 0,
        firstTryCorrect: 0,
        sessions: 0,
        done: 0,
        lastRating: null,
        resets: 0,
      },
    });
  });

  it("gives every item a shape that the owner schema accepts", () => {
    const events = [
      answer("a-1", true, true),
      done("a-1"),
      rating("a-1", "too-hard"),
    ];
    const items = itemStats(
      [record("a-1"), record("b-1", { retiredAt: "2026-12-05T00:00:00.000Z" })],
      events,
    );
    for (const item of items) {
      expect(ownerItemSchema.safeParse(item).success).toBe(true);
    }
  });

  it("counts answers, right answers and answers right at the first try", () => {
    const events = [
      answer("a-1", true, true),
      answer("a-1", true, false),
      answer("a-1", false, true),
      answer("a-1", false, false),
      answer("a-1", true, true),
    ];
    expect(
      byId(itemStats([record("a-1")], events), "a-1").scores,
    ).toMatchObject({ answers: 5, correct: 3, firstTryCorrect: 2 });
  });

  it("counts the events of an item and no other", () => {
    const events = [
      answer("a-1", true, true),
      answer("b-1", true, true),
      answer("b-1", false, false),
      done("b-1"),
      answer("not-listed-1", true, true),
    ];
    const items = itemStats([record("a-1"), record("b-1")], events);
    expect(byId(items, "a-1").scores.answers).toBe(1);
    expect(byId(items, "b-1").scores.answers).toBe(2);
    expect(byId(items, "b-1").scores.done).toBe(1);
  });

  it("counts different sessions once, whatever the types of their events", () => {
    const one = randomUUID();
    const two = randomUUID();
    const events = [
      answer("a-1", true, true, { session: one }),
      answer("a-1", true, true, { session: one }),
      done("a-1", { session: one }),
      event("progress", "a-1", { at: 1, of: 3 }, { session: two }),
    ];
    expect(
      byId(itemStats([record("a-1")], events), "a-1").scores.sessions,
    ).toBe(2);
  });

  it("counts each done event: an item finished twice is done twice", () => {
    const events = [done("a-1"), done("a-1"), answer("a-1", true, true)];
    expect(byId(itemStats([record("a-1")], events), "a-1").scores.done).toBe(2);
  });

  it("gives the first and the last time the item was received, by the server's time and not the phone's", () => {
    const events = [
      answer("a-1", true, true, {
        received: "2026-12-06T00:00:00.000Z",
        at: "2026-12-01T00:00:00.000Z",
      }),
      answer("a-1", true, true, {
        received: "2026-12-04T10:00:00.000Z",
        at: "2026-12-09T00:00:00.000Z",
      }),
      done("a-1", { received: "2026-12-05T10:00:00.000Z" }),
    ];
    const item = byId(itemStats([record("a-1")], events), "a-1");
    expect(item.firstStudiedAt).toBe("2026-12-04T10:00:00.000Z");
    expect(item.lastStudiedAt).toBe("2026-12-06T00:00:00.000Z");
  });

  it("does not depend on the order of the events", () => {
    const events = [
      rating("a-1", "too-easy", { received: "2026-12-04T10:00:00.000Z" }),
      rating("a-1", "too-hard", { received: "2026-12-05T10:00:00.000Z" }),
      answer("a-1", true, true, { received: "2026-12-03T10:00:00.000Z" }),
    ];
    const forward = itemStats([record("a-1")], events);
    const backward = itemStats([record("a-1")], [...events].reverse());
    expect(backward).toEqual(forward);
    expect(byId(forward, "a-1").scores.lastRating).toBe("too-hard");
    expect(byId(forward, "a-1").firstStudiedAt).toBe(
      "2026-12-03T10:00:00.000Z",
    );
  });

  it("takes the latest rating, and null when there is none; a tie goes to the larger id", () => {
    const same = "2026-12-04T10:00:00.000Z";
    const low = rating("a-1", "too-easy", {
      id: "00000000-0000-4000-8000-000000000001",
      received: same,
    });
    const high = rating("a-1", "too-hard", {
      id: "00000000-0000-4000-8000-000000000002",
      received: same,
    });
    expect(
      byId(itemStats([record("a-1")], [high, low]), "a-1").scores.lastRating,
    ).toBe("too-hard");
    expect(
      byId(itemStats([record("a-1")], [answer("a-1", true, true)]), "a-1")
        .scores.lastRating,
    ).toBeNull();
  });

  it("marks a retired item, with its time, and still counts its results", () => {
    const events = [answer("a-1", true, true), done("a-1")];
    const retiredAt = "2026-12-07T00:00:00.000Z";
    const item = byId(itemStats([record("a-1", { retiredAt })], events), "a-1");
    expect(item.retired).toBe(true);
    expect(item.retiredAt).toBe(retiredAt);
    expect(item.scores.answers).toBe(1);
    expect(item.firstStudiedAt).not.toBeNull();
  });

  it("gives the live version, the title, the track and the kind of the manifest", () => {
    const [item] = itemStats(
      [record("a-1", { version: 4, track: "Italian" })],
      [],
    );
    expect(item).toMatchObject({
      id: "a-1",
      version: 4,
      track: "Italian",
      kind: "deck",
    });
  });

  it("keeps the order of the items it was given", () => {
    const items = itemStats([record("c-1"), record("a-1"), record("b-1")], []);
    expect(items.map((item) => item.id)).toEqual(["c-1", "a-1", "b-1"]);
  });

  it("does not change what it is given", () => {
    const items = [record("a-1")];
    const events = [answer("a-1", true, true), done("a-1")];
    const before = structuredClone({ items, events });
    itemStats(items, events);
    expect({ items, events }).toEqual(before);
  });

  it("handles 5,000 events of 50 items in a blink", () => {
    const ids = Array.from({ length: 50 }, (_, n) => `item-${String(n)}`);
    const events = Array.from({ length: 5000 }, (_, n) =>
      answer(ids[n % 50] ?? "", n % 3 === 0, n % 7 === 0),
    );
    const started = performance.now();
    const items = itemStats(
      ids.map((id) => record(id)),
      events,
    );
    expect(performance.now() - started).toBeLessThan(500);
    expect(items.reduce((sum, item) => sum + item.scores.answers, 0)).toBe(
      5000,
    );
  });
});
