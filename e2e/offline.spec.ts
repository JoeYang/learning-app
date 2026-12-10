import type { BrowserContext, Page } from "@playwright/test";
import { bar, button, finishDeck, frame, option, title } from "./support/drive";
import { readOutbox, readSavedIds } from "./support/idb";
import {
  expect,
  test,
  waitForShell,
  type RunControl,
} from "./support/offline-fixture";

/**
 * Saving for offline, the outbox and the status line (T-13). They run on the built app with a
 * fake of the site (port 5182). The items index of the catalog has four items: the quiz, the
 * deck, the listen and the hostile page, in that order. Nothing is saved by itself: an item is
 * saved when it was downloaded, which the tests record as the app does (`study.savedPicks`) until
 * the screens have their Download buttons. They read the `saved` store: a quiz has no file.
 */

const status = (page: Page) => page.locator(".sync-status");

/** The files of the downloads: the deck and the listen. */
const TOP_FILES = ["median-voter", "observer-deck"];

/** Records the downloads of the deck and the listen, before the page has run (once). */
async function downloadDeckAndListen(context: BrowserContext) {
  await context.addInitScript(() => {
    if (localStorage.getItem("study.savedPicks") === null) {
      localStorage.setItem(
        "study.savedPicks",
        JSON.stringify(["observer-deck", "median-voter"]),
      );
    }
  });
}

/** The first open with signal: the downloads are saved. */
async function openAndSave(page: Page) {
  await downloadDeckAndListen(page.context());
  await page.goto("/");
  await expect.poll(() => readSavedIds(page)).toEqual(TOP_FILES);
  await waitForShell(page);
}

/** The number of events that wait, read from the outbox store itself. */
const waiting = async (page: Page) => (await readOutbox(page)).length;

/** The posts to the events route that the fake site has seen. */
const posts = async (run: RunControl) =>
  (await run.requests()).filter((r) => r === "POST /api/events").length;

/** Makes the app send, as the return of the network does. */
const wake = (page: Page) =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("online"));
  });

test.describe("a session on a bad network", () => {
  test("the downloads are saved, a cut mid-session loses nothing, and the answers go once when the network returns", async ({
    page,
    context,
    run,
  }) => {
    await openAndSave(page);
    await expect(status(page)).toHaveText(/^Synced \d\d:\d\d$/);
    // The fourth item was not downloaded: it is not saved.
    expect(await readSavedIds(page)).not.toContain("hostile-page");

    // Start the saved deck and open its deck, with signal.
    await page.goto("/#/start/observer-deck");
    const deck = frame(page);
    await expect(
      deck.locator("[data-study-next]:visible").first(),
    ).toBeVisible();

    // The network goes. The session goes on, from what is on the phone.
    await context.setOffline(true);
    await deck.locator("[data-study-next]:visible").first().click();
    await deck.locator("[data-study-choice]").nth(0).click();
    await deck.locator("#after-answer").click();
    await deck.locator("[data-study-next]:visible").first().click();
    await button(page, /^Continue/).click();
    for (const [i, choice] of [0, 1, 0].entries()) {
      await option(page, /./).nth(choice).click();
      await button(page, i === 2 ? /^Finish/ : /^Next/).click();
    }
    await expect(title(page)).toContainText("Done");
    await expect.poll(() => waiting(page)).toBeGreaterThan(0);
    const count = await waiting(page);
    expect(await run.events()).toEqual([]);

    // Home says how many answers wait.
    await bar(page).getByRole("button", { name: /^Home/ }).click();
    await expect(status(page)).toContainText(`${String(count)} waiting`);

    // The network returns: every event arrives once, and the outbox is empty.
    await context.setOffline(false);
    await expect.poll(() => waiting(page), { timeout: 20_000 }).toBe(0);
    const received = await run.events();
    expect(received).toHaveLength(count);
    for (const event of received) expect(event.count).toBe(1);
    await expect(status(page)).toHaveText(/^Synced \d\d:\d\d$/);
  });

  test("a new page opened offline plays a saved session from the saved copies", async ({
    page,
    context,
  }) => {
    await openAndSave(page);
    await context.setOffline(true);
    const again = await context.newPage();
    await again.goto("/");
    await expect(status(again)).toContainText("Synced");
    await again.goto("/#/start/observer-deck");
    // The deck comes from the saved copy.
    await expect(frame(again).locator("h1")).toBeVisible();
    await finishDeck(again, { deck: 0, check: [0, 1, 0] });
  });
});

test.describe("when it fails", () => {
  test("a phone with no room saves nothing, and the session plays online", async ({
    page,
  }) => {
    await downloadDeckAndListen(page.context());
    await page.addInitScript(() => {
      const tries = window as unknown as { __quotaHits: number };
      tries.__quotaHits = 0;
      const proto = IDBObjectStore.prototype;
      const real = Object.getOwnPropertyDescriptor(proto, "put")?.value as (
        this: IDBObjectStore,
        ...args: Parameters<typeof proto.put>
      ) => IDBRequest<IDBValidKey>;
      IDBObjectStore.prototype.put = function (
        this: IDBObjectStore,
        ...args: Parameters<typeof proto.put>
      ) {
        if (this.name === "saved") {
          tries.__quotaHits += 1;
          throw new DOMException(
            "The quota has been exceeded.",
            "QuotaExceededError",
          );
        }
        return real.apply(this, args);
      };
    });
    await page.goto("/");
    await expect
      .poll(() =>
        page.evaluate(
          () => (window as unknown as { __quotaHits: number }).__quotaHits,
        ),
      )
      .toBeGreaterThan(0);
    expect(await readSavedIds(page)).toEqual([]);
    // The session still plays, from the network.
    await page.goto("/#/start/observer-deck");
    await finishDeck(page, { deck: 0, check: [0, 1, 0] });
  });

  test("a 503 keeps the answers and the line says that they wait, and each is stored once when the site answers", async ({
    page,
    run,
  }) => {
    await openAndSave(page);
    // The site fails every post for now.
    await run.failPosts(1000, 503);
    await page.goto("/#/start/observer-deck");
    await finishDeck(page, { deck: 0, check: [0, 1, 0] });
    const count = await waiting(page);
    expect(count).toBeGreaterThan(0);
    await expect.poll(() => posts(run)).toBeGreaterThan(0);
    expect(await run.events()).toEqual([]);
    await bar(page).getByRole("button", { name: /^Home/ }).click();
    await expect(status(page)).toContainText(`${String(count)} waiting`);

    // Now the next 2 posts fail, and the third works.
    await run.failPosts(2, 503);
    const before = await posts(run);
    for (const attempt of [1, 2]) {
      await wake(page);
      await expect.poll(() => posts(run)).toBe(before + attempt);
      expect(await waiting(page)).toBe(count);
    }
    await wake(page);
    await expect.poll(() => waiting(page)).toBe(0);
    const received = await run.events();
    expect(received).toHaveLength(count);
    for (const event of received) expect(event.count).toBe(1);
    await expect(status(page)).toHaveText(/^Synced \d\d:\d\d$/);
  });
});

test.describe("the auto-save setting of an older version", () => {
  test("is ignored: nothing is saved by itself, whatever it says", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem("study.autoSave", "on");
    });
    await page.goto("/");
    await expect(status(page)).toHaveText(/^Synced \d\d:\d\d$/);
    expect(await readSavedIds(page)).toEqual([]);
  });

  test("is not on the Settings screen: there is no switch", async ({
    page,
  }) => {
    await page.goto("/#/settings");
    await expect(page.getByTestId("app-version")).toHaveText("e2e-a");
    await expect(page.getByRole("switch")).toHaveCount(0);
  });
});
