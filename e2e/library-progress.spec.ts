import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./support/api";
import { button, option, title } from "./support/drive";

const shelf = (page: Page, track: string) =>
  page.getByRole("region", { name: track }).locator(".shelf__item");

/** Plays the quiz to its done screen: the first question right, the second wrong. */
async function playQuiz(page: Page) {
  await page.goto("/#/start/strategy-quiz");
  await option(page, "The observers").click();
  await button(page, /^Next/).click();
  await option(page, "It deletes the subject").click();
  await button(page, /^Finish/).click();
  await expect(title(page)).toContainText("Done");
}

test.describe("the library", () => {
  test("groups the live items by track, oldest first, and marks each new", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/library");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Library");
    await expect(page.getByRole("region").locator(".track__name")).toHaveText([
      "My track",
      "Tests",
    ]);
    const mine = shelf(page, "My track");
    await expect(mine).toHaveCount(3);
    await expect(mine.nth(0)).toContainText("Strategy quiz");
    await expect(mine.nth(1)).toContainText("The Observer pattern");
    await expect(mine.nth(2)).toContainText("The median voter");
    await expect(shelf(page, "Tests")).toHaveCount(1);
    for (const item of await mine.all()) {
      await expect(item).toContainText("new");
    }
  });

  test("marks an item done after a session, and Start opens it", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await playQuiz(page);
    await page.goto("/#/library");
    const mine = shelf(page, "My track");
    await expect(mine.nth(0)).toContainText("done");
    await expect(mine.nth(1)).toContainText("new");
    await expect(
      mine.nth(1).getByRole("link", { name: /^Start/ }),
    ).toHaveAttribute("href", "#/start/observer-deck");
    await mine
      .nth(1)
      .getByRole("link", { name: /^Start/ })
      .click();
    await expect(page).toHaveURL(/#\/(start\/observer-deck|session)$/);
    await expect(title(page)).toHaveText("The Observer pattern");
  });

  test("shows Retry when the items fail", async ({ page, context }) => {
    const api = await mockApi(context);
    api.itemsStatus = 500;
    await page.goto("/#/library");
    await expect(
      page.getByRole("alert").getByRole("button", { name: "Retry" }),
    ).toBeVisible();
  });
});

test.describe("progress", () => {
  test("says nothing yet with no history", async ({ page, context }) => {
    await mockApi(context);
    await page.goto("/#/progress");
    await expect(page.getByText("Nothing yet")).toBeVisible();
    await expect(page.getByText("on this phone")).toBeVisible();
  });

  test("shows the counts and the scores after one session", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await playQuiz(page);
    await page.goto("/#/progress");
    await expect(page.getByText("1 session")).toBeVisible();
    await expect(page.getByText("on this phone")).toBeVisible();
    await expect(
      page.getByRole("list", { name: "Tracks" }).getByRole("listitem").first(),
    ).toContainText("1 of 3 done");
    const recent = page
      .getByRole("list", { name: "Recent sessions" })
      .getByRole("listitem");
    await expect(recent).toHaveCount(1);
    await expect(recent.first()).toContainText("Strategy quiz");
    await expect(recent.first()).toContainText("main 1 of 2");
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
