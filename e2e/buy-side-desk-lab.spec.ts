import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { topicSchema } from "@joes-learning-app/schema";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { mockApi } from "./support/api";
import type { Catalog } from "./support/catalog";
import { courseSession } from "./support/course-content";
import { title } from "./support/drive";
import { readSession } from "./support/idb";

// The order-ticket lab of the buy-side desk course (content/buy-side-desk-lab-ticket), run in
// the local app: opened from its topic, stopped at step 3 and resumed there, with the steps
// before it as review, and finished, where a miss links back to its step.

const ID = "buy-side-desk-lab-ticket";
const lab = courseSession(ID);
const questions = lab.manifest.questions ?? [];
const topic = topicSchema.parse(
  JSON.parse(
    readFileSync(
      resolve(import.meta.dirname, "../content/topics/buy-side-desk.json"),
      "utf8",
    ),
  ),
);
const PUBLISHED = "2026-12-25T09:00:00.000Z";

/** The topic of the course, with the lab as its only live item. */
const catalog = (): Catalog => ({
  items: [lab.item],
  index: { items: [{ manifest: lab.manifest, publishedAt: PUBLISHED }] },
  topics: { topics: [{ topic, publishedAt: PUBLISHED }] },
});
const frameOf = (page: Page) => page.frameLocator("iframe.item-frame");
const step = (page: Page, n: number) =>
  frameOf(page).locator(`[data-step="${String(n)}"]`);
const bar = (page: Page) =>
  page.getByRole("navigation", { name: "Session controls" });

/** The site takes every answer that the outbox sends. */
async function storeEvents(context: BrowserContext): Promise<void> {
  await context.route("**/api/events", async (route) => {
    const sent = (
      route.request().postDataJSON() as { events?: { id: string }[] }
    ).events;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        stored: (sent ?? []).map((e) => e.id),
        refused: [],
      }),
    });
  });
}

/** Answers step `n` with its right choice, or a wrong one, sees the reason, and goes on. */
async function answer(page: Page, n: number, miss = false): Promise<void> {
  const q = questions[n - 1];
  if (!q) throw new Error(`there is no step ${String(n)}`);
  const choice = miss ? (q.answer + 1) % q.options.length : q.answer;
  await expect(step(page, n)).toBeVisible();
  await step(page, n).locator("[data-study-choice]").nth(choice).click();
  await expect(step(page, n).locator(".why")).toBeVisible();
  await frameOf(page).locator("#next").click();
}

test("opens from its topic, resumes at step 3, and a miss links back to its step", async ({
  page,
  context,
}) => {
  const problems: string[] = [];
  const watch = (p: Page) =>
    p.on("pageerror", (error) => problems.push(error.message));
  watch(page);
  await mockApi(context, catalog());
  await storeEvents(context);
  await page.goto(`/#/topic/${topic.id}`);
  await page.getByRole("link", { name: `Start ${lab.manifest.title}` }).click();
  await expect(page).toHaveURL(/#\/session$/);
  await expect(title(page)).toHaveText(lab.manifest.title);

  await answer(page, 1);
  await answer(page, 2, true);
  await expect(step(page, 3)).toBeVisible();
  await expect
    .poll(async () => (await readSession(page))?.state.progress)
    .toEqual({ at: 3, of: 4 });
  await page.close();

  const again = await context.newPage();
  watch(again);
  // From the topic: on a desktop, Home folds the phone topics away.
  await again.goto(`/#/topic/${topic.id}`);
  await again
    .getByRole("link", { name: `Resume ${lab.manifest.title}` })
    .click();
  await expect(step(again, 3)).toBeVisible();
  await expect(frameOf(again).locator("#hedge-go")).toBeDisabled();
  await expect(frameOf(again).locator("#next")).toBeDisabled();
  for (const n of [2, 1]) {
    await frameOf(again).locator("#back").click();
    await expect(step(again, n).locator(".review")).toBeVisible();
    await expect(frameOf(again).locator("#next")).toBeEnabled();
  }
  for (const n of [2, 3]) {
    await frameOf(again).locator("#next").click();
    await expect(step(again, n)).toBeVisible();
  }

  await answer(again, 3);
  await answer(again, 4);
  await bar(again)
    .getByRole("button", { name: /^Continue/ })
    .click();
  await expect(title(again)).toContainText("Done");
  await expect(again.locator('[data-score="main"]')).toContainText(
    "3 of 4 first try",
  );
  const link = again.getByRole("link", { name: "Look again: slide 2" });
  await expect(link).toHaveAttribute("href", `#/look/${ID}/2`);
  await link.click();
  await expect(step(again, 2)).toBeVisible();
  await expect(step(again, 1)).toBeHidden();
  expect(problems).toEqual([]);
});
