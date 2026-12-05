import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { silentMp3 } from "../templates/silent-mp3";
import { FakeSpeaker, secondsFor } from "../testing/speaker";
import { mp3Info } from "./mp3";
import { DEFAULT_CACHE_DIR, DEFAULT_VOICE, narrate } from "./narrate";

let dir: string;
let cacheDir: string;
let speaker: FakeSpeaker;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "narrate-"));
  cacheDir = join(dir, "cache");
  speaker = new FakeSpeaker();
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const files = async () => (await readdir(cacheDir)).sort();
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

describe("narrate: speaking and the cache", () => {
  it("speaks each new text once, and answers each clip with its seconds", async () => {
    const result = await narrate(
      ["First text here.", "Second text, a bit longer than the first."],
      {
        speaker,
        cacheDir,
      },
    );
    expect(speaker.calls.map((c) => c.text)).toEqual([
      "First text here.",
      "Second text, a bit longer than the first.",
    ]);
    expect(result.spoken).toBe(2);
    expect(result.cached).toBe(0);
    expect(result.clips).toHaveLength(2);
    for (const clip of result.clips) {
      expect(clip.seconds).toBeCloseTo(mp3Info(clip.bytes).seconds, 9);
    }
    expect(result.clips[0]?.seconds).toBeCloseTo(
      mp3Info(silentMp3(secondsFor("First text here."))).seconds,
      9,
    );
  });

  it("reads every clip from the cache the second time, and speaks nothing", async () => {
    const texts = ["One sentence.", "Another sentence.", "A third one."];
    const first = await narrate(texts, { speaker, cacheDir });
    const again = new FakeSpeaker();
    const second = await narrate(texts, { speaker: again, cacheDir });
    expect(again.calls).toEqual([]);
    expect(second.spoken).toBe(0);
    expect(second.cached).toBe(3);
    expect(
      second.clips.map((c) => Buffer.from(c.bytes).toString("base64")),
    ).toEqual(first.clips.map((c) => Buffer.from(c.bytes).toString("base64")));
    expect(second.clips.map((c) => c.seconds)).toEqual(
      first.clips.map((c) => c.seconds),
    );
  });

  it("works offline when every clip is cached", async () => {
    await narrate(["Only text."], { speaker, cacheDir });
    const down = new FakeSpeaker();
    down.failWith = new Error("the site is unreachable");
    const result = await narrate(["Only text."], { speaker: down, cacheDir });
    expect(result.cached).toBe(1);
    expect(down.calls).toEqual([]);
  });

  it("speaks again only the text that changed", async () => {
    await narrate(["Alpha.", "Beta.", "Gamma."], { speaker, cacheDir });
    const next = new FakeSpeaker();
    const result = await narrate(["Alpha.", "Beta changed.", "Gamma."], {
      speaker: next,
      cacheDir,
    });
    expect(next.calls.map((c) => c.text)).toEqual(["Beta changed."]);
    expect(result).toMatchObject({ spoken: 1, cached: 2 });
  });

  it("speaks a text again when the voice changes", async () => {
    await narrate(["Same text."], { speaker, cacheDir, voice: "Joanna" });
    const other = new FakeSpeaker();
    await narrate(["Same text."], {
      speaker: other,
      cacheDir,
      voice: "Matthew",
    });
    expect(other.calls).toEqual([{ text: "Same text.", voice: "Matthew" }]);
    const same = new FakeSpeaker();
    await narrate(["Same text."], { speaker: same, cacheDir, voice: "Joanna" });
    expect(same.calls).toEqual([]);
  });

  it("speaks in the default voice, and reads that clip for the voice named", async () => {
    await narrate(["Hello there."], { speaker, cacheDir });
    expect(speaker.calls[0]?.voice).toBe(DEFAULT_VOICE);
    const named = new FakeSpeaker();
    await narrate(["Hello there."], {
      speaker: named,
      cacheDir,
      voice: DEFAULT_VOICE,
    });
    expect(named.calls).toEqual([]);
  });

  it("speaks a text once when it comes twice in one list", async () => {
    const result = await narrate(["Repeat.", "Repeat."], { speaker, cacheDir });
    expect(speaker.calls).toHaveLength(1);
    expect(result).toMatchObject({ spoken: 1, cached: 1 });
  });

  it("answers nothing for no texts, and makes no call", async () => {
    const result = await narrate([], { speaker, cacheDir });
    expect(result).toEqual({ clips: [], spoken: 0, cached: 0 });
    expect(speaker.calls).toEqual([]);
  });

  it("names each file by the SHA-256 of the voice, the format and the text", async () => {
    await narrate(["Hello there."], { speaker, cacheDir, voice: "Joanna" });
    const [name, ...others] = await files();
    expect(others).toEqual([]);
    expect(name).toMatch(/^[0-9a-f]{64}\.mp3$/);
    expect(name).toBe(`${sha("Joanna\0mp3\0Hello there.")}.mp3`);
  });

  it("makes the cache folder, and the folders above it", async () => {
    const deep = join(dir, "a", "b", "cache");
    await narrate(["Hello there."], { speaker, cacheDir: deep });
    expect((await readdir(deep)).length).toBe(1);
  });

  it("leaves no temp file after a good run", async () => {
    await narrate(["One.", "Two.", "Three."], { speaker, cacheDir });
    expect((await files()).filter((f) => !f.endsWith(".mp3"))).toEqual([]);
  });

  it("keeps its cache at .cache/narration at the root of the repository", () => {
    expect(DEFAULT_CACHE_DIR.endsWith(join(".cache", "narration"))).toBe(true);
    expect(
      existsSync(join(DEFAULT_CACHE_DIR, "..", "..", "package.json")),
    ).toBe(true);
  });
});
