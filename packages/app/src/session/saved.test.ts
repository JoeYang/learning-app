import { describe, expect, it } from "vitest";
import {
  deckManifest,
  listenManifest,
  quizManifest,
  sessionState,
  warmupQuestion,
} from "../testing/fixtures";
import { SAVED_VERSION, parseSaved, toSaved } from "./saved";
import type { SessionAnswer, SessionState } from "./types";

const answer = (over: Partial<SessionAnswer> = {}): SessionAnswer => ({
  step: "main",
  item: "observer-1",
  q: "q-1",
  choice: 1,
  correct: false,
  firstTry: true,
  slide: 2,
  ...over,
});

/** A state at each place a session can be, so that a round trip covers every shape. */
const states: [string, SessionState][] = [
  ["a new session at its main step", sessionState({ step: "main" })],
  [
    "a deck in its main step",
    sessionState({
      step: "main",
      progress: { at: 2, of: 12 },
      answers: [
        answer(),
        answer({ step: "warmup", item: "strategy-1", q: "w-1", slide: null }),
      ],
      rev: 5,
    }),
  ],
  [
    "a check step",
    sessionState({
      step: "check",
      index: 1,
      check: ["q-1", "q-2", "q-3"],
      mainFinished: true,
    }),
  ],
  [
    "a quiz at its third question",
    sessionState({
      manifest: quizManifest(),
      warmup: [],
      step: "main",
      index: 2,
    }),
  ],
  [
    "a listen with a saved position",
    sessionState({
      manifest: listenManifest(),
      warmup: [],
      step: "main",
      listenPosition: 93.5,
    }),
  ],
  [
    "a skipped question",
    sessionState({
      step: "main",
      answers: [answer({ choice: null, firstTry: false, slide: null })],
    }),
  ],
  [
    "a finished session with a rating",
    sessionState({
      step: "done",
      mainFinished: true,
      rating: "about-right",
      finishedAt: "2026-12-05T09:13:00.000Z",
      rev: 40,
    }),
  ],
];

describe("a saved record", () => {
  it("has a format version, and a state", () => {
    const saved = toSaved(sessionState());
    expect(saved.version).toBe(SAVED_VERSION);
    expect(saved.state.id).toBe(sessionState().id);
  });

  it.each(states)("round-trips %s, also through JSON", (_name, state) => {
    expect(parseSaved(toSaved(state))).toEqual({ ok: true, state });
    const viaJson: unknown = JSON.parse(JSON.stringify(toSaved(state)));
    expect(parseSaved(viaJson)).toEqual({ ok: true, state });
  });
});

describe("a record in the warm-up step", () => {
  /** A record as a session saved before warm-ups were taken out was: at its second warm-up question. */
  const inWarmup = (manifest = deckManifest()) => {
    const { state } = toSaved(
      sessionState({
        manifest,
        warmup: [
          warmupQuestion("strategy-1", "w-1"),
          warmupQuestion("iter-1", "w-2"),
        ],
        answers: [
          answer({ step: "warmup", item: "strategy-1", q: "w-1", slide: null }),
        ],
        rev: 4,
      }),
    );
    return {
      state,
      record: {
        version: SAVED_VERSION,
        state: { ...state, step: "warmup", index: 1 },
      },
    };
  };

  it("is read as the main step, at its first place, with the answers and the warm-up questions kept", () => {
    const { state, record } = inWarmup();
    expect(parseSaved(record)).toEqual({
      ok: true,
      state: { ...state, step: "main", index: 0 },
    });
  });

  it("is read as the main step of a quiz at its first question", () => {
    const result = parseSaved(inWarmup(quizManifest()).record);
    expect(result.ok && [result.state.step, result.state.index]).toEqual([
      "main",
      0,
    ]);
  });
});

describe("the feed version of a record", () => {
  const withKey = (value: unknown) => {
    const { state } = toSaved(sessionState());
    return parseSaved({
      version: SAVED_VERSION,
      state: { ...state, feedVersion: value },
    });
  };

  it("loads as null when the record has no feedVersion key", () => {
    const state = Object.fromEntries(
      Object.entries(sessionState()).filter(([key]) => key !== "feedVersion"),
    );
    const result = parseSaved({ version: SAVED_VERSION, state });
    expect(result.ok && result.state.feedVersion).toBeNull();
  });

  it("keeps a number through a round trip", () => {
    const state = sessionState({ step: "main", feedVersion: 7 });
    expect(parseSaved(toSaved(state))).toEqual({ ok: true, state });
  });

  it.each([-1, 1.5, "3"])("is damaged when it is %j", (value) => {
    expect(withKey(value).ok).toBe(false);
  });
});

describe("a record in another format version", () => {
  it.each([0, 2, 99, -1, 1.5])(
    "is refused for version %j, and names it",
    (version) => {
      const result = parseSaved({ ...toSaved(sessionState()), version });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toMatch(/version/i);
    },
  );

  it("says which version it found and which the app reads", () => {
    const result = parseSaved({ ...toSaved(sessionState()), version: 7 });
    expect(result).toEqual({
      ok: false,
      reason: `unknown format version 7 (this app reads version ${String(SAVED_VERSION)})`,
    });
  });

  it.each(["1", null, undefined, true, {}])(
    "is refused when the version is %j",
    (version) => {
      const result = parseSaved({ ...toSaved(sessionState()), version });
      expect(result.ok).toBe(false);
    },
  );
});

describe("a damaged record", () => {
  const damaged = (state: object) =>
    parseSaved({ version: SAVED_VERSION, state });
  const base = sessionState();

  it.each([null, undefined, "text", 5, true, [], [toSaved(base)]])(
    "is refused when it is %j",
    (raw) => {
      const result = parseSaved(raw);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toMatch(/^damaged/);
    },
  );

  it("is refused with no state", () => {
    expect(parseSaved({ version: SAVED_VERSION }).ok).toBe(false);
  });

  it("is refused with an unknown key beside the state", () => {
    expect(parseSaved({ ...toSaved(base), extra: 1 }).ok).toBe(false);
  });

  it("is refused with an unknown key in the state", () => {
    expect(damaged({ ...base, extra: 1 }).ok).toBe(false);
  });

  it.each([
    "id",
    "manifest",
    "warmup",
    "step",
    "index",
    "check",
    "answers",
    "progress",
    "listenPosition",
    "mainFinished",
    "rating",
    "startedAt",
    "finishedAt",
    "rev",
  ])("is refused when the state has no %s", (key) => {
    expect(damaged({ ...base, [key]: undefined }).ok).toBe(false);
  });

  it.each([
    ["an id that is not a UUID", { id: "abc" }],
    ["an unknown step", { step: "cooldown" }],
    ["a negative index", { index: -1 }],
    ["a fractional index", { index: 0.5 }],
    ["a rev that is negative", { rev: -1 }],
    ["a rev that is not a number", { rev: "3" }],
    ["a time that is not a time", { startedAt: "yesterday" }],
    ["a time with an offset", { startedAt: "2026-12-05T09:00:00+10:00" }],
    ["a listen position below 0", { listenPosition: -3 }],
    [
      "a listen position that is not finite",
      { listenPosition: Number.POSITIVE_INFINITY },
    ],
    ["a progress with at past of", { progress: { at: 5, of: 3 } }],
    ["a progress of 0", { progress: { at: 0, of: 3 } }],
    [
      "a rating that does not exist",
      { step: "done", finishedAt: "2026-12-05T09:13:00.000Z", rating: "great" },
    ],
    ["a manifest that the schema refuses", { manifest: { id: "x" } }],
    [
      "a manifest of an unknown kind",
      { manifest: { ...deckManifest(), kind: "slides" } },
    ],
    ["answers that are not a list", { answers: {} }],
    [
      "an answer with a choice past the last option",
      { answers: [answer({ choice: 6 })] },
    ],
    [
      "an answer with an unknown step",
      { answers: [{ ...answer(), step: "later" }] },
    ],
    ["an answer with a slide of 0", { answers: [answer({ slide: 0 })] }],
    [
      "an answer with an item that is not a slug",
      { answers: [answer({ item: "Bad Id" })] },
    ],
    [
      "a warm-up question with no title",
      {
        warmup: [{ item: "a", question: warmupQuestion("a", "w-1").question }],
      },
    ],
  ])("is refused with %s", (_name, over) => {
    const result = damaged({ ...base, ...over });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/^damaged: /);
  });

  it.each([
    [
      "the warm-up index is past the last warm-up question",
      { step: "warmup", warmup: [warmupQuestion("a", "w-1")], index: 2 },
    ],
    [
      "the step is the warm-up and there is no warm-up question",
      { step: "warmup", warmup: [] },
    ],
    [
      "a check question is not in the manifest",
      { step: "check", index: 0, check: ["nope"] },
    ],
    [
      "the check index is past the last check question",
      { step: "check", index: 1, check: ["q-1"] },
    ],
    ["the check step has no questions", { step: "check", index: 0, check: [] }],
    ["a deck has an index in its main step", { step: "main", index: 1 }],
    [
      "a quiz index is past its last question",
      { manifest: quizManifest(), warmup: [], step: "main", index: 3 },
    ],
    [
      "a quiz has check questions",
      { manifest: quizManifest(), warmup: [], step: "main", check: ["s-1"] },
    ],
    ["a session is done and has no finish time", { step: "done" }],
    [
      "a session is not done and has a finish time",
      { finishedAt: "2026-12-05T09:13:00.000Z" },
    ],
    [
      "a rating comes before the done screen",
      { step: "main", rating: "too-hard" },
    ],
  ])("is refused when %s", (_name, over) => {
    const result = damaged({ ...base, ...over });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/^damaged: /);
  });

  it("says where it is damaged", () => {
    const result = damaged({ ...base, rev: -1 });
    expect(result).toEqual({
      ok: false,
      reason: expect.stringMatching(/^damaged: state\.rev: /) as unknown,
    });
  });

  it("does not throw on any input", () => {
    for (const raw of [[], Object.create(null), new Date(), () => 1]) {
      expect(() => parseSaved(raw)).not.toThrow();
    }
  });
});
