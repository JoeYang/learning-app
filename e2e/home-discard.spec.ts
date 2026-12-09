import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./support/api";
import { homeTopics, title } from "./support/drive";
import { readSession } from "./support/idb";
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

/** Starts the deck of "Design patterns", so that a session of it is in progress, and goes Home. */
async function openDeckThenHome(page: Page) {
  await page.goto("/#/start/observer-deck");
  await expect(title(page)).toHaveText("The Observer pattern");
  await page.goto("/#/");
  await expect(homeTopics(page).first()).toContainText("Design patterns");
}

test.describe("Discard", () => {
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
    await mockApi(context, homeCatalog());
    await openDeckThenHome(page);
    await page.locator("details.fold summary").click();
    await expect(
      page.getByRole("button", { name: "Resume The sandbox" }),
    ).toBeDisabled();
    await discardOf(page, "Design patterns").click();
    await confirmIn(page, "Design patterns").click();
    await expect(page.getByRole("status")).toContainText("was discarded");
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
