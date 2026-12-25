import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { topicSchema } from "@joes-learning-app/schema";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { mockApi } from "./support/api";
import type { Catalog } from "./support/catalog";
import { courseSession } from "./support/course-content";
import { title } from "./support/drive";
import { readSession } from "./support/idb";

// The two labs of the buy-side desk course (content/buy-side-desk-lab-ticket and -close), run in
// the local app: opened from the topic, stopped at step 3 and resumed there, with the steps
// before it as review, and finished, where a miss links back to its step.

const ID = "buy-side-desk-lab-ticket";
const lab = courseSession(ID);
const close = courseSession("buy-side-desk-lab-close");
const topic = topicSchema.parse(
  JSON.parse(
    readFileSync(
      resolve(import.meta.dirname, "../content/topics/buy-side-desk.json"),
      "utf8",
    ),
  ),
);
const PUBLISHED = "2026-12-25T09:00:00.000Z";

/** The topic of the course, with one lab as its only live item. */
const catalog = (only = lab): Catalog => ({
  items: [only.item],
  index: { items: [{ manifest: only.manifest, publishedAt: PUBLISHED }] },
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

const next = (page: Page) => frameOf(page).locator("#next").click();

/** Answers step `n` with its right choice, or a wrong one, and sees the reason. */
async function answer(
  page: Page,
  n: number,
  miss = false,
  only = lab,
): Promise<void> {
  const q = only.manifest.questions?.[n - 1];
  if (!q) throw new Error(`there is no step ${String(n)}`);
  const choice = miss ? (q.answer + 1) % q.options.length : q.answer;
  await expect(step(page, n)).toBeVisible();
  await step(page, n).locator("[data-study-choice]").nth(choice).click();
  await expect(step(page, n).locator(".why")).toBeVisible();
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
  await next(page);
  await answer(page, 2, true);
  await next(page);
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
  await next(again);
  await answer(again, 4);
  await next(again);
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

test("the evening close: its tools work, and it resumes and finishes", async ({
  page,
  context,
}) => {
  const problems: string[] = [];
  const watch = (p: Page) =>
    p.on("pageerror", (error) => problems.push(error.message));
  const tool = (p: Page, id: string) => frameOf(p).locator(`#${id}`);
  watch(page);
  await mockApi(context, catalog(close));
  await storeEvents(context);
  await page.goto(`/#/topic/${topic.id}`);
  await page
    .getByRole("link", { name: `Start ${close.manifest.title}` })
    .click();
  await expect(title(page)).toHaveText(close.manifest.title);

  await answer(page, 1, false, close);
  await next(page);
  await answer(page, 2, true, close);
  await tool(page, "explain-go").click();
  await expect(tool(page, "explain-sum")).toHaveText(
    "They add up, to the dollar.",
  );
  await next(page);
  await expect(step(page, 3)).toBeVisible();
  await expect
    .poll(async () => (await readSession(page))?.state.progress)
    .toEqual({ at: 3, of: 4 });
  await page.close();

  const again = await context.newPage();
  watch(again);
  await again.goto(`/#/topic/${topic.id}`);
  await again
    .getByRole("link", { name: `Resume ${close.manifest.title}` })
    .click();
  await expect(step(again, 3)).toBeVisible();
  await expect(tool(again, "rec-compare")).toBeDisabled();
  await tool(again, "back").click();
  await expect(step(again, 2).locator(".review")).toBeVisible();
  await next(again);

  await answer(again, 3, false, close);
  await tool(again, "rec-compare").click();
  // DEF, the third row, is one of the two that do not match.
  await tool(again, "rec-row-2").click();
  await tool(again, "rec-repair").click();
  await expect(tool(again, "rec-state")).toHaveText("No break open");
  await next(again);
  await answer(again, 4, false, close);
  await tool(again, "mandate-down").click();
  await expect(tool(again, "mandate-value")).toHaveText("A$10.3m");
  await next(again);
  await bar(again)
    .getByRole("button", { name: /^Continue/ })
    .click();
  await expect(title(again)).toContainText("Done");
  await expect(again.locator('[data-score="main"]')).toContainText(
    "3 of 4 first try",
  );
  await again.getByRole("link", { name: "Look again: slide 2" }).click();
  await expect(step(again, 2)).toBeVisible();
  expect(problems).toEqual([]);
});
