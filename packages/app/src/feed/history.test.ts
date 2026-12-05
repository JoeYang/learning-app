import { describe, expect, it } from "vitest";
import type { SessionAnswer } from "../session/types";
import {
  deckManifest,
  question,
  quizManifest,
  sessionState,
} from "../testing/fixtures";
import { fromSessions, liveItems, questionsOf } from "./history";

const answer = (over: Partial<SessionAnswer> = {}): SessionAnswer => ({
  step: "main",
  item: "observer-1",
  q: "q-1",
  choice: 0,
  correct: true,
  firstTry: true,
  slide: null,
  ...over,
});

const finishedAt = (hour: number) =>
  `2026-12-05T${String(hour).padStart(2, "0")}:00:00.000Z`;

describe("fromSessions", () => {
  it("gives two empty lists for an empty list", () => {
    expect(fromSessions([])).toEqual({ done: [], answers: [] });
  });

  it("puts the oldest session first, though listFinished gives the newest first", () => {
    const newer = sessionState({
      manifest: quizManifest(),
      step: "done",
      finishedAt: finishedAt(12),
    });
    const older = sessionState({ step: "done", finishedAt: finishedAt(10) });
    const { done } = fromSessions([newer, older]);
    expect(done.map((d) => d.item)).toEqual(["observer-1", "strategy-quiz"]);
    expect(done[0]).toEqual({
      item: "observer-1",
      track: "Java design patterns",
      finishedAt: finishedAt(10),
    });
  });

  it("counts a skip as a miss", () => {
    const state = sessionState({
      step: "done",
      finishedAt: finishedAt(10),
      answers: [answer({ choice: null, correct: false, firstTry: false })],
    });
    expect(fromSessions([state]).answers[0]?.correct).toBe(false);
  });

  it("stamps each answer with the finish of its session, in the order of the answers", () => {
    const state = sessionState({
      step: "done",
      finishedAt: finishedAt(10),
      answers: [
        answer({ step: "warmup", item: "strategy-1", q: "w-1" }),
        answer({ q: "q-2", correct: false }),
      ],
    });
    expect(fromSessions([state]).answers).toEqual([
      { item: "strategy-1", q: "w-1", correct: true, at: finishedAt(10) },
      { item: "observer-1", q: "q-2", correct: false, at: finishedAt(10) },
    ]);
  });

  it("makes one DoneItem for each session, so an item done twice appears twice", () => {
    const first = sessionState({ step: "done", finishedAt: finishedAt(9) });
    const second = sessionState({ step: "done", finishedAt: finishedAt(11) });
    expect(fromSessions([second, first]).done).toHaveLength(2);
  });
});

describe("liveItems and questionsOf", () => {
  const index = {
    items: [
      { manifest: quizManifest(), publishedAt: finishedAt(1) },
      {
        manifest: deckManifest({ questions: [question("q-1")] }),
        publishedAt: finishedAt(2),
      },
    ],
  };

  it("lists the live items with their track and publish time", () => {
    expect(liveItems(index)).toEqual([
      {
        id: "strategy-quiz",
        track: "Java design patterns",
        publishedAt: finishedAt(1),
      },
      {
        id: "observer-1",
        track: "Java design patterns",
        publishedAt: finishedAt(2),
      },
    ]);
  });

  it("lists every question in index order, then manifest order", () => {
    expect(questionsOf(index)).toEqual([
      { item: "strategy-quiz", q: "s-1" },
      { item: "strategy-quiz", q: "s-2" },
      { item: "strategy-quiz", q: "s-3" },
      { item: "observer-1", q: "q-1" },
    ]);
  });
});
