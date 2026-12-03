import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkItem as checkItemByName } from "@joes-learning-app/kits";
import { chromium } from "playwright";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bridgeClientScript } from "../bridge-client";
import { checkItem } from "./check-item";

/** Starting Chromium takes a moment. */
const TIMEOUT = 60_000;

const question = {
  id: "obs-3",
  prompt: "Who is told when the subject changes?",
  options: ["The observers", "The subject"],
  answer: 0,
  why: "The subject notifies every observer it holds.",
};
const base = {
  id: "try-item",
  version: 1,
  title: "A try item",
  track: "Tests",
  minutes: 5,
};
const quiz = { ...base, kind: "quiz", questions: [question] };
const html = { ...base, kind: "html", entry: "index.html" };

/** An entry that finishes at once. */
const finishing = `<!doctype html><html><body>
<button data-study-next onclick="study.done()">Finish</button>
${bridgeClientScript()}
</body></html>`;
/** An entry that never calls study.done(). */
const silent = `<!doctype html><html><body><p>Hello</p>${bridgeClientScript()}</body></html>`;

const folders: string[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(
    folders.splice(0).map((f) => rm(f, { recursive: true, force: true })),
  );
});

/** A temp folder that holds these files. A manifest object is written as JSON. */
async function item(files: Record<string, unknown>): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), "check-item-"));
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

describe("checkItem, for an item that passes", { timeout: TIMEOUT }, () => {
  it("passes a quiz, and does not start a browser", async () => {
    const launch = vi.spyOn(chromium, "launch");
    const result = await checkItem(await item({ "manifest.json": quiz }));
    expect(result).toEqual({ ok: true, problems: [] });
    expect(launch).not.toHaveBeenCalled();
  });

  it("passes an html item that calls study.done()", async () => {
    const folder = await item({
      "manifest.json": html,
      "index.html": finishing,
    });
    expect(await checkItem(folder)).toEqual({ ok: true, problems: [] });
  });

  it("passes a deck item that calls study.done()", async () => {
    const folder = await item({
      "manifest.json": { ...html, kind: "deck", questions: [question] },
      "index.html": finishing,
    });
    expect(await checkItem(folder)).toEqual({ ok: true, problems: [] });
  });

  it("passes a listen item, and does not start a browser", async () => {
    const launch = vi.spyOn(chromium, "launch");
    const folder = await item({
      "manifest.json": { ...base, kind: "listen", entry: "talk.mp3" },
      "talk.mp3": Buffer.from("ID3\u0004\u0000\u0000\u0000\u0000\u0000\u0000"),
    });
    expect(await checkItem(folder)).toEqual({ ok: true, problems: [] });
    expect(launch).not.toHaveBeenCalled();
  });
});

describe("checkItem, for an item that is refused", { timeout: TIMEOUT }, () => {
  it("says a missing folder is missing, and starts no browser", async () => {
    const launch = vi.spyOn(chromium, "launch");
    const result = await checkItem(join(tmpdir(), "no-such-folder-for-check"));
    expect(result.ok).toBe(false);
    expect(result.problems.map((p) => p.check)).toEqual(["folder"]);
    expect(launch).not.toHaveBeenCalled();
  });

  it("returns the static problems, and does not run the item", async () => {
    const launch = vi.spyOn(chromium, "launch");
    const folder = await item({
      "manifest.json": html,
      "index.html": `<img src="https://example.com/a.png">${finishing}`,
    });
    const result = await checkItem(folder);
    expect(result.ok).toBe(false);
    expect(result.problems.map((p) => p.check)).toEqual(["urls"]);
    expect(launch).not.toHaveBeenCalled();
  });

  it("returns a question with no why, with the question named", async () => {
    const noWhy = { ...question, why: undefined };
    const folder = await item({
      "manifest.json": { ...quiz, questions: [noWhy] },
    });
    const result = await checkItem(folder);
    expect(result.ok).toBe(false);
    expect(result.problems[0]?.check).toBe("questions");
    expect(result.problems[0]?.message).toContain('"obs-3"');
    expect(result.problems[0]?.message).toContain("no why");
  });

  it("runs the item when the static checks pass, and refuses one that never finishes", async () => {
    const folder = await item({
      "manifest.json": html,
      "index.html": silent,
    });
    const result = await checkItem(folder);
    expect(result.ok).toBe(false);
    expect(result.problems.map((p) => p.check)).toEqual(["done"]);
  });

  it("has ok false exactly when there are problems", async () => {
    const folder = await item({ "manifest.json": quiz });
    const good = await checkItem(folder);
    expect(good.ok).toBe(good.problems.length === 0);
    const bad = await checkItem(join(folder, "missing"));
    expect(bad.ok).toBe(bad.problems.length === 0);
  });

  it("passes its options on: a small size cap refuses the entry", async () => {
    const folder = await item({
      "manifest.json": html,
      "index.html": finishing,
    });
    const result = await checkItem(folder, { maxBytes: 10 });
    expect(result.problems.map((p) => p.check)).toEqual(["size"]);
  });

  it("passes its options on: a bad Chromium path is a browser problem", async () => {
    const folder = await item({
      "manifest.json": html,
      "index.html": finishing,
    });
    const result = await checkItem(folder, {
      executablePath: "/nonexistent/chromium",
    });
    expect(result.ok).toBe(false);
    expect(result.problems.map((p) => p.check)).toEqual(["browser"]);
  });
});

describe("checkItem, imported by the package name", () => {
  it("is the same function that publish_item will import", () => {
    expect(checkItemByName).toBe(checkItem);
  });
});
