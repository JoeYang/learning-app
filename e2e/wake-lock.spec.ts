import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./support/api";
import { button, frame, option } from "./support/drive";

/**
 * The screen stays on while a deck plays (T-13). The browser's wake lock is replaced by a fake
 * that records what the page asks of it: headless browsers differ on the real one.
 */

declare global {
  interface Window {
    __locks?: { released: boolean; release: () => Promise<void> }[];
  }
}

function fakeWakeLock() {
  class Lock extends EventTarget {
    released = false;
    release() {
      if (!this.released) {
        this.released = true;
        this.dispatchEvent(new Event("release"));
      }
      return Promise.resolve();
    }
  }
  const locks: Lock[] = [];
  window.__locks = locks;
  Object.defineProperty(Navigator.prototype, "wakeLock", {
    configurable: true,
    value: {
      request: () => {
        const lock = new Lock();
        locks.push(lock);
        return Promise.resolve(lock);
      },
    },
  });
}

const lockStates = (page: Page) =>
  page.evaluate(() => (window.__locks ?? []).map((lock) => lock.released));

/** Starts the deck session and answers its two warm-ups, to the main step. */
async function toTheDeck(page: Page) {
  await page.goto("/#/start/observer-deck");
  await option(page, /./).nth(0).click();
  await button(page, /^Next/).click();
  await option(page, /./).nth(0).click();
  await button(page, /^Start/).click();
  await expect(
    frame(page).locator("[data-study-next]:visible").first(),
  ).toBeVisible();
}

test("a deck holds a wake lock, and lets it go with Continue", async ({
  page,
  context,
}) => {
  await mockApi(context);
  await page.addInitScript(fakeWakeLock);
  await page.goto("/#/start/observer-deck");
  // The warm-up has no lock.
  await expect(option(page, /./).first()).toBeVisible();
  expect(await lockStates(page)).toEqual([]);
  await option(page, /./).nth(0).click();
  await button(page, /^Next/).click();
  await option(page, /./).nth(0).click();
  await button(page, /^Start/).click();
  await expect.poll(() => lockStates(page)).toEqual([false]);

  const deck = frame(page);
  await deck.locator("[data-study-next]:visible").first().click();
  await deck.locator("[data-study-choice]").nth(0).click();
  await deck.locator("#after-answer").click();
  await deck.locator("[data-study-next]:visible").first().click();
  await button(page, /^Continue/).click();
  await expect.poll(() => lockStates(page)).toEqual([true]);
});

test("the lock is taken again when the page comes back to the front after the browser let it go", async ({
  page,
  context,
}) => {
  await mockApi(context);
  await page.addInitScript(fakeWakeLock);
  await toTheDeck(page);
  await expect.poll(() => lockStates(page)).toEqual([false]);
  // The browser lets the lock go when the page goes to the back.
  await page.evaluate(() => window.__locks?.[0]?.release());
  await expect.poll(() => lockStates(page)).toEqual([true]);
  await page.evaluate(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => lockStates(page)).toEqual([true, false]);
});

test("a listen takes no lock", async ({ page, context }) => {
  await mockApi(context);
  await page.addInitScript(fakeWakeLock);
  await page.goto("/#/start/median-voter");
  const play = page.getByRole("button", { name: "Play", exact: true });
  await expect(play).toBeVisible();
  await play.click();
  await expect(
    page.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible();
  expect(await lockStates(page)).toEqual([]);
});

test("a quiz takes no lock", async ({ page, context }) => {
  await mockApi(context);
  await page.addInitScript(fakeWakeLock);
  await page.goto("/#/start/strategy-quiz");
  await expect(option(page, "The observers")).toBeVisible();
  expect(await lockStates(page)).toEqual([]);
});

test("a browser with no wake lock plays the deck all the same", async ({
  page,
  context,
}) => {
  await mockApi(context);
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "wakeLock", {
      configurable: true,
      value: undefined,
    });
  });
  await toTheDeck(page);
  await expect(page.locator(".notice--warn")).toHaveCount(0);
});
