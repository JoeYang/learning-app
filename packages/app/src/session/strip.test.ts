import { describe, expect, it } from "vitest";
import {
  deckManifest,
  htmlManifest,
  listenManifest,
  question,
  quizManifest,
  sessionState,
} from "../testing/fixtures";
import { stripChecks } from "./strip";

const NOW = "2026-12-05T09:30:00.000Z";

describe("stripChecks: the check count of the step strip", () => {
  it.each([
    ["a deck", deckManifest()],
    ["a listen", listenManifest()],
    ["an html item", htmlManifest()],
  ])(
    "is null while the main step of %s runs: the check is not chosen yet",
    (_name, manifest) => {
      expect(stripChecks(sessionState({ manifest, step: "main" }))).toBeNull();
    },
  );

  it("is still null when the item is finished but Continue is not tapped: the check is chosen then", () => {
    const state = sessionState({ step: "main", mainFinished: true });
    expect(stripChecks(state)).toBeNull();
  });

  it("does not guess from the manifest: a deck of 5 questions says nothing in its main step", () => {
    const manifest = deckManifest({
      questions: ["a", "b", "c", "d", "e"].map((id) => question(id)),
    });
    expect(stripChecks(sessionState({ manifest, step: "main" }))).toBeNull();
  });

  it("is the number of questions that were chosen, in the check step", () => {
    const state = sessionState({
      step: "check",
      mainFinished: true,
      check: ["q-2", "q-3"],
    });
    expect(stripChecks(state)).toBe(2);
    expect(stripChecks({ ...state, check: ["q-1", "q-2", "q-3"] })).toBe(3);
  });

  it("is the number that was chosen, and not the most the check holds, on the done screen", () => {
    const manifest = deckManifest({
      questions: ["a", "b", "c", "d", "e"].map((id) => question(id)),
    });
    const done = sessionState({
      manifest,
      step: "done",
      mainFinished: true,
      finishedAt: NOW,
    });
    expect(stripChecks({ ...done, check: ["d", "e"] })).toBe(2);
    expect(stripChecks({ ...done, check: ["c"] })).toBe(1);
    expect(stripChecks({ ...done, check: ["c", "d", "e"] })).toBe(3);
  });

  it("is 0 once the main step ended with no question left to ask: the check never ran", () => {
    const done = sessionState({
      step: "done",
      mainFinished: true,
      finishedAt: NOW,
      check: [],
    });
    expect(stripChecks(done)).toBe(0);
  });

  it("is 0 from the start for a quiz: it has no check step", () => {
    expect(stripChecks(sessionState({ manifest: quizManifest() }))).toBe(0);
    expect(
      stripChecks(
        sessionState({
          manifest: quizManifest(),
          step: "done",
          finishedAt: NOW,
        }),
      ),
    ).toBe(0);
  });

  it("is 0 from the start for an item with no questions", () => {
    const bare = deckManifest({ questions: undefined });
    expect(stripChecks(sessionState({ manifest: bare }))).toBe(0);
    const noListen = listenManifest({ questions: undefined });
    expect(stripChecks(sessionState({ manifest: noListen }))).toBe(0);
  });
});
