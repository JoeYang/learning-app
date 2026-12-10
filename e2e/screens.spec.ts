import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./support/api";
import type { Catalog } from "./support/catalog";
import { readOutbox, readSession } from "./support/idb";
import {
  button,
  expectHome,
  finishDeck,
  frame,
  homeTopics,
  option,
  resumeCard,
  title,
} from "./support/drive";
import { homeCatalog, topicCatalog } from "./support/topics";

const tabs = (page: Page) => page.getByRole("navigation", { name: "Tabs" });

test.describe("Home, one session at a time", () => {
  test("while a session is in progress, Resume on another topic is disabled, and its own topic resumes it", async ({
    page,
    context,
  }) => {
    await mockApi(context, homeCatalog());
    await page.goto("/#/start/observer-deck");
    await expect(title(page)).toHaveText("The Observer pattern");
    await page.goto("/#/");
    await page.locator("details.fold summary").click();
    await expect(
      page.getByRole("link", { name: "Resume Design patterns" }),
    ).toHaveAttribute("href", "#/session");
    await expect(
      page.getByRole("button", { name: "Resume The sandbox" }),
    ).toBeDisabled();
    await expect(resumeCard(page)).toHaveCount(0);
  });
});

test.describe("phone first", () => {
  test("each Resume, each Discard and each tab is at least 44 px high and wide at iPhone size", async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockApi(context, homeCatalog());
    await page.goto("/");
    await page.locator("details.fold summary").click();
    const targets = page.locator(".shelf__item .btn, nav[aria-label='Tabs'] a");
    // Two Resumes, two Discards and three tabs.
    await expect(targets).toHaveCount(7);
    for (let n = 0; n < 7; n += 1) {
      const box = await targets.nth(n).boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
      expect(box?.width).toBeGreaterThanOrEqual(44);
    }
    await expect(
      tabs(page).getByRole("link", { name: "Home" }),
    ).toHaveAttribute("aria-current", "page");
  });
});

test.describe("when something fails", () => {
  test("a 403 on the topics shows Sign in", async ({ page, context }) => {
    const api = await mockApi(context, topicCatalog());
    api.topicsStatus = 403;
    await page.goto("/");
    const alert = page.getByRole("alert");
    await expect(alert.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/login.html",
    );
  });

  const failures: [
    string,
    (api: Awaited<ReturnType<typeof mockApi>>) => void,
    () => (api: Awaited<ReturnType<typeof mockApi>>) => void,
  ][] = [
    [
      "a 500 on the progress",
      (api) => {
        api.progressStatus = 500;
      },
      () => (api) => {
        api.progressStatus = 200;
      },
    ],
    [
      "a network error on the topics",
      (api) => {
        api.topicsAbort = true;
      },
      () => (api) => {
        api.topicsAbort = false;
      },
    ],
    [
      "topics that are not JSON",
      (api) => {
        api.topicsBody = "this is not json";
      },
      () => (api) => {
        api.topicsBody = null;
      },
    ],
  ];

  for (const [name, fail, heal] of failures) {
    test(`${name} shows Retry, and Retry loads Home`, async ({
      page,
      context,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      const api = await mockApi(context, topicCatalog());
      fail(api);
      await page.goto("/");
      const alert = page.getByRole("alert");
      await expect(alert).toBeVisible();
      await expect(homeTopics(page)).toHaveCount(0);
      heal()(api);
      await alert.getByRole("button", { name: "Retry" }).click();
      await expect(homeTopics(page).first()).toContainText("Design patterns");
      await expect(page.getByRole("alert")).toHaveCount(0);
    });
  }

  test("the card of the session in progress shows when a route fails", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context, topicCatalog());
    await page.goto("/#/start/observer-deck");
    await expect(title(page)).toHaveText("The Observer pattern");
    api.progressStatus = 500;
    await page.goto("/#/");
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(resumeCard(page)).toBeVisible();
    await expect(
      resumeCard(page).getByRole("link", { name: "Resume" }),
    ).toBeVisible();
  });

  test("with no IndexedDB Home still shows", async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockApi(context, topicCatalog());
    await page.addInitScript(() => {
      Object.defineProperty(window, "indexedDB", {
        value: undefined,
        configurable: true,
      });
    });
    await page.goto("/");
    await expect(homeTopics(page).first()).toContainText("Design patterns");
    await expect(page.getByRole("alert")).toHaveCount(0);
  });
});

/** `topicCatalog` with nothing done: "Design patterns" is the quiz, then the deck. */
const freshTopics = (): Catalog => ({
  ...topicCatalog(),
  progress: { progress: [] },
});

/** Plays the quiz that was started to its done screen, both answers right. */
async function finishQuiz(page: Page) {
  await option(page, "The observers").click();
  await button(page, /^Next/).click();
  await option(page, "It asks the subject for the new state").click();
  await button(page, /^Finish/).click();
  await expect(title(page)).toContainText("Done");
}

/** The items whose `done` waits in this page's outbox. */
const doneWaiting = async (page: Page) =>
  (await readOutbox(page)).filter((e) => e.type === "done").map((e) => e.item);

test.describe("the done screen", () => {
  test("offers Home and Start next, with the title of the next item of the topic", async ({
    page,
    context,
  }) => {
    await mockApi(context, freshTopics());
    await page.goto("/#/start/strategy-quiz");
    await finishQuiz(page);
    await expect(button(page, "Home")).toBeVisible();
    // The quiz is the topic's first item. Its done waits in the outbox, and the model counts it:
    // else the quiz would be its own topic's Continue target, and there would be no Start next.
    await expect.poll(() => doneWaiting(page)).toEqual(["strategy-quiz"]);
    await expect(button(page, /^Start next/)).toContainText(
      "The Observer pattern",
    );
  });

  test("Start next opens the next item at its first question", async ({
    page,
    context,
  }) => {
    await mockApi(context, freshTopics());
    await page.goto("/#/start/observer-deck");
    await finishDeck(page, { deck: 0, check: [0, 0, 0] });
    await button(page, /^Start next/).click();
    await expect(page).toHaveURL(/#\/session$/);
    // The quiz itself opens, at its first of two questions: nothing is asked before it.
    await expect(title(page)).toHaveText("Strategy quiz");
    await expect(page.locator(".topbar__side")).toContainText("1 of 2");
    await expect(page.locator('[data-question="q-1"]')).toBeVisible();
  });

  test("Start next opens the session of the next item, and forgets the done one", async ({
    page,
    context,
  }) => {
    await mockApi(context, freshTopics());
    await page.goto("/#/start/strategy-quiz");
    await finishQuiz(page);
    await button(page, /^Start next/).click();
    await expect(page).toHaveURL(/#\/session$/);
    await expect(title(page)).toHaveText("The Observer pattern");
    const saved = await readSession(page);
    expect((saved?.state.manifest as { id: string }).id).toBe("observer-deck");
  });

  test("Home goes to Home, and clears the current session", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/observer-deck");
    await finishDeck(page, { deck: 0, check: [0, 0, 0] });
    expect(await readSession(page)).not.toBeNull();
    await button(page, "Home").click();
    await expect(page).toHaveURL(/#\/$/);
    await expectHome(page);
    expect(await readSession(page)).toBeNull();
  });

  test("shows only Home for an item in no topic", async ({ page, context }) => {
    await mockApi(context);
    await page.goto("/#/start/strategy-quiz");
    await finishQuiz(page);
    await expect(button(page, "Home")).toBeVisible();
    await expect(button(page, /^Start next/)).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("shows only Home when every item of the topic is done", async ({
    page,
    context,
  }) => {
    // The quiz is done on the server, and the deck's done waits in the outbox.
    await mockApi(context, topicCatalog());
    await page.goto("/#/start/observer-deck");
    await finishDeck(page, { deck: 0, check: [0, 0, 0] });
    await expect(button(page, "Home")).toBeVisible();
    await expect(button(page, /^Start next/)).toHaveCount(0);
    await expect.poll(() => doneWaiting(page)).toEqual(["observer-deck"]);
    // The model counts that done: the topic's page has it finished, 2 of 2.
    await page.goto("/#/topic/patterns");
    await expect(page.locator(".topic__count")).toHaveText("2 of 2 done");
    await expect(page.getByText("Every item is done.")).toBeVisible();
  });

  test("shows only Home, and no alert, when the catalog fails", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context, freshTopics());
    await page.goto("/#/start/strategy-quiz");
    await option(page, "The observers").click();
    await button(page, /^Next/).click();
    await option(page, "It asks the subject for the new state").click();
    api.topicsStatus = 500;
    await button(page, /^Finish/).click();
    await expect(title(page)).toContainText("Done");
    await expect(button(page, "Home")).toBeVisible();
    await expect(button(page, /^Start next/)).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
  });
});

test.describe("the two-pane layout", () => {
  const aside = (page: Page) =>
    page.getByRole("complementary", { name: "Home" });

  test("shows Home's list beside the item frame at tablet size, with the topic of the item playing marked", async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 900, height: 800 });
    await mockApi(context, homeCatalog());
    await page.goto("/#/start/observer-deck");
    await expect(frame(page).locator("h1")).toBeVisible();
    await expect(aside(page)).toBeVisible();
    const side = await aside(page).boundingBox();
    const item = await page.locator("iframe.item-frame").boundingBox();
    expect((side?.x ?? 1e9) + (side?.width ?? 0)).toBeLessThanOrEqual(
      item?.x ?? 0,
    );
    // The topics in progress: the phone one, then the desktop one (the list has no fold).
    await expect(aside(page).getByRole("listitem")).toHaveText([
      /Design patterns.*1 of 2 done · playing/,
      /The sandbox.*1 of 2 done/,
    ]);
    const playing = aside(page).locator("[aria-current]");
    await expect(playing).toHaveCount(1);
    await expect(playing).toContainText("Design patterns");
  });

  test("is hidden at 719 px wide and shown at 720 px", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.setViewportSize({ width: 719, height: 800 });
    await page.goto("/#/start/strategy-quiz");
    await expect(title(page)).toHaveText("Strategy quiz");
    await expect(aside(page)).toBeHidden();
    await page.setViewportSize({ width: 720, height: 800 });
    await expect(aside(page)).toBeVisible();
  });

  test("is shown at 1023 px wide and hidden from 1024 px, the desktop layout", async ({
    page,
    context,
  }) => {
    await mockApi(context, topicCatalog());
    await page.setViewportSize({ width: 1023, height: 800 });
    await page.goto("/#/start/strategy-quiz");
    await expect(title(page)).toHaveText("Strategy quiz");
    await expect(aside(page)).toBeVisible();
    await page.setViewportSize({ width: 1024, height: 800 });
    await expect(aside(page)).toBeHidden();
  });

  test("holds no link, button, step strip, question or alert", async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 900, height: 800 });
    await mockApi(context, topicCatalog());
    await page.goto("/#/start/strategy-quiz");
    await expect(aside(page)).toBeVisible();
    for (const inside of [
      aside(page).getByRole("link"),
      aside(page).getByRole("button"),
      aside(page).getByRole("list", { name: /^Steps of/ }),
      aside(page).getByRole("alert"),
      aside(page).locator(".question, .topbar__title, .strip"),
    ]) {
      await expect(inside).toHaveCount(0);
    }
  });

  test("shows nothing when a route fails, and the session still runs", async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 900, height: 800 });
    const api = await mockApi(context, topicCatalog());
    await page.goto("/#/start/strategy-quiz");
    await expect(title(page)).toHaveText("Strategy quiz");
    api.progressStatus = 500;
    await page.reload();
    await expect(title(page)).toHaveText("Strategy quiz");
    await expect(aside(page)).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
  });
});

test.describe("the desktop layout", () => {
  const appWidth = async (page: Page) =>
    (await page.locator(".app").first().boundingBox())?.width ?? 0;

  test("fills the window with a deck, between the top bars and the bottom bar", async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockApi(context);
    await page.goto("/#/start/observer-deck");
    await expect(frame(page).locator("h1")).toBeVisible();
    await expect(
      page.getByRole("complementary", { name: "Home" }),
    ).toBeHidden();
    const item = await page.locator("iframe.item-frame").boundingBox();
    const bottom = await page.locator(".bottombar").boundingBox();
    expect(item?.x).toBe(0);
    expect(item?.width).toBe(1440);
    expect((item?.y ?? 0) + (item?.height ?? 0)).toBeLessThanOrEqual(
      bottom?.y ?? 0,
    );
    expect((bottom?.y ?? 0) + (bottom?.height ?? 0)).toBeLessThanOrEqual(900);
    expect(item?.height ?? 0).toBeGreaterThan(600);
    const main = await page
      .locator(".bottombar")
      .getByRole("button")
      .first()
      .boundingBox();
    expect(main?.width ?? 1e9).toBeLessThanOrEqual(680);
  });

  test("gives the lists and the questions a 960 px column, and a phone the whole width", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(page.locator(".app").first()).toBeVisible();
    expect(await appWidth(page)).toBe(960);
    await page.goto("/#/start/strategy-quiz");
    await expect(title(page)).toHaveText("Strategy quiz");
    expect(await appWidth(page)).toBe(960);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.locator(".app").first()).toBeVisible();
    expect(await appWidth(page)).toBe(390);
  });
});
