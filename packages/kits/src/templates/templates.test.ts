import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  ITEM_KINDS,
  bridgeMessageSchema,
  manifestSchema,
} from "@joes-learning-app/schema";
import { chromium } from "playwright";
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

/**
 * A page that holds the deck as the app does (one `sandbox="allow-scripts"` frame from a
 * `blob:` URL) and keeps every message that the frame posts. It is plain text, so this package
 * needs no DOM types.
 */
const HOST = `<!doctype html><html><body><iframe id="item" sandbox="allow-scripts"></iframe>
<script>
window.__messages = [];
var frame = document.getElementById("item");
window.addEventListener("message", function (event) {
  if (event.source === frame.contentWindow) window.__messages.push(event.data);
});
window.__load = function (html) {
  return new Promise(function (resolve) {
    frame.addEventListener("load", resolve, { once: true });
    frame.src = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  });
};
window.__start = function (message) { frame.contentWindow.postMessage(message, "*"); };
</script></body></html>`;

describe("the deck template under the app", { timeout: TIMEOUT }, () => {
  const html = String(templateFiles("deck", "try-deck")["index.html"]);
  const browsers: { close(): Promise<void> }[] = [];
  afterEach(async () => {
    await Promise.all(browsers.splice(0).map((b) => b.close()));
  });

  /** Opens the deck in a frame. The deck gets no start until the test sends one. */
  async function open() {
    const browser = await chromium.launch({ headless: true });
    browsers.push(browser);
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    await page.route("https://deck-host.invalid/", (route) =>
      route.fulfill({ contentType: "text/html", body: HOST }),
    );
    await page.goto("https://deck-host.invalid/");
    await page.evaluate(`window.__load(${JSON.stringify(html)})`);
    const deck = page.frameLocator("#item");
    return {
      deck,
      start: (message: object) =>
        page.evaluate(`window.__start(${JSON.stringify(message)})`),
      posted: () => page.evaluate<unknown[]>("window.__messages"),
      shown: () => {
        const item = page.frames().find((f) => f.url().startsWith("blob:"));
        if (item === undefined) throw new Error("the item frame is not there");
        return item.evaluate<number[]>(
          `Array.from(document.querySelectorAll("[data-slide]")).flatMap((slide, i) => (slide.hidden ? [] : [i + 1]))`,
        );
      },
      theme: () => deck.locator("html").getAttribute("data-theme"),
    };
  }
  const start = (at: number, theme = "day") => ({
    bridge: 1,
    type: "start",
    at,
    theme,
  });

  it("posts nothing until the app has sent start, and shows the first slide", async () => {
    const page = await open();
    expect(await page.posted()).toEqual([]);
    expect(await page.shown()).toEqual([1]);
  });

  it.each([1, 2, 3])("opens at slide %j when start says so", async (at) => {
    const page = await open();
    await page.start(start(at));
    await expect.poll(page.posted).toHaveLength(1);
    expect(await page.shown()).toEqual([at]);
    expect(bridgeMessageSchema.parse((await page.posted())[0])).toEqual({
      bridge: 1,
      type: "progress",
      at,
      of: 3,
    });
  });

  it("opens at the last slide when start names a slide past the end", async () => {
    const page = await open();
    await page.start(start(99));
    await expect.poll(page.posted).toHaveLength(1);
    expect(await page.shown()).toEqual([3]);
    expect((await page.posted())[0]).toMatchObject({ at: 3, of: 3 });
  });

  it("goes on from the slide it was opened at", async () => {
    const page = await open();
    await page.start(start(2));
    await expect.poll(page.posted).toHaveLength(1);
    await page.deck.locator("[data-study-choice]").first().click();
    await page.deck.locator("#after-answer").click();
    await expect.poll(page.posted).toHaveLength(3);
    expect(await page.shown()).toEqual([3]);
    expect(
      (await page.posted()).map((m) => (m as { type: string }).type),
    ).toEqual(["progress", "answer", "progress"]);
  });

  it.each(["day", "night"])(
    "sets data-theme to %s on its root",
    async (theme) => {
      const page = await open();
      await page.start(start(1, theme));
      await expect.poll(page.theme).toBe(theme);
    },
  );

  it("ignores a start that is malformed", async () => {
    const page = await open();
    await page.start({ ...start(2), theme: "dark" });
    await page.start({ ...start(0) });
    await page.start({ ...start(2), extra: 1 });
    expect(await page.posted()).toEqual([]);
    expect(await page.shown()).toEqual([1]);
    expect(await page.theme()).toBeNull();
  });

  it("shows the first slide in the day theme when it is not in a frame", async () => {
    const browser = await chromium.launch({ headless: true });
    browsers.push(browser);
    const page = await browser.newPage();
    await page.route("https://deck-alone.invalid/", (route) =>
      route.fulfill({ contentType: "text/html", body: html }),
    );
    await page.goto("https://deck-alone.invalid/");
    await expect
      .poll(() => page.locator("html").getAttribute("data-theme"))
      .toBe("day");
    expect(await page.locator("[data-slide]:not([hidden])").count()).toBe(1);
    expect(await page.locator("h1").isVisible()).toBe(true);
  });
});
