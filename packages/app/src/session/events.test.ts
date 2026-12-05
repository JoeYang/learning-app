import { studyEventInputSchema } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { makeEvent, type EventDraft } from "./events";

const SESSION = "6f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const NOW = new Date("2026-12-05T09:30:15.250Z");

/** An id maker that counts, so that a test can tell the ids apart. */
function counter() {
  let n = 0;
  return () => {
    n += 1;
    return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  };
}

const progress: EventDraft = {
  type: "progress",
  item: "observer-1",
  data: { at: 2, of: 12 },
};
const mainAnswer = {
  type: "answer",
  item: "observer-1",
  data: { q: "q-1", choice: 1, correct: false, firstTry: true, step: "main" },
} satisfies EventDraft;
const warmupAnswer: EventDraft = {
  type: "answer",
  item: "strategy-1",
  data: { q: "w-1", choice: 0, correct: true, firstTry: true, step: "warmup" },
};
const done: EventDraft = { type: "done", item: "observer-1" };
const rating: EventDraft = {
  type: "rating",
  item: "observer-1",
  data: { rating: "about-right" },
};

const drafts: [string, EventDraft][] = [
  ["a progress", progress],
  ["an answer in the main step", mainAnswer],
  ["an answer in the warm-up", warmupAnswer],
  ["a done", done],
  ["a rating", rating],
];

describe("makeEvent", () => {
  it.each(drafts)("builds %s that the schema accepts", (_name, draft) => {
    const event = makeEvent(draft, SESSION, NOW, counter());
    expect(studyEventInputSchema.safeParse(event).success).toBe(true);
  });

  it.each(drafts)(
    "sets the session, the item, the type and the time of %s",
    (_name, draft) => {
      const event = makeEvent(draft, SESSION, NOW, counter());
      expect(event.session).toBe(SESSION);
      expect(event.item).toBe(draft.item);
      expect(event.type).toBe(draft.type);
      expect(event.at).toBe("2026-12-05T09:30:15.250Z");
    },
  );

  it("takes the id from the id maker, one for each event", () => {
    const newId = counter();
    const ids = drafts.map(([, d]) => makeEvent(d, SESSION, NOW, newId).id);
    expect(new Set(ids).size).toBe(drafts.length);
    expect(ids[0]).toBe("00000000-0000-4000-8000-000000000001");
  });

  it("uses crypto.randomUUID when no id maker is given", () => {
    const a = makeEvent(progress, SESSION, NOW);
    const b = makeEvent(progress, SESSION, NOW);
    expect(a.id).not.toBe(b.id);
    expect(studyEventInputSchema.safeParse(a).success).toBe(true);
  });

  it("carries the progress data as it was given", () => {
    expect(makeEvent(progress, SESSION, NOW, counter())).toMatchObject({
      type: "progress",
      data: { at: 2, of: 12 },
    });
  });

  it("carries the step of an answer, and the item that the draft names", () => {
    expect(makeEvent(warmupAnswer, SESSION, NOW, counter())).toMatchObject({
      item: "strategy-1",
      type: "answer",
      data: { step: "warmup", q: "w-1" },
    });
  });

  it("gives a done event no data keys", () => {
    expect(makeEvent(done, SESSION, NOW, counter()).data).toEqual({});
  });

  it("carries the rating", () => {
    expect(makeEvent(rating, SESSION, NOW, counter())).toMatchObject({
      type: "rating",
      data: { rating: "about-right" },
    });
  });

  it("throws for a field that the schema does not know", () => {
    const draft = {
      ...mainAnswer,
      data: { ...mainAnswer.data, extra: 1 },
    } as EventDraft;
    expect(() => makeEvent(draft, SESSION, NOW, counter())).toThrow();
  });

  it.each([
    [
      "progress with at past of",
      { type: "progress", item: "a", data: { at: 5, of: 3 } },
    ],
    ["an item that is not a slug", { type: "done", item: "Bad Item" }],
    [
      "a choice past the last option",
      {
        type: "answer",
        item: "a",
        data: {
          q: "q-1",
          choice: 9,
          correct: true,
          firstTry: true,
          step: "main",
        },
      },
    ],
    [
      "a rating that does not exist",
      { type: "rating", item: "a", data: { rating: "great" } },
    ],
  ] as [string, unknown][])(
    "throws for %s, so a bad event is never queued",
    (_name, draft) => {
      expect(() =>
        makeEvent(draft as EventDraft, SESSION, NOW, counter()),
      ).toThrow();
    },
  );

  it("throws for a session that is not a UUID", () => {
    expect(() => makeEvent(done, "session-1", NOW, counter())).toThrow();
  });

  it("throws for an id maker that makes something that is not a UUID", () => {
    expect(() => makeEvent(done, SESSION, NOW, () => "event-1")).toThrow();
  });

  it("throws for a time that is not valid", () => {
    expect(() =>
      makeEvent(done, SESSION, new Date(Number.NaN), counter()),
    ).toThrow();
  });
});
