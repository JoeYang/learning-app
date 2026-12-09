import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  OWNER_TOKEN_HEADER,
  RESULTS_PAGE_MAX,
  SPEECH_MAX_CHARS,
  SPEECH_VOICES,
  confirmAnswerSchema,
  confirmInputSchema,
  ownerItemSchema,
  ownerItemsQuerySchema,
  ownerItemsSchema,
  publishAnswerSchema,
  publishInputSchema,
  publishTopicAnswerSchema,
  publishTopicInputSchema,
  resultsCursorSchema,
  resultsPageSchema,
  resultsQuerySchema,
  retireAnswerSchema,
  retireInputSchema,
  setFeedAnswerSchema,
  setFeedInputSchema,
  speechAnswerSchema,
  speechInputSchema,
  type OwnerItem,
  type PublishAnswer,
  type PublishTopicAnswer,
  type PublishTopicInput,
  type ResultsPage,
  type SetFeedInput,
  type SpeechInput,
} from "./owner";

const manifest = (over: object = {}) => ({
  id: "java-observer-1",
  version: 1,
  title: "The Observer pattern",
  track: "Java design patterns",
  kind: "deck",
  minutes: 10,
  entry: "index.html",
  ...over,
});
const topic = (over: object = {}) => ({
  id: "java-design-patterns",
  version: 2,
  title: "Java design patterns",
  summary: "The patterns that show up in most Java code, one at a time.",
  screen: "phone",
  phases: [{ title: "Behaviour", items: ["java-observer-1"] }],
  ...over,
});
const event = (over: object = {}) => ({
  id: randomUUID(),
  type: "done",
  item: "java-observer-1",
  session: randomUUID(),
  at: "2026-12-04T09:29:41.000Z",
  received: "2026-12-04T09:30:00.123Z",
  data: {},
  ...over,
});
const entry = (over: object = {}) => ({
  item: "java-observer-1",
  rank: 1,
  why: "You are due for it.",
  warmup: [],
  ...over,
});
const scores = (over: object = {}) => ({
  answers: 12,
  correct: 9,
  firstTryCorrect: 7,
  sessions: 3,
  done: 2,
  lastRating: "about-right",
  resets: 0,
  ...over,
});
const ownerItem = (over: object = {}) => ({
  id: "java-observer-1",
  version: 2,
  title: "The Observer pattern",
  track: "Java design patterns",
  kind: "deck",
  retired: false,
  publishedAt: "2026-12-04T08:00:00.000Z",
  retiredAt: null,
  firstStudiedAt: "2026-12-04T09:30:00.123Z",
  lastStudiedAt: "2026-12-05T09:30:00.123Z",
  resetAt: null,
  scores: scores(),
  ...over,
});
const upload = (over: object = {}) => ({
  url: "https://learning-app-123.s3.ap-southeast-2.amazonaws.com/",
  fields: { key: "items/java-observer-1/2/index.html", policy: "abc" },
  ...over,
});
/** The dotted paths of every issue, or [] when the input is accepted. */
function refusedAt(
  schema: {
    safeParse(input: unknown): {
      success: boolean;
      error?: { issues: { path: PropertyKey[] }[] };
    };
  },
  input: unknown,
): string[] {
  const result = schema.safeParse(input);
  return result.success
    ? []
    : (result.error?.issues.map((i) => i.path.join(".")) ?? []);
}

describe("the owner constants", () => {
  it("names the header, the page size and the speech cap", () => {
    expect(OWNER_TOKEN_HEADER).toBe("x-owner-token");
    expect(RESULTS_PAGE_MAX).toBe(500);
    expect(SPEECH_MAX_CHARS).toBe(3000);
  });

  it("lists a short set of voices, with no duplicate, the first being the default", () => {
    expect(SPEECH_VOICES.length).toBeGreaterThanOrEqual(2);
    expect(SPEECH_VOICES.length).toBeLessThanOrEqual(10);
    expect(new Set(SPEECH_VOICES).size).toBe(SPEECH_VOICES.length);
    for (const voice of SPEECH_VOICES) {
      expect(voice).toMatch(/^[A-Z][a-z]+$/);
    }
  });
});

describe("resultsQuerySchema", () => {
  it("takes nothing, a since time, a cursor, or both", () => {
    const after = "2026-12-04T09:30:00.123Z#" + randomUUID();
    expect(resultsQuerySchema.safeParse({}).success).toBe(true);
    expect(
      resultsQuerySchema.safeParse({ since: "2026-12-04T00:00:00Z" }).success,
    ).toBe(true);
    expect(resultsQuerySchema.safeParse({ after }).success).toBe(true);
    expect(
      resultsQuerySchema.safeParse({ since: "2026-12-04T00:00:00Z", after })
        .success,
    ).toBe(true);
  });

  it("refuses a since that is not a UTC time, and a cursor that is not one", () => {
    expect(refusedAt(resultsQuerySchema, { since: "yesterday" })).toEqual([
      "since",
    ]);
    expect(
      refusedAt(resultsQuerySchema, { since: "2026-12-04T00:00:00+10:00" }),
    ).toEqual(["since"]);
    expect(refusedAt(resultsQuerySchema, { after: "abc" })).toEqual(["after"]);
    expect(refusedAt(resultsQuerySchema, { after: "" })).toEqual(["after"]);
  });

  it("refuses an unknown key", () => {
    expect(refusedAt(resultsQuerySchema, { limit: "5" })).toEqual([""]);
  });
});

describe("resultsCursorSchema", () => {
  it("is the sort key of an event: its received time, a #, and its id", () => {
    expect(
      resultsCursorSchema.safeParse(`2026-12-04T09:30:00.123Z#${randomUUID()}`)
        .success,
    ).toBe(true);
  });

  it.each([
    ["no id", "2026-12-04T09:30:00.123Z#"],
    ["no time", `#${randomUUID()}`],
    ["a time without milliseconds", `2026-12-04T09:30:00Z#${randomUUID()}`],
    ["an id that is not a UUID", "2026-12-04T09:30:00.123Z#abc"],
    ["a trailing line", `2026-12-04T09:30:00.123Z#${randomUUID()}\n`],
  ])("refuses %s", (_name, text) => {
    expect(resultsCursorSchema.safeParse(text).success).toBe(false);
  });
});

describe("resultsPageSchema", () => {
  it("takes events and a cursor for the next page", () => {
    const page: ResultsPage = resultsPageSchema.parse({
      events: [
        event(),
        event({ type: "rating", data: { rating: "too-easy" } }),
      ],
      next: `2026-12-04T09:30:00.123Z#${randomUUID()}`,
    });
    expect(page.events).toHaveLength(2);
  });

  it("takes an empty page whose next is null", () => {
    expect(
      resultsPageSchema.safeParse({ events: [], next: null }).success,
    ).toBe(true);
  });

  it("holds at most 500 events", () => {
    const events = (n: number) => Array.from({ length: n }, () => event());
    expect(
      resultsPageSchema.safeParse({
        events: events(RESULTS_PAGE_MAX),
        next: null,
      }).success,
    ).toBe(true);
    expect(
      refusedAt(resultsPageSchema, {
        events: events(RESULTS_PAGE_MAX + 1),
        next: null,
      }),
    ).toEqual(["events"]);
  });

  it("refuses an event with no received time, a missing next and an unknown key", () => {
    expect(
      refusedAt(resultsPageSchema, {
        events: [event({ received: undefined })],
        next: null,
      }),
    ).toEqual(["events.0.received"]);
    expect(refusedAt(resultsPageSchema, { events: [] })).toEqual(["next"]);
    expect(
      refusedAt(resultsPageSchema, { events: [], next: null, more: 1 }),
    ).toEqual([""]);
  });
});

describe("setFeedInputSchema", () => {
  it("takes a version and the entries, with the rules of the feed", () => {
    const input: SetFeedInput = setFeedInputSchema.parse({
      version: 4,
      entries: [entry(), entry({ item: "java-factory-1", rank: 2 })],
    });
    expect(input.version).toBe(4);
  });

  it("takes version 0 and no entries: the first feed, or an empty one", () => {
    expect(
      setFeedInputSchema.safeParse({ version: 0, entries: [] }).success,
    ).toBe(true);
  });

  it("keeps the feed's rules: unique ranks and items, a warm-up of another item", () => {
    expect(
      refusedAt(setFeedInputSchema, {
        version: 1,
        entries: [entry(), entry({ item: "b-1" })],
      }),
    ).toEqual(["entries"]);
    expect(
      refusedAt(setFeedInputSchema, {
        version: 1,
        entries: [entry(), entry({ rank: 2 })],
      }),
    ).toEqual(["entries"]);
    expect(
      refusedAt(setFeedInputSchema, {
        version: 1,
        entries: [entry({ warmup: [{ item: "java-observer-1", q: "obs-1" }] })],
      }),
    ).toEqual(["entries.0.warmup"]);
  });

  it("refuses a negative or fractional version, a missing key and lastFetchedAt", () => {
    expect(refusedAt(setFeedInputSchema, { version: -1, entries: [] })).toEqual(
      ["version"],
    );
    expect(
      refusedAt(setFeedInputSchema, { version: 1.5, entries: [] }),
    ).toEqual(["version"]);
    expect(refusedAt(setFeedInputSchema, { entries: [] })).toEqual(["version"]);
    expect(refusedAt(setFeedInputSchema, { version: 1 })).toEqual(["entries"]);
    expect(
      refusedAt(setFeedInputSchema, {
        version: 1,
        entries: [],
        lastFetchedAt: null,
      }),
    ).toEqual([""]);
  });
});

describe("setFeedAnswerSchema", () => {
  it("answers the new version, which is 1 or more", () => {
    expect(setFeedAnswerSchema.safeParse({ version: 5 }).success).toBe(true);
    expect(refusedAt(setFeedAnswerSchema, { version: 0 })).toEqual(["version"]);
    expect(refusedAt(setFeedAnswerSchema, { version: 5, x: 1 })).toEqual([""]);
  });
});

describe("ownerItemSchema and ownerItemsSchema", () => {
  it("takes an item with its four times and its scores", () => {
    const item: OwnerItem = ownerItemSchema.parse(ownerItem());
    expect(item.scores.answers).toBe(12);
    expect(item.scores.lastRating).toBe("about-right");
  });

  it("takes an item that nobody has studied: its times and its rating are null", () => {
    expect(
      ownerItemSchema.safeParse(
        ownerItem({
          firstStudiedAt: null,
          lastStudiedAt: null,
          scores: scores({
            answers: 0,
            correct: 0,
            firstTryCorrect: 0,
            sessions: 0,
            done: 0,
            lastRating: null,
          }),
        }),
      ).success,
    ).toBe(true);
  });

  it("takes an item that was reset: the time of its latest reset and how many there were", () => {
    const item = ownerItemSchema.parse(
      ownerItem({
        resetAt: "2026-12-05T08:00:00.000Z",
        scores: scores({ resets: 2 }),
      }),
    );
    expect([item.resetAt, item.scores.resets]).toEqual([
      "2026-12-05T08:00:00.000Z",
      2,
    ]);
  });

  it("refuses resets with no reset time, and a reset time with no resets", () => {
    expect(
      refusedAt(ownerItemSchema, ownerItem({ scores: scores({ resets: 1 }) })),
    ).toEqual(["resetAt"]);
    expect(
      refusedAt(
        ownerItemSchema,
        ownerItem({ resetAt: "2026-12-05T08:00:00.000Z" }),
      ),
    ).toEqual(["resetAt"]);
  });

  it.each([-1, 1.5, "1", null])("refuses the resets count %j", (resets) => {
    expect(
      refusedAt(ownerItemSchema, ownerItem({ scores: scores({ resets }) })),
    ).toContain("scores.resets");
  });

  it("refuses a reset time that is not a UTC time, and an item with no reset time", () => {
    expect(
      refusedAt(
        ownerItemSchema,
        ownerItem({ resetAt: "today", scores: scores({ resets: 1 }) }),
      ),
    ).toEqual(["resetAt"]);
    expect(
      refusedAt(ownerItemSchema, ownerItem({ resetAt: undefined })),
    ).toContain("resetAt");
  });

  it("marks a retired item, and its time", () => {
    const retired = ownerItem({
      retired: true,
      retiredAt: "2026-12-06T01:00:00.000Z",
    });
    expect(ownerItemSchema.parse(retired).retired).toBe(true);
  });

  it("refuses a retired item with no retiredAt, and a live one that has it", () => {
    expect(refusedAt(ownerItemSchema, ownerItem({ retired: true }))).toEqual([
      "retiredAt",
    ]);
    expect(
      refusedAt(
        ownerItemSchema,
        ownerItem({ retiredAt: "2026-12-06T01:00:00.000Z" }),
      ),
    ).toEqual(["retiredAt"]);
  });

  it("refuses more answers than correct, a bad kind, a missing time and an unknown key", () => {
    expect(
      refusedAt(
        ownerItemSchema,
        ownerItem({ scores: scores({ correct: 13 }) }),
      ),
    ).toEqual(["scores.correct"]);
    expect(
      refusedAt(
        ownerItemSchema,
        ownerItem({ scores: scores({ firstTryCorrect: 10 }) }),
      ),
    ).toEqual(["scores.firstTryCorrect"]);
    expect(refusedAt(ownerItemSchema, ownerItem({ kind: "video" }))).toEqual([
      "kind",
    ]);
    expect(
      refusedAt(ownerItemSchema, ownerItem({ publishedAt: undefined })),
    ).toEqual(["publishedAt"]);
    expect(refusedAt(ownerItemSchema, ownerItem({ extra: 1 }))).toEqual([""]);
    expect(
      refusedAt(
        ownerItemSchema,
        ownerItem({ scores: scores({ lastRating: "ok" }) }),
      ),
    ).toEqual(["scores.lastRating"]);
  });

  it("lists items, possibly none", () => {
    expect(ownerItemsSchema.safeParse({ items: [] }).success).toBe(true);
    expect(
      ownerItemsSchema.safeParse({
        items: [ownerItem(), ownerItem({ id: "b-1" })],
      }).success,
    ).toBe(true);
    expect(refusedAt(ownerItemsSchema, {})).toEqual(["items"]);
  });
});

describe("ownerItemsQuerySchema", () => {
  it("takes no parameter, or a track of up to 60 characters", () => {
    expect(ownerItemsQuerySchema.safeParse({}).success).toBe(true);
    expect(ownerItemsQuerySchema.safeParse({ track: "Italian" }).success).toBe(
      true,
    );
    expect(
      ownerItemsQuerySchema.safeParse({ track: "x".repeat(60) }).success,
    ).toBe(true);
  });

  it("refuses an empty, blank or long track and an unknown parameter", () => {
    expect(refusedAt(ownerItemsQuerySchema, { track: "" })).toEqual(["track"]);
    expect(refusedAt(ownerItemsQuerySchema, { track: "  " })).toEqual([
      "track",
    ]);
    expect(refusedAt(ownerItemsQuerySchema, { track: "x".repeat(61) })).toEqual(
      ["track"],
    );
    expect(refusedAt(ownerItemsQuerySchema, { kind: "deck" })).toEqual([""]);
  });
});

describe("publishInputSchema", () => {
  it("takes a manifest", () => {
    expect(publishInputSchema.safeParse({ manifest: manifest() }).success).toBe(
      true,
    );
  });

  it("refuses a bad manifest, with the issue inside it, and an unknown key", () => {
    expect(
      refusedAt(publishInputSchema, {
        manifest: manifest({ entry: "a/b.html" }),
      }),
    ).toEqual(["manifest.entry"]);
    expect(refusedAt(publishInputSchema, {})).toEqual(["manifest"]);
    expect(
      refusedAt(publishInputSchema, { manifest: manifest(), force: true }),
    ).toEqual([""]);
  });
});

describe("publishAnswerSchema", () => {
  it("answers a form and the time it expires", () => {
    const answer: PublishAnswer = publishAnswerSchema.parse({
      upload: upload(),
      expiresAt: "2026-12-04T09:40:00.000Z",
    });
    expect(answer.upload?.fields.key).toBe(
      "items/java-observer-1/2/index.html",
    );
  });

  it("answers no form for a quiz, which has no entry file", () => {
    expect(
      publishAnswerSchema.safeParse({
        upload: null,
        expiresAt: "2026-12-04T09:40:00.000Z",
      }).success,
    ).toBe(true);
  });

  it("refuses a form with no url, fields that are not text, and a missing expiry", () => {
    expect(
      refusedAt(publishAnswerSchema, {
        upload: { fields: {} },
        expiresAt: "2026-12-04T09:40:00.000Z",
      }),
    ).toEqual(["upload.url"]);
    expect(
      refusedAt(publishAnswerSchema, {
        upload: upload({ fields: { key: 1 } }),
        expiresAt: "2026-12-04T09:40:00.000Z",
      }),
    ).toEqual(["upload.fields.key"]);
    expect(refusedAt(publishAnswerSchema, { upload: null })).toEqual([
      "expiresAt",
    ]);
  });
});

describe("confirmInputSchema and confirmAnswerSchema", () => {
  it("takes the id and the version that were published", () => {
    expect(
      confirmInputSchema.safeParse({ id: "java-observer-1", version: 2 })
        .success,
    ).toBe(true);
  });

  it("refuses an id that is not a slug, a version below 1 and a missing key", () => {
    expect(refusedAt(confirmInputSchema, { id: "A b", version: 2 })).toEqual([
      "id",
    ]);
    expect(
      refusedAt(confirmInputSchema, { id: "java-observer-1", version: 0 }),
    ).toEqual(["version"]);
    expect(refusedAt(confirmInputSchema, { id: "java-observer-1" })).toEqual([
      "version",
    ]);
  });

  it("answers the live item and when it went live", () => {
    expect(
      confirmAnswerSchema.safeParse({
        id: "java-observer-1",
        version: 2,
        publishedAt: "2026-12-04T09:31:00.000Z",
      }).success,
    ).toBe(true);
  });
});

describe("retireInputSchema and retireAnswerSchema", () => {
  it("takes an id and answers that it is retired", () => {
    expect(retireInputSchema.safeParse({ id: "java-observer-1" }).success).toBe(
      true,
    );
    expect(
      retireAnswerSchema.safeParse({ id: "java-observer-1", retired: true })
        .success,
    ).toBe(true);
  });

  it("refuses a bad id, an extra key and an answer that is not retired", () => {
    expect(refusedAt(retireInputSchema, { id: "../x" })).toEqual(["id"]);
    expect(refusedAt(retireInputSchema, { id: "a-1", hard: true })).toEqual([
      "",
    ]);
    expect(
      refusedAt(retireAnswerSchema, { id: "a-1", retired: false }),
    ).toEqual(["retired"]);
  });
});

describe("publishTopicInputSchema and publishTopicAnswerSchema", () => {
  it("takes a topic", () => {
    const input: PublishTopicInput = publishTopicInputSchema.parse({
      topic: topic(),
    });
    expect(input.topic.phases[0]?.items).toEqual(["java-observer-1"]);
  });

  it("refuses a bad topic, with the issue inside it, a missing topic and an unknown key", () => {
    expect(
      refusedAt(publishTopicInputSchema, { topic: topic({ version: 0 }) }),
    ).toEqual(["topic.version"]);
    expect(
      refusedAt(publishTopicInputSchema, {
        topic: topic({ phases: [{ title: "Twice", items: ["a-1", "a-1"] }] }),
      }),
    ).toEqual(["topic.phases.0.items.1"]);
    expect(refusedAt(publishTopicInputSchema, {})).toEqual(["topic"]);
    expect(
      refusedAt(publishTopicInputSchema, { topic: topic(), force: true }),
    ).toEqual([""]);
  });

  it("answers the live topic and when it went live", () => {
    const answer: PublishTopicAnswer = publishTopicAnswerSchema.parse({
      id: "java-design-patterns",
      version: 2,
      publishedAt: "2026-12-04T09:31:00.000Z",
    });
    expect(answer.version).toBe(2);
  });

  it("refuses an answer with a bad id, a version below 1 or a time with an offset", () => {
    const good = {
      id: "java-design-patterns",
      version: 2,
      publishedAt: "2026-12-04T09:31:00.000Z",
    };
    expect(refusedAt(publishTopicAnswerSchema, { ...good, id: "A b" })).toEqual(
      ["id"],
    );
    expect(
      refusedAt(publishTopicAnswerSchema, { ...good, version: 0 }),
    ).toEqual(["version"]);
    expect(
      refusedAt(publishTopicAnswerSchema, {
        ...good,
        publishedAt: "2026-12-04T09:31:00+10:00",
      }),
    ).toEqual(["publishedAt"]);
  });
});

describe("speechInputSchema and speechAnswerSchema", () => {
  it("takes text, and a voice from the list", () => {
    const input: SpeechInput = speechInputSchema.parse({
      text: "Ciao, come stai?",
      voice: SPEECH_VOICES[1],
    });
    expect(input.voice).toBe(SPEECH_VOICES[1]);
    expect(speechInputSchema.safeParse({ text: "Hello." }).success).toBe(true);
  });

  it("takes text of exactly the cap, and refuses one character more", () => {
    expect(
      speechInputSchema.safeParse({ text: "a".repeat(SPEECH_MAX_CHARS) })
        .success,
    ).toBe(true);
    expect(
      refusedAt(speechInputSchema, { text: "a".repeat(SPEECH_MAX_CHARS + 1) }),
    ).toEqual(["text"]);
  });

  it("counts a character as one code point, so that 3,000 emoji fit and 3,001 do not", () => {
    expect(
      speechInputSchema.safeParse({ text: "🎧".repeat(SPEECH_MAX_CHARS) })
        .success,
    ).toBe(true);
    expect(
      refusedAt(speechInputSchema, { text: "🎧".repeat(SPEECH_MAX_CHARS + 1) }),
    ).toEqual(["text"]);
  });

  it("refuses blank text, a voice that is not listed, a missing text and an unknown key", () => {
    expect(refusedAt(speechInputSchema, { text: "" })).toEqual(["text"]);
    expect(refusedAt(speechInputSchema, { text: "  \n\t " })).toEqual(["text"]);
    expect(
      refusedAt(speechInputSchema, { text: "Hi", voice: "Nobody" }),
    ).toEqual(["voice"]);
    expect(refusedAt(speechInputSchema, { voice: SPEECH_VOICES[0] })).toEqual([
      "text",
    ]);
    expect(refusedAt(speechInputSchema, { text: "Hi", ssml: true })).toEqual([
      "",
    ]);
    expect(refusedAt(speechInputSchema, { text: 5 })).toEqual(["text"]);
  });

  it("answers an MP3 as base64 text", () => {
    expect(
      speechAnswerSchema.safeParse({ format: "mp3", audio: "SUQzBAAAAAAA" })
        .success,
    ).toBe(true);
  });

  it("refuses another format, audio that is not base64 and empty audio", () => {
    expect(
      refusedAt(speechAnswerSchema, { format: "wav", audio: "SUQz" }),
    ).toEqual(["format"]);
    expect(
      refusedAt(speechAnswerSchema, { format: "mp3", audio: "not base64!" }),
    ).toEqual(["audio"]);
    expect(refusedAt(speechAnswerSchema, { format: "mp3", audio: "" })).toEqual(
      ["audio"],
    );
  });
});
