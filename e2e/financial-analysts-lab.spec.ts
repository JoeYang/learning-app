import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { mockApi } from "./support/api";
import type { Catalog } from "./support/catalog";
import { courseSession } from "./support/course-content";
import { title } from "./support/drive";
import { readSession } from "./support/idb";

// The lab of the financial analysts course (content/financial-analysts-lab), the first html item
// with steps, run in the local app: through to the done screen, where a miss links back to its
// step, and stopped at step 4 and resumed there, with the steps before it as review.

const ID = "financial-analysts-lab";
const lab = courseSession(ID);
const questions = lab.manifest.questions ?? [];

const catalog = (): Catalog => ({
  items: [lab.item],
  index: {
    items: [
      { manifest: lab.manifest, publishedAt: "2026-12-22T09:00:00.000Z" },
    ],
  },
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

/** Answers step `n` with `choice`, sees the reason, and goes on. */
async function answer(page: Page, n: number, choice: number): Promise<void> {
  await expect(step(page, n)).toBeVisible();
  await step(page, n).locator("[data-study-choice]").nth(choice).click();
  await expect(step(page, n).locator(".why")).toBeVisible();
  await frameOf(page).locator("#next").click();
}

test("runs to the done screen, and a miss links back to its step", async ({
  page,
  context,
}) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  await mockApi(context, catalog());
  await storeEvents(context);
  await page.goto(`/#/start/${ID}`);
  await expect(page).toHaveURL(/#\/session$/);
  await expect(title(page)).toHaveText(lab.manifest.title);

  // The right answer everywhere but step 2.
  for (const [i, q] of questions.entries()) {
    const miss = i === 1;
    await answer(
      page,
      i + 1,
      miss ? (q.answer + 1) % q.options.length : q.answer,
    );
  }
  await bar(page)
    .getByRole("button", { name: /^Continue/ })
    .click();

  await expect(title(page)).toContainText("Done");
  await expect(page.locator('[data-score="main"]')).toContainText(
    `${String(questions.length - 1)} of ${String(questions.length)} first try`,
  );
  const link = page.getByRole("link", { name: "Look again: slide 2" });
  await expect(link).toHaveAttribute("href", `#/look/${ID}/2`);
  await link.click();
  await expect(step(page, 2)).toBeVisible();
  expect(problems).toEqual([]);
});

test("stopped at step 4, it opens there, and the steps before are review", async ({
  page,
  context,
}) => {
  await mockApi(context, catalog());
  await page.goto(`/#/start/${ID}`);
  for (const [i, q] of questions.slice(0, 3).entries()) {
    await answer(page, i + 1, q.answer);
  }
  await expect
    .poll(async () => (await readSession(page))?.state.progress)
    .toEqual({ at: 4, of: 6 });
  await page.close();

  const again = await context.newPage();
  await again.goto("/");
  await again.getByRole("link", { name: "Resume" }).click();
  await expect(step(again, 4)).toBeVisible();
  await expect(frameOf(again).locator("#s4-near")).toBeDisabled();
  await frameOf(again).locator("#back").click();
  await expect(step(again, 3).locator(".review")).toBeVisible();
  await expect(frameOf(again).locator("#next")).toBeEnabled();
});
