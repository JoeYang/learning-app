import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  expect,
  test,
  type FrameLocator,
  type Locator,
  type Page,
} from "@playwright/test";

// The narrated deck, in the frame that the app puts an item in: sandbox="allow-scripts", from a
// blob: URL, with no storage. The deck is built by the build-item command with --silent, so the
// test needs no site and no passcode, and it imports no code of the kits.

const ORIGIN = "https://study.test";
const ROOT = resolve(import.meta.dirname, "..");

interface Question {
  id: string;
  options: string[];
  answer: number;
}

declare global {
  interface Window {
    /** What the item host (e2e/fixtures/item-host.html) heard from its frame. */
    __posted?: Record<string, unknown>[];
  }
}

let folder: string;
let deckHtml: string;
let hostHtml: string;
let questions: Question[];
/** The numbers of the slides that hold a question, and the number of slides. */
let questionSlides: number[];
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
  const manifest = JSON.parse(
    readFileSync(join(out, "manifest.json"), "utf8"),
  ) as {
    questions: Question[];
  };
  questions = manifest.questions;
  const slides = deckHtml.split(/(?=<section class="slide )/).slice(1);
  slideCount = slides.length;
  questionSlides = slides.flatMap((s, i) =>
    s.includes('class="pp pp-q"') ? [i + 1] : [],
  );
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

/** What the page raised: errors of the page and of its frames, and errors written to the console. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}

/**
 * Serves the host page and the deck from a fake https origin, opens the host (at slide `start`
 * when given), and waits until the deck has shown its first slide.
 */
/** Load the host page with a query and a hash (see item-host.html), up to a deck that shows. */
async function load(
  page: Page,
  search: string,
  hash: string,
): Promise<FrameLocator> {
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
  await page.goto(`${ORIGIN}/host.html${search}${hash}`);
  const frame = page.frameLocator("#item");
  await expect(frame.locator("#next")).toBeVisible();
  return frame;
}

/** Open the deck, and wait until the start has come and the deck has reported. */
async function open(
  page: Page,
  start?: number,
  theme: "day" | "night" = "day",
): Promise<FrameLocator> {
  const frame = await load(
    page,
    theme === "night" ? "?theme=night" : "",
    start === undefined ? "" : `#${String(start)}`,
  );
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

const choice = (frame: FrameLocator, q: Question, index: number): Locator =>
  frame.locator(
    `.pp-q[data-q="${q.id}"] .pp-choice[data-index="${String(index)}"]`,
  );

const solution = (frame: FrameLocator, q: Question) =>
  frame.locator(`.pp-q[data-q="${q.id}"] .pp-env--solution`);

const wrongIndex = (q: Question) => (q.answer + 1) % q.options.length;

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

  test("a wrong tap shows a cross, a right tap shows a tick and the Solution, and the messages follow the first-try rule", async ({
    page,
  }) => {
    const [first, second] = questions;
    if (first === undefined || second === undefined)
      throw new Error("no questions");
    const [q1] = questionSlides;
    if (q1 === undefined) throw new Error("no question slide");
    const frame = await open(page, q1);
    await expect(slide(frame)).toHaveAttribute("data-i", String(q1));
    await expect(solution(frame, first)).toBeHidden();

    // A wrong tap: a cross, no Solution.
    await choice(frame, first, wrongIndex(first)).click();
    await expect(
      choice(frame, first, wrongIndex(first)).locator(".pp-choice__mark"),
    ).toHaveText("✗");
    await expect(choice(frame, first, wrongIndex(first))).toHaveClass(
      /pp-choice--wrong/,
    );
    await expect(solution(frame, first)).toBeHidden();
    // The same wrong choice again is not a new answer.
    await choice(frame, first, wrongIndex(first)).click();

    // The right tap: a tick, the Solution, and the question is closed.
    await choice(frame, first, first.answer).click();
    await expect(
      choice(frame, first, first.answer).locator(".pp-choice__mark"),
    ).toHaveText("✓");
    await expect(solution(frame, first)).toBeVisible();
    await choice(frame, first, wrongIndex(first)).click();

    const answers = await ofType(page, "answer");
    expect(answers).toMatchObject([
      {
        q: first.id,
        choice: wrongIndex(first),
        correct: false,
        firstTry: true,
      },
      { q: first.id, choice: first.answer, correct: true, firstTry: false },
    ]);
    expect(answers).toHaveLength(2);
  });

  test("the last slide shows the first-try count, and Finish posts done once", async ({
    page,
  }) => {
    const [first, second] = questions;
    if (first === undefined || second === undefined)
      throw new Error("no questions");
    const [q1, q2] = questionSlides;
    if (q1 === undefined || q2 === undefined)
      throw new Error("no question slides");
    const frame = await open(page, q1);

    // The first question is missed once, then right. The second is right at the first try.
    await choice(frame, first, wrongIndex(first)).click();
    await choice(frame, first, first.answer).click();
    for (let n = q1; n < q2; n += 1) await frame.locator("#next").click();
    await expect(slide(frame)).toHaveAttribute("data-i", String(q2));
    await choice(frame, second, second.answer).click();

    const last = slideCount;
    for (let n = q2; n < last; n += 1) await frame.locator("#next").click();
    await expect(slide(frame)).toHaveAttribute("data-i", String(last));
    await expect(slide(frame).locator("[data-tally]")).toHaveText(
      `You answered 1 of the ${String(questions.length)} questions correctly at the first try.`,
    );
    expect(await ofType(page, "done")).toEqual([]);

    await expect(frame.locator("#next")).toHaveText("Finish");
    await frame.locator("#next").click();
    await expect.poll(async () => (await ofType(page, "done")).length).toBe(1);
    await expect(frame.locator("#next")).toHaveText("Finished");
    await expect(frame.locator("#next")).toBeDisabled();
    await page.waitForTimeout(100);
    expect(await ofType(page, "done")).toHaveLength(1);

    const answers = await ofType(page, "answer");
    expect(answers.map((a) => a.firstTry)).toEqual([true, false, true]);
  });

  test("a start at slide 3 opens slide 3, and nothing is posted before the start", async ({
    page,
  }) => {
    const frame = await open(page, 3);
    await expect(slide(frame)).toHaveAttribute("data-i", "3");
    const progress = await ofType(page, "progress");
    expect(progress).toHaveLength(1);
    expect(progress[0]).toMatchObject({ at: 3 });
    await expect(frame.locator("#back")).toBeEnabled();
  });

  test("a start that comes after the learner moved leaves the deck where it is", async ({
    page,
  }) => {
    const frame = await load(page, "?delay=1500", "");
    await frame.locator("#next").click();
    await expect(slide(frame)).toHaveAttribute("data-i", "2");
    expect(await posted(page)).toHaveLength(0);
    await expect
      .poll(async () => (await ofType(page, "progress")).length)
      .toBe(1);
    expect((await ofType(page, "progress"))[0]).toMatchObject({ at: 2 });
    await expect(slide(frame)).toHaveAttribute("data-i", "2");
  });

  test("only the first start counts: a second one does not move the deck", async ({
    page,
  }) => {
    const frame = await load(page, "?again=3", "");
    await expect
      .poll(async () => (await ofType(page, "progress")).length)
      .toBe(1);
    await page.waitForTimeout(400);
    await expect(slide(frame)).toHaveAttribute("data-i", "1");
    expect((await ofType(page, "progress")).map((m) => m.at)).toEqual([1]);
  });

  test("a start in the night theme opens the deck in Night", async ({
    page,
  }) => {
    const frame = await open(page, 2, "night");
    await expect(slide(frame)).toHaveAttribute("data-i", "2");
    await expect(frame.locator("html")).toHaveAttribute("data-theme", "night");
    await expect(frame.locator("#themeBtn")).toHaveText("Paper");
  });

  test("with every Solution shown, no slide overflows its body", async ({
    page,
  }) => {
    const frame = await open(page);
    const last = slideCount;
    for (let n = 1; n <= last; n += 1) {
      const q = questions[questionSlides.indexOf(n)];
      if (q !== undefined) await choice(frame, q, q.answer).click();
      if (q !== undefined) await expect(solution(frame, q)).toBeVisible();
      const fits = await slide(frame).evaluate((s: HTMLElement) => {
        const body = s.querySelector<HTMLElement>(".slide__body");
        if (body === null) return { body: false };
        return {
          body: true,
          tall: body.scrollHeight - body.clientHeight,
          wide: body.scrollWidth - body.clientWidth,
          slideTall: s.scrollHeight - s.clientHeight,
        };
      });
      expect(fits, `slide ${String(n)}`).toMatchObject({ body: true });
      expect(
        fits.tall ?? 0,
        `slide ${String(n)} is too tall`,
      ).toBeLessThanOrEqual(1);
      expect(
        fits.wide ?? 0,
        `slide ${String(n)} is too wide`,
      ).toBeLessThanOrEqual(1);
      expect(fits.slideTall ?? 0, `slide ${String(n)}`).toBeLessThanOrEqual(1);
      if (n < last) await frame.locator("#next").click();
    }
  });

  test("on an upright iPhone the slide fills the width and the room above the controls, unscaled, and each control is at least 44 px tall", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const frame = await open(page);
    for (const n of [1, 2]) {
      const box = await slide(frame).boundingBox();
      const bar = await frame.locator(".bar").boundingBox();
      expect(box).not.toBeNull();
      expect(bar).not.toBeNull();
      if (box === null || bar === null) return;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(
        box.width,
        `slide ${String(n)} has the whole width`,
      ).toBeGreaterThanOrEqual(389);
      expect(box.x + box.width).toBeLessThanOrEqual(390 + 0.5);
      expect(
        box.y + box.height,
        `slide ${String(n)} leaves no blank band above the controls`,
      ).toBeGreaterThanOrEqual(bar.y - 1);
      await expect(frame.locator("#stage")).toHaveCSS("transform", "none");
      await frame.locator("#next").click();
    }
    for (const id of [
      "back",
      "play",
      "wordsBtn",
      "speedBtn",
      "themeBtn",
      "next",
    ]) {
      const box = await frame.locator(`#${id}`).boundingBox();
      expect(box, id).not.toBeNull();
      expect(box?.height ?? 0, `#${id} is tall enough`).toBeGreaterThanOrEqual(
        44,
      );
      expect(
        (box?.x ?? -1) + (box?.width ?? 0),
        `#${id} is on the screen`,
      ).toBeLessThanOrEqual(390 + 0.5);
    }
  });

  test("a phone turned sideways gets the page layout, scaled to fit", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    const frame = await open(page);
    await expect(frame.locator("#stage")).not.toHaveCSS("transform", "none");
    const box = await slide(frame).boundingBox();
    expect(box).not.toBeNull();
    expect((box?.width ?? 0) / (box?.height ?? 1)).toBeCloseTo(800 / 500, 1);
  });

  test("the frame raises no error, though storage is blocked", async ({
    page,
  }) => {
    const errors = watchErrors(page);
    const frame = await open(page);
    await frame.locator("#speedBtn").click();
    await frame.locator("#themeBtn").click();
    await frame.locator("#wordsBtn").click();
    await frame.locator("#play").click();
    await frame.locator("#next").click();
    await frame.locator("#back").click();
    await frame.locator("#themeBtn").click();
    await frame.locator("#speedBtn").click();
    await expect(frame.locator("html")).toHaveAttribute("data-theme", "paper");
    expect(errors).toEqual([]);
  });
});
