import { describe, expect, it } from "vitest";
import {
  OLD_ID,
  savedFinished,
  savedInMain,
  savedInWarmup,
  savedWithFeedVersion,
} from "../testing/old-saved";
import { parseSaved } from "./saved";

/** What a phone that saved a session before warm-ups were taken out still gets. */

const records = [
  ["stopped in a warm-up", savedInWarmup],
  ["in its main step", savedInMain],
  ["finished", savedFinished],
] as const;

describe("a session saved before warm-ups were taken out", () => {
  it.each(records)("loads when it is %s", (_name, make) => {
    const result = parseSaved(make());
    expect(result.ok).toBe(true);
    expect(result.ok && result.state.id).toBe(OLD_ID);
  });

  it.each(records)(
    "loads when it is %s, after a trip through JSON",
    (_name, make) => {
      const viaJson: unknown = JSON.parse(JSON.stringify(make()));
      expect(parseSaved(viaJson).ok).toBe(true);
    },
  );

  it("resumes at the main item when it stopped in a warm-up, with the answer that was given", () => {
    const result = parseSaved(savedInWarmup());
    expect(result.ok && result.state).toMatchObject({
      step: "main",
      index: 0,
      progress: null,
      mainFinished: false,
      rev: 2,
    });
    expect(result.ok && result.state.manifest.id).toBe("observer-1");
    expect(result.ok && result.state.answers.map((a) => a.q)).toEqual(["w-1"]);
  });

  it("resumes at the main item when it stopped in a warm-up, after a trip through JSON", () => {
    const viaJson: unknown = JSON.parse(JSON.stringify(savedInWarmup()));
    const result = parseSaved(viaJson);
    expect(result.ok && [result.state.step, result.state.index]).toEqual([
      "main",
      0,
    ]);
  });

  it.each(records)(
    "drops the warm-up questions from the state when it is %s",
    (_name, make) => {
      const result = parseSaved(make());
      expect(result.ok && "warmup" in result.state).toBe(false);
    },
  );

  it("keeps the deck at its slide, and the answers that were given, and drops its feed version", () => {
    const result = parseSaved(savedInMain());
    expect(result.ok && result.state).toMatchObject({
      step: "main",
      index: 0,
      progress: { at: 2, of: 12 },
      rev: 6,
    });
    expect(result.ok && "feedVersion" in result.state).toBe(false);
    expect(result.ok && result.state.manifest.id).toBe("observer-1");
    expect(result.ok && result.state.answers.map((a) => a.q)).toEqual([
      "w-1",
      "w-2",
    ]);
  });

  it("keeps a finished session finished, with its rating, finish time and every answer", () => {
    const result = parseSaved(savedFinished());
    expect(result.ok && result.state).toMatchObject({
      step: "done",
      rating: "about-right",
      finishedAt: "2026-12-05T09:13:00.000Z",
      mainFinished: true,
    });
    expect(result.ok && result.state.answers.map((a) => a.step)).toEqual([
      "warmup",
      "main",
      "main",
    ]);
  });

  it("loads when it is from before the feed version, with no feedVersion key", () => {
    const record = savedInMain();
    delete (record.state as { feedVersion?: number }).feedVersion;
    const result = parseSaved(record);
    expect(result.ok).toBe(true);
    expect(result.ok && "feedVersion" in result.state).toBe(false);
  });
});

describe("a session saved before the feed was taken out", () => {
  it("loads in progress, at its slide, with its answer, and drops its feed version", () => {
    const result = parseSaved(savedWithFeedVersion());
    expect(result.ok && result.state).toMatchObject({
      id: OLD_ID,
      step: "main",
      index: 0,
      progress: { at: 4, of: 12 },
      finishedAt: null,
      rev: 5,
    });
    expect(result.ok && result.state.answers.map((a) => a.q)).toEqual(["q-1"]);
    expect(result.ok && "feedVersion" in result.state).toBe(false);
  });

  it("loads after a trip through JSON", () => {
    const viaJson: unknown = JSON.parse(JSON.stringify(savedWithFeedVersion()));
    expect(parseSaved(viaJson).ok).toBe(true);
  });

  it("is damaged, not read, when its feed version is not a whole number of 0 or more", () => {
    for (const feedVersion of [-1, 1.5, "2"]) {
      const record = savedWithFeedVersion();
      const result = parseSaved({
        ...record,
        state: { ...record.state, feedVersion },
      });
      expect(result).toMatchObject({ ok: false });
    }
  });
});

describe("a session saved before warm-ups were taken out, and damaged", () => {
  const warmup = savedInWarmup().state.warmup;
  const answer = {
    step: "warmup",
    item: "strategy-1",
    q: "w-1",
    choice: 0,
    correct: true,
    firstTry: true,
    slide: null,
  };
  const damaged = (over: object) => {
    const record = savedInWarmup();
    return parseSaved({ ...record, state: { ...record.state, ...over } });
  };

  it.each([
    [
      "a warm-up question with no why",
      { warmup: [{ item: "a", title: "A", question: { id: "w-1" } }] },
    ],
    [
      "more warm-up questions than an entry may list",
      { warmup: Array.from({ length: 6 }, () => warmup[0]) },
    ],
    ["a warm-up that is not a list", { warmup: "w-1" }],
    ["a warm-up place past the last warm-up question", { index: 2 }],
    ["a step in the warm-up with no warm-up question", { warmup: [] }],
    [
      "an answer of an unknown step",
      { answers: [{ ...answer, step: "cooldown" }] },
    ],
  ])("is refused with %s", (_name, over) => {
    const result = damaged(over);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/^damaged: /);
  });
});
