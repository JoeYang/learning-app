import { PollyClient as RealPollyClient } from "@aws-sdk/client-polly";
import { describe, expect, it } from "vitest";
import { FakePolly } from "../testing/fake-polly";
import { SpeechError } from "./ports";
import {
  PollySpeech,
  SPEECH_AUDIO_MAX_BYTES,
  SPEECH_TIMEOUT_MS,
  type PollyClient,
} from "./polly";

const text = new TextDecoder();

describe("PollySpeech", () => {
  it("is a client that the real Polly client can stand in for", () => {
    const real: PollyClient = new RealPollyClient({
      region: "ap-southeast-2",
    });
    expect(typeof real.send).toBe("function");
  });

  it("asks for the neural engine, an MP3 and plain text, in the voice it was given", async () => {
    const polly = new FakePolly();
    const bytes = await new PollySpeech(polly).synthesize("Ciao!", "Bianca");
    expect(polly.calls).toEqual([
      {
        Engine: "neural",
        OutputFormat: "mp3",
        TextType: "text",
        VoiceId: "Bianca",
        Text: "Ciao!",
      },
    ]);
    expect(text.decode(bytes)).toBe("ID3:Ciao!");
  });

  it("sends the text as it is: markup is text, and so are line ends and letters outside ASCII", async () => {
    const polly = new FakePolly();
    const spoken =
      '<speak>Perché?\n\tCosì <break time="9s"/></speak> 日本語 🎧';
    await new PollySpeech(polly).synthesize(spoken, "Olivia");
    expect(polly.calls[0]?.Text).toBe(spoken);
    expect(polly.calls[0]?.TextType).toBe("text");
  });

  it("has a timeout of 20 seconds and a cap on the audio that leave the response under 6 MB", () => {
    expect(SPEECH_TIMEOUT_MS).toBe(20_000);
    expect(Math.ceil(SPEECH_AUDIO_MAX_BYTES / 3) * 4).toBeLessThan(
      6 * 1024 * 1024,
    );
  });

  it("takes audio of exactly the cap, and refuses a byte more", async () => {
    const polly = new FakePolly();
    polly.audio = new Uint8Array(SPEECH_AUDIO_MAX_BYTES);
    expect(await new PollySpeech(polly).synthesize("x", "Olivia")).toHaveLength(
      SPEECH_AUDIO_MAX_BYTES,
    );
    polly.audio = new Uint8Array(SPEECH_AUDIO_MAX_BYTES + 1);
    await expect(
      new PollySpeech(polly).synthesize("x", "Olivia"),
    ).rejects.toBeInstanceOf(SpeechError);
  });

  it.each([
    [
      "throttled",
      (p: FakePolly) => {
        p.throttle();
      },
      "ThrottlingException",
    ],
    [
      "down",
      (p: FakePolly) => {
        p.goDown();
      },
      "ServiceFailureException",
    ],
    [
      "refused",
      (p: FakePolly) => {
        p.failWith = Object.assign(
          new Error("not allowed to polly:SynthesizeSpeech"),
          {
            name: "AccessDeniedException",
          },
        );
      },
      "AccessDeniedException",
    ],
    [
      "unreachable",
      (p: FakePolly) => {
        p.failWith = Object.assign(
          new Error("connect ECONNREFUSED 10.0.0.1:443"),
          {
            name: "Error",
          },
        );
      },
      "Error",
    ],
  ])(
    "is a SpeechError that names the kind and nothing else when Polly is %s",
    async (_name, break_, kind) => {
      const polly = new FakePolly();
      break_(polly);
      const error = await new PollySpeech(polly)
        .synthesize("a private note", "Olivia")
        .catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(SpeechError);
      expect((error as Error).message).toBe(`Polly did not answer: ${kind}`);
      expect((error as Error).message).not.toContain("private");
      expect((error as Error).message).not.toContain("123456789012");
    },
  );

  it("is a SpeechError when the fault is not an Error at all", async () => {
    const polly = new FakePolly();
    polly.failWith = "boom";
    await expect(
      new PollySpeech(polly).synthesize("x", "Olivia"),
    ).rejects.toBeInstanceOf(SpeechError);
  });

  it("gives up on a call that is too slow, and is a SpeechError", async () => {
    const polly = new FakePolly();
    polly.hang = true;
    const started = performance.now();
    const error = await new PollySpeech(polly, 30)
      .synthesize("x", "Olivia")
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(SpeechError);
    expect(performance.now() - started).toBeLessThan(2000);
  });

  it.each([
    [
      "no audio stream",
      (p: FakePolly) => {
        p.noStream = true;
      },
    ],
    [
      "no bytes",
      (p: FakePolly) => {
        p.audio = new Uint8Array(0);
      },
    ],
    [
      "another type",
      (p: FakePolly) => {
        p.contentType = "audio/ogg";
      },
    ],
    [
      "no type",
      (p: FakePolly) => {
        p.contentType = undefined;
      },
    ],
  ])("is a SpeechError when the answer has %s", async (_name, damage) => {
    const polly = new FakePolly();
    damage(polly);
    await expect(
      new PollySpeech(polly).synthesize("x", "Olivia"),
    ).rejects.toBeInstanceOf(SpeechError);
  });

  it("is a SpeechError when the audio cannot be read", async () => {
    const polly = new FakePolly();
    const send = polly.send.bind(polly);
    polly.send = async (command, options) => {
      const out = await send(command, options);
      return {
        ...out,
        AudioStream: {
          transformToByteArray: () => Promise.reject(new Error("stream reset")),
        },
      };
    };
    await expect(
      new PollySpeech(polly).synthesize("x", "Olivia"),
    ).rejects.toBeInstanceOf(SpeechError);
  });
});
