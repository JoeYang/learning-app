import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SPEECH_MAX_CHARS, manifestSchema } from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BuildError } from "../errors";
import { mp3Info } from "../narration/mp3";
import { NarrationError } from "../narration/narrate";
import { silentMp3 } from "../templates/silent-mp3";
import { listen, question } from "../testing/listen";
import { frames } from "../testing/mp3";
import { FakeSpeaker } from "../testing/speaker";
import type { ListenSource } from "../types";
import { buildListen } from "./build-listen";
import { LISTEN_ENTRY } from "./manifest";

describe("buildListen", () => {
  let dir: string;
  let speaker: FakeSpeaker;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "build-listen-"));
    speaker = new FakeSpeaker();
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  const build = (source: ListenSource) =>
    buildListen(source, { speaker, cacheDir: dir });

  it("stops before any speech call when there is a problem, and names every one", async () => {
    const source = listen({
      voice: "Bob",
      chapters: [{ title: "", text: "50%" }],
    });
    const error = await build(source).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BuildError);
    expect((error as BuildError).problems.length).toBeGreaterThanOrEqual(3);
    expect(speaker.calls).toEqual([]);
  });

  it("answers the manifest of a listen, with its entry, and it parses with the schema", async () => {
    const { manifest } = await build(listen());
    expect(manifest).toMatchObject({
      id: "try-listen",
      version: 1,
      title: "The Observer pattern",
      track: "My track",
      kind: "listen",
      entry: LISTEN_ENTRY,
    });
    expect(manifestSchema.safeParse(manifest).success).toBe(true);
    expect(LISTEN_ENTRY).toBe("listen.mp3");
  });

  it("starts the first chapter at 0, and each chapter where the clips before it end", async () => {
    const source = listen();
    const { manifest } = await build(source);
    const chapters = manifest.kind === "listen" ? manifest.chapters : undefined;
    expect(chapters?.map((c) => c.title)).toEqual([
      "The subject",
      "The observers",
      "An example",
    ]);
    expect(chapters?.[0]?.at).toBe(0);
    // each chapter is one piece, and a piece lasts a second for each ten characters
    const lengths = source.chapters.map((c) => Math.max(1, c.text.length / 10));
    let sum = 0;
    chapters?.forEach((chapter, i) => {
      expect(chapter.at).toBeCloseTo(sum, 1);
      sum += lengths[i] ?? 0;
    });
    const starts = chapters?.map((c) => c.at) ?? [];
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
    expect(new Set(starts).size).toBe(starts.length);
  });

  it("makes one MP3 that lasts as long as all the clips", async () => {
    const { audio, manifest } = await build(listen());
    const info = mp3Info(audio);
    const clips = speaker.calls.map((c) => Math.max(1, c.text.length / 10));
    expect(info.seconds).toBeCloseTo(
      clips.reduce((a, b) => a + b, 0),
      0,
    );
    expect(manifest.minutes).toBe(Math.max(1, Math.ceil(info.seconds / 60)));
    expect(audio[0]).toBe(0xff);
  });

  it("speaks a long chapter in several pieces, and places the next chapter after all of them", async () => {
    const long = Array.from(
      { length: 200 },
      (_, i) => `Sentence ${String(i)} of the long chapter is here.`,
    ).join(" ");
    const source = listen({
      chapters: [
        { title: "Short", text: "A short one." },
        { title: "Long", text: long },
        { title: "After", text: "The last one." },
      ],
    });
    const { manifest, audio } = await build(source);
    expect(speaker.calls.length).toBeGreaterThan(3);
    expect(speaker.calls.every((c) => c.text.length <= SPEECH_MAX_CHARS)).toBe(
      true,
    );
    const chapters =
      manifest.kind === "listen" ? (manifest.chapters ?? []) : [];
    const total = mp3Info(audio).seconds;
    const lastLength = Math.max(1, "The last one.".length / 10);
    expect(chapters[2]?.at).toBeCloseTo(total - lastLength, 1);
    expect(chapters[1]?.at).toBeCloseTo(
      Math.max(1, "A short one.".length / 10),
      1,
    );
  });

  it("answers the questions of the source, in plain text, in the manifest", async () => {
    const questions = [question(0), question(1), question(2)];
    const { manifest } = await build(listen({ questions }));
    expect(manifest.kind === "listen" ? manifest.questions : undefined).toEqual(
      questions,
    );
  });

  it("speaks in the voice of the source", async () => {
    await build(listen({ voice: "Matthew" }));
    expect(new Set(speaker.calls.map((c) => c.voice))).toEqual(
      new Set(["Matthew"]),
    );
  });

  it("counts the clips that were spoken, then those read from the cache", async () => {
    const first = await build(listen());
    expect(first).toMatchObject({ spoken: 3, cached: 0 });
    const second = await build(listen());
    expect(second).toMatchObject({ spoken: 0, cached: 3 });
    expect(speaker.calls).toHaveLength(3);
    expect(Buffer.from(second.audio).equals(Buffer.from(first.audio))).toBe(
      true,
    );
  });

  it("names the chapter when a clip cannot be spoken", async () => {
    speaker.make = (text) => {
      if (text.startsWith("An observer")) throw new Error("the site is down");
      return silentMp3(1);
    };
    const error = await build(listen()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NarrationError);
    expect((error as Error).message).toMatch(/^chapter 2: .*the site is down/);
  });

  it("refuses a listen that would last more than an hour, and says how long", async () => {
    // 51 000 frames of 8 kbit/s sound last 61.2 minutes
    speaker.make = () =>
      frames(51_000, { version: 2.5, hz: 8000, kbps: 8, mode: 3 });
    const hour = listen({
      chapters: [
        { title: "Hour", text: "A line of words that is long enough." },
      ],
    });
    const error = await build(hour).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BuildError);
    expect((error as BuildError).problems[0]?.message).toMatch(
      /lasts 61\.2 minutes, and an item may take at most 60/,
    );
  });

  it("refuses clips that cannot be joined, and says so", async () => {
    speaker.make = (text) =>
      text.startsWith("An observer")
        ? frames(200, { version: 2, hz: 24000, kbps: 48, mode: 3 })
        : silentMp3(2);
    const error = await build(listen()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NarrationError);
    expect((error as Error).message).toMatch(
      /cannot be joined: piece 2 .*sample rate/,
    );
  });
});
