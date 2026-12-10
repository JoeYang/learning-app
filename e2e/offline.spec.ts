import type { Page } from "@playwright/test";
import { bar, button, finishDeck, frame, option, title } from "./support/drive";
import { readOutbox, readSavedIds } from "./support/idb";
import { topicCatalog } from "./support/topics";
import {
  expect,
  test,
  waitForShell,
  type RunControl,
} from "./support/offline-fixture";

/**
 * Saving for offline, the outbox and the status line (T-13). They run on the built app with a
 * fake of the site (port 5182). The items index of the catalog has four items: the quiz, the
 * deck, the listen and the hostile page, in that order, all under Other in the Library. Nothing
 * is saved by itself: an item is saved when Download is tapped on it. The tests read the `saved`
 * store (a quiz has no file) and the words of each item's offline mark.
 */

const status = (page: Page) => page.locator(".sync-status");

/** The files of the downloads: the deck and the listen. */
const TOP_FILES = ["median-voter", "observer-deck"];

/** The first open with signal: the deck and the listen are downloaded, and the shell is cached. */
async function openAndSave(page: Page) {
  await page.goto("/#/library");
  await download(page, "observer-deck", "The Observer pattern");
  await download(page, "median-voter", "The median voter");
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
    await page.goto("/#/");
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
    await page.goto("/#/library");
    await page
      .getByRole("button", {
        name: "Download The Observer pattern for offline",
      })
      .click();
    await expect(words(page, "observer-deck")).toHaveText(
      "Not saved: phone storage is full",
    );
    expect(
      await page.evaluate(
        () => (window as unknown as { __quotaHits: number }).__quotaHits,
      ),
    ).toBeGreaterThan(0);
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

const row = (page: Page, id: string) => page.locator(`[data-item="${id}"]`);
const words = (page: Page, id: string) =>
  row(page, id).locator(".offline-badge__text");

/** Taps Download on the item of that title, and waits until it is saved. */
async function download(page: Page, id: string, title: string) {
  await page
    .getByRole("button", { name: `Download ${title} for offline` })
    .click();
  await expect(words(page, id)).toHaveText("Saved for offline");
}

test.describe("a saved item with no signal", () => {
  test("a saved quiz runs, its answers queue, and they are sent once the network returns", async ({
    page,
    context,
    run,
  }) => {
    await page.goto("/#/library");
    await download(page, "strategy-quiz", "Strategy quiz");
    await waitForShell(page);

    // The network goes. A new page opens on the saved copies.
    await context.setOffline(true);
    const offline = await context.newPage();
    await offline.goto("/#/library");
    await expect(
      offline.getByText("Showing the last copy saved on this phone"),
    ).toBeVisible();
    await expect(words(offline, "strategy-quiz")).toHaveText(
      "Saved for offline",
    );
    // An item that was not downloaded cannot be played without signal.
    await expect(words(offline, "observer-deck")).toHaveText("needs signal");

    await row(offline, "strategy-quiz")
      .getByRole("link", { name: /^Start/ })
      .click();
    await option(offline, "The observers").click();
    await button(offline, /^Next/).click();
    await option(offline, "It deletes the subject").click();
    await button(offline, /^Finish/).click();
    await expect(title(offline)).toContainText("Done");
    await expect.poll(() => waiting(offline)).toBeGreaterThan(0);
    const count = await waiting(offline);
    expect(await run.events()).toEqual([]);

    // The network returns: every answer arrives once, and the outbox is empty.
    await context.setOffline(false);
    await expect.poll(() => waiting(offline), { timeout: 20_000 }).toBe(0);
    const received = await run.events();
    expect(received).toHaveLength(count);
    for (const event of received) expect(event.count).toBe(1);
  });

  test("a saved deck runs, its answers queue, and they are sent once the network returns", async ({
    page,
    context,
    run,
  }) => {
    await page.goto("/#/library");
    await download(page, "observer-deck", "The Observer pattern");
    expect(await readSavedIds(page)).toEqual(["observer-deck"]);
    await waitForShell(page);

    await context.setOffline(true);
    const offline = await context.newPage();
    await offline.goto("/#/library");
    await row(offline, "observer-deck")
      .getByRole("link", { name: /^Start/ })
      .click();
    // The deck comes from the saved copy.
    await expect(frame(offline).locator("h1")).toBeVisible();
    await finishDeck(offline, { deck: 0, check: [0, 1, 0] });
    await expect.poll(() => waiting(offline)).toBeGreaterThan(0);
    const count = await waiting(offline);
    expect(await run.events()).toEqual([]);

    await context.setOffline(false);
    await expect.poll(() => waiting(offline), { timeout: 20_000 }).toBe(0);
    const received = await run.events();
    expect(received).toHaveLength(count);
    for (const event of received) expect(event.count).toBe(1);
  });

  test("Remove on a saved deck leaves the answers that wait, and the deck needs signal again", async ({
    page,
    run,
  }) => {
    await page.goto("/#/library");
    await download(page, "observer-deck", "The Observer pattern");
    await waitForShell(page);
    // The site refuses every post, so that the answers stay in the outbox.
    await run.failPosts(1000, 503);
    await page.goto("/#/start/observer-deck");
    await finishDeck(page, { deck: 0, check: [0, 1, 0] });
    const count = await waiting(page);
    expect(count).toBeGreaterThan(0);
    // Another session starts: the deck is no longer the one in progress, so its file can go.
    await page.goto("/#/start/strategy-quiz");
    await expect(option(page, "The observers")).toBeVisible();

    await page.goto("/#/library");
    await page
      .getByRole("button", {
        name: "Remove The Observer pattern from this phone",
      })
      .click();
    await expect(
      page.getByRole("button", {
        name: "Download The Observer pattern for offline",
      }),
    ).toBeVisible();
    expect(await readSavedIds(page)).toEqual([]);
    expect(await waiting(page)).toBe(count);
  });

  test("a phone that never opened the Library with signal still has its topics and progress offline", async ({
    page,
    context,
    run,
  }) => {
    await run.seed(topicCatalog());
    // Only Home is opened with signal: the sync round saves the copies by itself.
    await page.goto("/");
    await expect(status(page)).toHaveText(/^Synced \d\d:\d\d$/);
    await waitForShell(page);
    await expect
      .poll(async () => (await run.requests()).includes("GET /api/progress"))
      .toBe(true);

    await context.setOffline(true);
    const offline = await context.newPage();
    await offline.goto("/#/topic/patterns");
    await expect(
      offline.getByRole("heading", { level: 1, name: "Design patterns" }),
    ).toBeVisible();
    // The items sit in their topic, not under Other, and the progress is the copy's.
    await expect(row(offline, "strategy-quiz")).toContainText("done");
    await expect(row(offline, "observer-deck")).toContainText("new");
    await expect(
      offline.getByText("Showing the last copy saved on this phone"),
    ).toBeVisible();
    await offline.goto("/#/library");
    await expect(
      offline.getByRole("region", { name: "Other" }).locator("[data-item]"),
    ).toHaveCount(1);
  });
});
