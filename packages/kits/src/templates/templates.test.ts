import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ITEM_KINDS, manifestSchema } from "@joes-learning-app/schema";
import { afterEach, describe, expect, it } from "vitest";
import { bridgeClientScript } from "../bridge-client";
import { checkItem } from "../check/check-item";
import { scanHtml } from "../check/html-scan";
import { escapeHtml, titleFromId } from "./common";
import { templateFiles, type ItemFiles } from "./index";
import { silentMp3 } from "./silent-mp3";

/** Starting Chromium takes a moment. */
const TIMEOUT = 60_000;

const folders: string[] = [];
afterEach(async () => {
  await Promise.all(
    folders.splice(0).map((f) => rm(f, { recursive: true, force: true })),
  );
});

/** Writes the files to a temp folder, as `new-item` does. */
async function write(files: ItemFiles): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), "template-"));
  folders.push(folder);
  for (const [name, content] of Object.entries(files)) {
    await writeFile(join(folder, name), content);
  }
  return folder;
}

function manifestOf(files: ItemFiles) {
  const text = files["manifest.json"];
  if (typeof text !== "string") throw new Error("manifest.json is not text");
  return manifestSchema.parse(JSON.parse(text));
}

describe("templateFiles", () => {
  it("makes a manifest that the schema accepts, with the id and the kind asked for", () => {
    for (const kind of ITEM_KINDS) {
      const manifest = manifestOf(templateFiles(kind, "try-item"));
      expect(manifest.id).toBe("try-item");
      expect(manifest.kind).toBe(kind);
    }
  });

  it("holds only the manifest and the entry, as plain file names", () => {
    for (const kind of ITEM_KINDS) {
      const files = templateFiles(kind, "try-item");
      const manifest = manifestOf(files);
      const entry = manifest.kind === "quiz" ? [] : [manifest.entry];
      expect(Object.keys(files).sort()).toEqual(
        ["manifest.json", ...entry].sort(),
      );
    }
  });

  it("refuses a kind that does not exist, and names the kinds", () => {
    expect(() => templateFiles("slides", "try-item")).toThrow(
      'unknown kind "slides". The kinds are deck, quiz, listen, html.',
    );
  });

  it("does not take the name of an object property for a kind", () => {
    for (const kind of ["constructor", "toString", "__proto__", ""]) {
      expect(() => templateFiles(kind, "try-item")).toThrow("unknown kind");
    }
  });

  it("makes the same files for the same input", () => {
    for (const kind of ITEM_KINDS) {
      expect(templateFiles(kind, "try-item")).toEqual(
        templateFiles(kind, "try-item"),
      );
    }
  });

  it("works for the longest id the schema allows", () => {
    const id = `a${"-b".repeat(31)}`;
    expect(id).toHaveLength(63);
    for (const kind of ITEM_KINDS) {
      expect(manifestOf(templateFiles(kind, id)).id).toBe(id);
    }
  });

  it("embeds the bridge script in each html entry, unchanged", () => {
    for (const kind of ["deck", "html"] as const) {
      expect(templateFiles(kind, "try-item")["index.html"]).toContain(
        bridgeClientScript(),
      );
    }
  });

  it("has no outside URL and no link to another file in an html entry", () => {
    for (const kind of ["deck", "html"] as const) {
      const html = templateFiles(kind, "try-item")["index.html"];
      expect(typeof html).toBe("string");
      expect(scanHtml(String(html), "index.html")).toEqual([]);
    }
  });
});

describe("a title from an id", () => {
  it("turns hyphens to spaces and starts with a capital", () => {
    expect(titleFromId("try-deck")).toBe("Try deck");
    expect(titleFromId("java-observer-1")).toBe("Java observer 1");
    expect(titleFromId("x")).toBe("X");
  });
});

describe("escapeHtml", () => {
  it("escapes what could end a text or an attribute", () => {
    expect(escapeHtml(`<a href="x">&'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;",
    );
  });
});

describe("the silent MP3", () => {
  it("starts with an MPEG frame, and is made of whole frames", () => {
    const mp3 = silentMp3();
    expect(mp3.subarray(0, 4)).toEqual(Buffer.from([0xff, 0xfb, 0x90, 0x00]));
    expect(mp3.length % 417).toBe(0);
    for (let at = 0; at < mp3.length; at += 417) {
      expect(mp3.subarray(at, at + 4)).toEqual(
        Buffer.from([0xff, 0xfb, 0x90, 0x00]),
      );
    }
  });

  it("is about a second long and well under a megabyte", () => {
    const frames = silentMp3().length / 417;
    expect(frames).toBeGreaterThanOrEqual(38);
    expect(frames).toBeLessThanOrEqual(40);
    expect(silentMp3().length).toBeLessThan(1_000_000);
  });

  it("holds nothing but the headers and silence", () => {
    const mp3 = silentMp3();
    for (let at = 0; at < mp3.length; at += 417) {
      expect(mp3.subarray(at + 4, at + 417).every((b) => b === 0)).toBe(true);
    }
  });
});

describe("every template passes check-item", { timeout: TIMEOUT }, () => {
  for (const kind of ITEM_KINDS) {
    it(`passes for a ${kind}`, async () => {
      const folder = await write(templateFiles(kind, "try-item"));
      expect(await checkItem(folder)).toEqual({ ok: true, problems: [] });
    });
  }
});

describe("the deck template", { timeout: TIMEOUT }, () => {
  const files = templateFiles("deck", "try-deck");
  const html = String(files["index.html"]);

  it("has three slides, each with a next button, and a choice for each option", () => {
    expect(html.match(/<section data-slide/g)).toHaveLength(3);
    expect(html.match(/<button[^>]* data-study-next/g)).toHaveLength(3);
    expect(html.match(/<button[^>]* data-study-choice/g)).toHaveLength(3);
  });

  it("makes the same question in the manifest and on the slide", () => {
    const manifest = manifestOf(files);
    const question = manifest.questions?.[0];
    expect(manifest.questions).toHaveLength(1);
    expect(question?.id).toBe("q-1");
    expect(html).toContain(escapeHtml(question?.prompt ?? "?"));
    for (const option of question?.options ?? []) {
      expect(html).toContain(escapeHtml(option));
    }
  });

  it("calls study.answer for q-1: another question id in the manifest is refused", async () => {
    const manifest = manifestOf(files);
    const folder = await write({
      ...files,
      "manifest.json": JSON.stringify({
        ...manifest,
        questions: [{ ...manifest.questions?.[0], id: "other-1" }],
      }),
    });
    const result = await checkItem(folder);
    expect(result.problems.map((p) => p.check)).toEqual(["bridge"]);
    expect(result.problems[0]?.message).toContain(
      'study.answer was called for "q-1"',
    );
    expect(result.problems[0]?.message).toContain(
      "Its questions are: other-1.",
    );
  });

  it("finishes only through study.done(): a deck without the call is refused", async () => {
    expect(html).toContain("study.done();");
    const folder = await write({
      ...files,
      "index.html": html.replace("study.done();", "/* removed */"),
    });
    const result = await checkItem(folder, { maxClicks: 10 });
    expect(result.problems.map((p) => p.check)).toEqual(["done"]);
    expect(result.problems[0]?.message).toContain("after 10 clicks");
  });
});
