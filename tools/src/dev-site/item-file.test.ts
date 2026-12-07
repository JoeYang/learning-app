import {
  mkdir,
  mkdtemp,
  realpath,
  rm,
  symlink,
  truncate,
  unlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  manifestSchema,
  type ItemsIndexEntry,
} from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeFifo } from "../testing/fifo";
import { itemFile, type FileAnswer } from "./item-file";
import { seedItems } from "./seed";

const PUBLISHED = "2026-12-07T09:00:00.000Z";
const PAGE = "<!doctype html><title>The deck</title>";
const SECRET = "the contents of a file outside content/";

let root: string;
let content: string;
let items: ItemsIndexEntry[];
let lines: string[];

const manifest = (over: Record<string, unknown>) =>
  manifestSchema.parse({
    version: 1,
    title: "An item",
    track: "Java",
    minutes: 5,
    ...over,
  });

const entry = (m: Record<string, unknown>): ItemsIndexEntry => ({
  manifest: manifest(m),
  publishedAt: PUBLISHED,
});

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "dev-site-file-"));
  content = join(root, "content");
  lines = [];
  await mkdir(join(content, "a-1"), { recursive: true });
  await writeFile(join(content, "a-1", "index.html"), PAGE);
  await mkdir(join(content, "l-1"));
  await writeFile(join(content, "l-1", "talk.mp3"), "ID3 not really audio");
  await mkdir(join(content, "q-1"));
  await mkdir(join(content, "u-1"));
  await writeFile(join(content, "u-1", "index.html"), SECRET);
  await writeFile(join(root, "outside.html"), SECRET);
  items = [
    entry({ id: "a-1", kind: "deck", entry: "index.html", version: 2 }),
    entry({ id: "l-1", kind: "listen", entry: "talk.mp3" }),
    entry({
      id: "q-1",
      kind: "quiz",
      questions: [
        {
          id: "q-a",
          prompt: "Which?",
          options: ["One", "Two"],
          answer: 0,
          why: "Because.",
        },
      ],
    }),
  ];
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const get = (path: string, method: "GET" | "HEAD" = "GET") =>
  itemFile(method, path, {
    contentDir: content,
    items: () => Promise.resolve(items),
    log: (line) => lines.push(line),
  });

const text = (answer: FileAnswer) => answer.body.toString("utf8");

describe("itemFile: the files it serves", () => {
  it("serves a deck's entry with the headers that keep the page in its sandbox", async () => {
    const answer = await get("/items/a-1/2/index.html");
    expect(answer.status).toBe(200);
    expect(text(answer)).toBe(PAGE);
    expect(answer.headers).toEqual({
      "content-type": "text/html; charset=utf-8",
      "content-length": String(PAGE.length),
      "content-security-policy": "sandbox allow-scripts",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    });
  });

  it("serves a listen's audio with its own content type", async () => {
    const answer = await get("/items/l-1/1/talk.mp3");
    expect(answer.status).toBe(200);
    expect(answer.headers["content-type"]).toBe("audio/mpeg");
  });

  it("answers a HEAD with the same headers, the real length, and no body", async () => {
    const answer = await get("/items/a-1/2/index.html", "HEAD");
    expect(answer.status).toBe(200);
    expect(answer.headers["content-length"]).toBe(String(PAGE.length));
    expect(answer.body.length).toBe(0);
  });

  it("reads the file at every request, so that a changed page shows", async () => {
    await get("/items/a-1/2/index.html");
    await writeFile(join(content, "a-1", "index.html"), "<p>changed</p>");
    expect(text(await get("/items/a-1/2/index.html"))).toBe("<p>changed</p>");
  });

  it("takes an address with escapes that decode to the same names", async () => {
    const answer = await get("/items/a%2D1/2/index%2Ehtml");
    expect(answer.status).toBe(200);
  });
});

describe("itemFile: what is not served", () => {
  it.each([
    ["a wrong version", "/items/a-1/1/index.html"],
    ["a version written another way", "/items/a-1/02/index.html"],
    ["a version that is not a number", "/items/a-1/2.0/index.html"],
    ["a wrong entry", "/items/a-1/2/other.html"],
    ["the manifest, which is no entry", "/items/a-1/2/manifest.json"],
    ["an item that is not seeded", "/items/z-9/1/index.html"],
    ["a folder of content/ that is not seeded", "/items/u-1/1/index.html"],
    ["an entry of a quiz, which has none", "/items/q-1/1/index.html"],
    ["four segments", "/items/a-1/2/index.html/more"],
    ["four segments, the last one empty", "/items/a-1/2/index.html/"],
    ["two segments", "/items/a-1/2"],
    ["an empty segment", "/items//2/index.html"],
    ["no id at all", "/items/"],
    ["dot dot as the id", "/items/../2/index.html"],
    ["dot dot as the entry", "/items/a-1/2/.."],
    [
      "a path out of the item, in plain text",
      "/items/a-1/2/../../outside.html",
    ],
    ["dot dot as an escape", "/items/%2e%2e/2/index.html"],
    ["dot dot as an escape in the entry", "/items/a-1/2/%2e%2e"],
    ["an escaped slash", "/items/a-1/2/..%2foutside.html"],
    ["an escaped backslash", "/items/a-1/2/..%5coutside.html"],
    ["an escaped slash in the id", "/items/a-1%2f..%2fq-1/2/index.html"],
    ["a NUL byte", "/items/a-1/2/index.html%00.png"],
    ["a bad percent escape", "/items/a-1/2/index%zz.html"],
    ["a percent sign that ends the address", "/items/a-1/2/index.html%"],
    ["half of a UTF-8 character", "/items/a-1/2/%E0%A4%A"],
    ["a lone UTF-8 lead byte", "/items/%C3/2/index.html"],
    ["the name of a property of an object", "/items/__proto__/1/index.html"],
  ])("answers 404 for %s", async (_what, path) => {
    const answer = await get(path);
    expect(answer.status).toBe(404);
    expect(answer.headers["content-type"]).toBe("application/json");
    expect(answer.headers["cache-control"]).toBe("no-store");
    expect(text(answer)).not.toContain(SECRET);
  });

  it("does not serve a file next to the item, even one a manifest could not name", async () => {
    await writeFile(join(content, "a-1", "secret.txt"), SECRET);
    for (const name of ["secret.txt", "..%2fa-1%2fsecret.txt"]) {
      const answer = await get(`/items/a-1/2/${name}`);
      expect(answer.status).toBe(404);
      expect(text(answer)).not.toContain(SECRET);
    }
  });

  it("answers 405 for another method than GET or HEAD", async () => {
    const answer = await itemFile("POST", "/items/a-1/2/index.html", {
      contentDir: content,
      items: () => Promise.resolve(items),
      log: (line) => lines.push(line),
    });
    expect(answer.status).toBe(405);
    expect(answer.headers.allow).toBe("GET, HEAD");
  });
});

describe("itemFile: links and pipes are never followed or waited for", () => {
  it("does not serve an item folder that has become a link to a folder outside content/", async () => {
    await mkdir(join(root, "outside"));
    await writeFile(join(root, "outside", "index.html"), SECRET);
    await rm(join(content, "a-1"), { recursive: true });
    await symlink(join(root, "outside"), join(content, "a-1"));
    const answer = await get("/items/a-1/2/index.html");
    expect(answer.status).toBe(500);
    expect(text(answer)).toContain("inside content/");
    expect(text(answer)).not.toContain(SECRET);
  });

  it("does not serve an item folder that has become a link to another item", async () => {
    await rm(join(content, "a-1"), { recursive: true });
    await mkdir(join(content, "real"));
    await writeFile(join(content, "real", "index.html"), SECRET);
    await symlink(join(content, "real"), join(content, "a-1"));
    const answer = await get("/items/a-1/2/index.html");
    expect(answer.status).toBe(500);
    expect(text(answer)).toContain("link");
    expect(text(answer)).not.toContain(SECRET);
  });

  it("does not serve an entry that is a link, even to a file in the same folder", async () => {
    await rm(join(content, "a-1", "index.html"));
    await symlink(
      join(root, "outside.html"),
      join(content, "a-1", "index.html"),
    );
    const answer = await get("/items/a-1/2/index.html");
    expect(answer.status).toBe(500);
    expect(text(answer)).toContain("link");
    expect(text(answer)).not.toContain(SECRET);
  });

  it("does not serve an item whose manifest.json is a link: the seed leaves it out, so it is 404", async () => {
    await writeFile(
      join(root, "manifest.json"),
      JSON.stringify(items[0]?.manifest),
    );
    await symlink(
      join(root, "manifest.json"),
      join(content, "a-1", "manifest.json"),
    );
    const seeded = await seedItems({
      contentDir: content,
      publishedAt: PUBLISHED,
      log: (line) => lines.push(line),
    });
    expect(seeded).toEqual([]);
    items = seeded;
    expect((await get("/items/a-1/2/index.html")).status).toBe(404);
  });

  it("answers at once for an entry that is a named pipe, and does not wait for a writer", async () => {
    await rm(join(content, "a-1", "index.html"));
    await makeFifo(join(content, "a-1", "index.html"));
    const answer = await get("/items/a-1/2/index.html");
    expect(answer.status).toBe(500);
    expect(text(answer)).toContain("not a plain file");
  });
});

describe("itemFile: faults", () => {
  it("answers 404 for an entry that was deleted after the index was made", async () => {
    await unlink(join(content, "a-1", "index.html"));
    expect((await get("/items/a-1/2/index.html")).status).toBe(404);
  });

  it("answers 404 for an item folder that was deleted after the index was made", async () => {
    await rm(join(content, "a-1"), { recursive: true });
    expect((await get("/items/a-1/2/index.html")).status).toBe(404);
  });

  it("answers 404 when content/ is gone", async () => {
    await rm(content, { recursive: true });
    expect((await get("/items/a-1/2/index.html")).status).toBe(404);
  });

  it("answers 500 with a clear message for a folder in place of the entry, writes it down, and goes on serving", async () => {
    await rm(join(content, "a-1", "index.html"));
    await mkdir(join(content, "a-1", "index.html"));
    const answer = await get("/items/a-1/2/index.html");
    expect(answer.status).toBe(500);
    expect(text(answer)).toContain("not a plain file");
    expect(text(answer)).not.toContain(await realpath(root));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("a-1");
    expect((await get("/items/l-1/1/talk.mp3")).status).toBe(200);
  });

  it("answers 500 for an entry over 25 MiB, without reading it", async () => {
    await truncate(join(content, "a-1", "index.html"), 26 * 1024 * 1024);
    const answer = await get("/items/a-1/2/index.html");
    expect(answer.status).toBe(500);
    expect(text(answer)).toContain("25 MiB");
  });

  it("lets a fault of the list of items go up, for the caller to answer", async () => {
    await expect(
      itemFile("GET", "/items/a-1/2/index.html", {
        contentDir: content,
        items: () => Promise.reject(new Error("the store is down")),
        log: () => undefined,
      }),
    ).rejects.toThrow("the store is down");
  });
});
