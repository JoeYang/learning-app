import { expect, test, type Page } from "@playwright/test";

// The spike has a server of its own (tools/spike/vite.config.ts), apart from the app's.
test.use({ baseURL: "http://127.0.0.1:5181" });

const address = "/spike/index.html";

/** The seconds that the page shows for the frame's sound. */
async function playTime(page: Page): Promise<number> {
  const text = await page.locator("#r-time").textContent();
  return Number.parseFloat(text ?? "0");
}

test("the item loads in a frame that has no origin and reaches nothing of the page", async ({
  page,
  context,
}) => {
  // Something for the frame to be refused: a cookie, and storage, of the page itself.
  await context.addCookies([
    { name: "secret", value: "of-the-page", url: "http://127.0.0.1:5181" },
  ]);
  await page.goto(address);
  expect(await page.evaluate(() => document.cookie)).toContain("of-the-page");

  const frame = page.locator("#item");
  await expect(frame).toHaveAttribute("sandbox", "allow-scripts");
  await expect(frame).toHaveAttribute("src", /^blob:/);

  // What the frame says of itself, and what the browser says of its message.
  await expect(page.locator("#r-origin")).toHaveText("null");
  await expect(page.locator("#r-message-origin")).toHaveText("null");
  await expect(page.locator("#r-protocol")).toHaveText("blob:");
  await expect(page.locator("#r-cookies")).toContainText("blocked");
  await expect(page.locator("#r-storage")).toContainText("blocked");
  await expect(page.locator("#r-parent")).toContainText("blocked");
  // The frame never reported the value of the cookie.
  await expect(page.locator("body")).not.toContainText("of-the-page");
});

test("one tap on Play starts the sound, the page shows the taps, and the time moves on", async ({
  page,
}) => {
  await page.goto(address);
  await expect(page.locator("#r-sound")).toHaveText("not yet");
  await page
    .frameLocator("#item")
    .getByRole("button", { name: "Play", exact: true })
    .click();

  await expect(page.locator("#r-sound")).toHaveText("started after 1 tap");
  await expect(page.locator("#r-taps")).toHaveText("1");
  await expect.poll(() => playTime(page)).toBeGreaterThan(1);
  const first = await playTime(page);
  await expect.poll(() => playTime(page)).toBeGreaterThan(first);
});

test("the data-address button reports what came of it, whatever the engine does with a big data address", async ({
  page,
}) => {
  await page.goto(address);
  await page
    .frameLocator("#item")
    .getByRole("button", { name: "Play (data address)" })
    .click();
  // Some engines refuse a data address of this size, and others play it. Both are fine
  // here: what must not happen is silence that the page does not report.
  await expect(page.locator("#r-sound")).not.toHaveText("not yet");
  await expect(page.locator("#r-how")).toHaveText("the data address");
  await expect(page.locator("#log")).toHaveValue(
    /R4 sound (started|refused)|R4 the frame's audio failed/,
  );
});

test("Stop stops the sound", async ({ page }) => {
  await page.goto(address);
  const item = page.frameLocator("#item");
  await item.getByRole("button", { name: "Play", exact: true }).click();
  await expect.poll(() => playTime(page)).toBeGreaterThan(0.5);
  await item.getByRole("button", { name: "Stop" }).click();
  await expect(page.locator("#r-sound")).toHaveText("stopped");
  const stopped = await playTime(page);
  await page.waitForTimeout(1200);
  expect(await playTime(page)).toBe(stopped);
});

test("a message from any window but the frame is ignored", async ({ page }) => {
  await page.goto(address);
  await expect(page.locator("#r-origin")).toHaveText("null");
  // A second frame, of the page's own origin, says that the sound started after 7 taps.
  await page.evaluate(() => {
    const other = document.createElement("iframe");
    other.srcdoc =
      "<script>parent.postMessage({ type: 'sound', taps: 7 }, '*');</script>";
    document.body.append(other);
  });
  await expect(page.locator("#log")).toHaveValue(
    /ignored a message from another window/,
  );
  await expect(page.locator("#r-sound")).toHaveText("not yet");
  // The page itself is no better a source.
  await page.evaluate(() => {
    window.postMessage({ type: "tap", count: 99 }, "*");
  });
  await expect(page.locator("#log")).toHaveValue(
    /ignored a message from another window[\s\S]*ignored a message from another window/,
  );
  await expect(page.locator("#r-taps")).toHaveText("0");
});

test("the item is saved with its date, and the next visit uses the saved copy", async ({
  page,
}) => {
  const asked: string[] = [];
  page.on("request", (request) => {
    asked.push(new URL(request.url()).pathname);
  });
  await page.goto(address);
  await expect(page.locator("#item-state")).toContainText("Item saved");
  await expect(page.locator("#item-state")).toContainText(/\d{4}-\d{2}-\d{2}/);
  const fetched = asked.filter((path) => path === "/spike/item.html").length;
  expect(fetched).toBe(1);

  await page.reload();
  await expect(page.locator("#r-origin")).toHaveText("null");
  expect(asked.filter((path) => path === "/spike/item.html")).toHaveLength(1);
});

test.describe("an item that cannot be fetched", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/spike/item.html", (route) =>
      route.fulfill({ status: 404, body: "not found" }),
    );
  });

  test("shows Item not saved, and no frame, when there is no saved copy", async ({
    page,
  }) => {
    await page.goto(address);
    await expect(page.locator("#item-state")).toHaveText("Item not saved");
    await expect(page.locator("#item")).toHaveCount(0);
    await expect(page.locator("#log")).toHaveValue(/item.html answered 404/);
  });
});

test("shows Item not saved when the connection fails", async ({ page }) => {
  await page.route("**/spike/item.html", (route) =>
    route.abort("connectionrefused"),
  );
  await page.goto(address);
  await expect(page.locator("#item-state")).toHaveText("Item not saved");
  await expect(page.locator("#item")).toHaveCount(0);
});
