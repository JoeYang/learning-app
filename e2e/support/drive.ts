import { expect, type Page } from "@playwright/test";
import { readSession } from "./idb";

/** What the specs that drive a session share: the locators of a session screen, and playDeck. */

/** The bar of the main buttons, at the bottom of every screen of a session. */
export const bar = (page: Page) =>
  page.getByRole("navigation", { name: "Session controls" });
export const button = (page: Page, name: string | RegExp) =>
  bar(page).getByRole("button", { name });
export const option = (page: Page, text: string | RegExp) =>
  page.locator(".question").getByRole("button", { name: text });
export const frame = (page: Page) => page.frameLocator("iframe.item-frame");
export const title = (page: Page) => page.locator(".topbar__title");
export const strip = (page: Page) =>
  page.getByRole("list", { name: "Steps of this session" });

export interface DeckAnswers {
  deck: number;
  check: [number, number, number];
}

/** Plays the deck session to its done screen with the answers that the test asks for. */
export async function playDeck(page: Page, answers: DeckAnswers) {
  await page.goto("/#/start/observer-deck");
  await finishDeck(page, answers);
}

/** Plays a deck session that has been started, from the deck to done. */
export async function finishDeck(page: Page, answers: DeckAnswers) {
  const deck = frame(page);
  await deck.locator("[data-study-next]:visible").first().click();
  await deck.locator("[data-study-choice]").nth(answers.deck).click();
  await deck.locator("#after-answer").click();
  await deck.locator("[data-study-next]:visible").first().click();
  await button(page, /^Continue/).click();
  for (const [i, choice] of answers.check.entries()) {
    await option(page, /./).nth(choice).click();
    await button(page, i === 2 ? /^Finish/ : /^Next/).click();
  }
  await expect(title(page)).toContainText("Done");
  // The save is asynchronous: a test that reloads at once must find the finished session.
  await expect
    .poll(async () => (await readSession(page))?.state.step)
    .toBe("done");
}

/** The card on Home of a session that no topic listed there resumes (the region "A session in progress"). */
export const resumeCard = (page: Page) =>
  page.getByRole("region", { name: "A session in progress" });

/** The topics in progress on Home (not those in the fold). */
export const homeTopics = (page: Page) =>
  page
    .getByRole("list", { name: "Topics in progress" })
    .locator(".shelf__item");

/** Home is on the screen and has loaded, and no session has a card of its own. */
export async function expectHome(page: Page) {
  await expect(title(page)).toHaveText("Home");
  await expect(page.getByText("Loading…")).toHaveCount(0);
  await expect(resumeCard(page)).toHaveCount(0);
}
