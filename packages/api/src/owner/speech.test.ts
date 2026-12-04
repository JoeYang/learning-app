import {
  SPEECH_MAX_CHARS,
  SPEECH_VOICES,
  speechAnswerSchema,
} from "@joes-learning-app/schema";
import { describe, expect, it, vi } from "vitest";
import { FakePolly } from "../testing/fake-polly";
import { ownerRequest } from "../testing/owner-world";
import { PollySpeech } from "./polly";
import { postSpeech } from "./speech";

function setup(timeoutMs = 25) {
  const polly = new FakePolly();
  const log = vi.fn();
  const deps = { speech: new PollySpeech(polly, timeoutMs), log };
  return { polly, log, deps };
}

type World = ReturnType<typeof setup>;

const speak = (w: World, body: Record<string, unknown>) =>
  postSpeech(ownerRequest("POST", "/api/owner/speech", { body }), w.deps);

const bytesOf = (body: unknown): Buffer =>
  Buffer.from(speechAnswerSchema.parse(body).audio, "base64");

describe("POST /api/owner/speech", () => {
  it("answers an MP3 as base64 for the text, in the first voice by default", async () => {
    const w = setup();
    const answer = await speak(w, { text: "Buongiorno." });
    expect(answer.status).toBe(200);
    expect(answer.body).toMatchObject({ format: "mp3" });
    expect(bytesOf(answer.body).toString("utf8")).toBe("ID3:Buongiorno.");
    expect(w.polly.calls).toHaveLength(1);
    expect(w.polly.calls[0]).toMatchObject({
      VoiceId: SPEECH_VOICES[0],
      Engine: "neural",
      OutputFormat: "mp3",
      TextType: "text",
    });
  });

  it.each(SPEECH_VOICES)("speaks in the listed voice %s", async (voice) => {
    const w = setup();
    expect((await speak(w, { text: "Ciao", voice })).status).toBe(200);
    expect(w.polly.calls[0]?.VoiceId).toBe(voice);
  });

  it("takes text of exactly the cap", async () => {
    const w = setup();
    const text = "a".repeat(SPEECH_MAX_CHARS);
    const answer = await speak(w, { text });
    expect(answer.status).toBe(200);
    expect(w.polly.calls[0]?.Text).toHaveLength(SPEECH_MAX_CHARS);
  });

  it("refuses text one character over the cap with a 400, and does not call Polly", async () => {
    const w = setup();
    const answer = await speak(w, { text: "a".repeat(SPEECH_MAX_CHARS + 1) });
    expect(answer.status).toBe(400);
    expect(JSON.stringify(answer.body)).toContain("text");
    expect(w.polly.calls).toEqual([]);
  });

  it("counts a character as one code point: 3,000 emoji pass and 3,001 do not", async () => {
    const w = setup();
    const fits = await speak(w, { text: "🎧".repeat(SPEECH_MAX_CHARS) });
    expect(fits.status).toBe(200);
    const over = await speak(w, { text: "🎧".repeat(SPEECH_MAX_CHARS + 1) });
    expect(over.status).toBe(400);
    expect(w.polly.calls).toHaveLength(1);
  });

  it.each([
    ["no text", {}, "text"],
    ["empty text", { text: "" }, "text"],
    ["blank text", { text: "  \n\t " }, "text"],
    ["text that is a number", { text: 7 }, "text"],
    ["text that is a list", { text: ["a"] }, "text"],
    ["a voice that is not listed", { text: "Hi", voice: "Nobody" }, "voice"],
    ["a voice in another case", { text: "Hi", voice: "olivia" }, "voice"],
    ["an empty voice", { text: "Hi", voice: "" }, "voice"],
    ["a voice that is not text", { text: "Hi", voice: 3 }, "voice"],
    ["a key that is not allowed", { text: "Hi", ssml: true }, "send"],
    [
      "an engine of its own choosing",
      { text: "Hi", engine: "long-form" },
      "send",
    ],
  ])(
    "refuses %s with a 400 that says where, and does not call Polly",
    async (_name, body, where) => {
      const w = setup();
      const answer = await speak(w, body);
      expect(answer.status).toBe(400);
      expect(JSON.stringify(answer.body)).toContain(where);
      expect(w.polly.calls).toEqual([]);
      expect(w.log).not.toHaveBeenCalled();
    },
  );

  it("says which voices there are when a voice is refused", async () => {
    const w = setup();
    const answer = await speak(w, { text: "Hi", voice: "Nobody" });
    for (const voice of SPEECH_VOICES) {
      expect(JSON.stringify(answer.body)).toContain(voice);
    }
  });

  it("is a 503 that says nothing of the fault, and logs it once, when Polly is throttled", async () => {
    const w = setup();
    w.polly.throttle();
    const answer = await speak(w, { text: "Ciao" });
    expect(answer.status).toBe(503);
    expect(JSON.stringify(answer.body)).toContain("speech");
    expect(JSON.stringify(answer.body)).not.toContain("123456789012");
    expect(w.log).toHaveBeenCalledOnce();
  });

  it("is a 503 when Polly is down", async () => {
    const w = setup();
    w.polly.goDown();
    expect((await speak(w, { text: "Ciao" })).status).toBe(503);
  });

  it("is a 503 when Polly is too slow, and the call is stopped", async () => {
    const w = setup(30);
    w.polly.hang = true;
    const started = performance.now();
    const answer = await speak(w, { text: "Ciao" });
    expect(answer.status).toBe(503);
    expect(performance.now() - started).toBeLessThan(2000);
  });

  it("is a 503 when Polly answers with something that is not an MP3", async () => {
    for (const damage of [
      (p: FakePolly) => {
        p.noStream = true;
      },
      (p: FakePolly) => {
        p.audio = new Uint8Array(0);
      },
      (p: FakePolly) => {
        p.contentType = "audio/ogg";
      },
    ]) {
      const w = setup();
      damage(w.polly);
      expect((await speak(w, { text: "Ciao" })).status).toBe(503);
    }
  });

  it("recovers: the next request works once Polly does", async () => {
    const w = setup();
    w.polly.throttle();
    expect((await speak(w, { text: "Ciao" })).status).toBe(503);
    w.polly.failWith = undefined;
    expect((await speak(w, { text: "Ciao" })).status).toBe(200);
  });

  it("never writes the text to the log, nor puts it in an answer to a fault", async () => {
    const w = setup();
    w.polly.goDown();
    const answer = await speak(w, { text: "my private study note" });
    expect(
      JSON.stringify(w.log.mock.calls, (_k, v) =>
        v instanceof Error ? v.message : (v as unknown),
      ),
    ).not.toContain("private");
    expect(JSON.stringify(answer.body)).not.toContain("private");
  });

  it("leaves a fault that is not Polly's to be a plain 500 up the line", async () => {
    const w = setup();
    const broken = {
      ...w.deps,
      speech: { synthesize: () => Promise.reject(new RangeError("bug")) },
    };
    await expect(
      postSpeech(
        ownerRequest("POST", "/api/owner/speech", { body: { text: "Hi" } }),
        broken,
      ),
    ).rejects.toThrow(RangeError);
  });
});
