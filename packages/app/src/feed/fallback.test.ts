import { describe, expect, it } from "vitest";
import { fallbackOrder, fallbackWarmups } from "./fallback";
import type { DoneItem, LiveItem, PastAnswer, QuestionRef } from "./types";

const live = (id: string, track: string, hour: number): LiveItem => ({
  id,
  track,
  publishedAt: `2026-12-01T${String(hour).padStart(2, "0")}:00:00.000Z`,
});
const done = (item: string, track: string, hour = 12): DoneItem => ({
  item,
  track,
  finishedAt: `2026-12-02T${String(hour).padStart(2, "0")}:00:00.000Z`,
});
const answer = (
  item: string,
  q: string,
  correct: boolean,
  hour: number,
): PastAnswer => ({
  item,
  q,
  correct,
  at: `2026-12-03T${String(hour).padStart(2, "0")}:00:00.000Z`,
});
const ref = (item: string, q: string): QuestionRef => ({ item, q });

describe("fallbackOrder", () => {
  it("gives every live item, oldest published first, for an empty history", () => {
    const items = [live("c", "T", 3), live("a", "U", 1), live("b", "V", 2)];
    expect(fallbackOrder(items, [])).toEqual(["a", "b", "c"]);
  });

  it("orders items published at the same time by id", () => {
    const items = [live("b", "T", 1), live("a", "U", 1)];
    expect(fallbackOrder(items, [])).toEqual(["a", "b"]);
  });

  it("puts the unfinished items of a started track before new items, even when a new item is older", () => {
    const items = [
      live("new", "N", 1),
      live("x-1", "X", 2),
      live("x-2", "X", 3),
    ];
    expect(fallbackOrder(items, [done("x-1", "X")])).toEqual(["x-2", "new"]);
  });

  it("shares the first group between two started tracks, oldest first", () => {
    const items = [
      live("p-2", "P", 4),
      live("q-2", "Q", 2),
      live("p-1", "P", 1),
      live("q-1", "Q", 3),
      live("n", "N", 0),
    ];
    const history = [done("p-1", "P"), done("q-1", "Q")];
    expect(fallbackOrder(items, history)).toEqual(["q-2", "p-2", "n"]);
  });

  it("never picks a done item", () => {
    const items = [live("a", "T", 1), live("b", "T", 2)];
    expect(fallbackOrder(items, [done("a", "T")])).toEqual(["b"]);
  });

  it("counts a track started by an item that is no longer live", () => {
    const items = [live("n", "N", 1), live("x-2", "X", 2)];
    expect(fallbackOrder(items, [done("x-gone", "X")])).toEqual(["x-2", "n"]);
  });

  it("gives [] when every item is done", () => {
    const items = [live("a", "T", 1), live("b", "T", 2)];
    expect(fallbackOrder(items, [done("a", "T"), done("b", "T")])).toEqual([]);
  });

  it("gives [] when there are no live items", () => {
    expect(fallbackOrder([], [done("a", "T")])).toEqual([]);
  });
});

describe("fallbackWarmups", () => {
  const base = { mainItem: "main", answers: [] as PastAnswer[] };

  it("gives [] for an empty history", () => {
    expect(
      fallbackWarmups({ ...base, questions: [ref("a", "q-1")], done: [] }),
    ).toEqual([]);
    expect(fallbackWarmups({ ...base, questions: [], done: [] })).toEqual([]);
  });

  it("picks only questions of finished items", () => {
    const questions = [ref("a", "q-1"), ref("b", "q-1")];
    expect(
      fallbackWarmups({ ...base, questions, done: [done("b", "T")] }),
    ).toEqual([ref("b", "q-1")]);
  });

  it("never picks a question of the main item, even when it is finished and missed", () => {
    const questions = [ref("main", "q-1"), ref("a", "q-1")];
    expect(
      fallbackWarmups({
        mainItem: "main",
        questions,
        done: [done("main", "T"), done("a", "T")],
        answers: [answer("main", "q-1", false, 5)],
      }),
    ).toEqual([ref("a", "q-1")]);
  });

  it("puts misses first, the newest miss first", () => {
    const questions = [ref("a", "q-1"), ref("a", "q-2"), ref("a", "q-3")];
    const answers = [
      answer("a", "q-1", false, 1),
      answer("a", "q-2", true, 2),
      answer("a", "q-3", false, 3),
    ];
    expect(
      fallbackWarmups({ ...base, questions, answers, done: [done("a", "T")] }),
    ).toEqual([ref("a", "q-3"), ref("a", "q-1"), ref("a", "q-2")]);
  });

  it("treats a skip as a miss", () => {
    const questions = [ref("a", "q-1"), ref("a", "q-2")];
    const answers = [answer("a", "q-1", true, 1), answer("a", "q-2", false, 2)];
    expect(
      fallbackWarmups({
        ...base,
        questions,
        answers,
        done: [done("a", "T")],
      })[0],
    ).toEqual(ref("a", "q-2"));
  });

  it("lets the latest answer decide: missed then right is not a miss, right then missed is", () => {
    const questions = [ref("a", "q-1"), ref("a", "q-2")];
    const answers = [
      answer("a", "q-1", false, 1),
      answer("a", "q-1", true, 5),
      answer("a", "q-2", true, 2),
      answer("a", "q-2", false, 3),
    ];
    expect(
      fallbackWarmups({ ...base, questions, answers, done: [done("a", "T")] }),
    ).toEqual([ref("a", "q-2"), ref("a", "q-1")]);
  });

  it("puts the rest in the order seen longest ago first", () => {
    const questions = [ref("a", "q-1"), ref("a", "q-2"), ref("a", "q-3")];
    const answers = [
      answer("a", "q-1", true, 9),
      answer("a", "q-2", true, 3),
      answer("a", "q-3", true, 6),
    ];
    expect(
      fallbackWarmups({ ...base, questions, answers, done: [done("a", "T")] }),
    ).toEqual([ref("a", "q-2"), ref("a", "q-3"), ref("a", "q-1")]);
  });

  it("counts a question never answered as seen at the latest finish of its item", () => {
    const questions = [ref("a", "q-1"), ref("b", "q-1")];
    const history = [done("a", "T", 12), done("a", "T", 20), done("b", "T", 9)];
    // Neither answered: b finished at 9, a last at 20, so b was seen longer ago.
    expect(
      fallbackWarmups({ ...base, questions, answers: [], done: history }),
    ).toEqual([ref("b", "q-1"), ref("a", "q-1")]);
    // b answered later (12-03), so a, never answered, is now seen longest ago.
    expect(
      fallbackWarmups({
        ...base,
        questions,
        answers: [answer("b", "q-1", true, 1)],
        done: history,
      }),
    ).toEqual([ref("a", "q-1"), ref("b", "q-1")]);
  });

  it("returns at most 3 by default, and keeps a given max", () => {
    const questions = ["1", "2", "3", "4", "5"].map((n) => ref("a", `q-${n}`));
    const input = { ...base, questions, done: [done("a", "T")] };
    expect(fallbackWarmups(input)).toHaveLength(3);
    expect(fallbackWarmups({ ...input, max: 5 })).toHaveLength(5);
    expect(fallbackWarmups({ ...input, max: 1 })).toHaveLength(1);
    expect(fallbackWarmups({ ...input, max: 0 })).toEqual([]);
  });

  it("keeps the order of questions for ties", () => {
    const questions = [ref("a", "q-2"), ref("a", "q-1"), ref("a", "q-3")];
    expect(
      fallbackWarmups({ ...base, questions, done: [done("a", "T")] }),
    ).toEqual(questions);
  });

  it("gives a question listed twice once", () => {
    const questions = [ref("a", "q-1"), ref("a", "q-1"), ref("a", "q-2")];
    expect(
      fallbackWarmups({ ...base, questions, done: [done("a", "T")] }),
    ).toEqual([ref("a", "q-1"), ref("a", "q-2")]);
  });
});
