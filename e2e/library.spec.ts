import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./support/api";
import { button, option, title } from "./support/drive";
import { readSession } from "./support/idb";
import { topicCatalog } from "./support/topics";

/**
 * The Library (`#/library`), at iPhone and desktop size. The catalog is `topicCatalog`: on a
 * phone "Design patterns" (1 of 2), "Voting" (finished) and "Old quizzes" (nothing to study)
 * show, and the desktop topic "The sandbox" is folded; on a desktop it is the other way round.
 * "A loose quiz" is in no topic.
 */

const desktop = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;
const topics = (page: Page) =>
  page.getByRole("list", { name: "Topics" }).locator(".shelf__item");
const fold = (page: Page) => page.locator("details.fold");
const folded = (page: Page) => fold(page).locator(".shelf__item");
const other = (page: Page) =>
  page.getByRole("region", { name: "Other" }).locator(".shelf__item");

/** Plays the quiz of the template to its done screen. */
async function playQuiz(page: Page, id: string) {
  await page.goto(`/#/start/${id}`);
  await option(page, "The observers").click();
  await button(page, /^Next/).click();
  await option(page, "It deletes the subject").click();
  await button(page, /^Finish/).click();
  await expect(title(page)).toContainText("Done");
}

test.describe("the library", () => {
  test("lists this screen's topics with done/total, finished last, and folds the other screen's", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/library");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Library");
    if (desktop(page)) {
      await expect(topics(page)).toHaveText([/The sandbox.*0 of 1 done.*new/]);
      await expect(fold(page).locator("summary")).toHaveText(
        "Phone topics (3)",
      );
    } else {
      await expect(topics(page)).toHaveText([
        /Design patterns.*1 of 2 done.*in progress/,
        /Voting.*1 of 1 done.*finished/,
        /Old quizzes.*No items to study/,
      ]);
      await expect(fold(page).locator("summary")).toHaveText(
        "Desktop topics (1)",
      );
    }
    await expect(fold(page)).not.toHaveAttribute("open");
    await expect(folded(page).first()).toBeHidden();
    await expect(page.getByText("Showing the last copy")).toHaveCount(0);
  });

  test("the fold shows a marker that turns when it opens, and its list has a name", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/library");
    const summary = fold(page).locator("summary");
    const marker = () =>
      summary.evaluate((el) => getComputedStyle(el, "::before").content);
    await expect(summary).toBeVisible();
    expect(await marker()).toContain("▸");
    await summary.click();
    await expect(fold(page)).toHaveAttribute("open");
    expect(await marker()).toContain("▾");
    const name = desktop(page) ? "Phone topics" : "Desktop topics";
    await expect(
      page.getByRole("list", { name, exact: true }).locator(".shelf__item"),
    ).toHaveCount(desktop(page) ? 3 : 1);
  });

  test("a folded topic can still be opened", async ({ page, context }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/library");
    await fold(page).locator("summary").click();
    const name = desktop(page) ? "Design patterns" : "The sandbox";
    await folded(page)
      .getByRole("link", { name: `Open ${name}` })
      .click();
    await expect(page).toHaveURL(
      desktop(page) ? /#\/topic\/patterns$/ : /#\/topic\/sandbox$/,
    );
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  });

  test("a topic opens, and its Continue starts an item", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/library");
    if (desktop(page)) await fold(page).locator("summary").click();
    await page.getByRole("link", { name: "Open Design patterns" }).click();
    await expect(page).toHaveURL(/#\/topic\/patterns$/);
    await page.getByRole("link", { name: /^Continue/ }).click();
    await expect(page).toHaveURL(/#\/session$/);
    await expect(title(page)).toHaveText("The Observer pattern");
  });

  test("the fold follows the window across the 1024 px breakpoint", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.setViewportSize({ width: 1023, height: 800 });
    await page.goto("/#/library");
    await expect(fold(page).locator("summary")).toHaveText(
      "Desktop topics (1)",
    );
    await page.setViewportSize({ width: 1024, height: 800 });
    await expect(fold(page).locator("summary")).toHaveText("Phone topics (3)");
    await expect(topics(page)).toHaveText([/The sandbox/]);
    await page.setViewportSize({ width: 1023, height: 800 });
    await expect(fold(page).locator("summary")).toHaveText(
      "Desktop topics (1)",
    );
  });

  test("puts the items in no topic under Other, and Start opens one", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/library");
    await expect(other(page)).toHaveText([/A loose quiz.*quiz.*new/]);
    await other(page).getByRole("link", { name: "Start A loose quiz" }).click();
    await expect(page).toHaveURL(/#\/session$/);
    await expect(title(page)).toHaveText("A loose quiz");
  });

  test("marks an item of Other done once its done waits in the outbox", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await playQuiz(page, "loose-quiz");
    await page.goto("/#/library");
    await expect(other(page)).toHaveText([/A loose quiz.*done/]);
  });

  test("an item of Other left in the middle is in progress, and Resume goes back to its place", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/start/loose-quiz");
    await option(page, "The observers").click();
    await button(page, /^Next/).click();
    await expect(page.locator(".topbar__side")).toContainText("2 of 2");
    // The second question is saved as the place before the Library reads it.
    await expect
      .poll(async () => (await readSession(page))?.state.index)
      .toBe(1);
    await page.goto("/#/library");
    await expect(other(page)).toHaveText([/A loose quiz.*in progress.*Resume/]);
    const resume = other(page).getByRole("link", {
      name: "Resume A loose quiz",
    });
    await expect(resume).toHaveAttribute("href", "#/session");
    await resume.click();
    await expect(title(page)).toHaveText("A loose quiz");
    await expect(page.locator(".topbar__side")).toContainText("2 of 2");
  });

  test("each Open, Start and the fold is at least 44 px high", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/library");
    await expect(other(page)).toHaveCount(1);
    const targets = [
      fold(page).locator("summary"),
      ...(await page.locator(".shelf__item a:visible").all()),
    ];
    for (const target of targets) {
      const box = await target.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
  });

  test("says that an empty Library is empty", async ({ page, context }) => {
    await mockApi(context, {
      items: [],
      index: { items: [] },
      feed: { version: 0, entries: [], lastFetchedAt: null },
    });
    await page.goto("/#/library");
    await expect(page.getByText("Nothing in the Library yet.")).toBeVisible();
    await expect(page.locator(".shelf__item")).toHaveCount(0);
    await expect(fold(page)).toHaveCount(0);
  });
});

test.describe("the library when the catalog fails", () => {
  test("says Loading… until the catalog comes", async ({ page, context }) => {
    await mockApi(context, topicCatalog());
    // The topics wait until the test lets them go, so that the first state can be seen.
    let release: (() => void) | undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/api\/topics$/, async (route) => {
      await held;
      await route.fallback();
    });
    await page.goto("/#/library");
    await expect(page.getByText("Loading…")).toBeVisible();
    release?.();
    await expect(topics(page).first()).toBeVisible();
    await expect(page.getByText("Loading…")).toHaveCount(0);
  });

  for (const [route, words] of [
    ["topics", "The list of topics: the server answered 503."],
    ["progress", "The progress: the server answered 503."],
    ["items", "The list of items: the server answered 503."],
  ] as const) {
    test(`a 503 on the ${route} shows its words and Retry, and no part of the Library`, async ({
      page,
      context,
    }) => {
      const api = await mockApi(context, topicCatalog());
      api[`${route}Status`] = 503;
      await page.goto("/#/library");
      const alert = page.getByRole("alert");
      await expect(alert).toContainText(words);
      await expect(page.locator(".shelf__item")).toHaveCount(0);
      await expect(fold(page)).toHaveCount(0);
      api[`${route}Status`] = 200;
      await alert.getByRole("button", { name: "Retry" }).click();
      await expect(other(page)).toHaveText([/A loose quiz/]);
      await expect(page.getByRole("alert")).toHaveCount(0);
    });
  }

  test("with no signal it shows the copy on the phone, and says so", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/library");
    await expect(other(page)).toHaveText([/A loose quiz/]);
    await context.route(/\/api\/(items|topics|progress)$/, (route) =>
      route.abort("internetdisconnected"),
    );
    await page.reload();
    await expect(other(page)).toHaveText([/A loose quiz/]);
    await expect(
      page.getByRole("status").filter({
        hasText:
          "Showing the last copy saved on this phone. The done counts may be out of date.",
      }),
    ).toBeVisible();
  });

  test("with no signal and no copy it says so, with Retry", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await context.route(/\/api\/(items|topics|progress)$/, (route) =>
      route.abort("internetdisconnected"),
    );
    await page.goto("/#/library");
    const alert = page.getByRole("alert");
    await expect(alert).toContainText("there is no connection");
    await expect(alert.getByRole("button", { name: "Retry" })).toBeVisible();
    await expect(page.locator(".shelf__item")).toHaveCount(0);
  });
});
