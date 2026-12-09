import type { Page } from "@playwright/test";
import {
  appVersion,
  cachedUrls,
  expect,
  test,
  waitForShell,
} from "./support/offline-fixture";

/**
 * The service worker of the built app (T-13). It keeps the app shell and nothing else, and a
 * new version replaces the old one only on Home. The tests run on port 5182, on two builds (A and
 * B) that the fake site serves by turns (e2e/support/fake-api.ts).
 */

const heading = (page: Page) =>
  page.getByRole("heading", { name: "Joe's Learning App" });

/** Asks the browser to look for a new version of the worker now, as the app does at each open. */
const checkForUpdate = (page: Page) =>
  page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration?.update().catch(() => undefined);
  });

const waitingWorker = (page: Page) =>
  page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return (
      registration?.waiting !== null && registration?.waiting !== undefined
    );
  });

test("after one open with signal, an offline reload opens the app", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(heading(page)).toBeVisible();
  await waitForShell(page);
  await context.setOffline(true);
  await page.reload();
  await expect(heading(page)).toBeVisible();
  expect(await appVersion(page)).toBe("e2e-a");
});

test("the caches hold the app shell and no API, item or login page", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await waitForShell(page);
  const urls = (await cachedUrls(page)).map((u) => new URL(u).pathname);
  expect(urls.length).toBeGreaterThan(2);
  expect(urls).toContain("/index.html");
  for (const path of urls) {
    expect(path).not.toMatch(/^\/api\//);
    expect(path).not.toMatch(/^\/items\//);
    expect(path).not.toContain("login.html");
    expect(path).toMatch(/^\/(index\.html|manifest\.webmanifest|assets\/.+)$/);
  }
});

test("a navigation to /login.html is not served by the worker", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await waitForShell(page);
  const response = await page.goto("/login.html");
  expect(response?.status()).toBe(200);
  expect(response?.fromServiceWorker()).toBe(false);
  // Offline it is not there: the worker has no copy to give.
  await context.setOffline(true);
  await expect(page.goto("/login.html")).rejects.toThrow();
});

test("a new version replaces the old one at the next open, and works offline", async ({
  page,
  context,
  run,
}) => {
  await page.goto("/");
  await waitForShell(page);
  expect(await appVersion(page)).toBe("e2e-a");
  await run.useBuild("b");
  await page.reload();
  // The page checks for an update at its start, and applies it on Home.
  await expect.poll(() => appVersion(page), { timeout: 30_000 }).toBe("e2e-b");
  await waitForShell(page);
  await context.setOffline(true);
  await page.reload();
  await expect(heading(page)).toBeVisible();
  expect(await appVersion(page)).toBe("e2e-b");
});

test.describe.configure({ timeout: 60_000 });

test("a new version that arrives in a session waits, and is applied back on Home with the session kept", async ({
  page,
  run,
}) => {
  await page.goto("/");
  await waitForShell(page);
  await page.goto("/#/start/strategy-quiz");
  await expect(
    page.getByRole("navigation", { name: "Session controls" }),
  ).toBeVisible();
  await expect(page.locator(".question")).toBeVisible();
  await run.useBuild("b");
  await checkForUpdate(page);
  await expect.poll(() => waitingWorker(page), { timeout: 30_000 }).toBe(true);
  // It is waiting, and the session goes on under the old version.
  await page.waitForTimeout(500);
  expect(await appVersion(page)).toBe("e2e-a");
  await expect(page.locator(".question")).toBeVisible();
  expect(page.url()).toContain("#/session");
  // Back on Home: the new version is applied.
  await page.evaluate(() => {
    window.location.hash = "#/";
  });
  await expect.poll(() => appVersion(page), { timeout: 30_000 }).toBe("e2e-b");
  // The session was kept: Home offers to resume it.
  await expect(
    page.getByRole("region", { name: "A session in progress" }),
  ).toBeVisible();
});

test("a new version that takes over during a session does not reload it, and is applied back on Home", async ({
  page,
  run,
}) => {
  await page.goto("/");
  await waitForShell(page);
  // Opened again under the worker, as every open after the first: the page registers it as
  // an update, and the plugin of the worker reloads on a take-over unless told otherwise.
  await page.reload();
  await waitForShell(page);
  await page.goto("/#/start/strategy-quiz");
  await expect(page.locator(".question")).toBeVisible();
  await run.useBuild("b");
  await checkForUpdate(page);
  await expect.poll(() => waitingWorker(page), { timeout: 30_000 }).toBe(true);
  // The page has heard that a version waits. Then it takes over in the middle of the session,
  // as a take-over asked for at the start and come late does, or one made by another tab.
  await page.waitForTimeout(500);
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    registration?.waiting?.postMessage({ type: "SKIP_WAITING" });
  });
  await expect.poll(() => waitingWorker(page), { timeout: 30_000 }).toBe(false);
  // The session is not reloaded under the person: it goes on, on the old build.
  await page.waitForTimeout(1500);
  expect(await appVersion(page)).toBe("e2e-a");
  expect(page.url()).toContain("#/session");
  await expect(page.locator(".question")).toBeVisible();
  // Back on Home, the page reloads on the new version, and the session is kept.
  await page.evaluate(() => {
    window.location.hash = "#/";
  });
  await expect.poll(() => appVersion(page), { timeout: 30_000 }).toBe("e2e-b");
  await expect(
    page.getByRole("region", { name: "A session in progress" }),
  ).toBeVisible();
});

test("a new version whose files fail leaves the old one working offline", async ({
  page,
  context,
  run,
}) => {
  await page.goto("/");
  await waitForShell(page);
  await run.useBuild("b");
  await run.breakAssets(500);
  await checkForUpdate(page);
  // The worker of B cannot fill its cache, so it never takes over.
  await page.waitForTimeout(1500);
  expect(await waitingWorker(page)).toBe(false);
  await context.setOffline(true);
  await page.reload();
  await expect(heading(page)).toBeVisible();
  expect(await appVersion(page)).toBe("e2e-a");
});

test("an update check while offline changes nothing", async ({
  page,
  context,
  run,
}) => {
  await page.goto("/");
  await waitForShell(page);
  await run.useBuild("b");
  // B is there, but the network is gone: for the page, and for the worker's own requests.
  await run.cut();
  await context.setOffline(true);
  await checkForUpdate(page);
  await page.waitForTimeout(500);
  expect(await waitingWorker(page)).toBe(false);
  expect(await appVersion(page)).toBe("e2e-a");
  await page.reload();
  await expect(heading(page)).toBeVisible();
  expect(await appVersion(page)).toBe("e2e-a");
});
