import type { Page } from "@playwright/test";
import {
  bar,
  button,
  feedCards,
  finishDeck,
  frame,
  option,
  title,
} from "./support/drive";
import { readOutbox } from "./support/idb";
import {
  expect,
  test,
  waitForShell,
  type RunControl,
} from "./support/offline-fixture";

/**
 * Saving for offline, the outbox and the status line (T-13). They run on the built app with a
 * fake of the site (port 5182). The feed of the catalog has four cards: the deck, the listen,
 * the quiz and the hostile page, in that order, so the top 3 are the first three.
 */

const status = (page: Page) => page.locator(".sync-status");
const card = (page: Page, place: number) => feedCards(page).nth(place);

/** The first open with signal: the feed is there and the top 3 cards are saved. */
async function openAndSave(page: Page) {
  await page.goto("/");
  await expect(card(page, 0)).toContainText("The Observer pattern");
  for (const place of [0, 1, 2]) {
    await expect(card(page, place)).toContainText("Saved for offline");
  }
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
  test("the first 3 cards are saved, a cut mid-session loses nothing, and the answers go once when the network returns", async ({
    page,
    context,
    run,
  }) => {
    await openAndSave(page);
    await expect(status(page)).toHaveText(/^Synced \d\d:\d\d$/);
    // The fourth card is outside the top 3: it is not saved.
    await expect(card(page, 3)).not.toContainText("Saved for offline");

    // Start the top session and answer the first warm-up question, with signal.
    await card(page, 0)
      .getByRole("link", { name: /^Start/ })
      .click();
    await option(page, /./).nth(0).click();
    await button(page, /^Next/).click();

    // The network goes. The session goes on, from what is on the phone.
    await context.setOffline(true);
    await option(page, /./).nth(1).click();
    await button(page, /^Start/).click();
    const deck = frame(page);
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
    await bar(page)
      .getByRole("button", { name: /^Today/ })
      .click();
    await expect(status(page)).toContainText(`${String(count)} waiting`);

    // The network returns: every event arrives once, and the outbox is empty.
    await context.setOffline(false);
    await expect.poll(() => waiting(page), { timeout: 20_000 }).toBe(0);
    const received = await run.events();
    expect(received).toHaveLength(count);
    for (const event of received) expect(event.count).toBe(1);
    await expect(status(page)).toHaveText(/^Synced \d\d:\d\d$/);
  });

  test("a new page opened offline shows the saved feed, and the top session plays with its warm-ups", async ({
    page,
    context,
  }) => {
    await openAndSave(page);
    await context.setOffline(true);
    const again = await context.newPage();
    await again.goto("/");
    await expect(card(again, 0)).toContainText("The Observer pattern");
    await expect(status(again)).toContainText("Synced");
    await card(again, 0)
      .getByRole("link", { name: /^Start/ })
      .click();
    // The two warm-up questions come from the saved index.
    await expect(again.locator(".question")).toBeVisible();
    await finishDeck(again, { warm: [0, 1], deck: 0, check: [0, 1, 0] });
  });

  test("a card that is not saved says that it needs signal when the phone is offline", async ({
    page,
    context,
  }) => {
    await openAndSave(page);
    await expect(card(page, 3)).not.toContainText("needs signal");
    await context.setOffline(true);
    await expect(card(page, 3)).toContainText("needs signal");
    await expect(card(page, 0)).not.toContainText("needs signal");
    await expect(card(page, 0)).toContainText("Saved for offline");
    await context.setOffline(false);
    await expect(card(page, 3)).not.toContainText("needs signal");
  });
});

test.describe("when it fails", () => {
  test("a phone with no room says Not saved, and the session plays online", async ({
    page,
  }) => {
    await page.addInitScript(() => {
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
          throw new DOMException(
            "The quota has been exceeded.",
            "QuotaExceededError",
          );
        }
        return real.apply(this, args);
      };
    });
    await page.goto("/");
    await expect(card(page, 0)).toContainText(
      "Not saved: phone storage is full",
    );
    await expect(card(page, 1)).toContainText(
      "Not saved: phone storage is full",
    );
    await expect(card(page, 0)).not.toContainText("Saved for offline");
    // The session still plays, from the network.
    await card(page, 0)
      .getByRole("link", { name: /^Start/ })
      .click();
    await finishDeck(page, { warm: [0, 1], deck: 0, check: [0, 1, 0] });
  });

  test("a 503 keeps the answers and the line says that they wait, and each is stored once when the site answers", async ({
    page,
    run,
  }) => {
    await openAndSave(page);
    // The site fails every post for now.
    await run.failPosts(1000, 503);
    await card(page, 0)
      .getByRole("link", { name: /^Start/ })
      .click();
    await finishDeck(page, { warm: [0, 1], deck: 0, check: [0, 1, 0] });
    const count = await waiting(page);
    expect(count).toBeGreaterThan(0);
    await expect.poll(() => posts(run)).toBeGreaterThan(0);
    expect(await run.events()).toEqual([]);
    await bar(page)
      .getByRole("button", { name: /^Today/ })
      .click();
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

test.describe("the setting that swaps auto-save for a Save button", () => {
  test("with auto-save off nothing is saved, and Save on a card saves that item", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem("study.autoSave", "off");
    });
    await page.goto("/");
    await expect(card(page, 0)).toContainText("The Observer pattern");
    await expect(status(page)).toHaveText(/^Synced \d\d:\d\d$/);
    for (const place of [0, 1, 2]) {
      await expect(card(page, place)).not.toContainText("Saved for offline");
    }
    await card(page, 0).getByRole("button", { name: /^Save/ }).click();
    await expect(card(page, 0)).toContainText("Saved for offline");
    await expect(card(page, 1)).not.toContainText("Saved for offline");
    await expect(
      card(page, 0).getByRole("button", { name: /^Save/ }),
    ).toHaveCount(0);
  });

  test("the switch on the Settings screen turns auto-save on, and the next round saves the top 3", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      if (localStorage.getItem("study.autoSave") === null) {
        localStorage.setItem("study.autoSave", "off");
      }
    });
    await page.goto("/#/settings");
    const toggle = page.getByRole("switch", {
      name: /Save the top 3 sessions/,
    });
    await expect(toggle).not.toBeChecked();
    await expect(page.getByTestId("app-version")).toHaveText("e2e-a");
    await toggle.check();
    await expect(toggle).toBeChecked();
    expect(
      await page.evaluate(() => localStorage.getItem("study.autoSave")),
    ).toBe("on");
    await page.goto("/#/");
    for (const place of [0, 1, 2]) {
      await expect(card(page, place)).toContainText("Saved for offline");
    }
  });
});
