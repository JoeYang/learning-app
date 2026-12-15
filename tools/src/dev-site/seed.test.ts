import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeFifo } from "../testing/fifo";
import { seedItems } from "./seed";

const PUBLISHED = "2026-12-07T09:00:00.000Z";

const deck = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  version: 1,
  title: `The item ${id}`,
  track: "Java",
  kind: "deck",
  minutes: 5,
  entry: "index.html",
  ...over,
});

let root: string;
let content: string;
let lines: string[];

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "dev-site-seed-"));
  content = join(root, "content");
  await mkdir(content);
  lines = [];
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

/** Writes `content/<folder>/manifest.json`. */
async function item(folder: string, manifest: unknown): Promise<void> {
  await mkdir(join(content, folder), { recursive: true });
  await writeFile(
    join(content, folder, "manifest.json"),
    typeof manifest === "string" ? manifest : JSON.stringify(manifest),
  );
}

const seed = () =>
  seedItems({
    contentDir: content,
    publishedAt: PUBLISHED,
    log: (line) => lines.push(line),
  });

const idsOf = (items: { manifest: { id: string } }[]) =>
  items.map((i) => i.manifest.id);

describe("seedItems: what is seeded", () => {
  it("seeds every folder whose manifest is valid and names the folder, each at the one time", async () => {
    await item("a-1", deck("a-1"));
    await item("b-1", deck("b-1", { version: 3 }));
    const items = await seed();
    expect(idsOf(items)).toEqual(["a-1", "b-1"]);
    expect(items.map((i) => i.publishedAt)).toEqual([PUBLISHED, PUBLISHED]);
    expect(items[1]?.manifest.version).toBe(3);
    expect(lines).toEqual([]);
  });

  it("reads the files again on every call, so that a changed manifest shows", async () => {
    await item("a-1", deck("a-1"));
    expect((await seed())[0]?.manifest.version).toBe(1);
    await item("a-1", deck("a-1", { version: 2 }));
    await item("b-1", deck("b-1"));
    const items = await seed();
    expect(idsOf(items)).toEqual(["a-1", "b-1"]);
    expect(items[0]?.manifest.version).toBe(2);
  });

  it("seeds the items of this repo's own content/ and has nothing to say about them", async () => {
    const items = await seedItems({
      contentDir: join(import.meta.dirname, "..", "..", "..", "content"),
      publishedAt: PUBLISHED,
      log: (line) => lines.push(line),
    });
    expect(idsOf(items)).toContain("java-low-latency-04-reuse");
    expect(lines).toEqual([]);
  });
});

describe("seedItems: what is left out", () => {
  it("leaves out a folder with no manifest.json, and a plain file, without a word", async () => {
    await mkdir(join(content, "src"));
    await mkdir(join(content, "test"));
    await writeFile(join(content, "notes.txt"), "not an item");
    await item("a-1", deck("a-1"));
    expect(idsOf(await seed())).toEqual(["a-1"]);
    expect(lines).toEqual([]);
  });

  it("leaves out a manifest that the schema refuses, and says which folder and why", async () => {
    await item("bad-1", deck("bad-1", { kind: "poster" }));
    await item("good-1", deck("good-1"));
    expect(idsOf(await seed())).toEqual(["good-1"]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('"bad-1"');
    expect(lines[0]).toContain("kind");
  });

  it("leaves out a manifest that is not JSON", async () => {
    await item("bad-1", "{ not json");
    expect(await seed()).toEqual([]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('"bad-1"');
    expect(lines[0]).toContain("not JSON");
  });

  it("leaves out a manifest whose id is not its folder's name", async () => {
    await item("folder-1", deck("other-1"));
    expect(await seed()).toEqual([]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('"folder-1"');
    expect(lines[0]).toContain('"other-1"');
  });

  it("leaves out a manifest that is bigger than 256 KiB", async () => {
    await item("big-1", deck("big-1", { title: "x".repeat(300 * 1024) }));
    expect(await seed()).toEqual([]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("256 KiB");
  });

  it("quotes the folder name as JSON, so that nothing in it can move the cursor or end the line", async () => {
    await item('we"ird\u001b[2Jname', "{ not json");
    await seed();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('"we\\"ird\\u001b[2Jname"');
    expect(lines[0]).not.toMatch(/\p{Cc}/u);
  });
});

describe("seedItems: links and pipes are never followed or waited for", () => {
  it("leaves out a folder that is a link, even to a good item outside content/", async () => {
    await item("../elsewhere-1", deck("elsewhere-1"));
    await symlink(join(root, "elsewhere-1"), join(content, "elsewhere-1"));
    expect(await seed()).toEqual([]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('"elsewhere-1"');
    expect(lines[0]).toContain("link");
  });

  it("leaves out a folder that is a link to another folder inside content/", async () => {
    await item("real-1", deck("real-1"));
    await symlink(join(content, "real-1"), join(content, "alias-1"));
    expect(idsOf(await seed())).toEqual(["real-1"]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('"alias-1"');
  });

  it("leaves out a manifest.json that is a link", async () => {
    await writeFile(join(root, "outside.json"), JSON.stringify(deck("a-1")));
    await mkdir(join(content, "a-1"));
    await symlink(
      join(root, "outside.json"),
      join(content, "a-1", "manifest.json"),
    );
    expect(await seed()).toEqual([]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('"a-1"');
    expect(lines[0]).toContain("link");
  });

  it("leaves out a manifest.json that is a named pipe, and does not wait for a writer", async () => {
    await mkdir(join(content, "a-1"));
    await makeFifo(join(content, "a-1", "manifest.json"));
    expect(await seed()).toEqual([]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('"a-1"');
  });

  it("leaves out a manifest.json that is a folder", async () => {
    await mkdir(join(content, "a-1", "manifest.json"), { recursive: true });
    expect(await seed()).toEqual([]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("not a plain file");
  });
});

describe("seedItems: a content/ that cannot give items", () => {
  it("answers no items, and no line, when content/ is missing", async () => {
    await rm(content, { recursive: true });
    expect(await seed()).toEqual([]);
    expect(lines).toEqual([]);
  });

  it("answers no items when content/ is empty", async () => {
    expect(await seed()).toEqual([]);
    expect(lines).toEqual([]);
  });

  it("answers no items, with one line, when content is a file and not a folder", async () => {
    await rm(content, { recursive: true });
    await writeFile(content, "a file");
    expect(await seed()).toEqual([]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("content/");
  });
});
