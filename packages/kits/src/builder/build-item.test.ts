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
import { basename, dirname, join } from "node:path";
import { manifestSchema } from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { CheckResult } from "../check/types";
import { BuildError, WriteError } from "../errors";
import { listen, question } from "../testing/listen";
import { smallDeck } from "../testing/deck";
import { FakeSpeaker } from "../testing/speaker";
import { NarrationError } from "../narration/narrate";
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

const passes = (): Promise<CheckResult> =>
  Promise.resolve({ ok: true, problems: [] });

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
/** An old item in `out`, to see that a fault leaves it as it was. */
async function oldItem(): Promise<Record<string, string>> {
  await mkdir(out, { recursive: true });
  const files = {
    "manifest.json": '{"old":true}\n',
    "index.html": "<p>old</p>",
  };
  for (const [name, text] of Object.entries(files))
    await writeFile(join(out, name), text);
  return files;
}
async function readAll(folder: string) {
  return Object.fromEntries(
    await Promise.all(
      (await names(folder)).map(
        async (n) => [n, await readFile(join(folder, n), "utf8")] as const,
      ),
    ),
  );
}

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
    const manifest = manifestSchema.parse(
      JSON.parse(await readFile(join(out, "manifest.json"), "utf8")),
    );
    expect(manifest.kind).toBe("deck");
    expect(result.minutes).toBe(manifest.minutes);
  });

  it("makes the folder and its parents when they are not there", async () => {
    await build(smallDeck(), { outDir: join(root, "a", "b", "deck") });
    expect(await names(join(root, "a", "b", "deck"))).toEqual([
      "index.html",
      "manifest.json",
    ]);
  });

  it("narrates each slide in the voice of the deck, and reads a rebuild from the cache", async () => {
    await build(smallDeck({ voice: "Joanna" }));
    expect(new Set(speaker.calls.map((c) => c.voice))).toEqual(
      new Set(["Joanna"]),
    );
    const again = new FakeSpeaker();
    const result = await build(smallDeck({ voice: "Joanna" }), {
      speaker: again,
    });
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
    const manifest = JSON.parse(
      await readFile(join(result.path, "manifest.json"), "utf8"),
    ) as {
      kind: string;
      chapters: { at: number }[];
    };
    expect(manifest.kind).toBe("listen");
    expect(manifest.chapters[0]?.at).toBe(0);
  });

  it("carries the questions of the source", async () => {
    const result = await build(
      listen({ questions: [question(0), question(1), question(2)] }),
      {
        outDir: join(root, "content", "try-listen"),
      },
    );
    const manifest = JSON.parse(
      await readFile(join(result.path, "manifest.json"), "utf8"),
    ) as {
      questions: unknown[];
    };
    expect(manifest.questions).toHaveLength(3);
  });
});

describe("buildItem: the new folder is written beside the output and checked before it is put in place", () => {
  it("checks a folder beside the output, that holds the manifest and the entry", async () => {
    let seen: { folder: string; names: string[] } | undefined;
    await build(smallDeck(), {
      check: async (folder) => {
        seen = { folder, names: await names(folder) };
        return { ok: true, problems: [] };
      },
    });
    expect(seen?.names).toEqual(["index.html", "manifest.json"]);
    expect(dirname(seen?.folder ?? "")).toBe(dirname(out));
    expect(basename(seen?.folder ?? "")).not.toBe(basename(out));
    expect(basename(seen?.folder ?? "").startsWith(basename(out))).toBe(true);
  });

  it("does not touch the old folder until the check has passed", async () => {
    const old = await oldItem();
    await build(smallDeck(), {
      check: async () => {
        expect(await readAll(out)).toEqual(old);
        return { ok: true, problems: [] };
      },
    });
    expect(await readAll(out)).not.toEqual(old);
  });

  it("replaces the old item as a whole, and leaves no folder beside it", async () => {
    await oldItem();
    await writeFile(join(out, "stale.txt"), "left over");
    await build(smallDeck());
    expect(await names(out)).toEqual(["index.html", "manifest.json"]);
    expect(await names(dirname(out))).toEqual(["small-deck"]);
  });

  it("passes the size limit to the checker", async () => {
    let seen: unknown;
    await build(smallDeck(), {
      check: (_folder, options) => {
        seen = options;
        return passes();
      },
    });
    expect(seen).toEqual({ maxBytes: 25 * 1024 * 1024 });
  });
});

describe("buildItem: a fault leaves the old folder as it was, and no new folder", () => {
  async function leavesOld<T extends Error>(
    source: ItemSource,
    over: Partial<BuildOptions>,
    expected: new (...args: never[]) => T,
  ): Promise<T> {
    const old = await oldItem();
    const error = await build(source, over).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(expected);
    expect(await readAll(out)).toEqual(old);
    expect(await names(dirname(out))).toEqual(["small-deck"]);
    return error as T;
  }

  it("a content problem, before any speech call", async () => {
    const bad = smallDeck({ slides: [] });
    const error = await leavesOld(bad, {}, BuildError);
    expect(error.problems[0]?.where).toBe("deck");
    expect(speaker.calls).toEqual([]);
  });

  it("a listen with a content problem, before any speech call", async () => {
    await leavesOld(listen({ chapters: [] }), {}, BuildError);
    expect(speaker.calls).toEqual([]);
  });

  it("a speech fault, which names the slide", async () => {
    speaker.failWith = new Error("the site is down");
    const error = await leavesOld(smallDeck(), {}, NarrationError);
    expect(error.message).toMatch(/^slide 1: /);
  });

  it("a check refusal, with the problems of the checker", async () => {
    const error = await leavesOld(
      smallDeck(),
      {
        check: () =>
          Promise.resolve({
            ok: false,
            problems: [
              { check: "urls", message: "index.html:1: an outside URL" },
            ],
          }),
      },
      BuildError,
    );
    expect(error.problems).toEqual([
      { where: "check urls", message: "index.html:1: an outside URL" },
    ]);
  });

  it("a check that throws", async () => {
    const error = await leavesOld(
      smallDeck(),
      { check: () => Promise.reject(new Error("Chromium crashed")) },
      WriteError,
    );
    expect(error.message).toMatch(/could not write the item.*Chromium crashed/);
  });

  it("a write fault while the manifest is written", async () => {
    const error = await leavesOld(
      smallDeck(),
      {
        writeFile: () =>
          Promise.reject(Object.assign(new Error("x"), { code: "ENOSPC" })),
      },
      WriteError,
    );
    expect(error.message).toBe(`could not write the item to ${out}: ENOSPC.`);
  });

  it("a write fault while the entry is written, after the manifest was", async () => {
    let calls = 0;
    await leavesOld(
      smallDeck(),
      {
        writeFile: async (path, data) => {
          calls += 1;
          if (calls === 2)
            throw Object.assign(new Error("full"), { code: "ENOSPC" });
          await writeFile(path, data);
        },
      },
      WriteError,
    );
    expect(calls).toBe(2);
  });

  it("a fault when the new folder is put in place", async () => {
    const error = await leavesOld(
      smallDeck(),
      {
        check: async (folder) => {
          await rm(folder, { recursive: true });
          return { ok: true, problems: [] };
        },
      },
      WriteError,
    );
    expect(error.message).toMatch(/ENOENT/);
  });

  it("a parent folder that cannot be made", async () => {
    await writeFile(join(root, "blocker"), "a file");
    const error = await build(smallDeck(), {
      outDir: join(root, "blocker", "deck"),
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(WriteError);
    expect((error as Error).message).toMatch(/ENOTDIR|EEXIST/);
    expect(await names(root)).toEqual(["blocker", "cache"]);
  });
});
