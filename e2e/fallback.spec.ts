import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./support/api";
import { fallbackCatalog } from "./support/catalog";
import { button, feedCards, option, title } from "./support/drive";

/** The titles of the cards of the feed, in order. */
async function cardTitles(page: Page): Promise<string[]> {
  return feedCards(page).getByRole("heading").allTextContents();
}

/** Plays a quiz session that has been started, with the answers in `wrong` (by question) wrong. */
async function playQuiz(page: Page, wrong: string[] = []) {
  for (;;) {
    if ((await title(page).innerText()).includes("Done")) return;
    const question = page.locator("[data-question]").first();
    await expect(question).toBeVisible();
    const q = (await question.getAttribute("data-question")) ?? "";
    const isWarmup = (await title(page).innerText()) === "Warm-up";
    await option(page, /./)
      .nth(wrong.includes(q) && !isWarmup ? 1 : 0)
      .click();
    await button(page, /^(Next|Start|Finish)/).click();
  }
}

test.describe("the app's own cards", () => {
  test("come in the order of the fallback, each saying picked by the app", async ({
    page,
    context,
  }) => {
    await mockApi(context, fallbackCatalog());
    await page.goto("/");
    await expect
      .poll(() => cardTitles(page))
      .toEqual(["Track A part 1", "Track B part 1", "Track A part 2"]);
    for (const card of await feedCards(page).all()) {
      await expect(card).toContainText("picked by the app");
    }
  });

  test("put the next part of a started track first", async ({
    page,
    context,
  }) => {
    await mockApi(context, fallbackCatalog());
    await page.goto("/#/start/a-1");
    await playQuiz(page, ["q-1"]);
    await button(page, "Today").click();
    await expect
      .poll(() => cardTitles(page))
      .toEqual(["Track A part 2", "Track B part 1"]);
  });

  test("take the warm-up from the finished item, the miss first, never from the item itself", async ({
    page,
    context,
  }) => {
    await mockApi(context, fallbackCatalog());
    await page.goto("/#/start/a-1");
    // q-1 wrong, q-2 right.
    await option(page, /./).nth(1).click();
    await button(page, /^Next/).click();
    await option(page, /./).nth(0).click();
    await button(page, /^Finish/).click();
    await expect(title(page)).toContainText("Done");
    await button(page, "Today").click();
    await feedCards(page)
      .filter({ hasText: "Track A part 2" })
      .getByRole("link", { name: /^Start/ })
      .click();
    await expect(title(page)).toHaveText("Warm-up");
    await expect(page.locator(".topbar__side")).toContainText("1 of 2");
    await expect(page.locator(".question__from")).toHaveText(
      "From: Track A part 1",
    );
    await expect(page.locator('[data-question="q-1"]')).toBeVisible();
    await option(page, /./).nth(0).click();
    await button(page, /^Next/).click();
    await expect(page.locator(".question__from")).toHaveText(
      "From: Track A part 1",
    );
    await expect(page.locator('[data-question="q-2"]')).toBeVisible();
    await option(page, /./).nth(0).click();
    // Two warm-ups, none from a-2 itself: then the quiz.
    await button(page, /^Start/).click();
    await expect(title(page)).not.toHaveText("Warm-up");
    await expect(page.locator(".question__from")).toHaveCount(0);
  });

  test("give an item done before no warm-up, when its own questions are the only ones done", async ({
    page,
    context,
  }) => {
    await mockApi(context, fallbackCatalog());
    await page.goto("/#/start/a-1");
    await playQuiz(page);
    await page.goto("/#/library");
    await page.getByRole("link", { name: "Start Track A part 1" }).click();
    await expect(page).toHaveURL(/#\/session$/);
    await expect(title(page)).not.toHaveText("Warm-up");
    await expect(page.locator('[data-question="q-1"]')).toBeVisible();
    await expect(page.locator(".question__from")).toHaveCount(0);
  });

  test("follow Claude's list when it is used up", async ({ page, context }) => {
    await mockApi(context, fallbackCatalog({ claudeFeed: true }));
    await page.goto("/");
    await expect.poll(() => cardTitles(page)).toEqual(["Track A part 1"]);
    await expect(feedCards(page).first()).toContainText("Start with A.");
    await feedCards(page)
      .first()
      .getByRole("link", { name: /^Start/ })
      .click();
    await playQuiz(page);
    await button(page, "Today").click();
    await expect
      .poll(() => cardTitles(page))
      .toEqual(["Track A part 2", "Track B part 1"]);
    for (const card of await feedCards(page).all()) {
      await expect(card).toContainText("picked by the app");
    }
  });

  test("end with a note and a link to the Library when every item is done", async ({
    page,
    context,
  }) => {
    await mockApi(context, fallbackCatalog());
    for (const id of ["a-1", "b-1", "a-2"]) {
      await page.goto(`/#/start/${id}`);
      await playQuiz(page);
      await button(page, "Today").click();
    }
    await expect(feedCards(page)).toHaveCount(0);
    await expect(page.getByText("Everything is done")).toBeVisible();
    await page.getByRole("link", { name: "Open the Library" }).click();
    await expect(page).toHaveURL(/#\/library$/);
  });
});
