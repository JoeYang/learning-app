import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./support/api";
import { button, option, title } from "./support/drive";
import { readSession } from "./support/idb";
import { topicCatalog } from "./support/topics";

/**
 * The topic page (`#/topic/<id>`), at iPhone and desktop size. The catalog is `topicCatalog`:
 * "Design patterns" is 1 of 2 done, with the quiz done on the server and the deck next.
 */

const phase = (page: Page, name: string) =>
  page.getByRole("region", { name, exact: true });
const rows = (page: Page, name: string) =>
  phase(page, name).locator(".shelf__item");
const continueLink = (page: Page) =>
  page.getByRole("link", { name: /^Continue/ });
const backLink = (page: Page) =>
  page.getByRole("link", { name: "Back to the Library" });

/** Plays the quiz of the template to its done screen. */
async function playQuiz(page: Page, id: string) {
  await page.goto(`/#/start/${id}`);
  await option(page, "The observers").click();
  await button(page, /^Next/).click();
  await option(page, "It deletes the subject").click();
  await button(page, /^Finish/).click();
  await expect(title(page)).toContainText("Done");
}

test.describe("the topic page", () => {
  test("shows the summary, Continue, the phases with their titles and ticks, and the items in order", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/topic/patterns");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Design patterns",
    );
    await expect(title(page)).toHaveText("Design patterns");
    await expect(
      page.getByText("Strategy first, then Observer."),
    ).toBeVisible();
    await expect(page.locator(".topic__count")).toHaveText("1 of 2 done");
    await expect(page.locator(".phase__title")).toHaveText([
      "Strategy",
      "Observer",
    ]);
    await expect(phase(page, "Strategy").locator(".phase__count")).toHaveText(
      "✓ 1 of 1 done",
    );
    await expect(phase(page, "Observer").locator(".phase__count")).toHaveText(
      "0 of 1 done",
    );
    await expect(rows(page, "Strategy")).toHaveText([/Strategy quiz.*done/]);
    await expect(rows(page, "Observer")).toHaveText([
      /The Observer pattern.*new/,
    ]);
    await expect(
      page.getByText("1 of its items is not in the Library now."),
    ).toBeVisible();
    await expect(continueLink(page)).toContainText("The Observer pattern");
    await expect(continueLink(page)).toHaveAttribute(
      "href",
      "#/start/observer-deck",
    );
    await expect(
      page
        .getByRole("navigation", { name: "Tabs" })
        .getByRole("link", { name: "Library" }),
    ).toHaveAttribute("aria-current", "page");
  });

  test("a link at the top goes back to the Library, with no browser back button needed", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/topic/patterns");
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText("Design patterns");
    const back = await backLink(page).boundingBox();
    const top = await heading.boundingBox();
    expect(back?.y ?? Infinity).toBeLessThan(top?.y ?? 0);
    expect(back?.height ?? 0).toBeGreaterThanOrEqual(44);
    await backLink(page).click();
    await expect(page).toHaveURL(/#\/library$/);
    await expect(heading).toHaveText("Library");
  });

  test("Continue starts the next item", async ({ page, context }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/topic/patterns");
    await continueLink(page).click();
    await expect(page).toHaveURL(/#\/session$/);
    await expect(title(page)).toHaveText("The Observer pattern");
  });

  test("any item can be opened, a done one too", async ({ page, context }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/topic/patterns");
    await phase(page, "Strategy")
      .getByRole("link", { name: "Start Strategy quiz" })
      .click();
    await expect(page).toHaveURL(/#\/session$/);
    await expect(title(page)).toHaveText("Strategy quiz");
  });

  test("Continue goes back to the half-finished item's session", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/start/observer-deck");
    await expect(title(page)).toHaveText("The Observer pattern");
    // The session is saved as the current one before the topic page reads it.
    await expect
      .poll(async () => {
        const saved = await readSession(page);
        return (saved?.state.manifest as { id?: string } | undefined)?.id;
      })
      .toBe("observer-deck");
    await page.goto("/#/topic/patterns");
    await expect(rows(page, "Observer")).toHaveText([/in progress/]);
    await expect(continueLink(page)).toHaveAttribute("href", "#/session");
    await expect(
      page.getByRole("link", { name: "Resume The Observer pattern" }),
    ).toHaveAttribute("href", "#/session");
    await continueLink(page).click();
    await expect(title(page)).toHaveText("The Observer pattern");
  });

  test("a done that waits in this phone's outbox counts", async ({
    page,
    context,
  }) => {
    const catalog = topicCatalog();
    await mockApi(context, { ...catalog, progress: { progress: [] } });
    await page.goto("/#/topic/patterns");
    await expect(page.locator(".topic__count")).toHaveText("0 of 2 done");
    await playQuiz(page, "strategy-quiz");
    await page.goto("/#/topic/patterns");
    await expect(page.locator(".topic__count")).toHaveText("1 of 2 done");
    await expect(rows(page, "Strategy")).toHaveText([/done/]);
  });

  test("an item finished on this phone, and not on the server, starts again at its first question", async ({
    page,
    context,
  }) => {
    const catalog = topicCatalog();
    await mockApi(context, { ...catalog, progress: { progress: [] } });
    await playQuiz(page, "strategy-quiz");
    await page.goto("/#/topic/patterns");
    await expect(rows(page, "Strategy")).toHaveText([/done/]);
    await phase(page, "Strategy")
      .getByRole("link", { name: "Start Strategy quiz" })
      .click();
    await expect(page).toHaveURL(/#\/session$/);
    // A new session of the quiz, at its first of two questions, with nothing answered.
    await expect(title(page)).toHaveText("Strategy quiz");
    await expect(page.locator(".topbar__side")).toContainText("1 of 2");
    await expect(page.locator('[data-question="q-1"]')).toBeVisible();
    const saved = await readSession(page);
    expect(saved?.state).toMatchObject({ finishedAt: null, answers: [] });
  });

  test("a finished topic says every item is done, has no Continue, and its items can still be started", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/topic/voting");
    await expect(page.getByText("Every item is done.")).toBeVisible();
    await expect(continueLink(page)).toHaveCount(0);
    await phase(page, "Listen")
      .getByRole("link", { name: "Start The median voter" })
      .click();
    await expect(title(page)).toHaveText("The median voter");
  });

  test("a topic with no live item says once that it has nothing to study, with no Continue", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/topic/gone");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Old quizzes",
    );
    await expect(
      page.getByText("This topic has no items to study now."),
    ).toBeVisible();
    await expect(page.locator(".topic__count")).toHaveCount(0);
    await expect(page.getByText(/not in the Library now/)).toHaveCount(0);
    await expect(page.getByText(/no items to study/i)).toHaveCount(1);
    await expect(continueLink(page)).toHaveCount(0);
    await expect(page.locator(".phase")).toHaveCount(0);
  });

  test("says Loading… under a heading until the catalog comes", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    let release: (() => void) | undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/api\/topics$/, async (route) => {
      await held;
      await route.fallback();
    });
    await page.goto("/#/topic/patterns");
    await expect(page.getByText("Loading…")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Topic");
    release?.();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Design patterns",
    );
  });

  test("an unknown topic says so, with a way to the Library", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/topic/no-such-topic");
    const alert = page.getByRole("alert");
    await expect(alert).toContainText("no-such-topic");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Topic");
    await expect(backLink(page)).toBeVisible();
    await alert.getByRole("link", { name: "Library" }).click();
    await expect(page).toHaveURL(/#\/library$/);
  });

  test("shows the failure of the topics with Retry, and Retry loads the page", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context, topicCatalog());
    api.topicsStatus = 503;
    await page.goto("/#/topic/patterns");
    const alert = page.getByRole("alert");
    await expect(alert).toContainText(
      "The list of topics: the server answered 503.",
    );
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Topic");
    await expect(page.locator(".phase")).toHaveCount(0);
    api.topicsStatus = 200;
    await alert.getByRole("button", { name: "Retry" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Design patterns",
    );
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("with no signal it shows the copy on the phone, and says so", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.goto("/#/topic/patterns");
    await expect(page.locator(".topic__count")).toHaveText("1 of 2 done");
    await expect(page.getByText(/saved on this phone/)).toHaveCount(0);
    await context.route(/\/api\/(items|topics|progress)$/, (route) =>
      route.abort("internetdisconnected"),
    );
    await page.reload();
    await expect(page.locator(".topic__count")).toHaveText("1 of 2 done");
    await expect(
      page.getByRole("status").filter({
        hasText:
          "Showing the last copy saved on this phone. The done counts may be out of date.",
      }),
    ).toBeVisible();
  });
});
