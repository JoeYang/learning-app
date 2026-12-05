import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { silentMp3 } from "../templates/silent-mp3";
import { FakeSpeaker, secondsFor } from "../testing/speaker";
import { mp3Info } from "./mp3";
import {
  DEFAULT_CACHE_DIR,
  DEFAULT_VOICE,
  NarrationError,
  narrate,
} from "./narrate";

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
    expect(result).toEqual({
      clips: [],
      voice: DEFAULT_VOICE,
      spoken: 0,
      cached: 0,
    });
    expect(speaker.calls).toEqual([]);
  });

  it("names each file by the SHA-256 of the voice, the format and the text", async () => {
    await narrate(["Hello there."], { speaker, cacheDir, voice: "Joanna" });
    const [name, ...others] = await files();
    expect(others).toEqual([]);
    expect(name).toMatch(/^[0-9a-f]{64}\.mp3$/);
    expect(name).toBe(`${sha("Joanna\0mp3\0Hello there.")}.mp3`);
  });

  it("keeps the key of a Polly clip as it was, and adds the engine to any other key", async () => {
    await narrate(["Hello there."], {
      speaker,
      cacheDir,
      voice: "Joanna",
      engine: "polly",
    });
    await narrate(["Hello there."], {
      speaker,
      cacheDir,
      voice: "en-GB-RyanNeural",
      engine: "edge-tts",
    });
    expect(await files()).toEqual(
      [
        `${sha("Joanna\0mp3\0Hello there.")}.mp3`,
        `${sha("edge-tts\0en-GB-RyanNeural\0mp3\0Hello there.")}.mp3`,
      ].sort(),
    );
  });

  it("speaks in the first edge-tts voice by default, and never shares a clip between engines", async () => {
    await narrate(["Same words."], { speaker, cacheDir, engine: "edge-tts" });
    expect(speaker.calls[0]?.voice).toBe("en-GB-RyanNeural");
    const again = await narrate(["Same words."], {
      speaker,
      cacheDir,
      engine: "polly",
      voice: "en-GB-RyanNeural",
    });
    expect(again.spoken).toBe(1);
    const same = await narrate(["Same words."], {
      speaker,
      cacheDir,
      engine: "edge-tts",
    });
    expect(same.cached).toBe(1);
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

describe("narrate: a damaged cache", () => {
  const cachedFile = async () => join(cacheDir, (await files())[0] ?? "");

  it.each([
    ["is empty", () => new Uint8Array()],
    [
      "holds text",
      () => new TextEncoder().encode("<html>oops</html>".repeat(100)),
    ],
    ["is shorter than a clip can be", () => silentMp3(1).subarray(0, 800)],
    ["is cut short inside a frame", () => silentMp3(1).subarray(0, 5000)],
    ["is zeros", () => new Uint8Array(5000)],
  ])("speaks the text again when the cached file %s", async (_name, damage) => {
    await narrate(["Hello there."], { speaker, cacheDir });
    await writeFile(await cachedFile(), damage());
    const next = new FakeSpeaker();
    const result = await narrate(["Hello there."], { speaker: next, cacheDir });
    expect(next.calls).toHaveLength(1);
    expect(result).toMatchObject({ spoken: 1, cached: 0 });
    mp3Info(await readFile(await cachedFile())); // the file is whole again
  });

  it("fails cleanly, after trying to speak, when a folder has the name of the clip", async () => {
    await narrate(["Hello there."], { speaker, cacheDir });
    const path = await cachedFile();
    await rm(path);
    await mkdir(path);
    const next = new FakeSpeaker();
    await expect(
      narrate(["Hello there."], { speaker: next, cacheDir }),
    ).rejects.toThrow(NarrationError);
    expect(next.calls).toHaveLength(1);
  });

  it("does not read a cached file that is far too big", async () => {
    await narrate(["Hello there."], { speaker, cacheDir });
    const path = await cachedFile();
    await writeFile(path, Buffer.alloc(5_000_000));
    const next = new FakeSpeaker();
    const result = await narrate(["Hello there."], { speaker: next, cacheDir });
    expect(result.spoken).toBe(1);
    expect((await stat(path)).size).toBeLessThan(1_000_000);
  });
});

describe("narrate: faults", () => {
  const cases: [string, () => Uint8Array][] = [
    ["nothing", () => new Uint8Array()],
    [
      "text, such as a login page",
      () => new TextEncoder().encode("<html>sign in</html>".repeat(100)),
    ],
    ["a short clip", () => silentMp3(1).subarray(0, 600)],
    ["sound that is cut short", () => silentMp3(2).subarray(0, 3000)],
  ];

  it.each(cases)(
    "refuses speech that is %s, names the slide and caches nothing",
    async (_name, bad) => {
      speaker.make = (text) => (text === "Bad one." ? bad() : silentMp3(1));
      const label = (i: number) => `slide ${String(i + 1)}`;
      const run = narrate(["Good one.", "Bad one."], {
        speaker,
        cacheDir,
        label,
      });
      await expect(run).rejects.toThrow(NarrationError);
      await expect(run).rejects.toThrow(/^slide 2: /);
      expect(await files()).toHaveLength(1); // only the good clip
    },
  );

  it("wraps a speaker that throws, names the slide, and leaves no file", async () => {
    speaker.failWith = new Error("the site did not answer");
    const run = narrate(["Anything."], {
      speaker,
      cacheDir,
      label: () => "slide 4",
    });
    await expect(run).rejects.toThrow(NarrationError);
    await expect(run).rejects.toThrow(/^slide 4: .*the site did not answer/);
    expect(await files()).toEqual([]);
  });

  it("keeps the cause of a speech fault", async () => {
    const cause = new Error("boom");
    speaker.failWith = cause;
    const error = await narrate(["Anything."], { speaker, cacheDir }).catch(
      (e: unknown) => e,
    );
    expect((error as Error).cause).toBe(cause);
  });

  it("wraps a speaker that throws something that is not an Error", async () => {
    speaker.failWith = "just a string";
    await expect(narrate(["Anything."], { speaker, cacheDir })).rejects.toThrow(
      /just a string/,
    );
  });

  it("names the clip by its place when no label is given", async () => {
    speaker.failWith = new Error("down");
    await expect(
      narrate(["One.", "Two."], { speaker, cacheDir }),
    ).rejects.toThrow(/^clip 1: /);
  });

  it("stops at the first fault: later texts are not spoken", async () => {
    speaker.failWith = new Error("down");
    await narrate(["One.", "Two.", "Three."], { speaker, cacheDir }).catch(
      () => undefined,
    );
    expect(speaker.calls).toHaveLength(1);
  });

  it("keeps the clips that were spoken before a fault, so a retry does not speak them again", async () => {
    speaker.make = (text) => {
      if (text === "Two.") throw new Error("down");
      return silentMp3(1);
    };
    await narrate(["One.", "Two."], { speaker, cacheDir }).catch(
      () => undefined,
    );
    const retry = new FakeSpeaker();
    await narrate(["One.", "Two."], { speaker: retry, cacheDir });
    expect(retry.calls.map((c) => c.text)).toEqual(["Two."]);
  });

  it("fails cleanly when the cache folder cannot be made, with no call", async () => {
    const blocker = join(dir, "blocker");
    await writeFile(blocker, "a file, not a folder");
    const run = narrate(["Anything."], {
      speaker,
      cacheDir: join(blocker, "cache"),
    });
    await expect(run).rejects.toThrow(NarrationError);
    await expect(run).rejects.toThrow(/cache folder.*ENOTDIR/);
    expect(speaker.calls).toEqual([]);
  });

  it("fails cleanly when a clip cannot be saved, and leaves no temp file", async () => {
    await mkdir(cacheDir);
    speaker.onCall = async () => {
      await rm(cacheDir, { recursive: true });
      await writeFile(cacheDir, "now a file");
    };
    const run = narrate(["Anything."], {
      speaker,
      cacheDir,
      label: () => "slide 2",
    });
    await expect(run).rejects.toThrow(NarrationError);
    await expect(run).rejects.toThrow(/^slide 2: .*could not save/);
    expect(await readFile(cacheDir, "utf8")).toBe("now a file");
  });
});

describe("narrate: runs at the same time", () => {
  it("leaves valid files and no temp file when two runs speak the same texts", async () => {
    const texts = Array.from(
      { length: 12 },
      (_, i) => `Text number ${String(i)}, spoken twice.`,
    );
    const a = new FakeSpeaker();
    const b = new FakeSpeaker();
    const slow = async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    };
    a.onCall = slow;
    b.onCall = slow;
    const [one, two] = await Promise.all([
      narrate(texts, { speaker: a, cacheDir }),
      narrate(texts, { speaker: b, cacheDir }),
    ]);
    expect(one.clips).toHaveLength(12);
    expect(two.clips).toHaveLength(12);
    const names = await files();
    expect(names).toHaveLength(12);
    for (const name of names) {
      expect(name).toMatch(/\.mp3$/);
      expect(
        mp3Info(await readFile(join(cacheDir, name))).frames,
      ).toBeGreaterThan(0);
    }
    const third = new FakeSpeaker();
    const again = await narrate(texts, { speaker: third, cacheDir });
    expect(again).toMatchObject({ spoken: 0, cached: 12 });
  });
});
