import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ask } from "../testing/http";
import { DEV_SITE_PLUGIN } from "./plugin";
import { DEV_HOST, DEV_PORT, startDevSite } from "./launch";

const PAGE = "<!doctype html><title>The deck</title>";
const HTML = { accept: "text/html" };

let root: string;
let content: string;
let lines: string[];
const running: ViteDevServer[] = [];

const manifest = {
  id: "a-1",
  version: 1,
  title: "The item a-1",
  track: "Java",
  kind: "deck",
  minutes: 5,
  entry: "index.html",
};

async function launch(over: Parameters<typeof startDevSite>[0] = {}) {
  const server = await startDevSite({
    port: 0,
    contentDir: content,
    logLevel: "silent",
    log: (line) => lines.push(line),
    ...over,
  });
  running.push(server);
  const port = (server.httpServer?.address() as AddressInfo).port;
  return { server, port };
}

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "dev-site-launch-"));
  content = join(root, "content");
  lines = [];
  await mkdir(join(content, "a-1"), { recursive: true });
  await writeFile(
    join(content, "a-1", "manifest.json"),
    JSON.stringify(manifest),
  );
  await writeFile(join(content, "a-1", "index.html"), PAGE);
});

afterAll(async () => {
  await Promise.all(running.map((server) => server.close()));
  await rm(root, { recursive: true, force: true });
});

describe("startDevSite: where it listens", () => {
  it("is 127.0.0.1 and port 5173 by default", () => {
    expect(DEV_HOST).toBe("127.0.0.1");
    expect(DEV_PORT).toBe(5173);
  });

  it.each([
    "0.0.0.0",
    "::",
    "::1",
    "localhost",
    "127.0.0.2",
    "192.168.1.20",
    "example.com",
    "",
    " 127.0.0.1",
  ])("refuses the host %j, and starts nothing", async (host) => {
    const before = running.length;
    await expect(
      startDevSite({ host, port: 0, logLevel: "silent" }),
    ).rejects.toThrow(/127\.0\.0\.1 only/);
    expect(running).toHaveLength(before);
  });

  it("listens on the loopback address and nothing else", async () => {
    const { server } = await launch();
    const address = server.httpServer?.address() as AddressInfo;
    expect(address.address).toBe("127.0.0.1");
    expect(address.family).toBe("IPv4");
  }, 60_000);

  it("fails when the port is taken, and does not move to another one", async () => {
    const { port } = await launch();
    await expect(launch({ port })).rejects.toThrow(/in use/i);
  }, 60_000);
});

describe("startDevSite: the real Vite server with the plugin", () => {
  let port: number;
  let server: ViteDevServer;

  beforeAll(async () => {
    ({ server, port } = await launch());
  }, 60_000);

  it("loads the app's own config and adds the plugin to it", () => {
    const names = server.config.plugins.map((plugin) => plugin.name);
    expect(names).toContain(DEV_SITE_PLUGIN);
    expect(names.some((name) => name.includes("pwa"))).toBe(true);
    expect(server.config.root).toMatch(/packages[\\/]app$/);
  });

  it("answers /api/items with the index of content/, and says so on the terminal", async () => {
    const reply = await ask(port, { path: "/api/items", headers: HTML });
    expect(reply.status).toBe(200);
    expect(reply.headers["content-type"]).toBe("application/json");
    expect(reply.json()).toMatchObject({
      items: [{ manifest: { id: "a-1" } }],
    });
    expect(lines).toContain("serving 1 item from content/");
  });

  it("answers an entry file, in its sandbox", async () => {
    const reply = await ask(port, {
      path: "/items/a-1/1/index.html",
      headers: HTML,
    });
    expect(reply.status).toBe(200);
    expect(reply.text()).toBe(PAGE);
    expect(reply.headers["content-security-policy"]).toBe(
      "sandbox allow-scripts",
    );
  });

  it("answers the app's own page, and the page for an address that is a route of the app", async () => {
    for (const path of ["/", "/library"]) {
      const reply = await ask(port, { path, headers: HTML });
      expect(reply.status).toBe(200);
      expect(reply.text()).toContain('<div id="root">');
    }
  });

  it("answers an address under /api/ or /items/ that is nothing with JSON and a 404, never with the app's page", async () => {
    for (const path of [
      "/api/nope",
      "/items/a-1/9/index.html",
      "/items/z-1/1/index.html",
    ]) {
      const reply = await ask(port, { path, headers: HTML });
      expect(reply.status).toBe(404);
      expect(reply.headers["content-type"]).toBe("application/json");
    }
  });

  it("takes the POST of the outbox", async () => {
    const reply = await ask(port, {
      method: "POST",
      path: "/api/events",
      headers: {
        "content-type": "application/json",
        origin: `http://127.0.0.1:${String(port)}`,
      },
      body: JSON.stringify({
        events: [
          {
            id: "8d6a3a8e-3f0e-4a47-9a53-0d6c1c2f1a01",
            type: "done",
            item: "a-1",
            session: "0c7b7c0e-5b0d-4c6e-8c7e-5a5b5d5d5d01",
            at: "2026-12-07T09:00:00.000Z",
            data: {},
          },
        ],
      }),
    });
    expect(reply.status).toBe(200);
    expect(reply.json()).toMatchObject({
      stored: ["8d6a3a8e-3f0e-4a47-9a53-0d6c1c2f1a01"],
    });
  });

  it("refuses a request that names another host, which Vite checks before the plugin runs", async () => {
    for (const path of ["/api/items", "/items/a-1/1/index.html"]) {
      const reply = await ask(port, {
        path,
        headers: { host: "evil.example" },
      });
      expect(reply.status).toBe(403);
      expect(reply.text()).not.toContain("a-1");
    }
  });
});
