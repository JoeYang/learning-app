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

function start(item: string, index: ItemsIndex) {
  const result = newSession(item, index, NOW, newId);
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
    });
    expect("feedVersion" in state).toBe(false);
  });

  it("gives each session a new id from the id maker", () => {
    let n = 0;
    const result = newSession(
      "observer-1",
      published(deck),
      NOW,
      () => `00000000-0000-4000-8000-00000000000${String((n += 1))}`,
    );
    expect(result.ok && result.state.id).toBe(
      "00000000-0000-4000-8000-000000000001",
    );
  });

  it("is not-found for an item that the index does not have", () => {
    const result = newSession("nope", published(deck), NOW, newId);
    expect(result).toMatchObject({ ok: false, kind: "not-found" });
    expect(!result.ok && result.message).toContain("nope");
  });

  it("is not-found for an empty index", () => {
    expect(newSession("observer-1", published(), NOW, newId)).toMatchObject({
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

describe("pickCheck: only the questions that the main step did not ask", () => {
  const six = deckManifest({
    questions: ["a", "b", "c", "d", "e", "f"].map((id) => question(id)),
  });
  const five = deckManifest({
    questions: ["a", "b", "c", "d", "e"].map((id) => question(id)),
  });

  it("is at most 3", () => {
    expect(CHECK_MAX).toBe(3);
    expect(pickCheck(six, [])).toHaveLength(3);
  });

  it("is empty when the main step asked every question", () => {
    const answers = ["a", "b", "c", "d", "e"].map((q) => answerOf(q));
    expect(pickCheck(five, answers)).toEqual([]);
  });

  it("is empty when every question was asked, whether it was right or wrong", () => {
    const answers = [
      answerOf("a"),
      wrong("b"),
      answerOf("c"),
      wrong("d"),
      answerOf("e"),
    ];
    expect(pickCheck(five, answers)).toEqual([]);
  });

  it("takes the other 3 when 2 of 5 were asked, in the order of the manifest", () => {
    expect(pickCheck(five, [answerOf("b"), answerOf("a")])).toEqual([
      "c",
      "d",
      "e",
    ]);
    expect(pickCheck(five, [answerOf("d"), wrong("b")])).toEqual([
      "a",
      "c",
      "e",
    ]);
  });

  it("does not ask a missed question again", () => {
    const answers = [wrong("a"), wrong("b"), answerOf("c")];
    expect(pickCheck(six, answers)).toEqual(["d", "e", "f"]);
  });

  it("does not ask a question again that was answered right", () => {
    const answers = [answerOf("a"), answerOf("b")];
    expect(pickCheck(six, answers)).toEqual(["c", "d", "e"]);
  });

  it("takes fewer than 3 when fewer were left, and all of them when the item has fewer than 3", () => {
    expect(
      pickCheck(
        five,
        ["a", "b", "c", "d"].map((q) => answerOf(q)),
      ),
    ).toEqual(["e"]);
    const two = deckManifest({ questions: [question("a"), question("b")] });
    expect(pickCheck(two, [answerOf("a")])).toEqual(["b"]);
    expect(pickCheck(two, [])).toEqual(["a", "b"]);
  });

  it("counts a question as asked when its first answer was wrong, even if a retry was right", () => {
    const answers = [
      wrong("a"),
      answerOf("a", { firstTry: false }),
      answerOf("b"),
    ];
    expect(pickCheck(five, answers)).toEqual(["c", "d", "e"]);
  });

  it("counts a skip in the main step as asked", () => {
    const skipped = answerOf("a", { choice: null, correct: false });
    expect(pickCheck(five, [skipped])).toEqual(["b", "c", "d"]);
  });

  it("takes the first 3 questions of a listen: it asked nothing", () => {
    const listen = listenManifest({
      questions: ["a", "b", "c", "d"].map((id) => question(id)),
    });
    expect(pickCheck(listen, [])).toEqual(["a", "b", "c"]);
    expect(pickCheck(listenManifest(), [])).toEqual(["m-1"]);
  });

  it("takes the first 3 questions of a deck that was left before it asked any", () => {
    expect(pickCheck(six, [])).toEqual(["a", "b", "c"]);
  });

  it("ignores answers of other steps: they do not count as asked", () => {
    const answers = [
      answerOf("a", { step: "warmup", correct: false }),
      answerOf("b", { step: "check", correct: false }),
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
    expect(pickCheck(strategy, [])).toEqual([]);
    expect(pickCheck(strategy, [wrong("s-1")])).toEqual([]);
  });
});
