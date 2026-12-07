import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ViteDevServer } from "vite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEV_SITE_PLUGIN, devSite } from "./plugin";

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "dev-site-plugin-"));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

/** A dev server that only takes middlewares, and keeps the ones it was given. */
function fakeServer() {
  const used: unknown[] = [];
  const server = {
    middlewares: {
      use: (middleware: unknown) => {
        used.push(middleware);
      },
    },
  } as unknown as ViteDevServer;
  return { server, used };
}

describe("devSite (the Vite plugin)", () => {
  it("runs for the dev server only, and its name is the string that e2e/dev-site.spec.ts looks for in the builds", () => {
    const plugin = devSite({ contentDir: root, log: () => undefined });
    expect(plugin.name).toBe(DEV_SITE_PLUGIN);
    expect(DEV_SITE_PLUGIN).toBe("learning-app-dev-site");
    expect(plugin.apply).toBe("serve");
  });

  it("seeds the items and then puts its middleware on the dev server, ahead of Vite's own", async () => {
    await mkdir(join(root, "a-1"));
    await writeFile(
      join(root, "a-1", "manifest.json"),
      JSON.stringify({
        id: "a-1",
        version: 1,
        title: "A",
        track: "Java",
        kind: "deck",
        minutes: 5,
        entry: "index.html",
      }),
    );
    const { server, used } = fakeServer();
    const seen: string[] = [];
    const plugin = devSite({
      contentDir: root,
      log: (line) => seen.push(line),
    });
    await plugin.configureServer(server);
    expect(used).toHaveLength(1);
    expect(typeof used[0]).toBe("function");
    expect(seen).toEqual(["serving 1 item from content/"]);
  });

  it("says how many items it serves, in the plural too", async () => {
    const seen: string[] = [];
    const { server } = fakeServer();
    await devSite({
      contentDir: join(root, "missing"),
      log: (line) => seen.push(line),
    }).configureServer(server);
    expect(seen).toEqual(["serving 0 items from content/"]);
  });
});
