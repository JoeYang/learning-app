import type { BridgeMessage } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { deckManifest, listenManifest } from "../testing/fixtures";
import { acceptMessage, type FrameMessage } from "./bridge-host";

const frame = { name: "the frame of the item" };
const appWindow = { name: "the window of the app" };
const manifest = deckManifest();

const progress = { bridge: 1, type: "progress", at: 2, of: 12 };
const answer = {
  bridge: 1,
  type: "answer",
  q: "q-1",
  choice: 1,
  correct: false,
  firstTry: true,
};
const done = { bridge: 1, type: "done" };

/** A message event from the frame of the item, as a sandboxed frame sends it. */
const fromFrame = (
  data: unknown,
  over: Partial<FrameMessage> = {},
): FrameMessage => ({
  source: frame,
  origin: "null",
  data,
  ...over,
});

const accept = (event: FrameMessage, started = true) =>
  acceptMessage(event, frame, started, manifest);

describe("acceptMessage: a message that is taken", () => {
  it.each([
    ["progress", progress],
    ["an answer", answer],
    ["done", done],
  ])(
    "takes %s from the frame, with the origin null, after start",
    (_name, data) => {
      expect(accept(fromFrame(data))).toEqual(data);
    },
  );

  it("answers the message as the schema parsed it", () => {
    const message: BridgeMessage | null = accept(fromFrame(answer));
    expect(message?.type).toBe("answer");
  });

  it("takes an answer for each question of the manifest", () => {
    for (const q of manifest.questions ?? []) {
      expect(accept(fromFrame({ ...answer, q: q.id }))).not.toBeNull();
    }
  });
});

describe("acceptMessage: where the message comes from", () => {
  it("refuses a message from another window", () => {
    expect(
      accept(fromFrame(done, { source: { name: "a foreign frame" } })),
    ).toBeNull();
  });

  it("refuses a message from the window of the app itself", () => {
    expect(accept(fromFrame(done, { source: appWindow }))).toBeNull();
  });

  it.each([null, undefined])(
    "refuses a message with the source %j",
    (source) => {
      expect(accept(fromFrame(done, { source }))).toBeNull();
    },
  );

  it("refuses everything when the frame is not there", () => {
    expect(
      acceptMessage(fromFrame(done, { source: null }), null, true, manifest),
    ).toBeNull();
    expect(acceptMessage(fromFrame(done), null, true, manifest)).toBeNull();
  });

  it.each([
    "https://evil.example",
    "http://127.0.0.1:5180",
    "https://study.example.com",
    "",
    "Null",
    "nul",
    " null",
  ])(
    "refuses an origin that is %j: only the opaque origin of a sandboxed frame is taken",
    (origin) => {
      expect(accept(fromFrame(done, { origin }))).toBeNull();
    },
  );
});

describe("acceptMessage: before the app has sent start", () => {
  it.each([
    ["progress", progress],
    ["an answer", answer],
    ["done", done],
  ])("refuses %s", (_name, data) => {
    expect(accept(fromFrame(data), false)).toBeNull();
  });
});

describe("acceptMessage: what the message says", () => {
  it.each([
    ["a message that is not an object", "done"],
    ["null", null],
    ["undefined", undefined],
    ["a number", 5],
    ["an array", [done]],
    ["a message with no type", { bridge: 1 }],
    ["a message of an unknown type", { bridge: 1, type: "hello" }],
    [
      "the start message that the app sends",
      { bridge: 1, type: "start", at: 1, theme: "day" },
    ],
    ["a message with no bridge version", { type: "done" }],
    ["a message of an unknown version", { ...done, bridge: 2 }],
    ["a progress with at past of", { ...progress, at: 13 }],
    ["a progress with at 0", { ...progress, at: 0 }],
    ["an answer with a choice past the last option", { ...answer, choice: 6 }],
    [
      "an answer with a flag that is not a boolean",
      { ...answer, correct: "yes" },
    ],
    ["an extra key on done", { ...done, extra: 1 }],
    ["an extra key on progress", { ...progress, extra: 1 }],
    ["an extra key on an answer", { ...answer, extra: true }],
  ])("refuses %s", (_name, data) => {
    expect(accept(fromFrame(data))).toBeNull();
  });

  it("refuses an answer for a question that the manifest does not have", () => {
    expect(accept(fromFrame({ ...answer, q: "nope" }))).toBeNull();
  });

  it("refuses an answer when the item has no questions", () => {
    const bare = deckManifest({ questions: undefined });
    expect(acceptMessage(fromFrame(answer), frame, true, bare)).toBeNull();
  });

  it("refuses a message of a listen: it has no frame to speak from", () => {
    expect(
      acceptMessage(fromFrame(done), frame, true, listenManifest()),
    ).toBeNull();
  });

  it("does not throw for a message whose data is odd", () => {
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    for (const data of [
      loop,
      Symbol("s"),
      () => 1,
      new Date(),
      Object.create(null),
    ]) {
      expect(() => accept(fromFrame(data))).not.toThrow();
      expect(accept(fromFrame(data))).toBeNull();
    }
  });
});
