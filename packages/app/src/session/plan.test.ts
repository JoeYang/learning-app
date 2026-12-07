import type { ItemsIndex, Manifest } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import {
  deckManifest,
  htmlManifest,
  listenManifest,
  question,
  quizManifest,
} from "../testing/fixtures";
import { CHECK_MAX, newSession, pickCheck } from "./plan";
import type { SessionAnswer } from "./types";

const NOW = new Date("2026-12-05T09:00:00.000Z");
const ID = "6f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const newId = () => ID;

const published = (...manifests: Manifest[]): ItemsIndex => ({
  items: manifests.map((manifest) => ({
    manifest,
    publishedAt: "2026-12-04T09:00:00.000Z",
  })),
});

const strategy = quizManifest(); // id strategy-quiz, questions s-1 s-2 s-3
const deck = deckManifest(); // id observer-1, questions q-1 q-2 q-3

function start(
  item: string,
  index: ItemsIndex,
  feedVersion: number | null = 1,
) {
  const result = newSession(item, index, feedVersion, NOW, newId);
  if (!result.ok) throw new Error(`not started: ${result.message}`);
  return result.state;
}

describe("newSession: the main item", () => {
  it("starts a session on the item of the index, with its manifest pinned", () => {
    const state = start("observer-1", published(deck));
    expect(state.manifest).toEqual(deck);
    expect(state.id).toBe(ID);
    expect(state.startedAt).toBe("2026-12-05T09:00:00.000Z");
    expect(state).toMatchObject({
      index: 0,
      check: [],
      answers: [],
      progress: null,
      listenPosition: 0,
      mainFinished: false,
      rating: null,
      finishedAt: null,
      rev: 0,
      feedVersion: 1,
    });
  });

  it("records the version of the feed it started under", () => {
    expect(start("observer-1", published(deck), 9).feedVersion).toBe(9);
  });

  it("gives each session a new id from the id maker", () => {
    let n = 0;
    const result = newSession(
      "observer-1",
      published(deck),
      1,
      NOW,
      () => `00000000-0000-4000-8000-00000000000${String((n += 1))}`,
    );
    expect(result.ok && result.state.id).toBe(
      "00000000-0000-4000-8000-000000000001",
    );
  });

  it("is not-found for an item that the index does not have", () => {
    const result = newSession("nope", published(deck), 1, NOW, newId);
    expect(result).toMatchObject({ ok: false, kind: "not-found" });
    expect(!result.ok && result.message).toContain("nope");
  });

  it("is not-found for an empty index", () => {
    expect(newSession("observer-1", published(), 1, NOW, newId)).toMatchObject({
      ok: false,
      kind: "not-found",
    });
  });

  it.each([
    ["a deck", deck],
    ["a quiz", strategy],
    ["a listen", listenManifest()],
    ["an html item", htmlManifest()],
  ])(
    "starts %s at its main step, with no warm-up questions",
    (_name, manifest) => {
      const state = start(manifest.id, published(manifest));
      expect(state.step).toBe("main");
      expect(state.index).toBe(0);
      expect(state).not.toHaveProperty("warmup");
      expect(state.answers).toEqual([]);
    },
  );
});

const answerOf = (
  q: string,
  over: Partial<SessionAnswer> = {},
): SessionAnswer => ({
  step: "main",
  item: "observer-1",
  q,
  choice: 0,
  correct: true,
  firstTry: true,
  slide: null,
  ...over,
});
const wrong = (q: string) => answerOf(q, { choice: 1, correct: false });

describe("pickCheck", () => {
  const six = deckManifest({
    questions: ["a", "b", "c", "d", "e", "f"].map((id) => question(id)),
  });

  it("is at most 3", () => {
    expect(CHECK_MAX).toBe(3);
    expect(pickCheck(six, [])).toHaveLength(3);
  });

  it("takes the questions that were missed first, then those not asked, then the rest", () => {
    const answers = [
      answerOf("a"),
      wrong("d"),
      answerOf("b"),
      wrong("f"),
      answerOf("e"),
    ];
    // missed: d f. not asked: c. the rest: a b e. Only 3 fit.
    expect(pickCheck(six, answers)).toEqual(["d", "f", "c"]);
  });

  it("keeps the order of the manifest inside each group", () => {
    const answers = [wrong("e"), wrong("b"), wrong("c")];
    expect(pickCheck(six, answers)).toEqual(["b", "c", "e"]);
  });

  it("fills the rest from the questions that were not asked, in manifest order", () => {
    const answers = [wrong("c"), answerOf("a"), answerOf("b")];
    expect(pickCheck(six, answers)).toEqual(["c", "d", "e"]);
  });

  it("fills the rest from the questions that were answered right, when all were asked", () => {
    const answers = ["a", "b", "c", "d", "e", "f"].map((q) => answerOf(q));
    expect(pickCheck(six, answers)).toEqual(["a", "b", "c"]);
  });

  it("takes all of them when the item has fewer than 3", () => {
    const two = deckManifest({ questions: [question("a"), question("b")] });
    expect(pickCheck(two, [answerOf("a")])).toEqual(["b", "a"]);
  });

  it("counts a question as missed when its first answer was wrong, even if a retry was right", () => {
    const answers = [
      wrong("e"),
      answerOf("e", { firstTry: false }),
      answerOf("a"),
    ];
    expect(pickCheck(six, answers)[0]).toBe("e");
  });

  it("does not count a question as missed for a first answer that was right", () => {
    const answers = [answerOf("a"), wrong("a")];
    expect(pickCheck(six, answers)).toEqual(["b", "c", "d"]);
  });

  it("ignores answers of other steps", () => {
    const answers = [
      answerOf("e", { step: "warmup", correct: false }),
      answerOf("d", { step: "check", correct: false }),
    ];
    expect(pickCheck(six, answers)).toEqual(["a", "b", "c"]);
  });

  it("ignores an answer for a question that is not in the manifest", () => {
    expect(pickCheck(six, [wrong("zzz")])).toEqual(["a", "b", "c"]);
  });

  it("is empty for an item with no questions", () => {
    expect(pickCheck(listenManifest({ questions: undefined }), [])).toEqual([]);
    expect(pickCheck(deckManifest({ questions: undefined }), [])).toEqual([]);
  });

  it("is empty for a quiz: it has no check step", () => {
    expect(pickCheck(strategy, [wrong("s-1")])).toEqual([]);
  });
});
