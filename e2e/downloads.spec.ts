import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./support/api";
import { button, option, playDeck, title } from "./support/drive";
import { readOutboxRaw, readSavedIds, readSession } from "./support/idb";
import { topicCatalog } from "./support/topics";

/**
 * Download and Remove on the items of the topic page and of the Library, at iPhone and desktop
 * size. The catalog is `topicCatalog`: "Design patterns" has the Strategy quiz and the Observer
 * deck; "A loose quiz" is in no topic, so the Library lists it under Other.
 */

const row = (page: Page, id: string) => page.locator(`[data-item="${id}"]`);
const download = (page: Page, title: string) =>
  page.getByRole("button", { name: `Download ${title} for offline` });
const remove = (page: Page, title: string) =>
  page.getByRole("button", { name: `Remove ${title} from this phone` });
const words = (page: Page, id: string) =>
  row(page, id).locator(".offline-badge__text");

const DECK = "The Observer pattern";
const QUIZ = "A loose quiz";

test.describe("Download and Remove on the topic page", () => {
  test("every item shows its status, Download saves one, and the next round keeps it", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/topic/patterns");
    // Nothing is saved by itself: both items offer Download.
    await expect(download(page, DECK)).toBeVisible();
    await expect(download(page, "Strategy quiz")).toBeVisible();
    expect(await readSavedIds(page)).toEqual([]);

    await download(page, DECK).click();
    await expect(words(page, "observer-deck")).toHaveText("Saved for offline");
    await expect(remove(page, DECK)).toBeVisible();
    await expect(download(page, DECK)).toHaveCount(0);
    await expect(download(page, "Strategy quiz")).toBeVisible();
    expect(await readSavedIds(page)).toEqual(["observer-deck"]);

    // A new open is a new sync round: the download is still there, and not downloaded again.
    await page.reload();
    await expect(words(page, "observer-deck")).toHaveText("Saved for offline");
    expect(await readSavedIds(page)).toEqual(["observer-deck"]);
  });

  test("Remove takes the item off the phone, and the next round does not download it again", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context, topicCatalog());
    await page.goto("/#/topic/patterns");
    await download(page, DECK).click();
    await expect(remove(page, DECK)).toBeVisible();
    await remove(page, DECK).click();
    await expect(download(page, DECK)).toBeVisible();
    await expect(words(page, "observer-deck")).toHaveCount(0);
    expect(await readSavedIds(page)).toEqual([]);

    const entries = () =>
      api.seen.filter((r) => r.path.startsWith("/items/")).length;
    const before = entries();
    await page.reload();
    await expect(download(page, DECK)).toBeVisible();
    expect(await readSavedIds(page)).toEqual([]);
    expect(entries()).toBe(before);
  });

  test("a phone with no room says so, offers Download again, and saves nothing", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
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
    await page.goto("/#/topic/patterns");
    await download(page, DECK).click();
    await expect(words(page, "observer-deck")).toHaveText(
      "Not saved: phone storage is full",
    );
    await expect(download(page, DECK)).toBeVisible();
    expect(await readSavedIds(page)).toEqual([]);
    // The session still plays, from the network.
    await playDeck(page, { deck: 0, check: [0, 1, 0] });
  });

  test("a download that fails halfway says so, leaves nothing saved, and works when tried again", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context, topicCatalog());
    await page.goto("/#/topic/patterns");
    await expect(download(page, DECK)).toBeVisible();
    api.failEntry = 1;
    await download(page, DECK).click();
    await expect(words(page, "observer-deck")).toHaveText(
      "Not saved: the download failed",
    );
    expect(await readSavedIds(page)).toEqual([]);
    await download(page, DECK).click();
    await expect(words(page, "observer-deck")).toHaveText("Saved for offline");
    expect(await readSavedIds(page)).toEqual(["observer-deck"]);
  });

  test("Remove on the item of a session in progress keeps its file, and it says so", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/start/observer-deck");
    await expect(page.locator("iframe.item-frame")).toBeVisible();
    await page.goto("/#/topic/patterns");
    await download(page, DECK).click();
    await expect(remove(page, DECK)).toBeVisible();
    await remove(page, DECK).click();
    await expect(words(page, "observer-deck")).toHaveText(
      "Kept while its session is open",
    );
    expect(await readSavedIds(page)).toEqual(["observer-deck"]);
    expect((await readSession(page))?.state.step).toBe("main");
  });
});

test.describe("Download and Remove in the Library", () => {
  test("an item of Other can be downloaded and removed, a quiz with no file too", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/library");
    await expect(download(page, QUIZ)).toBeVisible();
    await download(page, QUIZ).click();
    await expect(words(page, "loose-quiz")).toHaveText("Saved for offline");
    // A quiz has no file: it is saved when it is among the downloads.
    expect(await readSavedIds(page)).toEqual([]);
    await page.reload();
    await expect(words(page, "loose-quiz")).toHaveText("Saved for offline");
    await remove(page, QUIZ).click();
    await expect(download(page, QUIZ)).toBeVisible();
    await page.reload();
    await expect(download(page, QUIZ)).toBeVisible();
  });

  test("Remove never touches the answers that wait to be sent", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context, topicCatalog());
    // The site refuses every post, so that the answers stay in the outbox.
    api.eventsStatus = 503;
    await page.goto("/#/library");
    await download(page, QUIZ).click();
    await expect(remove(page, QUIZ)).toBeVisible();
    await page.goto("/#/start/loose-quiz");
    await option(page, "The observers").click();
    await button(page, /^Next/).click();
    await option(page, "It deletes the subject").click();
    await button(page, /^Finish/).click();
    await expect(title(page)).toContainText("Done");
    await expect
      .poll(async () => (await readOutboxRaw(page)).length)
      .toBeGreaterThan(0);
    const waiting = await readOutboxRaw(page);
    await page.goto("/#/library");
    await remove(page, QUIZ).click();
    // Its session is the current one, finished and left on its done screen: its place is kept.
    await expect(words(page, "loose-quiz")).toHaveText(
      "Kept while its session is open",
    );
    expect(await readOutboxRaw(page)).toEqual(waiting);
  });
});

test.describe("Remove all saved items on Settings", () => {
  test("takes every saved item off the phone, and keeps the answers that wait", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context, topicCatalog());
    api.eventsStatus = 503;
    await page.goto("/#/topic/patterns");
    await download(page, DECK).click();
    await expect(remove(page, DECK)).toBeVisible();
    await page.goto("/#/library");
    await download(page, QUIZ).click();
    await expect(remove(page, QUIZ)).toBeVisible();
    expect(await readSavedIds(page)).toEqual(["observer-deck"]);
    // An answer that waits to be sent.
    await page.goto("/#/start/loose-quiz");
    await option(page, "The observers").click();
    await button(page, /^Next/).click();
    await option(page, "It deletes the subject").click();
    await button(page, /^Finish/).click();
    await expect(title(page)).toContainText("Done");
    await expect
      .poll(async () => (await readOutboxRaw(page)).length)
      .toBeGreaterThan(0);
    const waiting = await readOutboxRaw(page);

    await page.goto("/#/settings");
    const removeAll = page.getByRole("button", {
      name: "Remove all saved items",
    });
    await expect(removeAll).toBeVisible();
    await removeAll.click();
    await expect(page.getByRole("status")).toContainText(
      "Every saved item was removed from this phone",
    );
    expect(await readSavedIds(page)).toEqual([]);
    expect(await readOutboxRaw(page)).toEqual(waiting);

    await page.goto("/#/topic/patterns");
    await expect(download(page, DECK)).toBeVisible();
  });

  test("says that the file of the session in progress stays, and the other items go", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/start/observer-deck");
    await expect(page.locator("iframe.item-frame")).toBeVisible();
    await page.goto("/#/topic/patterns");
    await download(page, DECK).click();
    await expect(remove(page, DECK)).toBeVisible();
    await page.goto("/#/library");
    await download(page, QUIZ).click();
    await expect(remove(page, QUIZ)).toBeVisible();
    await page.goto("/#/settings");
    await page.getByRole("button", { name: "Remove all saved items" }).click();
    await expect(page.getByRole("status")).toContainText(
      "except one that is kept while its session is open",
    );
    expect(await readSavedIds(page)).toEqual(["observer-deck"]);
    expect((await readSession(page))?.state.step).toBe("main");
  });

  test("says so when the phone will not delete, and leaves the item downloaded", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.addInitScript(() => {
      const proto = IDBObjectStore.prototype;
      const real = Object.getOwnPropertyDescriptor(proto, "delete")?.value as (
        this: IDBObjectStore,
        ...args: Parameters<typeof proto.delete>
      ) => IDBRequest<undefined>;
      IDBObjectStore.prototype.delete = function (
        this: IDBObjectStore,
        ...args: Parameters<typeof proto.delete>
      ) {
        if (this.name === "saved") {
          throw new DOMException("The disk failed.", "UnknownError");
        }
        return real.apply(this, args);
      };
    });
    await page.goto("/#/topic/patterns");
    await download(page, DECK).click();
    await expect(remove(page, DECK)).toBeVisible();
    await page.goto("/#/settings");
    await page.getByRole("button", { name: "Remove all saved items" }).click();
    await expect(page.getByRole("alert")).toContainText(
      "Could not remove every saved item",
    );
    expect(await readSavedIds(page)).toEqual(["observer-deck"]);
    await page.goto("/#/topic/patterns");
    // The item says that it could not be removed, and can be removed again.
    await expect(words(page, "observer-deck")).toHaveText(
      "Could not remove: try again",
    );
    await expect(remove(page, DECK)).toBeVisible();
  });
});

test.describe("Saved on this device on Home", () => {
  const fold = (page: Page) =>
    page.locator("details.fold", { hasText: "Saved on this device" });

  test("is not there until something was downloaded", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/");
    // Home has loaded, and a round has run.
    await expect(page.getByText("Loading…")).toHaveCount(0);
    await expect(page.locator(".sync-status")).toContainText("Synced");
    await expect(fold(page)).toHaveCount(0);
  });

  test("is folded, lists the downloaded items, and Remove takes one off the phone", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/topic/patterns");
    await download(page, DECK).click();
    await expect(remove(page, DECK)).toBeVisible();
    await page.goto("/#/library");
    await download(page, QUIZ).click();
    await expect(remove(page, QUIZ)).toBeVisible();

    await page.goto("/#/");
    const saved = fold(page);
    await expect(saved.locator("summary")).toHaveText(
      "Saved on this device (2)",
    );
    // Folded: the items are not shown until it is opened.
    await expect(saved).not.toHaveAttribute("open", "");
    await expect(saved.locator("[data-saved]").first()).toBeHidden();
    await saved.locator("summary").click();
    await expect(saved.locator("[data-saved]")).toHaveText([
      new RegExp(`${DECK}.*Saved for offline`),
      new RegExp(`${QUIZ}.*Saved for offline`),
    ]);

    await remove(page, DECK).click();
    await expect(saved.locator("summary")).toHaveText(
      "Saved on this device (1)",
    );
    await expect(saved.locator("[data-saved]")).toHaveCount(1);
    expect(await readSavedIds(page)).toEqual([]);

    // The last one goes: the list is gone.
    await remove(page, QUIZ).click();
    await expect(fold(page)).toHaveCount(0);
  });
});
