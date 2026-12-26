import { describe, expect, it } from "vitest";
import {
  deckManifest,
  htmlManifest,
  listenManifest,
  question,
  quizManifest,
  sessionState,
} from "../testing/fixtures";
import {
  LATER,
  NOW,
  ids,
  itemAnswer,
  itemDone,
  next,
  progress,
  run,
} from "../testing/run";
import { reduce } from "./machine";
import type { SessionAction, SessionAnswer, SessionState } from "./types";

/** A deck in its main step. */
const deck = (over: Partial<SessionState> = {}) =>
  sessionState({ step: "main", ...over });
const listen = (over: Partial<SessionState> = {}) =>
  deck({ manifest: listenManifest(), ...over });

function ignored(before: SessionState, action: SessionAction) {
  const result = reduce(before, action, NOW, ids());
  expect(result.state).toBe(before);
  expect(result.events).toEqual([]);
}

describe("progress from the item", () => {
  it("is kept, and makes a progress event for the main item", () => {
    const { state, events } = run(deck(), progress(2, 12));
    expect(state.progress).toEqual({ at: 2, of: 12 });
    expect(state.rev).toBe(1);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: "progress",
      item: "observer-1",
      session: state.id,
      data: { at: 2, of: 12 },
    });
  });

  it("follows the item: each new slide is one event", () => {
    const { state, events } = run(
      deck(),
      progress(1),
      progress(2),
      progress(3),
    );
    expect(state.progress?.at).toBe(3);
    expect(events.map((e) => e.data)).toEqual([
      { at: 1, of: 10 },
      { at: 2, of: 10 },
      { at: 3, of: 10 },
    ]);
  });

  it("is ignored when it is the progress that is kept already, as after a resume", () => {
    ignored(deck({ progress: { at: 2, of: 10 } }), progress(2, 10));
  });

  it("is kept when only the total changed", () => {
    expect(
      run(deck({ progress: { at: 2, of: 10 } }), progress(2, 11)).state
        .progress,
    ).toEqual({
      at: 2,
      of: 11,
    });
  });

  it("works for an html item", () => {
    const { events } = run(deck({ manifest: htmlManifest() }), progress(1, 1));
    expect(events[0]).toMatchObject({ item: "drill-page" });
  });

  it.each([
    ["at 0", progress(0)],
    ["at past of", progress(5, 3)],
    ["a fractional at", progress(1.5)],
    ["an of of 0", progress(1, 0)],
    ["a total that is not a number", progress(1, Number.NaN)],
  ])("is ignored with %s", (_name, action) => {
    ignored(deck(), action);
  });

  it.each([
    ["the check", sessionState({ step: "check", check: ["q-1"] })],
    [
      "the done screen",
      sessionState({ step: "done", finishedAt: NOW.toISOString() }),
    ],
    ["a listen", listen()],
    ["a quiz", deck({ manifest: quizManifest() })],
  ])("is ignored in %s", (_name, before) => {
    ignored(before, progress(2));
  });
});

describe("an answer from the item", () => {
  it("is kept with the step, the item and the slide, and makes one answer event", () => {
    const { state, events } = run(deck(), progress(4), itemAnswer("q-1", 1));
    expect(state.answers).toEqual([
      {
        step: "main",
        item: "observer-1",
        q: "q-1",
        choice: 1,
        correct: false,
        firstTry: true,
        slide: 4,
      },
    ]);
    expect(events.at(-1)).toMatchObject({
      type: "answer",
      item: "observer-1",
      data: {
        q: "q-1",
        choice: 1,
        correct: false,
        firstTry: true,
        step: "main",
      },
    });
  });

  it("records the slide that the item last reported", () => {
    const { state } = run(
      deck(),
      progress(3),
      itemAnswer("q-3", 0),
      progress(7),
      itemAnswer("q-2", 0),
    );
    expect(state.answers.map((a) => a.slide)).toEqual([3, 7]);
  });

  it("records the slide of the manifest when the item reported none", () => {
    const { state } = run(deck(), itemAnswer("q-1", 0), itemAnswer("q-3", 0));
    expect(state.answers.map((a) => a.slide)).toEqual([2, null]);
  });

  it("marks it by the key of the manifest, whatever the item says", () => {
    const wrongButSaid = run(deck(), itemAnswer("q-1", 2, { correct: true }));
    expect(wrongButSaid.state.answers[0]?.correct).toBe(false);
    expect(wrongButSaid.events[0]).toMatchObject({ data: { correct: false } });
    const rightButSaid = run(deck(), itemAnswer("q-1", 0, { correct: false }));
    expect(rightButSaid.state.answers[0]?.correct).toBe(true);
  });

  it("keeps a retry as its own answer, with firstTry false", () => {
    const { state, events } = run(
      deck(),
      itemAnswer("q-1", 1),
      itemAnswer("q-1", 0, { firstTry: false }),
    );
    expect(state.answers.map((a) => [a.choice, a.correct, a.firstTry])).toEqual(
      [
        [1, false, true],
        [0, true, false],
      ],
    );
    expect(events).toHaveLength(2);
  });

  it("works for an html item", () => {
    const { events } = run(
      deck({ manifest: htmlManifest() }),
      itemAnswer("h-1", 0),
    );
    expect(events[0]).toMatchObject({ item: "drill-page", data: { q: "h-1" } });
  });

  it.each([
    ["a question that the manifest does not have", itemAnswer("nope", 0)],
    ["a choice past the last option", itemAnswer("q-1", 3)],
    ["a negative choice", itemAnswer("q-1", -1)],
    ["a fractional choice", itemAnswer("q-1", 0.5)],
  ])("is ignored for %s", (_name, action) => {
    ignored(deck(), action);
  });

  it.each([
    ["the check", sessionState({ step: "check", check: ["q-1"] })],
    [
      "the done screen",
      sessionState({ step: "done", finishedAt: NOW.toISOString() }),
    ],
    ["a listen", listen()],
    ["a quiz", deck({ manifest: quizManifest() })],
  ])("is ignored in %s", (_name, before) => {
    ignored(before, itemAnswer("q-1", 0));
  });

  it("is ignored for an item with no questions", () => {
    ignored(
      deck({ manifest: deckManifest({ questions: undefined }) }),
      itemAnswer("q-1", 0),
    );
  });
});

describe("done from the item", () => {
  it("finishes the main step, and makes one done event for the main item", () => {
    const { state, events } = run(deck(), itemDone);
    expect(state).toMatchObject({ step: "main", mainFinished: true });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: "done",
      item: "observer-1",
      data: {},
    });
  });

  it("is ignored the second time: done twice makes one event", () => {
    const once = run(deck(), itemDone);
    ignored(once.state, itemDone);
  });

  it.each([
    [
      "the done screen",
      sessionState({ step: "done", finishedAt: NOW.toISOString() }),
    ],
    ["a listen", listen()],
    ["a quiz", deck({ manifest: quizManifest() })],
  ])("is ignored in %s", (_name, before) => {
    ignored(before, itemDone);
  });

  it("does not move on by itself: the person taps Continue", () => {
    expect(run(deck(), itemDone).state.step).toBe("main");
  });
});

describe("leaving the main step", () => {
  it("does not move on before the item is finished", () => {
    ignored(deck(), next);
  });

  it("goes to the check after done, with the questions that were not asked: 3 at most", () => {
    const manifest = deckManifest({
      questions: ["a", "b", "c", "d", "e"].map((id) => question(id)),
    });
    const { state } = run(
      deck({ manifest }),
      itemAnswer("a", 0),
      itemAnswer("b", 2),
      itemDone,
      next,
    );
    expect(state).toMatchObject({
      step: "check",
      index: 0,
      check: ["c", "d", "e"],
    });
  });

  it("does not ask a missed question again, nor one that was right", () => {
    const manifest = deckManifest({
      questions: ["a", "b", "c", "d", "e", "f"].map((id) => question(id)),
    });
    const { state } = run(
      deck({ manifest }),
      itemAnswer("b", 2),
      itemAnswer("e", 0),
      itemDone,
      next,
    );
    expect(state.check).toEqual(["a", "c", "d"]);
  });

  it("asks only as many check questions as the item has left, up to 3", () => {
    const manifest = deckManifest({
      questions: ["a", "b", "c", "d", "e"].map((id) => question(id)),
    });
    const { state } = run(deck({ manifest }), itemDone, next);
    expect(state.check).toEqual(["a", "b", "c"]);
    const asked = run(
      deck({ manifest }),
      ...["a", "b", "c", "d"].map((q) => itemAnswer(q, 0)),
      itemDone,
      next,
    ).state;
    expect(asked.check).toEqual(["e"]);
  });

  it("goes from Continue straight to the done screen when the item asked all its questions", () => {
    const { state, events } = run(
      deck(),
      itemAnswer("q-1", 0),
      itemAnswer("q-2", 2),
      itemAnswer("q-3", 0),
      itemDone,
      next,
    );
    expect(state).toMatchObject({
      step: "done",
      check: [],
      mainFinished: true,
      finishedAt: NOW.toISOString(),
    });
    expect(events.map((e) => e.type)).toEqual([
      "answer",
      "answer",
      "answer",
      "done",
    ]);
  });

  it("goes straight to the done screen when the item has no questions", () => {
    const { state } = run(
      deck({ manifest: deckManifest({ questions: undefined }) }),
      itemDone,
      next,
    );
    expect(state).toMatchObject({
      step: "done",
      check: [],
      finishedAt: NOW.toISOString(),
    });
  });

  it("moves on once, however often Continue is tapped", () => {
    const once = run(deck(), itemDone, next);
    ignored(once.state, next);
  });

  it("takes the questions that were asked from the main step, and not from the answers of an old warm-up", () => {
    const oldMiss: SessionAnswer = {
      step: "warmup",
      item: "strategy-1",
      q: "q-1",
      choice: 2,
      correct: false,
      firstTry: true,
      slide: null,
    };
    const { state } = run(
      deck({ answers: [oldMiss] }),
      itemAnswer("q-3", 0),
      itemDone,
      next,
    );
    expect(state.check).toEqual(["q-1", "q-2"]);
  });

  it("counts the item as done when the person leaves with Finish, though the item never said so", () => {
    const { state, events } = run(deck(), { type: "finishMain" });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: "done",
      item: "observer-1",
      data: {},
    });
    expect(state).toMatchObject({
      step: "check",
      mainFinished: true,
      check: ["q-1", "q-2", "q-3"],
    });
  });

  it("makes the done event at any slide: a deck left at slide 13 of 17 is done", () => {
    const { state, events } = run(deck(), progress(13, 17), {
      type: "finishMain",
    });
    expect(state.step).toBe("check");
    expect(events.map((e) => e.type)).toEqual(["progress", "done"]);
  });

  it("makes one done event only: a done from the item after Finish is ignored, and so is a second Finish", () => {
    const toCheck = run(deck(), { type: "finishMain" }).state;
    ignored(toCheck, itemDone);
    ignored(toCheck, { type: "finishMain" });
    const toDone = run(
      deck({ manifest: htmlManifest({ questions: undefined }) }),
      { type: "finishMain" },
    ).state;
    ignored(toDone, itemDone);
    ignored(toDone, { type: "finishMain" });
  });

  it("takes the next 3 unasked questions when the person leaves with Finish after 2", () => {
    const manifest = deckManifest({
      questions: ["a", "b", "c", "d", "e"].map((id) => question(id)),
    });
    const { state } = run(
      deck({ manifest }),
      itemAnswer("a", 0),
      itemAnswer("b", 2),
      { type: "finishMain" },
    );
    expect(state).toMatchObject({
      step: "check",
      mainFinished: true,
      check: ["c", "d", "e"],
    });
  });

  it("goes from Finish to the done screen when the item asked every question", () => {
    const { state } = run(
      deck(),
      itemAnswer("q-1", 0),
      itemAnswer("q-2", 0),
      itemAnswer("q-3", 0),
      { type: "finishMain" },
    );
    expect(state).toMatchObject({ step: "done", check: [] });
  });

  it("goes from Finish to the done screen when there is no check, with its done event", () => {
    const { state, events } = run(
      deck({ manifest: htmlManifest({ questions: undefined }) }),
      {
        type: "finishMain",
      },
    );
    expect(state.step).toBe("done");
    expect(events.map((e) => e.type)).toEqual(["done"]);
  });

  it("ignores Finish once the item is finished, in a quiz and in other steps", () => {
    const finished = run(deck(), itemDone).state;
    ignored(finished, { type: "finishMain" });
    ignored(deck({ manifest: quizManifest() }), { type: "finishMain" });
    ignored(sessionState({ step: "check", check: ["q-1"] }), {
      type: "finishMain",
    });
  });

  it("counts a listen as done with Finish too", () => {
    const { state, events } = run(listen(), { type: "finishMain" });
    expect(state.step).toBe("check");
    expect(events.map((e) => e.type)).toEqual(["done"]);
  });
});

describe("a listen", () => {
  it("keeps its position, with no event", () => {
    const { state, events } = run(listen(), {
      type: "listenPosition",
      seconds: 93.5,
    });
    expect(state.listenPosition).toBe(93.5);
    expect(state.rev).toBe(1);
    expect(events).toEqual([]);
  });

  it("ignores a position that is the same, that is below 0, or that is not a number", () => {
    ignored(listen({ listenPosition: 10 }), {
      type: "listenPosition",
      seconds: 10,
    });
    ignored(listen(), { type: "listenPosition", seconds: -1 });
    ignored(listen(), { type: "listenPosition", seconds: Number.NaN });
    ignored(listen(), {
      type: "listenPosition",
      seconds: Number.POSITIVE_INFINITY,
    });
  });

  it("ignores a position in another step and for another kind of item", () => {
    ignored(sessionState({ step: "check", check: ["q-1"] }), {
      type: "listenPosition",
      seconds: 5,
    });
    ignored(deck(), { type: "listenPosition", seconds: 5 });
  });

  it("finishes at the end of the audio, with one done event", () => {
    const { state, events } = run(listen(), { type: "listenEnded" });
    expect(state).toMatchObject({ step: "main", mainFinished: true });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: "done", item: "median-voter" });
  });

  it("ignores a second end, and an end for another kind of item or step", () => {
    ignored(run(listen(), { type: "listenEnded" }).state, {
      type: "listenEnded",
    });
    ignored(deck(), { type: "listenEnded" });
    ignored(
      sessionState({
        manifest: listenManifest(),
        step: "check",
        check: ["m-1"],
      }),
      { type: "listenEnded" },
    );
  });

  it("moves on to the check, or to the done screen, after Continue", () => {
    expect(run(listen(), { type: "listenEnded" }, next).state).toMatchObject({
      step: "check",
      check: ["m-1"],
    });
    const bare = listen({ manifest: listenManifest({ questions: undefined }) });
    expect(run(bare, { type: "listenEnded" }, next).state.step).toBe("done");
  });
});

describe("the rating", () => {
  const done = () =>
    sessionState({ step: "done", finishedAt: NOW.toISOString() });

  it("is kept, and makes one rating event for the main item", () => {
    const { state, events } = run(done(), { type: "rate", rating: "too-hard" });
    expect(state.rating).toBe("too-hard");
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: "rating",
      item: "observer-1",
      data: { rating: "too-hard" },
    });
  });

  it("can change, and each change makes one event: the last one counts", () => {
    const { state, events } = run(
      done(),
      { type: "rate", rating: "too-hard" },
      { type: "rate", rating: "about-right" },
      { type: "rate", rating: "too-easy" },
    );
    expect(state.rating).toBe("too-easy");
    expect(events.map((e) => e.data)).toEqual([
      { rating: "too-hard" },
      { rating: "about-right" },
      { rating: "too-easy" },
    ]);
  });

  it("makes no event when the same rating is tapped again", () => {
    const rated = run(done(), { type: "rate", rating: "about-right" });
    ignored(rated.state, { type: "rate", rating: "about-right" });
  });

  it("is ignored before the done screen", () => {
    ignored(sessionState({ step: "check", check: ["q-1"] }), {
      type: "rate",
      rating: "too-easy",
    });
    ignored(deck(), { type: "rate", rating: "too-easy" });
  });

  it("does not move the finish time", () => {
    const finished = run(
      deck({ manifest: deckManifest({ questions: undefined }) }),
      itemDone,
      next,
    ).state;
    const rated = reduce(
      finished,
      { type: "rate", rating: "too-easy" },
      LATER,
      ids(),
    );
    expect(rated.state.finishedAt).toBe(NOW.toISOString());
  });
});
