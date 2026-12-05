import { mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { manifestSchema } from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { CheckResult } from "../check/types";
import { listen, question } from "../testing/listen";
import { smallDeck } from "../testing/deck";
import { FakeSpeaker } from "../testing/speaker";
import type { BuildOptions, ItemSource } from "../types";
import { buildItem, sourceKind } from "./build-item";

let root: string;
let out: string;
let speaker: FakeSpeaker;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "build-item-"));
  out = join(root, "content", "small-deck");
  speaker = new FakeSpeaker();
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const passes = (): Promise<CheckResult> => Promise.resolve({ ok: true, problems: [] });

function build(source: ItemSource, over: Partial<BuildOptions> = {}) {
  return buildItem(source, {
    outDir: out,
    speaker,
    cacheDir: join(root, "cache"),
    check: passes,
    ...over,
  });
}

/** The names in a folder, sorted. */
const names = async (folder: string) => (await readdir(folder)).sort();
describe("sourceKind", () => {
  it("tells a deck from a listen by its shape", () => {
    expect(sourceKind(smallDeck())).toBe("deck");
    expect(sourceKind(listen())).toBe("listen");
  });

  it.each([null, undefined, 5, "deck", {}, { slides: "no" }, { chapters: {} }])(
    "tells nothing from %j",
    (source) => {
      expect(sourceKind(source)).toBeUndefined();
    },
  );
});

describe("buildItem: a deck", () => {
  it("writes manifest.json and index.html, and nothing else, and answers what it made", async () => {
    const result = await build(smallDeck());
    expect(await names(out)).toEqual(["index.html", "manifest.json"]);
    expect(result.path).toBe(out);
    expect(result.count).toBe(7);
    expect(result.spoken).toBe(7);
    expect(result.cached).toBe(0);
    expect(result.bytes).toBe((await stat(join(out, "index.html"))).size);
    const manifest = manifestSchema.parse(JSON.parse(await readFile(join(out, "manifest.json"), "utf8")));
    expect(manifest.kind).toBe("deck");
    expect(result.minutes).toBe(manifest.minutes);
  });

  it("makes the folder and its parents when they are not there", async () => {
    await build(smallDeck(), { outDir: join(root, "a", "b", "deck") });
    expect(await names(join(root, "a", "b", "deck"))).toEqual(["index.html", "manifest.json"]);
  });

  it("narrates each slide in the voice of the deck, and reads a rebuild from the cache", async () => {
    await build(smallDeck({ voice: "Joanna" }));
    expect(new Set(speaker.calls.map((c) => c.voice))).toEqual(new Set(["Joanna"]));
    const again = new FakeSpeaker();
    const result = await build(smallDeck({ voice: "Joanna" }), { speaker: again });
    expect(again.calls).toEqual([]);
    expect(result).toMatchObject({ spoken: 0, cached: 7 });
  });

  it("passes the real checker, in headless Chromium", async () => {
    const result = await buildItem(smallDeck(), {
      outDir: out,
      speaker,
      cacheDir: join(root, "cache"),
    });
    expect(result.count).toBe(7);
  }, 60_000);
});

describe("buildItem: a listen", () => {
  it("writes manifest.json and listen.mp3, and the checker passes it", async () => {
    const result = await buildItem(listen(), {
      outDir: join(root, "content", "try-listen"),
      speaker,
      cacheDir: join(root, "cache"),
    });
    expect(await names(result.path)).toEqual(["listen.mp3", "manifest.json"]);
    expect(result.count).toBe(3);
    expect(result.spoken).toBe(3);
    const manifest = JSON.parse(await readFile(join(result.path, "manifest.json"), "utf8")) as {
      kind: string;
      chapters: { at: number }[];
    };
    expect(manifest.kind).toBe("listen");
    expect(manifest.chapters[0]?.at).toBe(0);
  });

  it("carries the questions of the source", async () => {
    const result = await build(listen({ questions: [question(0), question(1), question(2)] }), {
      outDir: join(root, "content", "try-listen"),
    });
    const manifest = JSON.parse(await readFile(join(result.path, "manifest.json"), "utf8")) as {
      questions: unknown[];
    };
    expect(manifest.questions).toHaveLength(3);
  });
});
