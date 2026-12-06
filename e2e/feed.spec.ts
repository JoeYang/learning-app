import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./support/api";
import { buildCatalog } from "./support/catalog";
import { readSession } from "./support/idb";
import {
  button,
  feedCards,
  finishDeck,
  frame,
  option,
  resumeCard,
  title,
} from "./support/drive";

const tabs = (page: Page) => page.getByRole("navigation", { name: "Tabs" });

test.describe("today's feed", () => {
  test("shows Claude's cards in rank order, each with its why, track, kind, strip and minutes", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/");
    await expect(feedCards(page)).toHaveCount(4);
    const first = feedCards(page).nth(0);
    await expect(first.getByRole("heading")).toHaveText("The Observer pattern");
    await expect(first).toContainText("Builds on Strategy.");
    await expect(first).toContainText("My track");
    await expect(first).toContainText("deck");
    // 5 minutes, and 2 for the warm-up and 2 for the check.
    await expect(first).toContainText("9 min");
    const strip = first.getByRole("list", {
      name: "Steps of The Observer pattern",
    });
    await expect(strip.locator('[data-step="warmup"]')).toHaveAttribute(
      "data-status",
      "todo",
    );
    await expect(strip.locator('[data-step="check"]')).toHaveAttribute(
      "data-status",
      "todo",
    );
    await expect(first.getByRole("link", { name: /^Start/ })).toHaveAttribute(
      "href",
      "#/start/observer-deck",
    );
    await expect(feedCards(page).nth(1).getByRole("heading")).toHaveText(
      "The median voter",
    );
    await expect(feedCards(page).nth(1)).toContainText("New.");
    // A quiz has no check, and an entry with no warm-ups has no warm-up step.
    const quiz = feedCards(page).nth(2);
    await expect(quiz).toContainText("5 min");
    await expect(
      quiz.locator('[data-step="warmup"], [data-step="check"]'),
    ).toHaveCount(2);
    for (const step of ["warmup", "check"]) {
      await expect(quiz.locator(`[data-step="${step}"]`)).toHaveAttribute(
        "data-status",
        "skipped",
      );
    }
  });

  test("leaves out an entry for an item that is not in the index", async ({
    page,
    context,
  }) => {
    const catalog = buildCatalog();
    catalog.feed = {
      ...catalog.feed,
      entries: [
        { item: "gone-item", rank: 1, why: "Gone.", warmup: [] },
        ...catalog.feed.entries.map((e) => ({ ...e, rank: e.rank + 1 })),
      ],
    };
    await mockApi(context, catalog);
    await page.goto("/");
    await expect(feedCards(page).first()).toContainText("The Observer pattern");
    await expect(page.getByText("Gone.")).toHaveCount(0);
    await expect(feedCards(page)).toHaveCount(4);
  });

  test('folds the cards after the third under "Later (n)"', async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/");
    const later = page.locator("details.later");
    await expect(later.locator("summary")).toHaveText("Later (1)");
    await expect(feedCards(page).nth(2)).toBeVisible();
    await expect(feedCards(page).nth(3)).toBeHidden();
    await later.locator("summary").click();
    await expect(feedCards(page).nth(3)).toBeVisible();
    await expect(feedCards(page).nth(3).getByRole("heading")).toHaveText(
      "A hostile item",
    );
  });

  test("drops a card that was done, and the rest move up", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/");
    await feedCards(page)
      .first()
      .getByRole("link", { name: /^Start/ })
      .click();
    await expect(page).toHaveURL(/#\/session$/);
    await finishDeck(page, { warm: [0, 0], deck: 0, check: [0, 0, 0] });
    await button(page, "Today").click();
    await expect(page).toHaveURL(/#\/$/);
    await expect(feedCards(page)).toHaveCount(3);
    await expect(feedCards(page).nth(0).getByRole("heading")).toHaveText(
      "The median voter",
    );
    await expect(page.getByText("The Observer pattern")).toHaveCount(0);
    await expect(page.locator("details.later")).toHaveCount(0);
  });

  test("puts the Resume card first, and disables the other Starts, while a session is in progress", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/strategy-quiz");
    await expect(title(page)).toHaveText("Strategy quiz");
    await page.goto("/#/");
    await expect(resumeCard(page)).toBeVisible();
    const resumeBox = await resumeCard(page).boundingBox();
    const firstBox = await feedCards(page).first().boundingBox();
    expect(resumeBox?.y).toBeLessThan(firstBox?.y ?? 0);
    await expect(
      page.locator(".card").getByRole("link", { name: /^Start/ }),
    ).toHaveCount(0);
    const starts = feedCards(page).getByRole("button", { name: /^Start/ });
    await expect(starts).toHaveCount(3);
    for (let n = 0; n < 3; n += 1) {
      await expect(starts.nth(n)).toBeDisabled();
    }
    await resumeCard(page).getByRole("button", { name: "Discard" }).click();
    await expect(resumeCard(page)).toHaveCount(0);
    await expect(
      feedCards(page)
        .first()
        .getByRole("link", { name: /^Start/ }),
    ).toBeVisible();
  });
});

test.describe("phone first", () => {
  test("each Start and each tab is at least 44 px high and wide at iPhone size", async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockApi(context);
    await page.goto("/");
    await page.locator("details.later summary").click();
    const targets = page.locator(".card .btn, nav[aria-label='Tabs'] a");
    // Four Starts and three tabs.
    await expect(targets).toHaveCount(7);
    for (let n = 0; n < 7; n += 1) {
      const box = await targets.nth(n).boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
      expect(box?.width).toBeGreaterThanOrEqual(44);
    }
    await expect(
      tabs(page).getByRole("link", { name: "Today" }),
    ).toHaveAttribute("aria-current", "page");
  });
});

test.describe("when something fails", () => {
  test("a 403 on the feed shows Sign in", async ({ page, context }) => {
    const api = await mockApi(context);
    api.feedStatus = 403;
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
      "a 500",
      (api) => {
        api.feedStatus = 500;
      },
      () => (api) => {
        api.feedStatus = 200;
      },
    ],
    [
      "a network error",
      (api) => {
        api.feedAbort = true;
      },
      () => (api) => {
        api.feedAbort = false;
      },
    ],
    [
      "a body that is not JSON",
      (api) => {
        api.feedBody = "this is not json";
      },
      () => (api) => {
        api.feedBody = null;
      },
    ],
  ];

  for (const [name, fail, heal] of failures) {
    test(`${name} shows Retry, and Retry loads the feed`, async ({
      page,
      context,
    }) => {
      const api = await mockApi(context);
      fail(api);
      await page.goto("/");
      const alert = page.getByRole("alert");
      await expect(alert).toBeVisible();
      await expect(feedCards(page)).toHaveCount(0);
      heal()(api);
      await alert.getByRole("button", { name: "Retry" }).click();
      await expect(feedCards(page).first()).toContainText(
        "The Observer pattern",
      );
      await expect(page.getByRole("alert")).toHaveCount(0);
    });
  }

  test("the Resume card shows when the feed fails", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context);
    await page.goto("/#/start/strategy-quiz");
    await expect(title(page)).toHaveText("Strategy quiz");
    await option(page, "The observers").click();
    api.feedStatus = 500;
    await page.goto("/#/");
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(resumeCard(page)).toBeVisible();
    await expect(
      resumeCard(page).getByRole("link", { name: "Resume" }),
    ).toBeVisible();
  });

  test("with no IndexedDB the feed still shows", async ({ page, context }) => {
    await mockApi(context);
    await page.addInitScript(() => {
      Object.defineProperty(window, "indexedDB", {
        value: undefined,
        configurable: true,
      });
    });
    await page.goto("/");
    await expect(feedCards(page).first()).toContainText("The Observer pattern");
    await expect(page.getByRole("alert")).toHaveCount(0);
  });
});

test.describe("the done screen", () => {
  test("offers Today and Start next, with the title of the next card", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/observer-deck");
    await finishDeck(page, { warm: [0, 0], deck: 0, check: [0, 0, 0] });
    await expect(button(page, "Today")).toBeVisible();
    await expect(button(page, /^Start next/)).toContainText("The median voter");
  });

  test("Start next opens the session of the next item, and forgets the done one", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/observer-deck");
    await finishDeck(page, { warm: [0, 0], deck: 0, check: [0, 0, 0] });
    await button(page, /^Start next/).click();
    await expect(page).toHaveURL(/#\/session$/);
    // The entry has no warm-up, so the fallback picks one from what was just done.
    await expect(title(page)).toHaveText("Warm-up");
    const saved = await readSession(page);
    expect((saved?.state.manifest as { id: string }).id).toBe("median-voter");
  });

  test("Today shows the feed without the finished card, and clears the current session", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/observer-deck");
    await finishDeck(page, { warm: [0, 0], deck: 0, check: [0, 0, 0] });
    expect(await readSession(page)).not.toBeNull();
    await button(page, "Today").click();
    await expect(page).toHaveURL(/#\/$/);
    await expect(feedCards(page).first()).toContainText("The median voter");
    await expect(page.getByText("The Observer pattern")).toHaveCount(0);
    await expect(resumeCard(page)).toHaveCount(0);
    expect(await readSession(page)).toBeNull();
  });

  test("shows only Today when there is nothing next", async ({
    page,
    context,
  }) => {
    const catalog = buildCatalog();
    const quiz = catalog.items.filter((i) => i.manifest.id === "strategy-quiz");
    catalog.items = quiz;
    catalog.index = {
      items: catalog.index.items.filter(
        (i) => i.manifest.id === "strategy-quiz",
      ),
    };
    await mockApi(context, catalog);
    await page.goto("/#/start/strategy-quiz");
    await option(page, "The observers").click();
    await button(page, /^Next/).click();
    await option(page, "It asks the subject for the new state").click();
    await button(page, /^Finish/).click();
    await expect(title(page)).toContainText("Done");
    await expect(button(page, "Today")).toBeVisible();
    await expect(button(page, /^Start next/)).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("shows only Today, and no alert, when the feed fails", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context);
    await page.goto("/#/start/strategy-quiz");
    await option(page, "The observers").click();
    await button(page, /^Next/).click();
    await option(page, "It asks the subject for the new state").click();
    api.feedStatus = 500;
    await button(page, /^Finish/).click();
    await expect(title(page)).toContainText("Done");
    await expect(button(page, "Today")).toBeVisible();
    await expect(button(page, /^Start next/)).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
  });
});

test.describe("the two-pane layout", () => {
  const aside = (page: Page) =>
    page.getByRole("complementary", { name: "Today" });

  test("shows today's list beside the item frame at tablet size, with the current item marked playing", async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 900, height: 800 });
    await mockApi(context);
    await page.goto("/#/start/observer-deck");
    await button(page, "Skip").click();
    await button(page, "Skip").click();
    await expect(frame(page).locator("h1")).toBeVisible();
    await expect(aside(page)).toBeVisible();
    const side = await aside(page).boundingBox();
    const item = await page.locator("iframe.item-frame").boundingBox();
    expect((side?.x ?? 1e9) + (side?.width ?? 0)).toBeLessThanOrEqual(
      item?.x ?? 0,
    );
    await expect(aside(page).getByRole("listitem")).toHaveCount(4);
    const playing = aside(page).locator("[aria-current]");
    await expect(playing).toHaveCount(1);
    await expect(playing).toContainText("The Observer pattern");
    await expect(playing).toContainText("playing");
  });

  test("is hidden at 719 px wide and shown at 720 px", async ({
    page,
    context,
  }) => {
    await mockApi(context);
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
    await mockApi(context);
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
    await mockApi(context);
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

  test("shows nothing when the feed fails, and the session still runs", async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 900, height: 800 });
    const api = await mockApi(context);
    await page.goto("/#/start/strategy-quiz");
    await expect(title(page)).toHaveText("Strategy quiz");
    api.feedStatus = 500;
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
    await button(page, "Skip").click();
    await button(page, "Skip").click();
    await expect(frame(page).locator("h1")).toBeVisible();
    await expect(
      page.getByRole("complementary", { name: "Today" }),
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
