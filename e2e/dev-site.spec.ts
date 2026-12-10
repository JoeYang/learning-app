import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

// The dev site of `npm run dev` (tools/src/dev-site) is a Vite plugin that only its launcher
// adds. Neither the dev server of these tests (port 5180, `npm run dev -w packages/app`) nor a
// build may have it. This is the name of the plugin, `DEV_SITE_PLUGIN` in
// tools/src/dev-site/plugin.ts, which its test pins.
const DEV_SITE = "learning-app-dev-site";

const HTML = { accept: "text/html" };

test("the dev server of the e2e tests has no dev site: an address of the API is the app's own page", async ({
  request,
}) => {
  for (const path of ["/api/items", "/api/topics", "/items/x/1/index.html"]) {
    const reply = await request.get(path, { headers: HTML });
    expect(reply.status(), path).toBe(200);
    expect(reply.headers()["content-type"], path).toContain("text/html");
    expect(await reply.text(), path).toContain('<div id="root">');
  }
});

/** Every file under `folder`, with the folders beneath it. */
function filesUnder(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

test("the builds of the app have no trace of the dev site", () => {
  const builds = join(import.meta.dirname, "..", "packages", "app", "build");
  // `build:e2e` made both before the tests started: two builds, the page and its script in each.
  const files = ["e2e-a", "e2e-b"].flatMap((build) =>
    filesUnder(join(builds, build)),
  );
  expect(files.length).toBeGreaterThan(4);
  for (const file of files) {
    expect(readFileSync(file, "utf8"), file).not.toContain(DEV_SITE);
  }
});
