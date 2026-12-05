import {
  chmod,
  mkdir,
  mkdtemp,
  rm,
  symlink,
  truncate,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ITEM_MAX_BYTES, MANIFEST_MAX_BYTES } from "@joes-learning-app/schema";
import { afterEach, describe, expect, it } from "vitest";
import { checkStatic } from "./static";

const question = {
  id: "obs-3",
  prompt: "Who is told when the subject changes?",
  options: ["The observers", "The subject"],
  answer: 0,
  why: "The subject notifies every observer it holds.",
};
const deck = {
  id: "java-observer-1",
  version: 1,
  title: "The Observer pattern, part 1",
  track: "Java design patterns",
  kind: "deck",
  minutes: 10,
  entry: "index.html",
  questions: [question],
};
const page = "<!doctype html><title>x</title><p>Hello</p>";

const folders: string[] = [];
afterEach(async () => {
  await Promise.all(
    folders.splice(0).map((f) => rm(f, { recursive: true, force: true })),
  );
});

/** A temp folder that holds these files. A manifest object is written as JSON. */
async function item(files: Record<string, unknown>): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), "check-static-"));
  folders.push(folder);
  for (const [name, content] of Object.entries(files)) {
    const data =
      name === "manifest.json" && typeof content === "object"
        ? JSON.stringify(content)
        : (content as string | Buffer);
    await writeFile(join(folder, name), data);
  }
  return folder;
}

/** The messages for a folder, each with its check name in front. */
async function problems(
  folder: string,
  options?: Parameters<typeof checkStatic>[1],
): Promise<string[]> {
  const result = await checkStatic(folder, options);
  return result.problems.map((p) => `${p.check}: ${p.message}`);
}

describe("an item that passes", () => {
  it("is a deck: it answers its manifest and its entry", async () => {
    const folder = await item({ "manifest.json": deck, "index.html": page });
    const result = await checkStatic(folder);
    expect(result.problems).toEqual([]);
    expect(result.manifest?.kind).toBe("deck");
    expect(result.entryHtml).toBe(page);
  });

  it("is a quiz: a manifest alone", async () => {
    const quiz = { ...deck, kind: "quiz", entry: undefined };
    const result = await checkStatic(await item({ "manifest.json": quiz }));
    expect(result.problems).toEqual([]);
    expect(result.manifest?.kind).toBe("quiz");
    expect(result.entryHtml).toBeUndefined();
  });

  it("is a listen, with an mp3 that starts with an ID3 tag or a frame", async () => {
    const listen = { ...deck, kind: "listen", entry: "talk.mp3" };
    for (const head of [
      Buffer.from("ID3\u0004\u0000"),
      Buffer.from([0xff, 0xfb, 0x90, 0]),
    ]) {
      const folder = await item({ "manifest.json": listen, "talk.mp3": head });
      expect(await problems(folder)).toEqual([]);
    }
  });

  it("is a listen, with an m4a that holds an ftyp box", async () => {
    const listen = { ...deck, kind: "listen", entry: "talk.m4a" };
    const m4a = Buffer.concat([
      Buffer.from([0, 0, 0, 0x20]),
      Buffer.from("ftypM4A "),
    ]);
    const folder = await item({ "manifest.json": listen, "talk.m4a": m4a });
    expect(await problems(folder)).toEqual([]);
  });
});

describe("the folder", () => {
  it("refuses a folder that is missing", async () => {
    const folder = join(tmpdir(), "check-static-no-such-folder");
    expect(await problems(folder)).toEqual([
      `folder: ${folder} does not exist. Give the path of an item folder, such as content/java-observer-1.`,
    ]);
  });

  it("refuses a path that is a file", async () => {
    const folder = await item({ "manifest.json": deck });
    const file = join(folder, "manifest.json");
    expect(await problems(file)).toEqual([
      `folder: ${file} is not a folder. Give the path of an item folder, such as content/java-observer-1.`,
    ]);
  });
});

describe("manifest.json", () => {
  it("refuses a folder with no manifest, and checks nothing else", async () => {
    const folder = await item({ "index.html": page, "other.txt": "x" });
    expect(await problems(folder)).toEqual([
      "manifest: manifest.json is missing. Every item folder has one.",
    ]);
  });

  it.each([
    ["not JSON", "{ nope", "manifest: manifest.json is not valid JSON: "],
    ["empty", "", "manifest: manifest.json is not valid JSON: "],
  ])("refuses a manifest that is %s", async (_name, text, start) => {
    const [message, ...more] = await problems(
      await item({ "manifest.json": text }),
    );
    expect(message?.startsWith(start)).toBe(true);
    expect(more).toEqual([]);
  });

  it("refuses a manifest that the schema refuses, and checks no more", async () => {
    const bad = { ...deck, title: undefined };
    const folder = await item({ "manifest.json": bad, "notes.txt": "x" });
    expect(await problems(folder)).toEqual([
      "manifest: manifest.json: title: Invalid input: expected string, received undefined",
    ]);
  });

  it("refuses a question with no why, and names it", async () => {
    const bad = { ...deck, questions: [{ ...question, why: undefined }] };
    const folder = await item({ "manifest.json": bad, "index.html": page });
    expect(await problems(folder)).toEqual([
      'questions: manifest.json: question 1 ("obs-3") has no why. Add a "why": the reason that is shown after the answer.',
    ]);
  });

  it("refuses a manifest that is a symbolic link", async () => {
    const folder = await item({
      "real.json": JSON.stringify(deck),
      "index.html": page,
    });
    await symlink(join(folder, "real.json"), join(folder, "manifest.json"));
    expect(await problems(folder)).toEqual([
      "files: manifest.json is a symbolic link, not a regular file. An item holds only regular files, with no symbolic links or subfolders.",
    ]);
  });

  it("passes a manifest of exactly the byte limit, and refuses one byte more", async () => {
    const json = JSON.stringify({ ...deck, questions: undefined });
    const at = json + " ".repeat(MANIFEST_MAX_BYTES - json.length);
    const folder = await item({ "manifest.json": at, "index.html": page });
    expect(await problems(folder)).toEqual([]);

    const over = await item({ "manifest.json": at + " ", "index.html": page });
    expect(await problems(over)).toEqual([
      `size: manifest.json is ${String(MANIFEST_MAX_BYTES + 1)} bytes. The most allowed is ${String(MANIFEST_MAX_BYTES)} bytes (256 KiB).`,
    ]);
  });

  it("does not parse a manifest that is over the limit", async () => {
    const folder = await item({
      "manifest.json": "{".repeat(MANIFEST_MAX_BYTES + 1),
    });
    expect(await problems(folder)).toEqual([
      `size: manifest.json is ${String(MANIFEST_MAX_BYTES + 1)} bytes. The most allowed is ${String(MANIFEST_MAX_BYTES)} bytes (256 KiB).`,
    ]);
  });
});

describe("the files in the folder", () => {
  const files = { "manifest.json": deck, "index.html": page };

  it("refuses an extra file, and says what an item holds", async () => {
    const folder = await item({ ...files, "notes.txt": "x", ".DS_Store": "x" });
    expect(await problems(folder)).toEqual([
      "files: .DS_Store is not part of the item. An item holds only manifest.json and its entry file (index.html). Remove it.",
      "files: notes.txt is not part of the item. An item holds only manifest.json and its entry file (index.html). Remove it.",
    ]);
  });

  it("refuses an extra file in a quiz, which has no entry file", async () => {
    const quiz = { ...deck, kind: "quiz", entry: undefined };
    const folder = await item({ "manifest.json": quiz, "index.html": page });
    expect(await problems(folder)).toEqual([
      "files: index.html is not part of the item. An item holds only manifest.json. Remove it.",
    ]);
  });

  it("refuses a subfolder", async () => {
    const folder = await item(files);
    await mkdir(join(folder, "img"));
    expect(await problems(folder)).toEqual([
      "files: img is a folder, not a regular file. An item holds only regular files, with no symbolic links or subfolders.",
    ]);
  });

  it("refuses a symbolic link, also when it points at a good file", async () => {
    const folder = await item(files);
    await symlink(join(folder, "index.html"), join(folder, "copy.html"));
    expect(await problems(folder)).toEqual([
      "files: copy.html is a symbolic link, not a regular file. An item holds only regular files, with no symbolic links or subfolders.",
    ]);
  });

  it("refuses an entry that is a symbolic link, and does not read it", async () => {
    const folder = await item({ "manifest.json": deck, "real.html": page });
    await symlink(join(folder, "real.html"), join(folder, "index.html"));
    expect(await problems(folder)).toEqual([
      "files: index.html is a symbolic link, not a regular file. An item holds only regular files, with no symbolic links or subfolders.",
      "files: real.html is not part of the item. An item holds only manifest.json and its entry file (index.html). Remove it.",
    ]);
  });

  it("refuses an entry that is missing", async () => {
    const folder = await item({ "manifest.json": deck });
    expect(await problems(folder)).toEqual([
      "entry: index.html is missing. The manifest names it as the entry, so put it in the folder.",
    ]);
  });
});

describe("the size of the entry", () => {
  it("passes a file of exactly the limit and refuses one byte more", async () => {
    const folder = await item({
      "manifest.json": deck,
      "index.html": "x".repeat(100),
    });
    expect(await problems(folder, { maxBytes: 100 })).toEqual([]);

    const over = await item({
      "manifest.json": deck,
      "index.html": "x".repeat(101),
    });
    expect(await problems(over, { maxBytes: 100 })).toEqual([
      "size: index.html is 101 bytes. The most allowed is 100 bytes.",
    ]);
  });

  it("uses 25 MiB as the default limit, shown to the byte", async () => {
    const at = await item({ "manifest.json": deck, "index.html": "" });
    await truncate(join(at, "index.html"), ITEM_MAX_BYTES);
    expect(await problems(at)).toEqual([]);

    const over = await item({ "manifest.json": deck, "index.html": "" });
    await truncate(join(over, "index.html"), ITEM_MAX_BYTES + 1);
    expect(await problems(over)).toEqual([
      `size: index.html is ${String(ITEM_MAX_BYTES + 1)} bytes. The most allowed is ${String(ITEM_MAX_BYTES)} bytes (25 MiB).`,
    ]);
  });

  it("reads the size before the file: a file over the limit that cannot be opened is still refused for its size", async () => {
    const folder = await item({
      "manifest.json": deck,
      "index.html": "x".repeat(101),
    });
    await chmod(join(folder, "index.html"), 0o000);
    expect(await problems(folder, { maxBytes: 100 })).toEqual([
      "size: index.html is 101 bytes. The most allowed is 100 bytes.",
    ]);
  });

  it("applies to a listen entry too", async () => {
    const listen = { ...deck, kind: "listen", entry: "talk.mp3" };
    const folder = await item({
      "manifest.json": listen,
      "talk.mp3": Buffer.alloc(101, 0xff),
    });
    expect(await problems(folder, { maxBytes: 100 })).toEqual([
      "size: talk.mp3 is 101 bytes. The most allowed is 100 bytes.",
    ]);
  });

  it("says what went wrong when a file cannot be read", async () => {
    const folder = await item({ "manifest.json": deck, "index.html": page });
    await chmod(join(folder, "index.html"), 0o000);
    // A process that runs as root can read a file that has no permissions.
    const asRoot = process.getuid?.() === 0;
    expect(await problems(folder)).toEqual(
      asRoot ? [] : ["entry: could not read index.html: EACCES."],
    );
  });
});

describe("a listen entry", () => {
  const listen = { ...deck, kind: "listen", entry: "talk.mp3" };

  it.each([
    ["text", Buffer.from("this is not audio")],
    ["an empty file", Buffer.alloc(0)],
    ["a png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    [
      "an m4a",
      Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from("ftypM4A ")]),
    ],
  ])("refuses an .mp3 that holds %s", async (_name, bytes) => {
    const folder = await item({ "manifest.json": listen, "talk.mp3": bytes });
    expect(await problems(folder)).toEqual([
      "entry: talk.mp3 is not audio: it does not start like an MP3 file (an ID3 tag or an MPEG frame).",
    ]);
  });

  it("refuses an .m4a that holds an mp3", async () => {
    const m4a = { ...listen, entry: "talk.m4a" };
    const folder = await item({
      "manifest.json": m4a,
      "talk.m4a": Buffer.from("ID3\u0004\u0000\u0000"),
    });
    expect(await problems(folder)).toEqual([
      'entry: talk.m4a is not audio: it does not start like an M4A file (an "ftyp" box).',
    ]);
  });
});

describe("an html entry", () => {
  it("is scanned: each outside URL and each link to another file is refused, with its line", async () => {
    const html = `<!doctype html>\n<script>fetch("https://api.x.com/a")</script>\n<img src="img/a.png">`;
    const folder = await item({ "manifest.json": deck, "index.html": html });
    expect(await problems(folder)).toEqual([
      'urls: index.html:2: "https://api.x.com/a" is an outside URL. An item must work offline, so put the content inside the file or remove the link.',
      'urls: index.html:3: <img src="img/a.png"> points at another file. An item is one file, so put the content inside it (an image or a sound can be a data: URL).',
    ]);
  });

  it("is scanned for an html item, and under its own name", async () => {
    const html = { ...deck, kind: "html", entry: "page.html" };
    const folder = await item({
      "manifest.json": html,
      "page.html": '<link href="style.css">',
    });
    const [message] = await problems(folder);
    expect(message?.startsWith("urls: page.html:1: ")).toBe(true);
  });

  it("lets the payload of a data: URI hold two slashes, as base64 sound and fonts do, and still refuses an outside host after it", async () => {
    const font = (payload: string) =>
      `@font-face { font-family: "F"; src: url(data:font/woff2;base64,${payload}) format("woff2"); }`;
    const folder = await item({
      "manifest.json": deck,
      "index.html": `<!doctype html>\n<style>${font("d09GMk9UVE8//ab//cd==")}</style>\n<link href="//cdn.example.com/a.css">`,
    });
    expect(await problems(folder)).toEqual([
      'urls: index.html:3: "//cdn.example.com/a.css" is an outside URL. An item must work offline, so put the content inside the file or remove the link.',
    ]);
  });

  it("passes an html entry whose data: payloads hold two slashes", async () => {
    const payload = "d09GMk9UVE8//ab//cd/".repeat(50);
    const folder = await item({
      "manifest.json": deck,
      "index.html": `<!doctype html><style>@font-face{src:url("data:font/woff2;base64,${payload}==")}</style><audio src="data:audio/mpeg;base64,//uQxA${payload}"></audio>`,
    });
    expect(await problems(folder)).toEqual([]);
  });

  it("is not scanned when it is over the size limit", async () => {
    const folder = await item({
      "manifest.json": deck,
      "index.html": `<img src="a.png">${"x".repeat(100)}`,
    });
    expect(await problems(folder, { maxBytes: 100 })).toEqual([
      "size: index.html is 117 bytes. The most allowed is 100 bytes.",
    ]);
  });
});
