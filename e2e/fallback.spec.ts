import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./support/api";
import { fallbackCatalog } from "./support/catalog";
import { button, option, title } from "./support/drive";

/**
 * The app's own order (`feed/fallback.ts`), as Start next on the done screen offers it. Home
 * shows the topics in progress, not the feed: the order of its cards is tested in Vitest.
 */

/** Plays a quiz session that has been started, with the answers in `wrong` (by question) wrong. */
async function playQuiz(page: Page, wrong: string[] = []) {
  for (;;) {
    if ((await title(page).innerText()).includes("Done")) return;
    const question = page.locator("[data-question]").first();
    await expect(question).toBeVisible();
    const q = (await question.getAttribute("data-question")) ?? "";
    await option(page, /./)
      .nth(wrong.includes(q) ? 1 : 0)
      .click();
    await button(page, /^(Next|Finish)/).click();
  }
}

test.describe("the app's own order", () => {
  test("offers the next part of a started track next", async ({
    page,
    context,
  }) => {
    await mockApi(context, fallbackCatalog());
    await page.goto("/#/start/a-1");
    await playQuiz(page, ["q-1"]);
    await expect(button(page, /^Start next/)).toContainText("Track A part 2");
  });

  test("start the next part on its own questions, with no warm-up from the item just finished", async ({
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
    await button(page, /^Start next/).click();
    // The quiz itself opens, at its first of two questions: nothing is asked before it.
    await expect(title(page)).toHaveText("Track A part 2");
    await expect(page.locator(".topbar__side")).toContainText("1 of 2");
    await expect(page.locator('[data-question="q-1"]')).toBeVisible();
    await expect(page.locator(".question__from")).toHaveCount(0);
  });

  test("start an item that was done before on its own questions", async ({
    page,
    context,
  }) => {
    await mockApi(context, fallbackCatalog());
    await page.goto("/#/start/a-1");
    await playQuiz(page);
    await page.goto("/#/library");
    await page.getByRole("link", { name: "Start Track A part 1" }).click();
    await expect(page).toHaveURL(/#\/session$/);
    await expect(title(page)).toHaveText("Track A part 1");
    await expect(page.locator('[data-question="q-1"]')).toBeVisible();
    await expect(page.locator(".question__from")).toHaveCount(0);
  });

  test("follow Claude's list when it is used up", async ({ page, context }) => {
    await mockApi(context, fallbackCatalog({ claudeFeed: true }));
    await page.goto("/#/start/a-1");
    await playQuiz(page);
    await expect(button(page, /^Start next/)).toContainText("Track A part 2");
  });

  test("offer nothing next when every item is done", async ({
    page,
    context,
  }) => {
    await mockApi(context, fallbackCatalog());
    for (const id of ["a-1", "b-1", "a-2"]) {
      await page.goto(`/#/start/${id}`);
      await playQuiz(page);
      if (id !== "a-2") await button(page, "Home").click();
    }
    await expect(button(page, "Home")).toBeVisible();
    await expect(button(page, /^Start next/)).toHaveCount(0);
  });
});
