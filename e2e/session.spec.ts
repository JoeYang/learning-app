import { manifestSchema } from "@joes-learning-app/schema";
import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./support/api";
import { buildCatalog } from "./support/catalog";
import { readOutbox, readSession } from "./support/idb";

/** The bar of the main buttons, at the bottom of every screen of a session. */
const bar = (page: Page) =>
  page.getByRole("navigation", { name: "Session controls" });
const button = (page: Page, name: string | RegExp) =>
  bar(page).getByRole("button", { name });
const option = (page: Page, text: string | RegExp) =>
  page.locator(".question").getByRole("button", { name: text });
const frame = (page: Page) => page.frameLocator("iframe.item-frame");
const title = (page: Page) => page.locator(".topbar__title");
const strip = (page: Page) =>
  page.getByRole("list", { name: "Steps of this session" });

/** A short text of what an event says, so that a test can compare the events as a set. */
function say(event: {
  type: string;
  item: string;
  data: Record<string, unknown>;
}): string {
  const d = event.data;
  switch (event.type) {
    case "answer":
      return `answer ${event.item} ${String(d.step)} ${String(d.q)} choice ${String(d.choice)} correct ${String(d.correct)} first ${String(d.firstTry)}`;
    case "progress":
      return `progress ${event.item} ${String(d.at)}/${String(d.of)}`;
    case "rating":
      return `rating ${event.item} ${String(d.rating)}`;
    default:
      return `${event.type} ${event.item}`;
  }
}

async function eventsSaid(page: Page): Promise<string[]> {
  return (await readOutbox(page)).map(say).sort();
}

test.describe("a deck session", () => {
  test("runs from the warm-up through the deck and the check to the done screen", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/observer-deck");

    // The start replaces the address, so that a reload does not start a second session.
    await expect(page).toHaveURL(/#\/session$/);

    // Warm-up, question 1 of 2: a right answer is marked on the first tap, with its why.
    await expect(title(page)).toHaveText("Warm-up");
    await expect(page.locator(".topbar__side")).toContainText("1 of 2");
    await expect(strip(page).locator('[data-step="warmup"]')).toHaveAttribute(
      "data-status",
      "now",
    );
    await expect(page.locator(".question__from")).toHaveText(
      "From: Strategy quiz",
    );
    await expect(button(page, /^Next/)).toBeDisabled();
    await option(page, "The observers").click();
    await expect(page.locator(".question__why")).toContainText("Right.");
    await expect(page.locator(".question__why")).toContainText(
      "The subject keeps a list of observers",
    );
    await expect(option(page, "The observers")).toBeDisabled();
    await button(page, /^Next/).click();

    // Question 2 of 2: a wrong answer is marked as a miss, and the right one is shown.
    await expect(page.locator(".topbar__side")).toContainText("2 of 2");
    await option(page, "It deletes the subject").click();
    await expect(page.locator(".question__why")).toContainText("Not quite.");
    await expect(
      page.locator(".pp-choice--correct").getByRole("button"),
    ).toContainText("It asks the subject for the new state");
    await button(page, /^Start/).click();

    // The deck runs in a sandboxed frame and is driven from inside it.
    await expect(title(page)).toHaveText("The Observer pattern");
    await expect(strip(page).locator('[data-step="main"]')).toHaveAttribute(
      "data-status",
      "now",
    );
    const deck = frame(page);
    await expect(deck.locator("h1")).toBeVisible();
    await deck.locator("[data-study-next]:visible").first().click();
    await deck.locator("[data-study-choice]").nth(1).click();
    await deck.locator("#after-answer").click();
    await deck.locator("[data-study-next]:visible").first().click();
    await expect(button(page, /^Continue/)).toBeVisible();

    // The check: the question that was missed comes first, then the ones not asked.
    await button(page, /^Continue/).click();
    await expect(title(page)).toHaveText("Check");
    await expect(page.locator(".topbar__side")).toContainText("1 of 3");
    await expect(page.locator('[data-question="q-1"]')).toBeVisible();
    await option(page, "The observers").click();
    await button(page, /^Next/).click();
    await expect(page.locator('[data-question="q-2"]')).toBeVisible();
    await option(page, "The right one").click();
    await button(page, /^Next/).click();
    await expect(page.locator('[data-question="q-3"]')).toBeVisible();
    await option(page, "A wrong one").click();
    await button(page, /^Finish/).click();

    await expect(title(page)).toContainText("Done");
    await expect(strip(page).locator('[data-step="check"]')).toHaveAttribute(
      "data-status",
      "done",
    );

    // Every answer, progress and done is one event in the outbox.
    expect(await eventsSaid(page)).toEqual(
      [
        "answer strategy-quiz warmup q-1 choice 0 correct true first true",
        "answer strategy-quiz warmup q-2 choice 1 correct false first true",
        "progress observer-deck 1/3",
        "progress observer-deck 2/3",
        "answer observer-deck main q-1 choice 1 correct false first true",
        "progress observer-deck 3/3",
        "done observer-deck",
        "answer observer-deck check q-1 choice 0 correct true first true",
        "answer observer-deck check q-2 choice 0 correct true first true",
        "answer observer-deck check q-3 choice 1 correct false first true",
      ].sort(),
    );
  });

  test("keeps the session id on every event, and the slide on a deck answer", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/observer-deck");
    await button(page, "Skip").click();
    await button(page, "Skip").click();
    const deck = frame(page);
    await deck.locator("[data-study-next]:visible").first().click();
    await deck.locator("[data-study-choice]").nth(0).click();
    await expect.poll(async () => (await readOutbox(page)).length).toBe(3);

    const saved = await readSession(page);
    const events = await readOutbox(page);
    expect(saved?.state.step).toBe("main");
    expect(events.every((e) => e.session === saved?.state.id)).toBe(true);
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
    expect(saved?.state.progress).toEqual({ at: 2, of: 3 });
    expect(saved?.state.answers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          step: "main",
          q: "q-1",
          choice: 0,
          correct: true,
          slide: 2,
        }),
      ]),
    );
  });

  test("counts a skip as a miss and makes no event for it", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/observer-deck");
    await button(page, "Skip").click();
    await expect(page.locator(".topbar__side")).toContainText("2 of 2");
    await option(page, "It asks the subject for the new state").click();
    expect(await eventsSaid(page)).toEqual([
      "answer strategy-quiz warmup q-2 choice 0 correct true first true",
    ]);
    const saved = await readSession(page);
    expect(saved?.state.answers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ q: "q-1", choice: null, correct: false }),
      ]),
    );
  });

  test("finishes with the Finish button when the item never calls done, with no done event", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/observer-deck");
    await button(page, "Skip").click();
    await button(page, "Skip").click();
    await expect(frame(page).locator("h1")).toBeVisible();
    await button(page, "Finish").click();
    await expect(title(page)).toHaveText("Check");
    expect((await eventsSaid(page)).some((e) => e.startsWith("done"))).toBe(
      false,
    );
  });
});

test.describe("a quiz session", () => {
  test("has no check step: its answers are main-step events and the last one is done", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/strategy-quiz");
    await expect(page).toHaveURL(/#\/session$/);
    await expect(title(page)).toHaveText("Strategy quiz");
    await expect(strip(page).locator('[data-step="warmup"]')).toHaveAttribute(
      "data-status",
      "skipped",
    );
    await expect(strip(page).locator('[data-step="check"]')).toHaveAttribute(
      "data-status",
      "skipped",
    );
    await option(page, "The observers").click();
    await button(page, /^Next/).click();
    await option(page, "It deletes the subject").click();
    await button(page, /^Finish/).click();
    await expect(title(page)).toContainText("Done");
    expect(await eventsSaid(page)).toEqual(
      [
        "answer strategy-quiz main q-1 choice 0 correct true first true",
        "answer strategy-quiz main q-2 choice 1 correct false first true",
        "done strategy-quiz",
      ].sort(),
    );
  });
});

test.describe("a listen session", () => {
  test("plays after a tap, sets the lock-screen controls, and moves on when it ends", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    // Record the handlers that the app sets, so that the test can press them as the phone would.
    await page.addInitScript(() => {
      const recorded: Record<string, (() => void) | null> = {};
      Object.assign(window, { __handlers: recorded });

      const session = (navigator as { mediaSession?: MediaSession })
        .mediaSession;
      if (session === undefined) return;
      // WebKit may drop the wrapper of an object that nothing holds, and with it the patch.
      Object.assign(window, { __session: session });
      const original = session.setActionHandler.bind(session);
      session.setActionHandler = (action, handler) => {
        recorded[action] = handler as (() => void) | null;

        original(action, handler);
      };
    });
    await page.goto("/#/start/median-voter");
    await expect(title(page)).toHaveText("The median voter");
    const play = page.getByRole("button", { name: "Play", exact: true });
    await expect(play).toBeVisible();

    await play.click();
    await expect(
      page.getByRole("button", { name: "Pause", exact: true }),
    ).toBeVisible();

    // Where the browser has the Media Session, the lock screen has the title and the controls.
    const hasSession = await page.evaluate(() => "mediaSession" in navigator);
    if (hasSession) {
      const meta = await page.evaluate(() => {
        const m = navigator.mediaSession.metadata;
        return m === null ? null : { title: m.title, artist: m.artist };
      });
      expect(meta).toEqual({ title: "The median voter", artist: "My track" });
      const names = await page.evaluate(() => {
        const handlers = (
          window as unknown as { __handlers: Record<string, unknown> }
        ).__handlers;
        return Object.keys(handlers)
          .filter((name) => typeof handlers[name] === "function")
          .sort();
      });
      expect(names).toEqual(
        expect.arrayContaining([
          "pause",
          "play",
          "seekbackward",
          "seekforward",
        ]),
      );
      // The handler that the app recorded as `pause` pauses the audio.
      await page.evaluate(() => {
        (
          window as unknown as { __handlers: Record<string, () => void> }
        ).__handlers.pause?.();
      });
      await expect(play).toBeVisible();
      await play.click();
    }

    // The silent audio is about a second long: when it ends, the app moves on.
    await expect(page.getByText("The audio has ended.")).toBeVisible();
    await button(page, /^Continue/).click();
    await expect(title(page)).toHaveText("Check");
    await option(page, "The right one").click();
    await button(page, /^Finish/).click();
    await expect(title(page)).toContainText("Done");
    expect(await eventsSaid(page)).toEqual(
      [
        "done median-voter",
        "answer median-voter check m-1 choice 0 correct true first true",
      ].sort(),
    );
  });
});

test.describe("when something fails", () => {
  test("an entry that fails to download shows a failure with Retry, and Retry works", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context);
    // Every request fails until the test says otherwise: the dev build asks twice for a file.
    api.entryStatus = 500;
    await page.goto("/#/start/observer-deck");
    await button(page, "Skip").click();
    await button(page, "Skip").click();
    const alert = page.getByRole("alert");
    await expect(alert).toContainText("the server answered 500");
    api.entryStatus = 200;
    await alert.getByRole("button", { name: "Retry" }).click();
    await expect(frame(page).locator("h1")).toBeVisible();
    await expect(alert).toBeHidden();
  });

  test("a signed-out answer shows a link to the login page", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context);
    api.itemsStatus = 403;
    await page.goto("/#/start/observer-deck");
    const alert = page.getByRole("alert");
    await expect(alert).toContainText("signed out");
    await expect(alert.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/login.html",
    );
  });

  test("an unknown item says so, with a way home", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/no-such-item");
    const alert = page.getByRole("alert");
    await expect(alert).toContainText("no-such-item");
    await alert.getByRole("link", { name: "Home" }).click();
    await expect(page.getByText("No session in progress")).toBeVisible();
  });

  test("a feed that fails shows Retry, and Retry starts the session", async ({
    page,
    context,
  }) => {
    const api = await mockApi(context);
    api.feedStatus = 500;
    await page.goto("/#/start/strategy-quiz");
    const alert = page.getByRole("alert");
    await expect(alert).toContainText("the server answered 500");
    api.feedStatus = 200;
    await alert.getByRole("button", { name: "Retry" }).click();
    await expect(title(page)).toHaveText("Strategy quiz");
  });

  test("with no IndexedDB the session runs, and says that it is not saved", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.addInitScript(() => {
      Object.defineProperty(window, "indexedDB", {
        value: undefined,
        configurable: true,
      });
    });
    await page.goto("/#/start/strategy-quiz");
    await expect(title(page)).toHaveText("Strategy quiz");
    await expect(page.getByRole("status").first()).toContainText("not saved");
    await option(page, "The observers").click();
    await expect(page.locator(".question__why")).toContainText("Right.");
  });

  test("an IndexedDB that fails to open is the same: the session runs, not saved", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.addInitScript(() => {
      Object.defineProperty(window, "indexedDB", {
        value: {
          open() {
            throw new DOMException("denied", "SecurityError");
          },
        },
        configurable: true,
      });
    });
    await page.goto("/#/start/strategy-quiz");
    await expect(title(page)).toHaveText("Strategy quiz");
    await expect(page.getByRole("status").first()).toContainText("not saved");
  });
});

test.describe("phone first", () => {
  test("each button of the bottom bar is at least 44 px high, on every screen of a session", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    const measure = async () => {
      const buttons = bar(page).locator("button, a");
      const count = await buttons.count();
      expect(count).toBeGreaterThan(0);
      for (let i = 0; i < count; i += 1) {
        const box = await buttons.nth(i).boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
        expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
      }
    };
    await page.goto("/#/start/observer-deck");
    await expect(button(page, "Skip")).toBeVisible();
    await measure(); // a warm-up question
    await option(page, "The observers").click();
    await measure();
    await button(page, /^Next/).click();
    await button(page, "Skip").click();
    await expect(frame(page).locator("h1")).toBeVisible();
    await measure(); // the deck
    await button(page, "Finish").click();
    await expect(title(page)).toHaveText("Check");
    await measure(); // the check
    await button(page, "Skip").click();
    await button(page, "Skip").click();
    await button(page, "Skip").click();
    await expect(title(page)).toContainText("Done");
    await measure(); // the done screen
  });

  test("the options of a question are at least 44 px high", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/strategy-quiz");
    const options = page.locator(".question .choice");
    await expect(options.first()).toBeVisible();
    const count = await options.count();
    expect(count).toBe(3);
    for (let i = 0; i < count; i += 1) {
      const box = await options.nth(i).boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
  });

  test("shows the text of a question as text, never as HTML", async ({
    page,
    context,
  }) => {
    const markup = `<b>bold</b><img src=x onerror="window.pwned = 1">`;
    const manifest = manifestSchema.parse({
      id: "markup-quiz",
      version: 1,
      title: "Markup quiz",
      track: "Tests",
      kind: "quiz",
      minutes: 1,
      questions: [
        {
          id: "m-1",
          prompt: markup,
          options: [markup, "Plain"],
          answer: 0,
          why: markup,
        },
      ],
    });
    await mockApi(context, buildCatalog([{ manifest, entry: null }]));
    await page.goto("/#/start/markup-quiz");
    await expect(page.locator(".question__prompt")).toHaveText(markup);
    await option(page, "bold").click();
    await expect(page.locator(".question__why")).toContainText(markup);
    expect(
      await page
        .locator(".question img, .question__prompt b, .choice b")
        .count(),
    ).toBe(0);
    expect(await page.evaluate(() => "pwned" in window)).toBe(false);
  });
});

/** Plays the deck session to its done screen with the answers that the test asks for. */
async function playDeck(
  page: Page,
  answers: {
    warm: [number, number];
    deck: number;
    check: [number, number, number];
  },
) {
  await page.goto("/#/start/observer-deck");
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
}

const misses = (page: Page) => page.locator(".misses > li");

test.describe("the done screen", () => {
  test("shows the score of each step", async ({ page, context }) => {
    await mockApi(context);
    // Warm-up: 1 of 2. Deck: the one question wrong. Check: q-1 wrong, q-2 and q-3 right.
    await playDeck(page, { warm: [0, 1], deck: 1, check: [1, 0, 0] });
    const score = page.locator(".score");
    await expect(score.locator('[data-score="warmup"]')).toHaveText(
      "Warm-up1 of 2",
    );
    await expect(score.locator('[data-score="main"]')).toHaveText(
      "Deck questions0 of 1 first try",
    );
    await expect(score.locator('[data-score="check"]')).toHaveText(
      "Check2 of 3",
    );
    await expect(title(page)).toContainText("Done · ");
    await expect(page.getByText("Saved on this phone")).toBeVisible();
  });

  test("shows a warm-up miss with its why and the item it came from, and no link", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await playDeck(page, { warm: [0, 1], deck: 0, check: [0, 0, 0] });
    const miss = misses(page).filter({ hasText: "From: Strategy quiz" });
    await expect(miss).toHaveCount(1);
    await expect(miss).toContainText(
      "What does an observer do when it is told?",
    );
    await expect(miss).toContainText("It deletes the subject");
    await expect(miss).toContainText("It asks the subject for the new state");
    await expect(miss).toContainText("The observer reads the new state");
    await expect(miss.getByRole("link")).toHaveCount(0);
  });

  test("links a deck miss to its slide, which opens the item there with no new events, and Back returns", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await playDeck(page, { warm: [0, 0], deck: 1, check: [0, 0, 0] });
    const link = page.getByRole("link", { name: "Look again: slide 2" });
    await expect(link).toHaveAttribute("href", "#/look/observer-deck/2");
    const before = await readOutbox(page);

    await link.click();
    await expect(page).toHaveURL(/#\/look\/observer-deck\/2$/);
    // The deck opens at the slide, and the question slide is the one that is shown.
    const deck = frame(page);
    await expect(deck.locator("[data-slide]:not([hidden]) h2")).toHaveText(
      "Who is told when the subject changes?",
    );
    // What the deck does in here is not heard: it answers, and goes on.
    await deck.locator("[data-study-choice]").nth(0).click();
    await deck.locator("#after-answer").click();
    await deck.locator("[data-study-next]:visible").first().click();
    await expect(deck.locator("[data-slide]:not([hidden]) h2")).toHaveText(
      "That is the deck",
    );
    expect(await readOutbox(page)).toEqual(before);

    await page.getByRole("button", { name: "Back" }).click();
    await expect(page).toHaveURL(/#\/session$/);
    await expect(title(page)).toContainText("Done · ");
    expect(await readOutbox(page)).toEqual(before);
  });

  test("links a check miss to the slide that its question names, and only when it names one", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    // The check asks q-1 (slide 2), q-2 (slide 3) and q-3 (no slide): miss all three.
    await playDeck(page, { warm: [0, 0], deck: 0, check: [1, 1, 1] });
    await expect(
      page.getByRole("link", { name: "Look again: slide 2" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Look again: slide 3" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /Look again/ })).toHaveCount(2);
    await expect(misses(page)).toHaveCount(3);
  });

  test("shows the why only for a miss of a quiz", async ({ page, context }) => {
    await mockApi(context);
    await page.goto("/#/start/strategy-quiz");
    await option(page, "The subject").click();
    await button(page, /^Next/).click();
    await option(page, "It asks the subject for the new state").click();
    await button(page, /^Finish/).click();
    await expect(misses(page)).toHaveCount(1);
    await expect(misses(page).first()).toContainText(
      "The subject keeps a list of observers",
    );
    await expect(page.getByRole("link", { name: /Look again/ })).toHaveCount(0);
    await expect(page.locator('[data-score="main"]')).toHaveText(
      "Quiz1 of 2 first try",
    );
  });

  test("takes the rating with one tap, and each change is one rating event", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/strategy-quiz");
    await option(page, "The observers").click();
    await button(page, /^Next/).click();
    await option(page, "It asks the subject for the new state").click();
    await button(page, /^Finish/).click();
    const rate = (name: string) =>
      page
        .getByRole("group", { name: "How was it?" })
        .getByRole("button", { name });
    await expect(rate("About right")).toHaveAttribute("aria-pressed", "false");

    await rate("Too hard").click();
    await expect(rate("Too hard")).toHaveAttribute("aria-pressed", "true");
    await rate("About right").click();
    await expect(rate("About right")).toHaveAttribute("aria-pressed", "true");
    await expect(rate("Too hard")).toHaveAttribute("aria-pressed", "false");
    await rate("About right").click(); // the same again: nothing new

    expect(
      (await eventsSaid(page)).filter((e) => e.startsWith("rating")),
    ).toEqual([
      "rating strategy-quiz about-right",
      "rating strategy-quiz too-hard",
    ]);
    const saved = await readSession(page);
    expect(saved?.state.rating).toBe("about-right");
    const box = await rate("Too easy").boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  });

  test("Home clears the current session", async ({ page, context }) => {
    await mockApi(context);
    await page.goto("/#/start/strategy-quiz");
    await option(page, "The observers").click();
    await button(page, /^Next/).click();
    await option(page, "It asks the subject for the new state").click();
    await button(page, /^Finish/).click();
    expect(await readSession(page)).not.toBeNull();
    await button(page, "Home").click();
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.getByText("No session in progress")).toBeVisible();
    expect(await readSession(page)).toBeNull();
    // The events stay in the outbox, for T-13 to send.
    expect((await readOutbox(page)).length).toBeGreaterThan(0);
  });

  test("keeps a finished session on the done screen after a reload", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await playDeck(page, { warm: [0, 0], deck: 0, check: [0, 0, 0] });
    await page.reload();
    await expect(title(page)).toContainText("Done · ");
    await expect(page.locator('[data-score="warmup"]')).toHaveText(
      "Warm-up2 of 2",
    );
  });
});
