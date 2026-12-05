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
  warm: [number, number];
  deck: number;
  check: [number, number, number];
}

/** Plays the deck session to its done screen with the answers that the test asks for. */
export async function playDeck(page: Page, answers: DeckAnswers) {
  await page.goto("/#/start/observer-deck");
  await finishDeck(page, answers);
}

/** Plays a deck session that has been started, from its first warm-up question to done. */
export async function finishDeck(page: Page, answers: DeckAnswers) {
  await option(page, /./).nth(answers.warm[0]).click();
  await button(page, /^Next/).click();
  await option(page, /./).nth(answers.warm[1]).click();
  await button(page, /^Start/).click();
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

/** The Resume card of the feed (the region "A session in progress"). */
export const resumeCard = (page: Page) =>
  page.getByRole("region", { name: "A session in progress" });

/** The cards of the feed, in order. The cards under "Later" count when that is open. */
export const feedCards = (page: Page) => page.locator(".card");

/** The feed is on the screen, and no session is in progress: the first card is Claude's first. */
export async function expectFeed(
  page: Page,
  firstTitle = "The Observer pattern",
) {
  await expect(feedCards(page).first()).toContainText(firstTitle);
  await expect(resumeCard(page)).toHaveCount(0);
}
