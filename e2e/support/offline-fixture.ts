import { randomUUID } from "node:crypto";
import { test as base, expect, type Page } from "@playwright/test";
import { buildCatalog, type Catalog } from "./catalog";
import type { Seed } from "./fake-api";

/**
 * The fixture of the offline specs. They run on the built app with a fake of the site
 * (`vite.app.config.ts`, `fake-api.ts`), on port 5182. Each test gets a run of its own, named by
 * the cookie `e2e-run`, so that tests in parallel never see each other's events.
 */

export const appURL = "http://127.0.0.1:5182";
const COOKIE = "e2e-run";

/** An event that the fake site received, and how many times its id arrived. */
export interface Received {
  id: string;
  count: number;
  event: { type: string; item: string; session: string; at: string };
}

/** The controls of one run (see the list at the top of `fake-api.ts`). */
export interface RunControl {
  readonly id: string;
  /** Replaces the items index and the item files. The default is T-9's catalog. */
  seed(catalog?: Catalog): Promise<void>;
  /** Serves the run the files of build A or build B. */
  useBuild(build: "a" | "b"): Promise<void>;
  /** Makes the next `count` posts to the events route answer with `status`. */
  failPosts(count: number, status: number): Promise<void>;
  /** Makes the files under `/assets/` of build B answer with `status`, or with their own answer when null. */
  breakAssets(status: number | null): Promise<void>;
  /**
   * Cuts the site off: every request of the run, a worker's included, is dropped as if there
   * were no network. `restore` undoes it. (`context.setOffline` does not reach a service worker.)
   */
  cut(): Promise<void>;
  restore(): Promise<void>;
  /** The events the site has received. */
  events(): Promise<Received[]>;
  /** The API and item requests the site has seen, as `METHOD path`. */
  requests(): Promise<string[]>;
}

/** What the fake site answers, made from a catalog. */
export function seedOf(catalog: Catalog): Seed {
  return {
    index: catalog.index,
    topics: catalog.topics,
    progress: catalog.progress,
    items: catalog.items.flatMap(({ manifest, entry }) =>
      entry === null || !("entry" in manifest)
        ? []
        : [
            {
              id: manifest.id,
              version: manifest.version,
              entry: manifest.entry,
              contentType: entry.contentType,
              body: Buffer.from(entry.body).toString("base64"),
            },
          ],
    ),
  };
}

function controlOf(id: string): RunControl {
  const base = `${appURL}/__e2e/runs/${id}`;
  const post = async (action: string, body: unknown): Promise<void> => {
    const response = await fetch(`${base}/${action}`, {
      method: "POST",
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`${action}: ${String(response.status)}`);
  };
  const get = async <T>(action: string): Promise<T> => {
    const response = await fetch(`${base}/${action}`);
    if (!response.ok) throw new Error(`${action}: ${String(response.status)}`);
    return (await response.json()) as T;
  };
  return {
    id,
    seed: (catalog = buildCatalog()) => post("seed", seedOf(catalog)),
    useBuild: (build) => post("build", { build }),
    failPosts: (count, status) => post("fail-posts", { count, status }),
    breakAssets: (status) => post("break-assets", { status }),
    cut: () => post("network", { down: true }),
    restore: () => post("network", { down: false }),
    events: async () => (await get<{ events: Received[] }>("events")).events,
    requests: async () =>
      (await get<{ requests: string[] }>("requests")).requests,
  };
}

export const test = base.extend<{ run: RunControl }>({
  baseURL: appURL,
  // `auto`: every test has a run, whether it names it or not.
  run: [
    async ({ context }, use) => {
      const run = controlOf(randomUUID());
      await context.addCookies([{ name: COOKIE, value: run.id, url: appURL }]);
      await run.seed();
      await use(run);
    },
    { auto: true },
  ],
});

export { expect };

/** The version the page shows: `data-app-version` of the root element. */
export const appVersion = (page: Page): Promise<string | null> =>
  page.locator("#root").getAttribute("data-app-version");

/** Waits until a service worker controls the page: the app shell is cached and works offline. */
export async function waitForShell(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(
          async () =>
            "serviceWorker" in navigator &&
            (await navigator.serviceWorker.getRegistration())?.active != null &&
            navigator.serviceWorker.controller !== null,
        ),
      { timeout: 20_000 },
    )
    .toBe(true);
}

/** The names of every cache of the page, and every URL in them. */
export function cachedUrls(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) urls.push(request.url);
    }
    return urls;
  });
}
