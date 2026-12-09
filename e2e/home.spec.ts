import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./support/api";
import {
  button,
  frame,
  homeTopics,
  option,
  resumeCard,
  title,
} from "./support/drive";
import { readSession } from "./support/idb";
import { homeCatalog, topicCatalog } from "./support/topics";

/**
 * Home (`#/`), at iPhone and desktop size. With `homeCatalog`, "Design patterns" (phone, 1 of
 * 2) and "The sandbox" (desktop, 1 of 2) are in progress, "Voting" is finished and "Old
 * quizzes" has nothing to study. With `topicCatalog`, only "Design patterns" is in progress,
 * and "A loose quiz" is in no topic.
 */

const desktop = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;
const fold = (page: Page) => page.locator("details.fold");
const resumeOf = (page: Page, topic: string) =>
  page.getByRole("link", { name: `Resume ${topic}` });

test.describe("Home", () => {
  test("lists this screen's topics in progress with done/total and Resume, and folds the other screen's", async ({
    page,
    context,
  }) => {
    await mockApi(context, homeCatalog());
    await page.goto("/");
    await expect(title(page)).toHaveText("Home");
    const [here, there] = desktop(page)
      ? ["The sandbox", "Design patterns"]
      : ["Design patterns", "The sandbox"];
    await expect(homeTopics(page)).toHaveText([
      new RegExp(`${here}.*1 of 2 done.*Resume`),
    ]);
    await expect(fold(page).locator("summary")).toHaveText(
      desktop(page) ? "Phone topics (1)" : "Desktop topics (1)",
    );
    await expect(fold(page)).not.toHaveAttribute("open");
    await fold(page).locator("summary").click();
    const name = desktop(page) ? "Phone topics" : "Desktop topics";
    await expect(
      page.getByRole("list", { name, exact: true }).locator(".shelf__item"),
    ).toHaveText([new RegExp(`${there}.*1 of 2 done.*Resume`)]);
    // A finished topic and one with nothing to study are not in progress.
    await expect(page.getByText("Voting")).toHaveCount(0);
    await expect(page.getByText("Old quizzes")).toHaveCount(0);
    await expect(resumeCard(page)).toHaveCount(0);
  });

  test("Start, leave and Resume: Resume opens the first item not done, then goes back to its place", async ({
    page,
    context,
  }) => {
    // "Design patterns" is a phone topic: on a desktop it is folded.
    await page.setViewportSize({ width: 390, height: 844 });
    await mockApi(context, topicCatalog());
    await page.goto("/");
    // The quiz is done: Continue is the deck, the first item not done.
    await expect(resumeOf(page, "Design patterns")).toHaveAttribute(
      "href",
      "#/start/observer-deck",
    );
    await resumeOf(page, "Design patterns").click();
    await expect(title(page)).toHaveText("The Observer pattern");
    const deck = frame(page);
    await deck.locator("[data-study-next]:visible").first().click();
    await expect
      .poll(async () => (await readSession(page))?.state.progress)
      .toEqual({ at: 2, of: 3 });

    // Leave with ✕: Home keeps the session, and its topic resumes it.
    await page.getByRole("link", { name: "Close" }).click();
    await expect(title(page)).toHaveText("Home");
    await expect(resumeOf(page, "Design patterns")).toHaveAttribute(
      "href",
      "#/session",
    );
    await resumeOf(page, "Design patterns").click();
    await expect(page).toHaveURL(/#\/session$/);
    await expect(title(page)).toHaveText("The Observer pattern");
    await expect(deck.locator("[data-slide]:not([hidden]) h2")).toHaveText(
      "Who is told when the subject changes?",
    );
  });

  test("a session of an item in no topic has a card of its own, and every topic's Resume waits for it", async ({
    page,
    context,
  }) => {
    // "Design patterns" is a phone topic: on a desktop it is folded.
    await page.setViewportSize({ width: 390, height: 844 });
    await mockApi(context, topicCatalog());
    await page.goto("/#/start/loose-quiz");
    await option(page, "The observers").click();
    await button(page, /^Next/).click();
    await expect
      .poll(async () => (await readSession(page))?.state.index)
      .toBe(1);
    await page.goto("/#/");
    await expect(resumeCard(page).getByText("A loose quiz")).toBeVisible();
    await expect(
      resumeCard(page).getByText("Quiz, question 2 of 2"),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Resume Design patterns" }),
    ).toBeDisabled();
    await resumeCard(page).getByRole("link", { name: "Resume" }).click();
    await expect(page).toHaveURL(/#\/session$/);
    await expect(title(page)).toHaveText("A loose quiz");
    await expect(page.locator(".topbar__side")).toContainText("2 of 2");
  });

  test("says when nothing is in progress, and links to the Library", async ({
    page,
    context,
  }) => {
    const catalog = topicCatalog();
    catalog.progress = { progress: [] };
    await mockApi(context, catalog);
    await page.goto("/");
    await expect(page.getByText("Nothing in progress.")).toBeVisible();
    await expect(homeTopics(page)).toHaveCount(0);
    await expect(fold(page)).toHaveCount(0);
    await page.getByRole("link", { name: "Open the Library" }).click();
    await expect(page).toHaveURL(/#\/library$/);
  });

  test("says Loading… until the catalog comes", async ({ page, context }) => {
    // "Design patterns" is a phone topic: on a desktop it is folded.
    await page.setViewportSize({ width: 390, height: 844 });
    await mockApi(context, topicCatalog());
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/api\/progress$/, async (route) => {
      await held;
      await route.fallback();
    });
    await page.goto("/");
    await expect(page.getByText("Loading…")).toBeVisible();
    release();
    await expect(page.getByText("Loading…")).toHaveCount(0);
    await expect(homeTopics(page).first()).toContainText("Design patterns");
  });

  test("with no signal it shows the copy on the phone, and says so", async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockApi(context, topicCatalog());
    await page.goto("/");
    await expect(homeTopics(page).first()).toContainText("Design patterns");
    await context.route(/\/api\/(items|topics|progress)$/, (route) =>
      route.abort("internetdisconnected"),
    );
    await page.reload();
    await expect(homeTopics(page).first()).toContainText(
      /Design patterns.*1 of 2 done/,
    );
    await expect(
      page.getByText("Showing the last copy saved on this phone."),
    ).toBeVisible();
  });
});
