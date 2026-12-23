import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { clipsFor, smallDeck } from "../testing/deck";
import { renderDeck } from "./render";

// The small deck: 1 title, 2 teaching, 3 question, 4 teaching, 5 question, 6 teaching, 7 question.
const deck = smallDeck();
const { html } = renderDeck(deck, clipsFor(deck));
const QUESTION = 3;
const SOUND = ["#play", ".meter", "#clock", "#speedBtn", "#wordsBtn"];

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ headless: true });
});
afterAll(async () => {
  await browser.close();
});

/**
 * Opens the deck on its own at slide `at` (from 1), as a file opened alone starts at once. Every
 * call to play() is counted and answered at once, so a test sees what the deck asks for and no
 * sound is needed.
 */
async function open(at = 1, size = { width: 1280, height: 800 }) {
  const page: Page = await browser.newPage({ viewport: size });
  await page.addInitScript(
    "window.__plays = 0; HTMLMediaElement.prototype.play = function () { window.__plays += 1; return Promise.resolve(); };",
  );
  await page.route("https://deck-player.invalid/", (route) =>
    route.fulfill({ contentType: "text/html", body: html }),
  );
  await page.goto(`https://deck-player.invalid/#${String(at)}`);
  await expect.poll(() => page.locator(".slide:not([hidden])").count()).toBe(1);
  return {
    page,
    plays: () => page.evaluate<number>("window.__plays"),
    shown: () =>
      page.locator(".slide:not([hidden])").getAttribute("data-i").then(Number),
    visible: (selector: string) => page.locator(selector).isVisible(),
    src: () => page.locator("#narration").getAttribute("src"),
  };
}

describe("the player on a question slide: no voice", () => {
  it("does not play a question slide when Next reaches it", async () => {
    const d = await open(QUESTION - 1);
    await d.page.click("#next");
    expect(await d.shown()).toBe(QUESTION);
    expect(await d.plays()).toBe(0);
    await d.page.close();
  });

  it("gives a question slide no sound to load: the audio has no src", async () => {
    const d = await open(QUESTION - 1);
    expect(await d.src()).toMatch(/^data:audio\/mpeg;base64,/);
    await d.page.click("#next");
    expect(await d.src()).toBeNull();
    await d.page.close();
  });

  it("hides Listen, the meter, the clock, the speed and Read the words, and shows them again after", async () => {
    const d = await open(QUESTION - 1);
    for (const s of SOUND) expect(await d.visible(s), s).toBe(true);
    await d.page.click("#next");
    for (const s of SOUND) expect(await d.visible(s), s).toBe(false);
    await d.page.click("#next");
    expect(await d.shown()).toBe(QUESTION + 1);
    for (const s of SOUND) expect(await d.visible(s), s).toBe(true);
    await d.page.close();
  });

  it("plays nothing for Space, or for a click on the hidden Listen", async () => {
    const d = await open(QUESTION);
    await d.page.locator("body").press(" ");
    await d.page.evaluate('document.getElementById("play").click()');
    expect(await d.plays()).toBe(0);
    await d.page.close();
  });

  it("closes the words, which a question slide has none of", async () => {
    const d = await open(QUESTION - 1);
    await d.page.click("#wordsBtn");
    expect(await d.visible("#words")).toBe(true);
    await d.page.click("#next");
    expect(await d.visible("#words")).toBe(false);
    expect(await d.page.getAttribute("#wordsBtn", "aria-expanded")).toBe(
      "false",
    );
    await d.page.close();
  });

  it("lights up Next at once, since there is nothing to hear first", async () => {
    const d = await open(QUESTION);
    await expect
      .poll(() => d.page.getAttribute("#next", "class"))
      .toMatch(/\bprimary\b/);
    await d.page.close();
  });

  it("fits the slide to the room the bar leaves, as a page opened at that slide does", async () => {
    const size = { width: 520, height: 360 };
    const moved = await open(QUESTION - 1, size);
    await moved.page.click("#next");
    const fresh = await open(QUESTION, size);
    const transform = (p: Page) => p.locator("#stage").getAttribute("style");
    expect(await transform(moved.page)).toBe(await transform(fresh.page));
    await moved.page.close();
    await fresh.page.close();
  });
});

describe("the player on a teaching slide: as before", () => {
  it("plays a teaching slide when Next reaches it from a question", async () => {
    const d = await open(QUESTION);
    await d.page.click("#next");
    expect(await d.shown()).toBe(QUESTION + 1);
    expect(await d.plays()).toBe(1);
    await d.page.close();
  });

  it("does not play by itself on Back, and plays when Listen is pressed", async () => {
    const d = await open(QUESTION);
    await d.page.click("#back");
    expect(await d.shown()).toBe(QUESTION - 1);
    expect(await d.plays()).toBe(0);
    await d.page.click("#play");
    expect(await d.plays()).toBe(1);
    await d.page.close();
  });
});
