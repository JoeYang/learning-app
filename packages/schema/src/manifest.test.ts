import { describe, expect, it } from "vitest";
import { LIMITS } from "./common";
import { manifestSchema, questionSchema } from "./manifest";

const question = (over: object = {}) => ({
  id: "obs-3",
  prompt: "Who is told when the subject changes?",
  options: ["The observers", "The subject"],
  answer: 0,
  why: "The subject notifies every observer it holds.",
  ...over,
});

const base = {
  id: "java-observer-1",
  version: 3,
  title: "The Observer pattern, part 1",
  track: "Java design patterns",
  minutes: 10,
};
const deck = {
  ...base,
  kind: "deck",
  entry: "index.html",
  questions: [question()],
};
const quiz = { ...base, kind: "quiz", questions: [question()] };
const listen = { ...base, kind: "listen", entry: "episode.mp3" };
const html = { ...base, kind: "html", entry: "page.html" };

/** The dotted paths of every issue, or [] when the input is accepted. */
function refusedAt(input: unknown): string[] {
  const result = manifestSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => i.path.join("."));
}
const text = (n: number, ch = "a") => ch.repeat(n);

describe("manifestSchema: valid items", () => {
  it.each([
    ["deck", deck],
    ["quiz", quiz],
    ["listen", listen],
    ["html", html],
    ["listen with an m4a file", { ...listen, entry: "episode.m4a" }],
    ["deck without questions", { ...deck, questions: undefined }],
  ])("accepts a %s", (_name, input) => {
    expect(manifestSchema.safeParse(input).success).toBe(true);
  });

  it("returns the parsed value with its kind", () => {
    const parsed = manifestSchema.parse(deck);
    expect(parsed.kind).toBe("deck");
    expect(parsed.questions?.[0]?.answer).toBe(0);
  });
});

describe("manifestSchema: required fields and kind", () => {
  it.each(["id", "version", "title", "track", "kind", "minutes", "entry"])(
    "refuses a deck with no %s",
    (key) => {
      expect(refusedAt({ ...deck, [key]: undefined })).toContain(key);
    },
  );

  it.each(["video", "DECK", "", 3, null])("refuses the kind %j", (kind) => {
    expect(refusedAt({ ...deck, kind })).toContain("kind");
  });

  it.each(["id", "prompt", "options", "answer", "why"])(
    "refuses a question with no %s",
    (key) => {
      expect(
        refusedAt({ ...quiz, questions: [question({ [key]: undefined })] }),
      ).toContain(`questions.0.${key}`);
    },
  );
});

describe("manifestSchema: quiz, entry and questions", () => {
  it("refuses a quiz with an entry", () => {
    const result = manifestSchema.safeParse({ ...quiz, entry: "index.html" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({
      code: "unrecognized_keys",
      keys: ["entry"],
    });
  });

  it.each([
    ["missing", undefined],
    ["empty", []],
  ])("refuses a quiz whose questions are %s", (_name, questions) => {
    expect(refusedAt({ ...quiz, questions })).toContain("questions");
  });

  it("refuses an empty question list on a deck", () => {
    expect(refusedAt({ ...deck, questions: [] })).toContain("questions");
  });

  it.each([
    ["a folder", "slides/index.html"],
    ["a parent folder", "../index.html"],
    ["an absolute path", "/index.html"],
    ["a URL", "https://example.com/index.html"],
    ["a backslash", "a\\b.html"],
    ["the wrong extension", "index.htm"],
    ["no extension", "index"],
    ["a script", "index.js"],
    ["a hidden file", ".html"],
    ["a double extension", "index.html.js"],
  ])("refuses a deck entry with %s", (_name, entry) => {
    expect(refusedAt({ ...deck, entry })).toContain("entry");
  });

  it.each([
    "episode.html",
    "episode.wav",
    "audio/episode.mp3",
    "episode.mp3.html",
  ])("refuses the listen entry %s", (entry) => {
    expect(refusedAt({ ...listen, entry })).toContain("entry");
  });

  it.each(["index.mp3", "../x.html"])("refuses the html entry %s", (entry) => {
    expect(refusedAt({ ...html, entry })).toContain("entry");
  });
});

describe("manifestSchema: question rules", () => {
  it.each([
    ["one past the last option", 2],
    ["negative", -1],
    ["not a whole number", 0.5],
    ["a string", "0"],
  ])("refuses an answer that is %s", (_name, answer) => {
    expect(refusedAt({ ...quiz, questions: [question({ answer })] })).toContain(
      "questions.0.answer",
    );
  });

  it("accepts an answer on the last option", () => {
    expect(questionSchema.safeParse(question({ answer: 1 })).success).toBe(
      true,
    );
  });

  it("refuses duplicate question ids", () => {
    expect(
      refusedAt({ ...quiz, questions: [question(), question()] }),
    ).toContain("questions");
  });

  it("refuses an answer index that is out of range in a deck too", () => {
    expect(
      refusedAt({ ...deck, questions: [question({ answer: 9 })] }),
    ).toContain("questions.0.answer");
  });

  it.each([
    ["one option", 1, false],
    ["two options", 2, true],
    ["six options", LIMITS.optionsMax, true],
    ["seven options", LIMITS.optionsMax + 1, false],
  ])("%s: accepted is %s", (_name, count, ok) => {
    const options = Array.from(
      { length: count },
      (_, i) => `option ${String(i)}`,
    );
    expect(
      refusedAt({ ...quiz, questions: [question({ options })] }).length === 0,
    ).toBe(ok);
  });

  it("accepts 30 questions and refuses 31", () => {
    const many = (n: number) =>
      Array.from({ length: n }, (_, i) => question({ id: `q-${String(i)}` }));
    expect(
      refusedAt({ ...quiz, questions: many(LIMITS.questionsMax) }),
    ).toEqual([]);
    expect(
      refusedAt({ ...quiz, questions: many(LIMITS.questionsMax + 1) }),
    ).toContain("questions");
  });
});

describe("manifestSchema: the slide of a question", () => {
  it("accepts a question with no slide", () => {
    expect(refusedAt({ ...deck, questions: [question()] })).toEqual([]);
  });

  it.each([1, 2, 40])("accepts the slide %j", (slide) => {
    expect(refusedAt({ ...deck, questions: [question({ slide })] })).toEqual(
      [],
    );
  });

  it("keeps the slide in the parsed question", () => {
    const parsed = manifestSchema.parse({
      ...deck,
      questions: [question({ slide: 4 })],
    });
    expect(parsed.questions?.[0]?.slide).toBe(4);
  });

  it.each([
    ["0", 0],
    ["negative", -1],
    ["not a whole number", 1.5],
    ["a string", "2"],
    ["null", null],
  ])("refuses a slide that is %s", (_name, slide) => {
    expect(refusedAt({ ...deck, questions: [question({ slide })] })).toEqual([
      "questions.0.slide",
    ]);
  });
});

describe("manifestSchema: limits (at the limit passes, one over is refused)", () => {
  const cases: [string, number, (s: string) => unknown, string][] = [
    ["id", LIMITS.slug, (s) => ({ ...deck, id: s }), "id"],
    ["title", LIMITS.title, (s) => ({ ...deck, title: s }), "title"],
    ["track", LIMITS.track, (s) => ({ ...deck, track: s }), "track"],
    [
      "entry",
      LIMITS.entry,
      (s) => ({ ...deck, entry: `${s.slice(5)}.html` }),
      "entry",
    ],
    [
      "question id",
      LIMITS.slug,
      (s) => ({ ...deck, questions: [question({ id: s })] }),
      "questions.0.id",
    ],
    [
      "prompt",
      LIMITS.prompt,
      (s) => ({ ...deck, questions: [question({ prompt: s })] }),
      "questions.0.prompt",
    ],
    [
      "option",
      LIMITS.option,
      (s) => ({ ...deck, questions: [question({ options: [s, "b"] })] }),
      "questions.0.options.0",
    ],
    [
      "why",
      LIMITS.why,
      (s) => ({ ...deck, questions: [question({ why: s })] }),
      "questions.0.why",
    ],
  ];

  it.each(cases)("%s", (_name, max, make, path) => {
    expect(refusedAt(make(text(max)))).toEqual([]);
    expect(refusedAt(make(text(max + 1)))).toContain(path);
  });

  it.each([
    ["minutes 0", { minutes: 0 }],
    ["minutes 61", { minutes: LIMITS.minutesMax + 1 }],
    ["minutes 1.5", { minutes: 1.5 }],
    ["version 0", { version: 0 }],
    ["version 1.5", { version: 1.5 }],
  ])("refuses %s", (_name, over) => {
    expect(refusedAt({ ...deck, ...over }).length).toBeGreaterThan(0);
  });

  it.each([{ minutes: 1 }, { minutes: 60 }, { version: 1 }])(
    "accepts %j",
    (over) => {
      expect(refusedAt({ ...deck, ...over })).toEqual([]);
    },
  );
});

describe("manifestSchema: listen chapters", () => {
  const chapters = [
    { title: "The subject", at: 0 },
    { title: "The observers", at: 61.5 },
    { title: "A worked example", at: 140.25 },
  ];

  it("accepts a listen with chapters, and returns them", () => {
    const parsed = manifestSchema.parse({ ...listen, chapters });
    expect(parsed.kind === "listen" ? parsed.chapters : undefined).toEqual(
      chapters,
    );
  });

  it("accepts a listen with no chapters", () => {
    expect(refusedAt(listen)).toEqual([]);
  });

  it("accepts one chapter, and a chapter with the longest title", () => {
    expect(
      refusedAt({ ...listen, chapters: [{ title: text(120), at: 0 }] }),
    ).toEqual([]);
  });

  it("accepts 100 chapters and refuses 101", () => {
    const many = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        title: `Part ${String(i)}`,
        at: i,
      }));
    expect(
      refusedAt({ ...listen, chapters: many(LIMITS.chaptersMax) }),
    ).toEqual([]);
    expect(
      refusedAt({ ...listen, chapters: many(LIMITS.chaptersMax + 1) }),
    ).toContain("chapters");
  });

  it("refuses an empty list", () => {
    expect(refusedAt({ ...listen, chapters: [] })).toContain("chapters");
  });

  it.each([
    [
      "out of order",
      [
        { title: "a", at: 0 },
        { title: "b", at: 30 },
        { title: "c", at: 20 },
      ],
    ],
    [
      "two at the same time",
      [
        { title: "a", at: 0 },
        { title: "b", at: 30 },
        { title: "c", at: 30 },
      ],
    ],
  ])("refuses chapters that are %s", (_name, list) => {
    expect(refusedAt({ ...listen, chapters: list })).toContain("chapters.2.at");
  });

  it("refuses a first chapter that does not start at 0", () => {
    expect(
      refusedAt({ ...listen, chapters: [{ title: "a", at: 1 }] }),
    ).toContain("chapters.0.at");
  });

  it.each([
    ["negative", -1],
    ["infinite", Infinity],
    ["not a number", Number.NaN],
    ["a string", "5"],
  ])("refuses a start that is %s", (_name, at) => {
    expect(
      refusedAt({
        ...listen,
        chapters: [
          { title: "a", at: 0 },
          { title: "b", at },
        ],
      }),
    ).toContain("chapters.1.at");
  });

  it("refuses a title that is too long, blank or missing", () => {
    const one = (chapter: object) => ({
      ...listen,
      chapters: [{ title: "a", at: 0, ...chapter }],
    });
    expect(refusedAt(one({ title: text(121) }))).toContain("chapters.0.title");
    expect(refusedAt(one({ title: "  " }))).toContain("chapters.0.title");
    expect(refusedAt(one({ title: undefined }))).toContain("chapters.0.title");
  });

  it("refuses an unknown key in a chapter", () => {
    expect(
      refusedAt({ ...listen, chapters: [{ title: "a", at: 0, extra: 1 }] })
        .length,
    ).toBeGreaterThan(0);
  });

  it.each([
    ["deck", deck],
    ["quiz", quiz],
    ["html", html],
  ])("refuses chapters on a %s", (_name, item) => {
    expect(
      refusedAt({ ...item, chapters: [{ title: "a", at: 0 }] }).length,
    ).toBeGreaterThan(0);
  });
});

describe("manifestSchema: malformed input", () => {
  it("refuses an unknown key on the item and on a question", () => {
    expect(manifestSchema.safeParse({ ...deck, extra: 1 }).success).toBe(false);
    expect(
      refusedAt({ ...deck, questions: [question({ extra: 1 })] }).length,
    ).toBeGreaterThan(0);
  });

  it.each([null, undefined, "deck", 42, true, []])(
    "refuses input %j that is not an object",
    (input) => {
      expect(manifestSchema.safeParse(input).success).toBe(false);
    },
  );

  it.each(["", "Has Space", "a--b"])("refuses the id %j", (id) => {
    expect(refusedAt({ ...deck, id })).toContain("id");
  });

  it.each(["", "   "])("refuses a blank title %j", (title) => {
    expect(refusedAt({ ...deck, title })).toContain("title");
  });

  it("refuses a string where a number is expected", () => {
    expect(refusedAt({ ...deck, minutes: "10" })).toContain("minutes");
  });
});
