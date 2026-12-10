import { expect, test, type Page } from "@playwright/test";
import { mockApi, type ApiControl } from "./support/api";
import { button, homeTopics, option, title } from "./support/drive";
import { readOutbox, readSession } from "./support/idb";
import { homeCatalog, topicCatalog } from "./support/topics";

/**
 * Discard on Home (`#/`), at iPhone size, where "Design patterns" (1 of 2 done: the quiz is
 * done, the deck is not) is in the main list. Discard asks to confirm in the row, then resets
 * the topic with `POST /api/topics/reset`, which the mock does as the site does.
 */

const discardOf = (page: Page, topic: string) =>
  page.getByRole("button", { name: `Discard ${topic}` });
const question = (page: Page, topic: string) =>
  page.getByRole("group", { name: `Discard ${topic}?` });
const confirmIn = (page: Page, topic: string) =>
  question(page, topic).getByRole("button", { name: "Discard", exact: true });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
});

/**
 * Starts the deck of "Design patterns", so that a session of it is in progress, and goes Home.
 * It waits until the deck has reported its first slide and the session has saved it, so that
 * a `progress` event always waits in the outbox when Home opens: without that wait, whether it
 * was there depended on how fast the frame loaded.
 */
async function openDeckThenHome(page: Page) {
  await page.goto("/#/start/observer-deck");
  await expect(title(page)).toHaveText("The Observer pattern");
  await expect
    .poll(async () => (await readSession(page))?.state.progress)
    .toEqual({ at: 1, of: 3 });
  await page.goto("/#/");
  await expect(homeTopics(page).first()).toContainText("Design patterns");
}

test.describe("Discard", () => {
  test("on a desktop, the question stays inside its tile and does not cover the next one", async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const catalog = homeCatalog();
    // Both topics in progress are desktop topics: two tiles side by side.
    for (const entry of catalog.topics?.topics ?? []) {
      entry.topic.screen = "desktop";
    }
    await mockApi(context, catalog);
    await page.goto("/");
    await expect(homeTopics(page)).toHaveCount(2);
    await discardOf(page, "Design patterns").click();
    const tile = homeTopics(page).filter({ hasText: "Design patterns" });
    const next = homeTopics(page).filter({ hasText: "The sandbox" });
    const box = await question(page, "Design patterns").boundingBox();
    const inside = await tile.boundingBox();
    const beside = await next.boundingBox();
    if (box === null || inside === null || beside === null) {
      throw new Error("a box is missing");
    }
    expect(box.x).toBeGreaterThanOrEqual(inside.x);
    expect(box.y).toBeGreaterThanOrEqual(inside.y);
    expect(box.x + box.width).toBeLessThanOrEqual(inside.x + inside.width);
    expect(box.y + box.height).toBeLessThanOrEqual(inside.y + inside.height);
    const overlaps =
      box.x < beside.x + beside.width &&
      beside.x < box.x + box.width &&
      box.y < beside.y + beside.height &&
      beside.y < box.y + box.height;
    expect(overlaps).toBe(false);
  });

  test("Escape closes the question as Keep does, and the focus goes to what a failed Discard says", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context, topicCatalog());
    api.resetStatus = 503;
    await page.goto("/");
    await discardOf(page, "Design patterns").click();
    await expect(question(page, "Design patterns")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(question(page, "Design patterns")).toHaveCount(0);
    await expect(discardOf(page, "Design patterns")).toBeFocused();
    expect(api.resets).toEqual([]);
    await discardOf(page, "Design patterns").click();
    await confirmIn(page, "Design patterns").click();
    await expect(page.getByRole("alert")).toContainText("(503)");
    await expect(page.getByRole("alert")).toBeFocused();
  });

  test("asks first; Keep changes nothing and gives the focus back to Discard", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context, topicCatalog());
    await page.goto("/");
    await discardOf(page, "Design patterns").click();
    await expect(question(page, "Design patterns")).toBeFocused();
    await expect(question(page, "Design patterns")).toContainText(
      "Discard Design patterns? Its progress starts again from 0 on every device. Answers already sent stay.",
    );
    await question(page, "Design patterns")
      .getByRole("button", { name: "Keep" })
      .click();
    await expect(question(page, "Design patterns")).toHaveCount(0);
    await expect(discardOf(page, "Design patterns")).toBeFocused();
    await expect(homeTopics(page)).toHaveText([/Design patterns.*1 of 2 done/]);
    expect(api.resets).toEqual([]);
  });

  test("resets the topic: it leaves Home, and the Library shows 0 of 2 after a reload", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context, topicCatalog());
    await page.goto("/");
    await discardOf(page, "Design patterns").click();
    await confirmIn(page, "Design patterns").click();
    await expect(page.getByRole("status")).toHaveText(
      "Design patterns was discarded: it starts again from 0.",
    );
    await expect(homeTopics(page)).toHaveCount(0);
    await expect(page.getByText("Nothing in progress.")).toBeVisible();
    // The question is gone with its row: the focus is on what Discard says.
    await expect(page.getByRole("status")).toBeFocused();
    expect(api.resets).toEqual(["patterns"]);
    const post = api.seen.find((r) => r.path === "/api/topics/reset");
    expect(post?.method).toBe("POST");
    expect(post?.headers["content-type"]).toBe("application/json");
    expect(post?.headers["x-amz-content-sha256"]).toMatch(/^[0-9a-f]{64}$/);

    await page.goto("/#/library");
    await page.reload();
    await expect(
      page.getByRole("list", { name: "Topics" }).locator(".shelf__item"),
    ).toContainText([/Design patterns.*0 of 2 done.*new/]);
  });

  test("while a session of that topic is open, clears it and frees Resume on the other topics", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context, homeCatalog());
    // The site stores the deck's `progress`, which waits in the outbox, so Discard sends it
    // before the reset. Left to the dev server (a 404) it is not sent, and Discard rightly says
    // that answers not sent yet may count (an alert, not a status).
    api.eventsStatus = 200;
    await openDeckThenHome(page);
    await page.locator("details.fold summary").click();
    await expect(
      page.getByRole("button", { name: "Resume The sandbox" }),
    ).toBeDisabled();
    await discardOf(page, "Design patterns").click();
    await confirmIn(page, "Design patterns").click();
    await expect(page.getByRole("status")).toHaveText(
      "Design patterns was discarded: it starts again from 0.",
    );
    expect(api.stored).toContainEqual({
      type: "progress",
      item: "observer-deck",
    });
    await expect.poll(() => readSession(page)).toBeNull();
    // The topics load again: Design patterns is new now, and the fold is drawn anew, closed.
    const fold = page.locator("details.fold summary");
    await expect(fold).toHaveText("Desktop topics (1)");
    await expect(homeTopics(page)).toHaveCount(0);
    await fold.click();
    await expect(
      page.getByRole("link", { name: "Resume The sandbox" }),
    ).toHaveAttribute("href", "#/start/hostile-page");
  });

  test("while the reset waits, Resume cannot be tapped, and a session started meanwhile survives the answer", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context, topicCatalog());
    api.resetDelayMs = 3000;
    await page.goto("/");
    await discardOf(page, "Design patterns").click();
    const answered = page.waitForResponse(/\/api\/topics\/reset$/);
    await confirmIn(page, "Design patterns").click();
    await expect(
      page.getByRole("button", { name: "Resume Design patterns" }),
    ).toBeDisabled();
    // A session of the topic starts another way while the reset waits (the Library, a tab).
    await page.goto("/#/start/observer-deck");
    await expect(title(page)).toHaveText("The Observer pattern");
    await answered;
    // What the app does with the answer takes a moment; it must not clear this session.
    await page.waitForTimeout(500);
    await page.reload();
    await expect(page).toHaveURL(/#\/session$/);
    await expect(title(page)).toHaveText("The Observer pattern");
    expect(await readSession(page)).not.toBeNull();
  });

  test("tapped twice sends one reset", async ({ page, context }) => {
    const api = await mockApi(context, topicCatalog());
    api.resetDelayMs = 500;
    await page.goto("/");
    await discardOf(page, "Design patterns").click();
    await confirmIn(page, "Design patterns").evaluate((button) => {
      (button as HTMLButtonElement).click();
      (button as HTMLButtonElement).click();
    });
    await expect(page.getByRole("status")).toContainText("was discarded");
    expect(api.resets).toEqual(["patterns"]);
  });

  test("offline, says it needs signal, and asks and calls nothing", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context, topicCatalog());
    await page.goto("/");
    await expect(homeTopics(page).first()).toContainText("Design patterns");
    await context.setOffline(true);
    await discardOf(page, "Design patterns").click();
    await expect(page.getByRole("alert")).toHaveText(
      "Discard needs signal. Nothing was changed: try again when the phone is online.",
    );
    await expect(question(page, "Design patterns")).toHaveCount(0);
    expect(api.resets).toEqual([]);
    await context.setOffline(false);
  });
});

/**
 * `topicCatalog`, with "A loose quiz" in "Design patterns" too: 1 of 3 done. The site stores
 * events only when the test says so (`eventsStatus`).
 */
function withLooseQuiz() {
  const catalog = topicCatalog();
  const patterns = catalog.topics?.topics.find(
    (t) => t.topic.id === "patterns",
  );
  patterns?.topic.phases.push({ title: "Loose", items: ["loose-quiz"] });
  return catalog;
}

/** Finishes "A loose quiz" while the site refuses events, so its `done` waits in the outbox. */
async function finishWithDoneWaiting(page: Page, api: ApiControl) {
  api.eventsStatus = 503;
  await page.goto("/#/start/loose-quiz");
  await option(page, "The observers").click();
  await button(page, /^Next/).click();
  await option(page, "It deletes the subject").click();
  await button(page, /^Finish/).click();
  await expect(title(page)).toContainText("Done");
  await button(page, "Home").click();
  // The done waits, and counts on this phone: 2 of 3.
  await expect(homeTopics(page)).toHaveText([/Design patterns.*2 of 3 done/]);
  expect((await readOutbox(page)).some((e) => e.type === "done")).toBe(true);
}

test.describe("Discard, with a done still in the outbox", () => {
  test("sends it first, so the reset leaves the topic at 0", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context, withLooseQuiz());
    await finishWithDoneWaiting(page, api);
    api.eventsStatus = 200;
    await discardOf(page, "Design patterns").click();
    await confirmIn(page, "Design patterns").click();
    await expect(page.getByRole("status")).toHaveText(
      "Design patterns was discarded: it starts again from 0.",
    );
    await expect(homeTopics(page)).toHaveCount(0);
    expect(api.stored).toContainEqual({ type: "done", item: "loose-quiz" });
    await expect.poll(() => readOutbox(page)).toEqual([]);
    await page.goto("/#/library");
    await page.reload();
    await expect(
      page.getByRole("list", { name: "Topics" }).locator(".shelf__item"),
    ).toContainText([/Design patterns.*0 of 3 done/]);
  });

  test("when it cannot be sent, still resets, and says it will count when it arrives", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context, withLooseQuiz());
    await finishWithDoneWaiting(page, api);
    await discardOf(page, "Design patterns").click();
    await confirmIn(page, "Design patterns").click();
    await expect(page.getByRole("alert")).toHaveText(
      "Design patterns was discarded. Answers on this phone that are not sent yet will count when they arrive, so it may not show 0.",
    );
    expect(api.resets).toEqual(["patterns"]);
    // Reset on the server; the done that waits still counts on this phone.
    await expect(homeTopics(page)).toHaveText([/Design patterns.*1 of 3 done/]);
    expect(api.stored).toEqual([]);
  });
});

test.describe("Discard, when the reset fails, changes nothing and says why", () => {
  const failures: [string, (api: ApiControl) => void, string][] = [
    [
      "a 503",
      (api) => {
        api.resetStatus = 503;
      },
      "Discard did not work: the server could not be reached just now (503). Nothing was changed: try again in a moment.",
    ],
    [
      "a network error",
      (api) => {
        api.resetAbort = true;
      },
      "Discard did not work: there is no connection. Nothing was changed on this phone: try again when it has signal.",
    ],
    [
      "a 409 for too many items",
      (api) => {
        const patterns = api.catalog.topics?.topics.find(
          (t) => t.topic.id === "patterns",
        );
        const retired = Array.from(
          { length: 32 },
          (_, n) => `retired-${String(n)}`,
        );
        patterns?.topic.phases.push({ title: "Retired", items: retired });
      },
      "Design patterns has 35 items, and Discard can reset at most 33. Nothing was changed.",
    ],
  ];

  for (const [name, fail, words] of failures) {
    test(`${name}: the topic and the session in progress stay`, async ({
      page,
      context,
    }) => {
      const api = await mockApi(context, topicCatalog());
      // Before Home loads: the phone counts the items of the topic as the server does.
      fail(api);
      await openDeckThenHome(page);
      await discardOf(page, "Design patterns").click();
      await confirmIn(page, "Design patterns").click();
      await expect(page.getByRole("alert")).toHaveText(words);
      await expect(homeTopics(page)).toHaveText([
        /Design patterns.*1 of 2 done/,
      ]);
      await expect(
        page.getByRole("link", { name: "Resume Design patterns" }),
      ).toHaveAttribute("href", "#/session");
      expect(await readSession(page)).not.toBeNull();
      expect(api.resets).toEqual(["patterns"]);
    });
  }

  test("a 404: the topic is gone, says so, and leaves Home", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context, topicCatalog());
    await page.goto("/");
    await expect(homeTopics(page).first()).toContainText("Design patterns");
    // The topic is retired on the server after Home loaded.
    const topics = api.catalog.topics?.topics ?? [];
    api.catalog.topics = {
      topics: topics.filter((t) => t.topic.id !== "patterns"),
    };
    await discardOf(page, "Design patterns").click();
    await confirmIn(page, "Design patterns").click();
    await expect(page.getByRole("alert")).toHaveText(
      "Design patterns is no longer in the Library, so there was nothing to discard.",
    );
    await expect(homeTopics(page)).toHaveCount(0);
  });

  test("a 403 asks to sign in", async ({ page, context }) => {
    const api = await mockApi(context, topicCatalog());
    api.resetStatus = 403;
    await page.goto("/");
    await discardOf(page, "Design patterns").click();
    await confirmIn(page, "Design patterns").click();
    const alert = page.getByRole("alert");
    await expect(alert).toContainText("you are signed out");
    await expect(alert.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/login.html",
    );
    await expect(homeTopics(page)).toHaveText([/Design patterns.*1 of 2 done/]);
  });
});
