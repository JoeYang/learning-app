import {
  chmod,
  mkdir,
  mkdtemp,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { topicSchema } from "@joes-learning-app/schema";
import { chromium } from "playwright";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkItem } from "./check-item";
import { listsItem, readTopics } from "./item-screen";

const question = {
  id: "obs-3",
  prompt: "Who is told when the subject changes?",
  options: ["The observers", "The subject"],
  answer: 0,
  why: "The subject notifies every observer it holds.",
};
const quiz = (id: string, minutes: number) => ({
  id,
  version: 1,
  title: "A try quiz",
  track: "Tests",
  kind: "quiz",
  minutes,
  questions: [question],
});
const topic = (screen: string, ids: string[], id = `${screen}-topic`) => ({
  id,
  version: 1,
  title: "Some topic",
  summary: "A topic for the tests.",
  screen,
  phases: [{ title: "Only phase", items: ids }],
});

const roots: string[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(
    roots.splice(0).map(async (f) => {
      await chmod(join(f, "topics"), 0o700).catch(() => undefined);
      await rm(f, { recursive: true, force: true });
    }),
  );
});

/** A content folder in a temp folder: the item `item` of this many minutes, and these topic files. */
async function content(minutes: number, topics: Record<string, unknown> = {}) {
  const root = await mkdtemp(join(tmpdir(), "item-screen-"));
  roots.push(root);
  await mkdir(join(root, "item"));
  await writeFile(
    join(root, "item", "manifest.json"),
    JSON.stringify(quiz("item", minutes)),
  );
  await mkdir(join(root, "topics"));
  for (const [name, value] of Object.entries(topics)) {
    await writeFile(
      join(root, "topics", name),
      typeof value === "string" ? value : JSON.stringify(value),
    );
  }
  return { root, folder: join(root, "item") };
}

/** The messages for an item, each with its check name in front. */
async function problems(folder: string): Promise<string[]> {
  const result = await checkItem(folder);
  expect(result.ok).toBe(result.problems.length === 0);
  return result.problems.map((p) => `${p.check}: ${p.message}`);
}

const fix =
  "Make the item shorter and lower minutes in manifest.json, or take it out of the topic.";

describe("checkItem, an item in a phone topic", () => {
  it("passes an item of exactly 10 minutes", async () => {
    const { folder } = await content(10, {
      "phone-topic.json": topic("phone", ["item"]),
    });
    expect(await problems(folder)).toEqual([]);
  });

  it("passes a short item", async () => {
    const { folder } = await content(1, {
      "phone-topic.json": topic("phone", ["item"]),
    });
    expect(await problems(folder)).toEqual([]);
  });

  it("refuses an item of 11 minutes, and names the limit and the topic", async () => {
    const { root, folder } = await content(11, {
      "phone-topic.json": topic("phone", ["item"]),
    });
    expect(await problems(folder)).toEqual([
      `screen: the item takes 11 minutes, but the topic phone-topic (${join(root, "topics", "phone-topic.json")}) is for a phone, and an item in it takes at most 10 minutes. ${fix}`,
    ]);
  });
});

describe("checkItem, an item in a desktop topic", () => {
  it("passes an item of exactly 45 minutes", async () => {
    const { folder } = await content(45, {
      "desktop-topic.json": topic("desktop", ["item"]),
    });
    expect(await problems(folder)).toEqual([]);
  });

  it.each([46, 60])(
    "refuses an item of %i minutes, and names the limit",
    async (minutes) => {
      const { root, folder } = await content(minutes, {
        "desktop-topic.json": topic("desktop", ["item"]),
      });
      expect(await problems(folder)).toEqual([
        `screen: the item takes ${String(minutes)} minutes, but the topic desktop-topic (${join(root, "topics", "desktop-topic.json")}) is for a desktop, and an item in it takes at most 45 minutes. ${fix}`,
      ]);
    },
  );
});

describe("checkItem, an item that no topic lists", () => {
  it("has no screen limit when there is no topics folder", async () => {
    const { root, folder } = await content(60);
    await rm(join(root, "topics"), { recursive: true });
    expect(await problems(folder)).toEqual([]);
  });

  it("has no screen limit when the topics folder is empty", async () => {
    const { folder } = await content(60);
    expect(await problems(folder)).toEqual([]);
  });

  it("has no screen limit when only other items are in the topics", async () => {
    const { folder } = await content(60, {
      "phone-topic.json": topic("phone", ["other-item"]),
      "desktop-topic.json": topic("desktop", ["another-item"]),
    });
    expect(await problems(folder)).toEqual([]);
  });

  it("has no screen limit when `topics` is a file", async () => {
    const { root, folder } = await content(60);
    await rm(join(root, "topics"), { recursive: true });
    await writeFile(join(root, "topics"), "x");
    expect(await problems(folder)).toEqual([]);
  });

  it("reads only the .json files of the topics folder", async () => {
    const { folder } = await content(60, {
      "p.json.bak": topic("phone", ["item"]),
      "notes.md": "not a topic",
    });
    expect(await problems(folder)).toEqual([]);
  });
});

describe("checkItem, an item in more than one topic", () => {
  it("must meet the limit of every topic, so the shortest limit decides", async () => {
    const both = {
      "desktop-topic.json": topic("desktop", ["item"]),
      "phone-topic.json": topic("phone", ["item"]),
    };
    expect(await problems((await content(10, both)).folder)).toEqual([]);
    expect(await problems((await content(30, both)).folder)).toEqual([
      expect.stringContaining(
        "is for a phone, and an item in it takes at most 10",
      ),
    ]);
  });

  it("names each topic that refuses it, in the order of the file names", async () => {
    const { folder } = await content(50, {
      "z-topic.json": topic("phone", ["item"], "z-topic"),
      "a-topic.json": topic("desktop", ["item"], "a-topic"),
    });
    const found = await problems(folder);
    expect(found).toHaveLength(2);
    expect(found[0]).toContain("is for a desktop");
    expect(found[1]).toContain("is for a phone");
  });
});

describe("checkItem, the screen limit and the rest of the check", () => {
  it("finds the item by the id in its manifest, not by the name of its folder", async () => {
    const { root } = await content(11, {
      "phone-topic.json": topic("phone", ["item"]),
    });
    await mkdir(join(root, "other-name"));
    await writeFile(
      join(root, "other-name", "manifest.json"),
      JSON.stringify(quiz("item", 11)),
    );
    expect(await problems(join(root, "other-name"))).toHaveLength(1);
  });

  it("lists the screen problem with the other problems of the item", async () => {
    const { folder } = await content(11, {
      "phone-topic.json": topic("phone", ["item"]),
    });
    await writeFile(join(folder, "notes.txt"), "x");
    const found = await problems(folder);
    expect(found).toHaveLength(2);
    expect(found[0]).toMatch(/^files: notes\.txt is not part of the item/);
    expect(found[1]).toMatch(/^screen: /);
  });

  it("does not start a browser for an item that is too long", async () => {
    const launch = vi.spyOn(chromium, "launch");
    const { root } = await content(11, {
      "phone-topic.json": topic("phone", ["item"]),
    });
    const folder = join(root, "page");
    await mkdir(folder);
    await writeFile(
      join(folder, "manifest.json"),
      JSON.stringify({
        ...quiz("item", 11),
        kind: "html",
        entry: "index.html",
      }),
    );
    await writeFile(join(folder, "index.html"), "<!doctype html><p>x</p>");
    expect(await problems(folder)).toHaveLength(1);
    expect(launch).not.toHaveBeenCalled();
  });

  it("does not read the topics when the manifest is not valid", async () => {
    const { root, folder } = await content(11, {
      "phone-topic.json": topic("phone", ["item"]),
      "bad.json": "{",
    });
    await writeFile(join(folder, "manifest.json"), "{");
    const found = await problems(folder);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/^manifest: manifest\.json is not valid JSON/);
    expect(found[0]).not.toContain(root);
  });
});

describe("checkItem, a topics folder that cannot be used", () => {
  it("reports a topic file that is not valid, and still applies the others", async () => {
    const { root, folder } = await content(11, {
      "bad.json": "{",
      "phone-topic.json": topic("phone", ["item"]),
    });
    const found = await problems(folder);
    expect(found).toHaveLength(2);
    expect(found[0]).toMatch(
      new RegExp(
        `^topic: ${join(root, "topics", "bad.json")} is not valid JSON`,
      ),
    );
    expect(found[1]).toMatch(/^screen: /);
  });

  it("reports a topic file that fails the schema, with the field", async () => {
    const { root, folder } = await content(5, {
      "phone-topic.json": { ...topic("tablet", ["item"]) },
    });
    expect(await problems(folder)).toEqual([
      `topic: ${join(root, "topics", "phone-topic.json")}: screen: Invalid option: expected one of "phone"|"desktop"`,
    ]);
  });

  it("reports a topic file that is a folder, and does not open it", async () => {
    const { root, folder } = await content(5);
    await mkdir(join(root, "topics", "dir.json"));
    expect(await problems(folder)).toEqual([
      expect.stringMatching(/^topic: .*dir\.json is not a file\./),
    ]);
  });

  it("follows a link to a topic file", async () => {
    const { root, folder } = await content(11);
    await writeFile(
      join(root, "real.json"),
      JSON.stringify(topic("phone", ["item"])),
    );
    await symlink(
      join(root, "real.json"),
      join(root, "topics", "phone-topic.json"),
    );
    const found = await problems(folder);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/^screen: /);
  });

  it("reports a topic file that is not named after the id of its topic", async () => {
    const { root, folder } = await content(5, {
      "other-name.json": topic("phone", ["item"]),
    });
    expect(await problems(folder)).toEqual([
      `topic: ${join(root, "topics", "other-name.json")}: id: the id is "phone-topic", so the file must be named phone-topic.json, not other-name.json. Rename the file, or change the id.`,
    ]);
  });

  it("says what went wrong when the topics folder cannot be read", async () => {
    const { root, folder } = await content(5, {
      "phone-topic.json": topic("phone", ["item"]),
    });
    await chmod(join(root, "topics"), 0o000);
    // A process that runs as root can read a folder that has no permissions.
    const asRoot = process.getuid?.() === 0;
    expect(await problems(folder)).toEqual(
      asRoot
        ? []
        : [
            `topic: could not read the topics folder ${join(root, "topics")}: EACCES.`,
          ],
    );
  });
});

describe("readTopics", () => {
  it("reads each .json file of the topics folder next to the item, in the order of the names", async () => {
    const { folder } = await content(5, {
      "b-topic.json": topic("desktop", ["item"], "b-topic"),
      "a-topic.json": topic("phone", ["x"], "a-topic"),
      "notes.txt": "not a topic",
    });
    const { files, problems } = await readTopics(folder);
    expect(problems).toEqual([]);
    expect(files.map((f) => basename(f.file))).toEqual([
      "a-topic.json",
      "b-topic.json",
    ]);
    expect(files.map((f) => f.read.topic?.screen)).toEqual([
      "phone",
      "desktop",
    ]);
  });

  it("answers no files when there is no topics folder, or `topics` is a file", async () => {
    const { root, folder } = await content(5);
    await rm(join(root, "topics"), { recursive: true });
    expect(await readTopics(folder)).toEqual({ files: [], problems: [] });
    await writeFile(join(root, "topics"), "a file");
    expect(await readTopics(folder)).toEqual({ files: [], problems: [] });
  });

  it("keeps a topic file that cannot be used, with its problems, and still reads the others", async () => {
    const { folder } = await content(5, {
      "a-topic.json": "{ not json",
      "b-topic.json": topic("phone", ["item"], "b-topic"),
    });
    const { files } = await readTopics(folder);
    expect(files.map((f) => f.read.topic?.id)).toEqual([undefined, "b-topic"]);
    expect(files[0]?.read.problems[0]?.message).toMatch(/not valid JSON/);
  });

  it("answers a problem when the topics folder cannot be read", async () => {
    const { root, folder } = await content(5);
    await chmod(join(root, "topics"), 0o000);
    const { files, problems } = await readTopics(folder);
    // A process that runs as root can read a folder that has no permissions.
    if (process.getuid?.() === 0) return;
    expect(files).toEqual([]);
    expect(problems).toEqual([
      {
        check: "topic",
        message: `could not read the topics folder ${join(root, "topics")}: EACCES.`,
      },
    ]);
  });
});

describe("listsItem", () => {
  const topicOf = (...phases: string[][]) =>
    topicSchema.parse({
      ...topic("phone", []),
      phases: phases.map((items, i) => ({
        title: `Phase ${String(i + 1)}`,
        items,
      })),
    });

  it("is true when any phase lists the id, and false when none does", () => {
    const t = topicOf(["a"], ["b", "item"]);
    expect(listsItem(t, "item")).toBe(true);
    expect(listsItem(t, "a")).toBe(true);
    expect(listsItem(t, "ite")).toBe(false);
    expect(listsItem(t, "")).toBe(false);
  });
});
