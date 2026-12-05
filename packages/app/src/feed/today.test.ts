import type { Feed, ItemsIndex, Manifest } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import {
  deckManifest,
  htmlManifest,
  quizManifest,
  sessionState,
} from "../testing/fixtures";
import { fallbackOrder } from "./fallback";
import { fromSessions, liveItems } from "./history";
import { todayCards, warmupsFor } from "./today";

const at = (hour: number) =>
  `2026-12-01T${String(hour).padStart(2, "0")}:00:00.000Z`;

const quiz = quizManifest(); // strategy-quiz: s-1 s-2 s-3, 10 minutes
const deck = deckManifest(); // observer-1: q-1 q-2 q-3, 10 minutes
const page = htmlManifest(); // drill-page: h-1 h-2
const other = quizManifest({ id: "other-quiz", track: "Other track" });

const indexOf = (...manifests: Manifest[]): ItemsIndex => ({
  items: manifests.map((manifest, n) => ({ manifest, publishedAt: at(n + 1) })),
});

const feedOf = (
  version: number,
  entries: {
    item: string;
    rank: number;
    why?: string;
    warmup?: { item: string; q: string }[];
  }[],
): Feed => ({
  version,
  lastFetchedAt: null,
  entries: entries.map((e) => ({
    why: `Why ${e.item}.`,
    warmup: [],
    ...e,
  })),
});

const finishedOn = (manifest: Manifest, feedVersion: number | null, hour = 9) =>
  sessionState({
    manifest,
    warmup: [],
    step: "done",
    finishedAt: at(hour),
    feedVersion,
    answers: [],
  });

describe("todayCards: Claude's list", () => {
  const index = indexOf(quiz, deck, page);

  it("comes in the order of the ranks, each with its why", () => {
    const feed = feedOf(1, [
      { item: "drill-page", rank: 2 },
      { item: "observer-1", rank: 1, why: "Start here." },
    ]);
    const cards = todayCards(feed, index, []);
    expect(cards.map((c) => c.manifest.id)).toEqual([
      "observer-1",
      "drill-page",
    ]);
    expect(cards[0]).toMatchObject({
      why: "Start here.",
      source: "claude",
      position: 1,
    });
  });

  it("leaves out an entry whose item is not in the index", () => {
    const feed = feedOf(1, [
      { item: "gone-1", rank: 1 },
      { item: "observer-1", rank: 2 },
    ]);
    const cards = todayCards(feed, index, []);
    expect(cards.map((c) => c.manifest.id)).toEqual(["observer-1"]);
    expect(cards[0]?.position).toBe(1);
  });

  it("drops an item done under this version, and the positions close up", () => {
    const feed = feedOf(3, [
      { item: "strategy-quiz", rank: 1 },
      { item: "observer-1", rank: 2 },
      { item: "drill-page", rank: 3 },
    ]);
    const cards = todayCards(feed, index, [finishedOn(quiz, 3)]);
    expect(cards.map((c) => [c.manifest.id, c.position])).toEqual([
      ["observer-1", 1],
      ["drill-page", 2],
    ]);
  });

  it("keeps an item done under an older version, or with no feed version", () => {
    const feed = feedOf(3, [
      { item: "strategy-quiz", rank: 1 },
      { item: "observer-1", rank: 2 },
    ]);
    const cards = todayCards(feed, index, [
      finishedOn(quiz, 2),
      finishedOn(deck, null),
    ]);
    expect(cards.map((c) => c.manifest.id)).toEqual([
      "strategy-quiz",
      "observer-1",
    ]);
    expect(cards.every((c) => c.source === "claude")).toBe(true);
  });
});

describe("todayCards: the app's own cards", () => {
  const index = indexOf(quiz, deck, page, other);
  const expected = (finished: ReturnType<typeof finishedOn>[]) =>
    fallbackOrder(liveItems(index), fromSessions(finished).done);

  it("come in the order fallbackOrder gives, with no why, for version 0", () => {
    const cards = todayCards(feedOf(0, []), index, []);
    expect(cards.map((c) => c.manifest.id)).toEqual(expected([]));
    expect(cards.every((c) => c.source === "app" && c.why === null)).toBe(true);
  });

  it("take over when Claude's list is used up", () => {
    const finished = [finishedOn(deck, 2, 9)];
    const feed = feedOf(2, [{ item: "observer-1", rank: 1 }]);
    const cards = todayCards(feed, index, finished);
    expect(cards.map((c) => c.manifest.id)).toEqual(expected(finished));
    expect(cards.map((c) => c.position)).toEqual([1, 2, 3]);
    expect(cards.every((c) => c.source === "app")).toBe(true);
  });

  it("are none when everything is done", () => {
    const finished = [quiz, deck, page, other].map((m) => finishedOn(m, 0));
    expect(todayCards(feedOf(0, []), index, finished)).toEqual([]);
  });

  it("work for an empty history and an empty index", () => {
    expect(todayCards(feedOf(0, []), indexOf(), [])).toEqual([]);
  });
});

describe("warmupsFor", () => {
  const index = indexOf(quiz, deck, page);
  const ref = (item: string, q: string) => ({ item, q });

  it("takes the warm-ups of the entry that resolve, with no repeat", () => {
    const feed = feedOf(1, [
      {
        item: "observer-1",
        rank: 1,
        warmup: [
          ref("strategy-quiz", "s-2"),
          ref("strategy-quiz", "s-2"),
          ref("gone-1", "q-1"),
          ref("strategy-quiz", "nope"),
          ref("drill-page", "h-1"),
        ],
      },
    ]);
    expect(warmupsFor("observer-1", feed, index, [])).toEqual([
      ref("strategy-quiz", "s-2"),
      ref("drill-page", "h-1"),
    ]);
  });

  const history = [finishedOn(quiz, 1)];
  const fromFallback = [
    ref("strategy-quiz", "s-1"),
    ref("strategy-quiz", "s-2"),
    ref("strategy-quiz", "s-3"),
  ];

  it("falls back when the item has no entry", () => {
    const feed = feedOf(1, [{ item: "drill-page", rank: 1 }]);
    expect(warmupsFor("observer-1", feed, index, history)).toEqual(
      fromFallback,
    );
  });

  it("falls back when the entry lists none", () => {
    const feed = feedOf(1, [{ item: "observer-1", rank: 1 }]);
    expect(warmupsFor("observer-1", feed, index, history)).toEqual(
      fromFallback,
    );
  });

  it("falls back when none of the entry's refs resolve", () => {
    const feed = feedOf(1, [
      { item: "observer-1", rank: 1, warmup: [ref("gone-1", "q-1")] },
    ]);
    expect(warmupsFor("observer-1", feed, index, history)).toEqual(
      fromFallback,
    );
  });

  it("starts an item that the feed does not name with the fallback's warm-ups", () => {
    expect(warmupsFor("observer-1", feedOf(0, []), index, history)).toEqual(
      fromFallback,
    );
  });

  it("has none for an empty history", () => {
    expect(warmupsFor("observer-1", feedOf(0, []), index, [])).toEqual([]);
  });

  it("never takes one from the main item", () => {
    const refs = warmupsFor("strategy-quiz", feedOf(0, []), index, history);
    expect(refs).toEqual([]);
  });

  it("reads the warm-up of the entry for this item and no other", () => {
    const feed = feedOf(1, [
      {
        item: "observer-1",
        rank: 1,
        warmup: [ref("strategy-quiz", "s-1")],
      },
      {
        item: "drill-page",
        rank: 2,
        warmup: [ref("strategy-quiz", "s-2")],
      },
    ]);
    expect(warmupsFor("drill-page", feed, index, history)).toEqual([
      ref("strategy-quiz", "s-2"),
    ]);
  });
});

describe("the counts and the minutes of a card", () => {
  const index = indexOf(quiz, deck);

  it("adds 2 minutes for the warm-up and 2 for the check: 10 + 2 + 2 = 14", () => {
    const feed = feedOf(1, [
      {
        item: "observer-1",
        rank: 1,
        warmup: [{ item: "strategy-quiz", q: "s-1" }],
      },
    ]);
    const [card] = todayCards(feed, index, []);
    expect(card).toMatchObject({
      warmupCount: 1,
      checkCount: 3,
      minutes: 14,
    });
    expect(card?.warmups).toEqual([{ item: "strategy-quiz", q: "s-1" }]);
  });

  it("gives a quiz no check, and no extra minutes with no warm-up", () => {
    const feed = feedOf(1, [{ item: "strategy-quiz", rank: 1 }]);
    const [card] = todayCards(feed, index, []);
    expect(card).toMatchObject({ warmupCount: 0, checkCount: 0, minutes: 10 });
  });
});
