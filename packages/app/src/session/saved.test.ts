import { describe, expect, it } from "vitest";
import {
  deckManifest,
  listenManifest,
  quizManifest,
  sessionState,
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
  ["a new session at the warm-up", sessionState()],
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
      answers: [
        answer({ choice: null, firstTry: false, step: "warmup", slide: null }),
      ],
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
