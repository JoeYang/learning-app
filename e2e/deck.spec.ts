import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, test, type FrameLocator, type Page } from "@playwright/test";

// The narrated deck, in the frame that the app puts an item in: sandbox="allow-scripts", from a
// blob: URL, with no storage. The deck is built by the build-item command with --silent, so the
// test needs no site and no passcode, and it imports no code of the kits.

const ORIGIN = "https://study.test";
const ROOT = resolve(import.meta.dirname, "..");

declare global {
  interface Window {
    /** What the item host (e2e/fixtures/item-host.html) heard from its frame. */
    __posted?: Record<string, unknown>[];
  }
}

let folder: string;
let deckHtml: string;
let hostHtml: string;
let slideCount: number;

test.beforeAll(() => {
  test.setTimeout(180_000);
  folder = mkdtempSync(join(tmpdir(), "deck-e2e-"));
  const out = join(folder, "deck");
  execFileSync(
    process.execPath,
    [
      join(ROOT, "node_modules/tsx/dist/cli.mjs"),
      "packages/kits/src/cli/build-item.ts",
      "packages/kits/src/samples/observer-deck.ts",
      "--silent",
      "--out",
      out,
    ],
    { cwd: ROOT, stdio: "pipe" },
  );
  deckHtml = readFileSync(join(out, "index.html"), "utf8");
  const slides = deckHtml.split(/(?=<section class="slide )/).slice(1);
  slideCount = slides.length;
  hostHtml = readFileSync(join(ROOT, "e2e/fixtures/item-host.html"), "utf8");
});

test.afterAll(() => {
  rmSync(folder, { recursive: true, force: true });
});

// A test that ends while a sound plays leaves its audio stream open, and a run is many tests
// at once. So each test stops the sounds that it started, in every frame.
test.afterEach(async ({ page }) => {
  for (const frame of page.frames()) {
    await frame
      .evaluate(() => {
        for (const audio of document.querySelectorAll("audio")) audio.pause();
      })
      .catch(() => undefined);
  }
});

/**
 * Serves the host page and the deck from a fake https origin, opens the host (at slide `start`
 * when given), and waits until the deck has shown its first slide.
 */
async function open(page: Page, start?: number): Promise<FrameLocator> {
  await page.route(`${ORIGIN}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/host.html") {
      return route.fulfill({ contentType: "text/html", body: hostHtml });
    }
    if (path === "/item/index.html") {
      return route.fulfill({ contentType: "text/html", body: deckHtml });
    }
    return route.fulfill({ status: 404, body: "not here" });
  });
  await page.goto(
    `${ORIGIN}/host.html${start === undefined ? "" : `#${String(start)}`}`,
  );
  const frame = page.frameLocator("#item");
  await expect(frame.locator("#next")).toBeVisible();
  await expect.poll(() => posted(page)).not.toHaveLength(0);
  return frame;
}

const posted = (page: Page) => page.evaluate(() => window.__posted ?? []);

/** The messages of one type, in order. */
const ofType = async (page: Page, type: string) =>
  (await posted(page)).filter((m) => m.type === type);

const slide = (frame: FrameLocator) => frame.locator(".slide:not([hidden])");
const sound = (frame: FrameLocator) => frame.locator("#narration");

const audioState = (frame: FrameLocator) =>
  sound(frame).evaluate((audio: HTMLAudioElement) => ({
    paused: audio.paused,
    time: audio.currentTime,
    rate: audio.playbackRate,
    isThisSlides: audio.src,
  }));

/** The text of the clip data of one slide, as the page holds it. */
const clipOf = (frame: FrameLocator, index: number) =>
  frame
    .locator("#deck-data")
    .evaluate(
      (script: HTMLElement, i) =>
        (JSON.parse(script.textContent) as { audio: string[] }).audio[i] ?? "",
      index,
    );

const wordsOf = (frame: FrameLocator, index: number) =>
  frame
    .locator("#deck-data")
    .evaluate(
      (script: HTMLElement, i) =>
        (JSON.parse(script.textContent) as { say: string[] }).say[i] ?? "",
      index,
    );

test.describe("the narrated deck in a sandboxed frame", () => {
  test("the frame is sandboxed, has no storage, and only its own messages are heard", async ({
    page,
  }) => {
    const frame = await open(page);
    await expect(page.locator("#item")).toHaveAttribute(
      "sandbox",
      "allow-scripts",
    );
    expect(
      await frame.locator("body").evaluate(() => ({
        origin: window.origin,
        storage: (() => {
          try {
            localStorage.getItem("probe");
            return "open";
          } catch (error) {
            return (error as Error).name;
          }
        })(),
      })),
    ).toEqual({ origin: "null", storage: "SecurityError" });

    // A message of the host page itself, or of any window but the frame, is not the item's.
    await page.evaluate(() => {
      window.postMessage({ bridge: 1, type: "done" }, "*");
    });
    await page.waitForTimeout(100);
    expect(await ofType(page, "done")).toEqual([]);
  });

  test("Listen starts the sound, and Pause stops it", async ({ page }) => {
    const frame = await open(page);
    await expect(frame.locator("#play")).toHaveText("Listen");
    await frame.locator("#play").click();
    await expect.poll(async () => (await audioState(frame)).paused).toBe(false);
    await expect
      .poll(async () => (await audioState(frame)).time)
      .toBeGreaterThan(0);
    await expect(frame.locator("#play")).toHaveText("Pause");

    await frame.locator("#play").click();
    await expect.poll(async () => (await audioState(frame)).paused).toBe(true);
    await expect(frame.locator("#play")).toHaveText("Carry on");
  });

  test("Next shows the next slide and plays its clip, and Back goes back", async ({
    page,
  }) => {
    const frame = await open(page);
    await expect(slide(frame)).toHaveAttribute("data-i", "1");
    await expect(frame.locator("#back")).toBeDisabled();

    await frame.locator("#next").click();
    await expect(slide(frame)).toHaveAttribute("data-i", "2");
    await expect.poll(async () => (await audioState(frame)).paused).toBe(false);
    expect((await audioState(frame)).isThisSlides).toBe(await clipOf(frame, 1));

    await frame.locator("#back").click();
    await expect(slide(frame)).toHaveAttribute("data-i", "1");
    await expect.poll(async () => (await audioState(frame)).paused).toBe(true);
    expect((await audioState(frame)).isThisSlides).toBe(await clipOf(frame, 0));
    await expect(frame.locator("#back")).toBeDisabled();
  });

  test("the progress messages arrive in order, one for each slide shown", async ({
    page,
  }) => {
    const frame = await open(page);
    await frame.locator("#next").click();
    await frame.locator("#next").click();
    await frame.locator("#back").click();
    await expect
      .poll(async () => (await ofType(page, "progress")).length)
      .toBe(4);
    const progress = await ofType(page, "progress");
    expect(progress.map((m) => m.at)).toEqual([1, 2, 3, 2]);
    for (const message of progress) {
      expect(message).toMatchObject({ type: "progress", of: slideCount });
      expect(typeof message.bridge).toBe("number");
    }
  });

  test("Read the words shows the narration of the slide, and shows it no more", async ({
    page,
  }) => {
    const frame = await open(page);
    const words = frame.locator("#words");
    await expect(words).toBeHidden();
    await expect(frame.locator("#wordsBtn")).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    await frame.locator("#wordsBtn").click();
    await expect(words).toBeVisible();
    await expect(frame.locator("#wordsBtn")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await expect(words).toHaveText(await wordsOf(frame, 0));

    await frame.locator("#next").click();
    await expect(words).toHaveText(await wordsOf(frame, 1));

    await frame.locator("#wordsBtn").click();
    await expect(words).toBeHidden();
    await expect(frame.locator("#wordsBtn")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  test("1.2x speed sets the rate, and the rate holds after Next", async ({
    page,
  }) => {
    const frame = await open(page);
    expect((await audioState(frame)).rate).toBe(1);

    await frame.locator("#speedBtn").click();
    expect((await audioState(frame)).rate).toBe(1.2);

    await frame.locator("#next").click();
    await expect(slide(frame)).toHaveAttribute("data-i", "2");
    expect((await audioState(frame)).rate).toBe(1.2);
    await frame.locator("#next").click();
    expect((await audioState(frame)).rate).toBe(1.2);

    await frame.locator("#speedBtn").click();
    expect((await audioState(frame)).rate).toBe(1);
  });

  test("Night switches the theme, and back", async ({ page }) => {
    const frame = await open(page);
    const root = frame.locator("html");
    await expect(root).toHaveAttribute("data-theme", "paper");
    await frame.locator("#themeBtn").click();
    await expect(root).toHaveAttribute("data-theme", "night");
    await expect(frame.locator("#themeBtn")).toHaveText("Paper");
    await frame.locator("#themeBtn").click();
    await expect(root).toHaveAttribute("data-theme", "paper");
    await expect(frame.locator("#themeBtn")).toHaveText("Night");
  });
});
