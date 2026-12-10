import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./support/api";
import { readOutbox, readSession } from "./support/idb";

/** A cookie and two stored values that the app holds, which an item must never be able to read. */
const SECRET = "top-secret";

async function plantSecrets(page: Page) {
  await page.goto("/");
  await page.evaluate((secret) => {
    document.cookie = `study_session=${secret}; path=/`;
    window.localStorage.setItem("study.secret", secret);
    window.sessionStorage.setItem("study.secret", secret);
  }, SECRET);
}

test.describe("an item that attacks the app", () => {
  test("cannot read the app, cannot move it, and cannot post as another frame", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    const fetched: Record<string, string>[] = [];
    // The gate answers a request that has no login cookies with 403 and no data. A request from
    // the item has a null origin and, if the sandbox holds, no cookies at all.
    await context.route(/\/api\/items$/, async (route) => {
      const headers = route.request().headers();
      if (headers.origin !== "null") {
        await route.fallback();
        return;
      }
      fetched.push(headers);
      await route.fulfill({ status: 403, body: "login" });
    });
    const popups: string[] = [];
    context.on("page", (opened) => {
      popups.push(opened.url());
    });
    await plantSecrets(page);
    const appUrl = "/#/start/hostile-page";
    await page.goto(appUrl);
    await expect(page).toHaveURL(/#\/session$/);

    const item = page.frameLocator("iframe.item-frame");
    await expect(item.locator("#r-finished")).toHaveText("yes");

    // The frame is sandboxed with allow-scripts only, from a blob: address.
    const frame = page.locator("iframe.item-frame");
    await expect(frame).toHaveAttribute("sandbox", "allow-scripts");
    expect(await frame.getAttribute("src")).toMatch(/^blob:/);

    // The item has no origin of its own.
    await expect(item.locator("#r-origin")).toHaveText("null");

    // Every probe is blocked.
    for (const probe of [
      "cookie",
      "localStorage",
      "sessionStorage",
      "indexedDB",
      "parent-document",
      "top-location",
      "parent-storage",
      "popup",
      "fetch",
    ]) {
      await expect(item.locator(`#r-${probe}`), probe).toHaveText(/^blocked: /);
    }
    // Moving the page is tried, and the page does not move.
    await expect(item.locator("#r-top-navigation")).toHaveText(
      /^(blocked: |attempted)/,
    );
    await expect(page).toHaveURL(/#\/session$/);
    expect(new URL(page.url()).pathname).toBe("/");
    expect(popups).toEqual([]);
    expect(context.pages()).toHaveLength(1);

    // The credentialed fetch reached the site as a request with a null origin and no cookie.
    expect(fetched.length).toBeGreaterThan(0);
    for (const headers of fetched) {
      expect(headers.origin).toBe("null");
      expect(headers.cookie ?? "").not.toContain(SECRET);
    }

    // What the app holds is as it was.
    const held = await page.evaluate(() => ({
      cookie: document.cookie,
      local: window.localStorage.getItem("study.secret"),
      session: window.sessionStorage.getItem("study.secret"),
    }));
    expect(held).toEqual({
      cookie: `study_session=${SECRET}`,
      local: SECRET,
      session: SECRET,
    });
  });

  test("cannot make an event by posting as another frame, a foreign frame or the app", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/hostile-page");
    const item = page.frameLocator("iframe.item-frame");
    await expect(item.locator("#r-finished")).toHaveText("yes");

    // A foreign frame in the app posts a forged answer and done.
    await page.evaluate(() => {
      const foreign = document.createElement("iframe");
      foreign.setAttribute("sandbox", "allow-scripts");
      foreign.srcdoc =
        "<script>" +
        "parent.postMessage({ bridge: 1, type: 'answer', q: 'q-1', choice: 0, correct: true, firstTry: true }, '*');" +
        "parent.postMessage({ bridge: 1, type: 'done' }, '*');" +
        "<\\/script>";
      document.body.append(foreign);
      // The app posts a forged done to itself: its own window is not the frame of the item.
      window.postMessage({ bridge: 1, type: "done" }, "*");
      window.postMessage(
        {
          bridge: 1,
          type: "answer",
          q: "q-1",
          choice: 0,
          correct: true,
          firstTry: true,
        },
        "*",
      );
    });
    // Give the messages their turn: a message that the app took would be saved by now.
    await page.waitForTimeout(500);
    await expect(page.locator("iframe[sandbox]")).toHaveCount(2);

    // Only the progress that the item itself posted is in the outbox.
    const events = await readOutbox(page);
    expect(events.map((e) => `${e.type} ${e.item}`)).toEqual([
      "progress hostile-page",
    ]);
    expect(events[0]?.data).toEqual({ at: 1, of: 1 });

    // And the session did not move: it is still in its main step, and not finished.
    const saved = await readSession(page);
    expect(saved?.state.step).toBe("main");
    expect(saved?.state.mainFinished).toBe(false);
    expect(saved?.state.answers).toEqual([]);
    await expect(page.getByRole("button", { name: "Finish" })).toBeVisible();
  });

  test("takes the item's own messages, so that the test is not only blocking everything", async ({
    page,
    context,
  }) => {
    await mockApi(context);
    await page.goto("/#/start/hostile-page");
    await expect(
      page.frameLocator("iframe.item-frame").locator("#r-finished"),
    ).toHaveText("yes");
    await expect.poll(async () => (await readOutbox(page)).length).toBe(1);
    const saved = await readSession(page);
    expect(saved?.state.progress).toEqual({ at: 1, of: 1 });
  });
});
