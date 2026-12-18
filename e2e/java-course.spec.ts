import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./support/api";
import {
  COURSE_IDS,
  courseCatalog,
  courseSession,
} from "./support/course-content";

// The sessions of the Java course, built (content/<id>), run one by one from #/start/<id>
// in the local app: the deck in its frame, then the done screen (a deck that asks all its
// questions has no check). The spec has no project of its own, so it runs at iPhone size in
// Chromium and WebKit, and on the desktop projects too.

const bar = (page: Page) =>
  page.getByRole("navigation", { name: "Session controls" });
const title = (page: Page) => page.locator(".topbar__title");
const frameOf = (page: Page) => page.frameLocator("iframe.item-frame");

for (const id of COURSE_IDS) {
  const session = courseSession(id);
  const own = session.manifest.questions ?? [];

  test.describe(id, () => {
    test("runs from the deck straight to the done screen: it asked every question, so it has no check", async ({
      page,
      context,
    }) => {
      const problems: string[] = [];
      page.on("pageerror", (error) => problems.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") problems.push(message.text());
      });
      await mockApi(context, courseCatalog());
      // The outbox sends the answers on the done screen: the site takes them all as stored.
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
      await page.goto(`/#/start/${id}`);
      await expect(page).toHaveURL(/#\/session$/);

      // The session opens on the deck: it has no warm-up.
      await expect(title(page)).toHaveText(session.manifest.title);

      // The deck, in its frame: go to the last slide, tapping the right choice on each question.
      const askedByDeck: string[] = [];
      await expect(frameOf(page).locator("#next")).toBeVisible();
      const slides = frameOf(page).locator(".slide");
      const count = await slides.count();
      expect(count).toBeGreaterThan(5);
      for (let n = 1; n <= count; n += 1) {
        const current = frameOf(page).locator(".slide:not([hidden])");
        await expect(current).toHaveAttribute("data-i", String(n));
        const q = current.locator(".pp-q");
        if ((await q.count()) > 0) {
          const qid = await q.getAttribute("data-q");
          const found = own.find((x) => x.id === qid);
          if (found === undefined)
            throw new Error(`no manifest question ${String(qid)}`);
          await q
            .locator(`.pp-choice[data-index="${String(found.answer)}"]`)
            .click();
          await expect(q.locator(".pp-env--solution")).toBeVisible();
          askedByDeck.push(found.id);
        }
        if (n < count) await frameOf(page).locator("#next").click();
      }
      await expect(frameOf(page).locator("#next")).toHaveText("Finish");
      await frameOf(page).locator("#next").click();
      await bar(page)
        .getByRole("button", { name: /^Continue/ })
        .click();

      // The deck asked every question of its manifest, so there is no check to run: Continue goes
      // straight to the done screen, and the strip says the check is none.
      expect(askedByDeck.sort()).toEqual(own.map((x) => x.id).sort());
      await expect(title(page)).toContainText("Done");
      await expect(
        page
          .getByRole("list", { name: "Steps of this session" })
          .locator('[data-step="check"]'),
      ).toHaveAttribute("data-status", "skipped");
      await expect(page.locator('[data-score="main"]')).toContainText(
        `${String(own.length)} of ${String(own.length)} first try`,
      );
      await expect(page.locator('[data-score="check"]')).toHaveCount(0);
      expect(problems).toEqual([]);
    });
  });
}
