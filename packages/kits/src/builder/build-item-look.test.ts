import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { CheckResult } from "../check/types";
import { BuildError } from "../errors";
import { smallDeck } from "../testing/deck";
import { listen } from "../testing/listen";
import { FakeSpeaker } from "../testing/speaker";
import type { BuildOptions, ItemSource } from "../types";
import { buildItem } from "./build-item";

let root: string;
let out: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "build-look-"));
  out = join(root, "content", "small-deck");
  await mkdir(join(root, "content"));
});

afterEach(async () => {
  await chmod(join(root, "content", "topics"), 0o700).catch(() => undefined);
  await rm(root, { recursive: true, force: true });
});

const passes = (): Promise<CheckResult> =>
  Promise.resolve({ ok: true, problems: [] });

const topic = (screen: string, ids: string[], id = `${screen}-topic`) => ({
  id,
  version: 1,
  title: "Some topic",
  summary: "A topic for the tests.",
  screen,
  phases: [{ title: "Only phase", items: ids }],
});

/** Puts topic files, by file name, in the topics folder next to the item. */
async function topics(files: Record<string, unknown>) {
  const folder = join(root, "content", "topics");
  await mkdir(folder, { recursive: true });
  for (const [name, value] of Object.entries(files)) {
    await writeFile(
      join(folder, name),
      typeof value === "string" ? value : JSON.stringify(value),
    );
  }
}

function build(source: ItemSource, over: Partial<BuildOptions> = {}) {
  return buildItem(source, {
    outDir: out,
    speaker: new FakeSpeaker(),
    cacheDir: join(root, "cache"),
    check: passes,
    ...over,
  });
}

const page = () => readFile(join(out, "index.html"), "utf8");
const lookOf = async () =>
  /<html [^>]*data-look="(\w+)"/.exec(await page())?.[1];

describe("buildItem, the look of a deck", () => {
  it("builds a deck in a phone topic in the phone look", async () => {
    await topics({ "phone-topic.json": topic("phone", ["small-deck"]) });
    await build(smallDeck());
    expect(await lookOf()).toBe("phone");
    expect(await page()).toContain('html[data-look="phone"] .stage');
  });

  it("builds a deck in a desktop topic in the desktop look", async () => {
    await topics({ "desktop-topic.json": topic("desktop", ["small-deck"]) });
    await build(smallDeck());
    expect(await lookOf()).toBe("desktop");
  });

  it("finds the topics next to the folder it builds into, wherever that is", async () => {
    const elsewhere = join(root, "elsewhere");
    await mkdir(join(elsewhere, "topics"), { recursive: true });
    await writeFile(
      join(elsewhere, "topics", "phone-topic.json"),
      JSON.stringify(topic("phone", ["small-deck"])),
    );
    await build(smallDeck(), { outDir: join(elsewhere, "any-name") });
    expect(
      await readFile(join(elsewhere, "any-name", "index.html"), "utf8"),
    ).toContain('data-look="phone"');
    // The topics of content/ are not the ones next to elsewhere/.
    await topics({ "desktop-topic.json": topic("desktop", ["small-deck"]) });
    await build(smallDeck(), { outDir: join(elsewhere, "any-name") });
    expect(
      await readFile(join(elsewhere, "any-name", "index.html"), "utf8"),
    ).toContain('data-look="phone"');
  });

  it("follows the topic when the deck is moved to another one, and is rebuilt", async () => {
    await topics({ "a-topic.json": topic("phone", ["small-deck"], "a-topic") });
    await build(smallDeck());
    expect(await lookOf()).toBe("phone");
    await topics({
      "a-topic.json": topic("desktop", ["small-deck"], "a-topic"),
    });
    await build(smallDeck());
    expect(await lookOf()).toBe("desktop");
  });

  describe("a deck that no topic lists is built as it was", () => {
    async function built(): Promise<string> {
      await build(smallDeck(), { cacheDir: join(root, "cache-same") });
      return page();
    }

    it("has no look and no look style, with no topics folder", async () => {
      const html = await built();
      expect(html).not.toContain("data-look");
    });

    it("is the same page with no topics folder, with other topics, and with topics that cannot be used", async () => {
      const bare = await built();
      await topics({
        "phone-topic.json": topic("phone", ["other"]),
        "desktop-topic.json": topic("desktop", ["another"]),
      });
      expect(await built()).toBe(bare);
      await topics({ "broken.json": "{ not json", "notes.txt": "x" });
      expect(await built()).toBe(bare);
    });
  });

  it("builds a listen in a topic as it was, because a listen has no page", async () => {
    await topics({ "phone-topic.json": topic("phone", ["a-listen"]) });
    const folder = join(root, "content", "a-listen");
    const result = await build(listen({ id: "a-listen" }), {
      outDir: folder,
    });
    expect(result.path).toBe(folder);
    expect(readdirSync(folder).sort()).toEqual(["listen.mp3", "manifest.json"]);
  });

  it("stops at the check for a topic file that cannot be used, with the check's own words, and writes nothing", async () => {
    await topics({ "phone-topic.json": "{ not json" });
    // The real checker, so that the topic file is read by the check as well.
    const error = await buildItem(smallDeck(), {
      outDir: out,
      speaker: new FakeSpeaker(),
      cacheDir: join(root, "cache"),
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BuildError);
    const problems = (error as BuildError).problems;
    expect(problems.map((p) => p.where)).toEqual(["check topic"]);
    expect(problems[0]?.message).toContain("is not valid JSON");
    expect(readdirSync(join(root, "content"))).toEqual(["topics"]);
  });
});
