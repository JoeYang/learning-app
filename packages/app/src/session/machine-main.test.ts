import { describe, expect, it } from "vitest";
import {
  htmlManifest,
  listenManifest,
  quizManifest,
  sessionState,
} from "../testing/fixtures";
import { NOW, ids, progress, run } from "../testing/run";
import { reduce } from "./machine";
import type { SessionAction, SessionState } from "./types";

/** A deck in its main step, with the warm-up over. */
const deck = (over: Partial<SessionState> = {}) =>
  sessionState({ step: "main", warmup: [], ...over });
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
    ["the warm-up", sessionState()],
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
