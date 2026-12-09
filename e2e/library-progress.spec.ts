import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./support/api";
import {
  clearOutbox,
  RESET_LATER,
  RESET_LONG_AGO,
  served,
  serveTopics,
} from "./support/progress-fixture";
import { button, option, title } from "./support/drive";

/** Plays the quiz to its done screen: the first question right, the second wrong. */
async function playQuiz(page: Page) {
  await page.goto("/#/start/strategy-quiz");
  await option(page, "The observers").click();
  await button(page, /^Next/).click();
  await option(page, "It deletes the subject").click();
  await button(page, /^Finish/).click();
  await expect(title(page)).toContainText("Done");
}

test.describe("progress", () => {
  const topics = (page: Page) => page.getByRole("list", { name: "Topics" });
  const recent = (page: Page) =>
    page.getByRole("list", { name: "Recent sessions" }).getByRole("listitem");

  test("shows done and total from the server, with no session on this phone", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context);
    serveTopics(api, [served("observer-deck", true, RESET_LONG_AGO)]);
    await page.goto("/#/progress");
    const rows = topics(page).getByRole("listitem");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText("Design patterns");
    await expect(rows.nth(0)).toContainText("1 of 2 done");
    await expect(rows.nth(1)).toContainText("Other");
    await expect(rows.nth(1)).toContainText("0 of 2 done");
    await expect(page.getByText("Nothing yet")).toBeVisible();
    await expect(recent(page)).toHaveCount(0);
    await expect(page.getByText("from this phone")).toBeVisible();
  });

  test("shows the counts and the scores after one session", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context);
    serveTopics(api, []);
    await playQuiz(page);
    await page.goto("/#/progress");
    await expect(page.getByText("1 session")).toBeVisible();
    // The server has no done yet: the one that waits in this phone's outbox counts.
    await expect(topics(page).getByRole("listitem").first()).toContainText(
      "1 of 2 done",
    );
    await expect(recent(page)).toHaveCount(1);
    await expect(recent(page).first()).toContainText("Strategy quiz");
    await expect(recent(page).first()).toContainText("main 1 of 2");
  });

  test("starts a reset topic again: the server's count, and no score from before the reset", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context);
    serveTopics(api, [served("strategy-quiz", false, RESET_LATER)]);
    await playQuiz(page);
    await clearOutbox(page);
    await page.goto("/#/progress");
    await expect(topics(page).getByRole("listitem").first()).toContainText(
      "0 of 2 done",
    );
    await expect(page.getByText("Nothing yet")).toBeVisible();
    await expect(recent(page)).toHaveCount(0);
  });

  test("keeps the scores of a session after the reset", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context);
    serveTopics(api, [served("strategy-quiz", true, RESET_LONG_AGO)]);
    await playQuiz(page);
    await clearOutbox(page);
    await page.goto("/#/progress");
    await expect(topics(page).getByRole("listitem").first()).toContainText(
      "1 of 2 done",
    );
    await expect(page.getByText("1 session")).toBeVisible();
    await expect(recent(page).first()).toContainText("main 1 of 2");
  });

  test("says there is no topic for an empty catalog", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context);
    api.catalog.index = { items: [] };
    await page.goto("/#/progress");
    await expect(page.getByText("No topics yet")).toBeVisible();
    await expect(topics(page)).toHaveCount(0);
    await expect(page.getByText("Nothing yet")).toBeVisible();
  });

  for (const route of [
    "itemsStatus",
    "topicsStatus",
    "progressStatus",
  ] as const) {
    test(`shows the failed state, not a crash, when ${route} fails, and Retry loads again`, async ({
      page,
      context,
    }) => {
      const api = await mockApi(context);
      serveTopics(api, []);
      api[route] = 503;
      await page.goto("/#/progress");
      const alert = page.getByRole("alert");
      await expect(alert).toBeVisible();
      await expect(topics(page)).toHaveCount(0);
      await expect(page.getByText("Nothing yet")).toHaveCount(0);
      api[route] = 200;
      await alert.getByRole("button", { name: "Retry" }).click();
      await expect(topics(page)).toBeVisible();
      await expect(alert).toHaveCount(0);
    });
  }

  test("offline with a copy shows it and says it is the copy; with none it shows the failure", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context);
    serveTopics(api, [served("observer-deck", true, RESET_LONG_AGO)]);
    // Signed out: the copy answers, as it does with no network. Nothing is saved yet.
    api.progressStatus = 403;
    await page.goto("/#/progress");
    await expect(page.getByRole("alert")).toContainText("Sign in");
    await expect(page.getByText("last copy")).toHaveCount(0);

    api.progressStatus = 200;
    await page.reload();
    await expect(topics(page).getByRole("listitem").first()).toContainText(
      "1 of 2 done",
    );
    await expect(page.getByText("last copy")).toHaveCount(0);

    api.progressStatus = 403;
    await page.reload();
    await expect(topics(page).getByRole("listitem").first()).toContainText(
      "1 of 2 done",
    );
    await expect(page.getByText("last copy")).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("has the tab bar, with Progress current", async ({ page, context }) => {
    await mockApi(context);
    await page.goto("/#/progress");
    const tabs = page.getByRole("navigation", { name: "Tabs" });
    await expect(tabs.getByRole("link", { name: "Progress" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await tabs.getByRole("link", { name: "Library" }).click();
    await expect(page).toHaveURL(/#\/library$/);
  });
});
