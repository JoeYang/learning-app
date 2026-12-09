import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeFifo } from "../testing/fifo";
import { seedTopics } from "./topics";

const PUBLISHED = "2026-12-07T09:00:00.000Z";

const topic = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  version: 1,
  title: `The topic ${id}`,
  summary: "What it is about.",
  screen: "phone",
  phases: [{ title: "First", items: ["a-1", "b-1"] }],
  ...over,
});

let root: string;
let content: string;
let topics: string;
let lines: string[];

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "dev-site-topics-"));
  content = join(root, "content");
  topics = join(content, "topics");
  await mkdir(topics, { recursive: true });
  lines = [];
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

/** Writes `content/topics/<name>`. */
async function file(name: string, value: unknown): Promise<void> {
  await writeFile(
    join(topics, name),
    typeof value === "string" ? value : JSON.stringify(value),
  );
}

const seed = (items: readonly string[] = ["a-1", "b-1", "c-1", "d-1"]) =>
  seedTopics({
    contentDir: content,
    publishedAt: PUBLISHED,
    items: new Set(items),
    log: (line) => lines.push(line),
  });

const idsOf = (list: { topic: { id: string } }[]) =>
  list.map((t) => t.topic.id);

describe("seedTopics: what is seeded", () => {
  it("seeds every topic file named after its id, by file name, each at the one time", async () => {
    await file(
      "t-2.json",
      topic("t-2", { phases: [{ title: "P", items: ["c-1"] }] }),
    );
    await file("t-1.json", topic("t-1", { version: 4 }));
    const seeded = await seed();
    expect(idsOf(seeded)).toEqual(["t-1", "t-2"]);
    expect(seeded.map((t) => t.publishedAt)).toEqual([PUBLISHED, PUBLISHED]);
    expect(seeded[0]?.topic).toEqual(topic("t-1", { version: 4 }));
    expect(lines).toEqual([]);
  });

  it("reads the files again on every call, so that a changed topic shows", async () => {
    await file("t-1.json", topic("t-1"));
    expect((await seed())[0]?.topic.version).toBe(1);
    await file("t-1.json", topic("t-1", { version: 2 }));
    expect((await seed())[0]?.topic.version).toBe(2);
  });

  it("leaves out a file that does not end in .json without a word, as the copy that new-item writes", async () => {
    await file("t-1.json.123.tmp", topic("t-1"));
    await file("README.md", "# notes");
    expect(await seed()).toEqual([]);
    expect(lines).toEqual([]);
  });
});

describe("seedTopics: a file that is left out says why", () => {
  it("leaves out a file that is not JSON", async () => {
    await file("t-1.json", "{ nope");
    expect(await seed()).toEqual([]);
    expect(lines).toEqual([
      'skipped the topic file "t-1.json": it is not JSON.',
    ]);
  });

  it("leaves out a topic that the schema refuses, and names the field", async () => {
    await file("t-1.json", topic("t-1", { screen: "watch" }));
    await file("t-2.json", topic("t-2", { phases: [] }));
    expect(await seed()).toEqual([]);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('"t-1.json"');
    expect(lines[0]).toContain("not a valid topic (screen:");
    expect(lines[1]).toContain('"t-2.json"');
    expect(lines[1]).toContain("phases");
  });

  it("leaves out a topic whose id is not the name of its file", async () => {
    await file("t-1.json", topic("other-1"));
    expect(await seed()).toEqual([]);
    expect(lines).toEqual([
      'skipped the topic file "t-1.json": it holds the topic "other-1", and a topic\'s id must be the name of its file.',
    ]);
  });

  it("leaves out a topic that lists an item that is not an item of content/, as publishing refuses it", async () => {
    await file(
      "t-1.json",
      topic("t-1", { phases: [{ title: "P", items: ["a-1", "gone-1"] }] }),
    );
    await file(
      "t-2.json",
      topic("t-2", { phases: [{ title: "P", items: ["c-1"] }] }),
    );
    expect(idsOf(await seed())).toEqual(["t-2"]);
    expect(lines).toEqual([
      'skipped the topic file "t-1.json": it lists the item "gone-1", which is not an item of content/.',
    ]);
  });

  it("keeps a shared item in the topic listed first, by id, not in the first file by name", async () => {
    // By name "a-1.json" comes before "a.json" ("-" sorts before "."); by id "a" comes first.
    await file(
      "a-1.json",
      topic("a-1", { phases: [{ title: "P", items: ["c-1", "b-1"] }] }),
    );
    await file("a.json", topic("a"));
    expect(idsOf(await seed())).toEqual(["a"]);
    expect(lines).toEqual([
      'skipped the topic file "a-1.json": it lists the item "b-1", which the topic "a" lists already.',
    ]);
  });

  it("leaves out a topic that lists an item an earlier file has, as an item is in one live topic at most", async () => {
    await file("t-1.json", topic("t-1"));
    await file(
      "t-2.json",
      topic("t-2", { phases: [{ title: "P", items: ["c-1", "b-1"] }] }),
    );
    expect(idsOf(await seed())).toEqual(["t-1"]);
    expect(lines).toEqual([
      'skipped the topic file "t-2.json": it lists the item "b-1", which the topic "t-1" lists already.',
    ]);
  });

  it("leaves out a file over 256 KiB", async () => {
    await file("t-1.json", topic("t-1", { summary: "x".repeat(300 * 1024) }));
    expect(await seed()).toEqual([]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("256 KiB");
  });

  it("quotes the file name as JSON, so that nothing in it can drive the terminal", async () => {
    await file('we"ird\u001b[2J.json', "{ nope");
    await seed();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('"we\\"ird\\u001b[2J.json"');
    expect(lines[0]).not.toMatch(/\p{Cc}/u);
  });
});

describe("seedTopics: links and pipes are never followed or waited for", () => {
  it("leaves out a topic file that is a link", async () => {
    await writeFile(join(root, "outside.json"), JSON.stringify(topic("t-1")));
    await symlink(join(root, "outside.json"), join(topics, "t-1.json"));
    expect(await seed()).toEqual([]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('"t-1.json"');
    expect(lines[0]).toContain("link");
  });

  it("leaves out a topic file that is a named pipe, and does not wait for a writer", async () => {
    await makeFifo(join(topics, "t-1.json"));
    expect(await seed()).toEqual([]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("not a plain file");
  });

  it("leaves out a topic file that is a folder", async () => {
    await mkdir(join(topics, "t-1.json"));
    expect(await seed()).toEqual([]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("not a plain file");
  });

  it("has no topic, with one line, when content/topics is a link", async () => {
    await rm(topics, { recursive: true });
    await mkdir(join(root, "elsewhere"));
    await writeFile(
      join(root, "elsewhere", "t-1.json"),
      JSON.stringify(topic("t-1")),
    );
    await symlink(join(root, "elsewhere"), topics);
    expect(await seed()).toEqual([]);
    expect(lines).toEqual([
      "content/topics is a link, which is not followed, so there are no topics",
    ]);
  });
});

describe("seedTopics: a content/topics that cannot give topics", () => {
  it("has no topic, and no line, when content/topics or content/ is missing", async () => {
    await rm(topics, { recursive: true });
    expect(await seed()).toEqual([]);
    await rm(content, { recursive: true });
    expect(await seed()).toEqual([]);
    expect(lines).toEqual([]);
  });

  it("has no topic, with one line, when content/topics is a file", async () => {
    await rm(topics, { recursive: true });
    await writeFile(topics, "a file");
    expect(await seed()).toEqual([]);
    expect(lines).toEqual([
      "content/topics is not a folder, so there are no topics",
    ]);
  });
});
