import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./support/api";
import { trialCatalog, trialFeed, trialSession } from "./support/trial-content";

// The five sessions of the Java trial, built (content/<id>), run one by one from #/start/<id>
// in the local app: the warm-ups, the deck in its frame, the check and the done screen. The
// spec has no project of its own, so it runs at iPhone size in Chromium and WebKit, and on the
// desktop projects too.

const feed = trialFeed();

const bar = (page: Page) =>
  page.getByRole("navigation", { name: "Session controls" });
const title = (page: Page) => page.locator(".topbar__title");
const frameOf = (page: Page) => page.frameLocator("iframe.item-frame");

/** The text of the right option of a question of any built session, by its id. */
function rightText(item: string, q: string): string {
  const question = trialSession(item).manifest.questions?.find(
    (x) => x.id === q,
  );
  if (question === undefined) throw new Error(`${item} has no question ${q}`);
  const text = question.options[question.answer];
  if (text === undefined) throw new Error(`${item} ${q} has no right option`);
  return text;
}

const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Answer the question on the screen with its right option, and go on with the main button. */
async function answerAndGoOn(page: Page, item: string, q: string) {
  await page
    .locator(".question")
    .getByRole("button", {
      name: new RegExp(`^\\([a-z]\\) ${escapeRegExp(rightText(item, q))}$`),
    })
    .click();
  await expect(page.locator(".question__why")).toContainText("Right.");
  await bar(page)
    .getByRole("button", { name: /^(Next|Start|Finish)/ })
    .click();
}

for (const entry of feed.entries) {
  const id = entry.item;
  const session = trialSession(id);
  const own = session.manifest.questions ?? [];

  test.describe(id, () => {
    test("runs from the warm-ups through the deck and the check to the done screen", async ({
      page,
      context,
    }) => {
      const problems: string[] = [];
      page.on("pageerror", (error) => problems.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") problems.push(message.text());
      });
      await mockApi(context, trialCatalog());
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

      // The warm-ups: none for session 1; for the others, each comes from an earlier session.
      if (entry.warmup.length === 0) {
        await expect(title(page)).not.toHaveText("Warm-up");
      } else {
        await expect(title(page)).toHaveText("Warm-up");
        for (const [n, w] of entry.warmup.entries()) {
          await expect(page.locator(".topbar__side")).toContainText(
            `${String(n + 1)} of ${String(entry.warmup.length)}`,
          );
          await expect(page.locator(".question__from")).toContainText(
            trialSession(w.item).manifest.title,
          );
          await answerAndGoOn(page, w.item, w.q);
        }
      }

      // The deck, in its frame: go to the last slide, tapping the right choice on each question.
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
        }
        if (n < count) await frameOf(page).locator("#next").click();
      }
      await expect(frameOf(page).locator("#next")).toHaveText("Finish");
      await frameOf(page).locator("#next").click();
      await bar(page)
        .getByRole("button", { name: /^Continue/ })
        .click();

      // The check: every manifest question, answered right.
      await expect(title(page)).toHaveText("Check");
      let asked = 0;
      while ((await title(page).textContent()) === "Check") {
        asked += 1;
        const qid = await page
          .locator("[data-question]")
          .first()
          .getAttribute("data-question");
        if (qid === null) throw new Error("no question on the screen");
        await answerAndGoOn(page, id, qid);
      }
      expect(asked).toBeGreaterThan(0);
      await expect(title(page)).toContainText("Done");
      expect(problems).toEqual([]);
    });
  });
}
