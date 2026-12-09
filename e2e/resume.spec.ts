import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./support/api";
import {
  button,
  expectHome,
  frame,
  option,
  resumeCard,
  strip,
  title,
} from "./support/drive";
import { readOutbox, readSession } from "./support/idb";

const resume = (page: Page) => page.getByRole("link", { name: "Resume" });

/** Writes junk over the saved session, as a crash or an old build could leave it. */
async function damageSession(page: Page, junk: unknown) {
  await page.evaluate(
    (value) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("study");
        open.onerror = () => {
          reject(open.error ?? new Error("open failed"));
        };
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(["meta", "sessions"], "readwrite");
          const current = tx.objectStore("meta").get("current");
          current.onsuccess = () => {
            tx.objectStore("sessions").put(value, current.result as string);
          };
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            reject(tx.error ?? new Error("write failed"));
          };
        };
      }),
    junk,
  );
}

test.describe("closing the page and opening it again", () => {
  test("in a quiz: Home offers Resume, and it opens the same question with the answer kept", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/strategy-quiz");
    await option(page, "The observers").click();
    await button(page, /^Next/).click();
    await expect(page.locator(".topbar__side")).toContainText("2 of 2");
    // The state is saved at every change: wait for the saved record to show question 2.
    await expect
      .poll(async () => (await readSession(page))?.state.index)
      .toBe(1);
    await page.close();

    const again = await context.newPage();
    await again.goto("/");
    await expect(resume(again)).toBeVisible();
    await expect(resumeCard(again).getByText("Strategy quiz")).toBeVisible();
    await expect(
      resumeCard(again).getByText("Quiz, question 2 of 2"),
    ).toBeVisible();
    await resume(again).click();

    await expect(again).toHaveURL(/#\/session$/);
    await expect(title(again)).toHaveText("Strategy quiz");
    await expect(again.locator(".topbar__side")).toContainText("2 of 2");
    await expect(again.locator('[data-question="q-2"]')).toBeVisible();
    // Question 1's answer is kept, and is still one event.
    const saved = await readSession(again);
    expect(saved?.state.answers).toEqual([
      expect.objectContaining({
        step: "main",
        q: "q-1",
        choice: 0,
        correct: true,
      }),
    ]);
    expect((await readOutbox(again)).map((e) => e.type)).toEqual(["answer"]);
    // And it can go on from there.
    await option(again, "It asks the subject for the new state").click();
    await button(again, /^Finish/).click();
    await expect(title(again)).toContainText("Done");
  });

  test("at slide 2 of a deck: Home says so, the deck opens at slide 2, and the session finishes with each answer once", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/observer-deck");
    const deck = frame(page);
    await deck.locator("[data-study-next]:visible").first().click();
    await expect(deck.locator("[data-slide]:not([hidden]) h2")).toHaveText(
      "Who is told when the subject changes?",
    );
    await expect
      .poll(async () => (await readSession(page))?.state.progress)
      .toEqual({ at: 2, of: 3 });
    await page.close();

    const again = await context.newPage();
    await again.goto("/");
    await expect(
      resumeCard(again).getByText("Resume at slide 2"),
    ).toBeVisible();
    await resume(again).click();

    // The deck step, and the deck is at slide 2.
    await expect(title(again)).toHaveText("The Observer pattern");
    await expect(
      again
        .getByRole("list", { name: "Steps of this session" })
        .locator('[data-step="main"]'),
    ).toHaveAttribute("data-status", "now");
    const deckAgain = frame(again);
    await expect(deckAgain.locator("[data-slide]:not([hidden]) h2")).toHaveText(
      "Who is told when the subject changes?",
    );
    // Opening the deck again at its slide is not new progress: nothing is made twice.
    await again.waitForTimeout(300);
    expect(
      (await readOutbox(again)).filter((e) => e.type === "progress"),
    ).toHaveLength(2);

    // Finish: answer on slide 2, go on, finish the deck, the check.
    await deckAgain.locator("[data-study-choice]").nth(1).click();
    await deckAgain.locator("#after-answer").click();
    await deckAgain.locator("[data-study-next]:visible").first().click();
    await button(again, /^Continue/).click();
    for (const [i] of [0, 1, 2].entries()) {
      await option(again, /./).first().click();
      await button(again, i === 2 ? /^Finish/ : /^Next/).click();
    }
    await expect(title(again)).toContainText("Done");

    // The done screen counts the answers from before the close.
    await expect(again.locator('[data-score="main"]')).toHaveText(
      "Deck questions0 of 1 first try",
    );
    await expect(again.locator('[data-score="check"]')).toHaveText(
      "Check3 of 3",
    );

    // Every answer is in the outbox once.
    const events = await readOutbox(again);
    const answers = events
      .filter((e) => e.type === "answer")
      .map(
        (e) =>
          `${e.item} ${(e.data as { step: string; q: string }).step} ${(e.data as { q: string }).q}`,
      )
      .sort();
    expect(answers).toEqual(
      [
        "observer-deck main q-1",
        "observer-deck check q-1",
        "observer-deck check q-2",
        "observer-deck check q-3",
      ].sort(),
    );
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
    expect(events.filter((e) => e.type === "done")).toHaveLength(1);
  });

  test("in the check: it opens at the same question", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/observer-deck");
    await expect(frame(page).locator("h1")).toBeVisible();
    await button(page, "Finish").click();
    await option(page, /./).first().click();
    await button(page, /^Next/).click();
    await expect(page.locator(".topbar__side")).toContainText("2 of 3");
    await expect
      .poll(async () => (await readSession(page))?.state.index)
      .toBe(1);
    await page.close();

    const again = await context.newPage();
    await again.goto("/");
    await expect(resumeCard(again).getByText("Check")).toBeVisible();
    await resume(again).click();
    await expect(title(again)).toHaveText("Check");
    await expect(again.locator(".topbar__side")).toContainText("2 of 3");
  });

  test("in a listen: it starts from the position that was saved", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/median-voter");
    await expect(title(page)).toHaveText("The median voter");
    // The audio is a second long, so a saved position is written into the saved record.
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open("study");
          open.onerror = () => {
            reject(open.error ?? new Error("open failed"));
          };
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction(["meta", "sessions"], "readwrite");
            const current = tx.objectStore("meta").get("current");
            current.onsuccess = () => {
              const id = current.result as string;
              const record = tx.objectStore("sessions").get(id);
              record.onsuccess = () => {
                const saved = record.result as {
                  state: { listenPosition: number; rev: number };
                };
                saved.state.listenPosition = 0.7;
                saved.state.rev += 1;
                tx.objectStore("sessions").put(saved, id);
              };
            };
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
          };
        }),
    );
    await page.close();

    const again = await context.newPage();
    // Note every time that the page sets the position of an audio element.
    await again.addInitScript(() => {
      const seeks: number[] = [];
      Object.assign(window, { __seeks: seeks });
      const proto = HTMLMediaElement.prototype;
      const original = Object.getOwnPropertyDescriptor(proto, "currentTime");
      if (original?.set === undefined) return;
      // The setter is taken off its object on purpose: it is called again with `this` set.
      // eslint-disable-next-line @typescript-eslint/unbound-method
      const set = original.set;
      Object.defineProperty(proto, "currentTime", {
        ...original,
        set(this: HTMLMediaElement, value: number) {
          seeks.push(value);
          set.call(this, value);
        },
      });
    });
    await again.goto("/");
    await expect(resumeCard(again).getByText("Resume at 0:00")).toBeVisible();
    await resume(again).click();
    await expect(title(again)).toHaveText("The median voter");
    // A phone loads the audio when it is played, so play it: it starts at the saved position.
    await again.getByRole("button", { name: "Play", exact: true }).click();
    await expect
      .poll(() =>
        again.evaluate(
          () => (window as unknown as { __seeks: number[] }).__seeks,
        ),
      )
      .toContain(0.7);
  });
});

test.describe("a saved session that cannot be read", () => {
  test("a damaged record gives Home a note and no Resume", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/strategy-quiz");
    await expect(title(page)).toHaveText("Strategy quiz");
    await damageSession(page, { version: 1, state: { id: "x" } });
    await page.goto("/#/");
    const note = page.getByRole("status");
    await expect(note).toContainText("saved session");
    await expect(note).toContainText("damaged");
    await expect(resume(page)).toHaveCount(0);
    await expectHome(page);
    // The record is dropped: the note is shown once.
    await page.reload();
    await expect(page.getByRole("status")).toHaveCount(0);
    expect(await readSession(page)).toBeNull();
  });

  test("a record of an unknown version is dropped with a note too", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/strategy-quiz");
    await expect(title(page)).toHaveText("Strategy quiz");
    await damageSession(page, { version: 99, state: {} });
    await page.goto("/#/");
    await expect(page.getByRole("status")).toContainText(
      "unknown format version 99",
    );
    await expect(resume(page)).toHaveCount(0);
  });

  test("a session that was left on its done screen can be seen again, and Home there clears it", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/strategy-quiz");
    await option(page, "The observers").click();
    await button(page, /^Next/).click();
    await option(page, "It asks the subject for the new state").click();
    await button(page, /^Finish/).click();
    await expect(title(page)).toContainText("Done");
    await page.goto("/#/");
    await page.reload();
    await expect(
      resumeCard(page).getByText("Done: see how it went"),
    ).toBeVisible();
    await resume(page).click();
    await expect(title(page)).toContainText("Done");
    await button(page, "Home").click();
    await expectHome(page);
    expect(await readSession(page)).toBeNull();
  });
});

/**
 * What the app saved before warm-ups were taken out: the state of a session today, with the
 * `warmup` field of two questions, and one answer given in the warm-up.
 */
const oldWarmup = [
  {
    item: "strategy-quiz",
    title: "Strategy quiz",
    question: {
      id: "q-1",
      prompt: "Prompt of q-1?",
      options: ["Right", "Wrong"],
      answer: 0,
      why: "Why q-1.",
    },
  },
  {
    item: "strategy-quiz",
    title: "Strategy quiz",
    question: {
      id: "q-2",
      prompt: "Prompt of q-2?",
      options: ["Right", "Wrong"],
      answer: 0,
      why: "Why q-2.",
    },
  },
];
const oldAnswer = {
  step: "warmup",
  item: "strategy-quiz",
  q: "q-1",
  choice: 0,
  correct: true,
  firstTry: true,
  slide: null,
};

test.describe("a session saved before warm-ups were taken out", () => {
  test("that stopped in a warm-up resumes at the deck, and the next save has no warm-up", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/observer-deck");
    await expect(frame(page).locator("h1")).toBeVisible();
    const saved = await readSession(page);
    await damageSession(page, {
      version: 1,
      state: {
        ...saved?.state,
        warmup: oldWarmup,
        step: "warmup",
        index: 1,
        answers: [oldAnswer],
        progress: null,
      },
    });
    await page.close();

    const again = await context.newPage();
    await again.goto("/");
    await expect(
      resumeCard(again).getByText("At the start of the deck"),
    ).toBeVisible();
    await resume(again).click();
    await expect(title(again)).toHaveText("The Observer pattern");
    await expect(frame(again).locator("h1")).toBeVisible();
    await expect(strip(again).locator('[data-step="warmup"]')).toHaveCount(0);
    await expect(strip(again).locator('[data-step="main"]')).toHaveAttribute(
      "data-status",
      "now",
    );

    // The deck opens at its first slide, and that is saved in today's format.
    await frame(again).locator("[data-study-next]:visible").first().click();
    await expect
      .poll(async () => {
        const now = await readSession(again);
        return now === null ? null : "warmup" in now.state;
      })
      .toBe(false);

    // It goes on to the end; the old warm-up answer is not scored.
    await frame(again).locator("[data-study-choice]").nth(0).click();
    await frame(again).locator("#after-answer").click();
    await frame(again).locator("[data-study-next]:visible").first().click();
    await button(again, /^Continue/).click();
    for (const [i, choice] of [0, 0, 0].entries()) {
      await option(again, /./).nth(choice).click();
      await button(again, i === 2 ? /^Finish/ : /^Next/).click();
    }
    await expect(title(again)).toContainText("Done");
    await expect(again.locator('[data-score="warmup"]')).toHaveCount(0);
    await expect(again.locator('[data-score="main"]')).toHaveText(
      "Deck questions1 of 1 first try",
    );
  });

  test("that was finished still lists as history, with no warm-up score", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/strategy-quiz");
    await option(page, "The observers").click();
    await button(page, /^Next/).click();
    await option(page, "It asks the subject for the new state").click();
    await button(page, /^Finish/).click();
    await expect(title(page)).toContainText("Done");
    await expect
      .poll(async () => (await readSession(page))?.state.step)
      .toBe("done");
    const saved = await readSession(page);
    await damageSession(page, {
      version: 1,
      state: {
        ...saved?.state,
        warmup: oldWarmup,
        answers: [oldAnswer, ...(saved?.state.answers as unknown[])],
      },
    });

    await page.goto("/#/progress");
    await expect(page.getByText("1 session")).toBeVisible();
    const recent = page
      .getByRole("list", { name: "Recent sessions" })
      .getByRole("listitem");
    await expect(recent).toHaveCount(1);
    await expect(recent.first()).toContainText("Strategy quiz");
    await expect(recent.first()).toContainText("main 2 of 2");
    await expect(recent.first()).not.toContainText("warm-up");
  });
});
