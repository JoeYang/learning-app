import { connect } from "node:net";
import { StoreError, createRoutes } from "@joes-learning-app/api";
import { manifestSchema } from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ask, startServer, type TestServer } from "../testing/http";
import { handleApi } from "./api-route";
import { MemoryStore } from "./memory-store";

const event = (n: number, over: Record<string, unknown> = {}) => ({
  id: `8d6a3a8e-3f0e-4a47-9a53-0d6c1c2f1a0${String(n)}`,
  type: "done",
  item: "java-ll-1-object-pool",
  session: "0c7b7c0e-5b0d-4c6e-8c7e-5a5b5d5d5d01",
  at: "2026-12-07T09:00:00.000Z",
  data: {},
  ...over,
});

let store: MemoryStore;
let site: TestServer;
let faults: { message: string; error: unknown }[];

beforeEach(async () => {
  store = new MemoryStore();
  faults = [];
  const log = (message: string, error: unknown) => {
    faults.push({ message, error });
  };
  const routes = createRoutes({ store, log });
  site = await startServer((req, res) => {
    void handleApi(req, res, { routes, origin: site.origin, log });
  });
});

afterEach(async () => {
  await site.close();
});

const get = (path: string) => ask(site.port, { path });
const post = (
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
) =>
  ask(site.port, {
    method: "POST",
    path,
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("handleApi: the routes answer", () => {
  it("lists the items of the store, with the headers of the site's answers", async () => {
    store.setItems([
      {
        manifest: manifestSchema.parse({
          id: "a-1",
          version: 1,
          title: "A",
          track: "Java",
          kind: "deck",
          minutes: 5,
          entry: "index.html",
        }),
        publishedAt: "2026-12-07T09:00:00.000Z",
      },
    ]);
    const reply = await get("/api/items");
    expect(reply.status).toBe(200);
    expect(reply.json()).toMatchObject({
      items: [{ manifest: { id: "a-1" } }],
    });
    expect(reply.headers["content-type"]).toBe("application/json");
    expect(reply.headers["cache-control"]).toBe("no-store");
    expect(reply.headers["x-content-type-options"]).toBe("nosniff");
    expect(reply.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("answers an empty index when there are no items", async () => {
    expect((await get("/api/items")).json()).toEqual({ items: [] });
  });

  it("answers the feed with no entries at version 0, and takes the query string for what it is", async () => {
    const reply = await get("/api/feed?now=1");
    expect(reply.status).toBe(200);
    expect(reply.json()).toMatchObject({ version: 0, entries: [] });
  });

  it("answers 404 for an address that is not a route, and for the owner's routes", async () => {
    expect((await get("/api/nope")).status).toBe(404);
    expect((await get("/api/owner/results")).status).toBe(404);
  });

  it("answers 405 for a method that the address does not take", async () => {
    expect((await get("/api/events")).status).toBe(405);
    expect((await post("/api/items", {})).status).toBe(405);
  });
});

describe("handleApi: the methods", () => {
  it.each(["PUT", "DELETE", "PATCH", "OPTIONS", "HEAD"])(
    "answers 405 for %s, with the methods it takes, and never reaches the routes",
    async (method) => {
      const reply = await ask(site.port, { method, path: "/api/items" });
      expect(reply.status).toBe(405);
      expect(reply.headers.allow).toBe("GET, POST");
    },
  );
});

describe("handleApi: events", () => {
  it("stores a good batch", async () => {
    const reply = await post("/api/events", { events: [event(1), event(2)] });
    expect(reply.status).toBe(200);
    expect(reply.json()).toEqual({
      stored: [event(1).id, event(2).id],
      refused: [],
    });
    expect(store.events().map((e) => e.id)).toEqual([event(1).id, event(2).id]);
    expect(store.events()[0]?.received).toMatch(/^\d{4}-\d\d-\d\dT/);
  });

  it("refuses the one bad event of a batch and stores the rest", async () => {
    const reply = await post("/api/events", {
      events: [event(1), event(2, { type: "dance" }), event(3)],
    });
    expect(reply.status).toBe(200);
    const answer = reply.json() as {
      stored: string[];
      refused: { index: number; id: string | null; reason: string }[];
    };
    expect(answer.stored).toEqual([event(1).id, event(3).id]);
    expect(answer.refused).toHaveLength(1);
    expect(answer.refused[0]).toMatchObject({ index: 1, id: event(2).id });
    expect(store.events().map((e) => e.id)).toEqual([event(1).id, event(3).id]);
  });

  it("says 'stored' again for an event that was sent twice, and keeps one", async () => {
    await post("/api/events", { events: [event(1)] });
    const again = await post("/api/events", { events: [event(1)] });
    expect(again.json()).toEqual({ stored: [event(1).id], refused: [] });
    expect(store.events()).toHaveLength(1);
  });

  it("answers 400 for a body that is not JSON, not an object, or not a batch", async () => {
    expect((await post("/api/events", "{ not json")).status).toBe(400);
    expect((await post("/api/events", "[1, 2]")).status).toBe(400);
    expect((await post("/api/events", { events: [] })).status).toBe(400);
    expect((await post("/api/events", {})).status).toBe(400);
    expect(store.events()).toEqual([]);
  });

  it("answers 400 for a body that is not UTF-8, and for an empty one", async () => {
    const bad = await ask(site.port, {
      method: "POST",
      path: "/api/events",
      headers: { "content-type": "application/json" },
      body: Buffer.from([0x7b, 0xff, 0xfe, 0x7d]),
    });
    expect(bad.status).toBe(400);
    expect((await post("/api/events", "")).status).toBe(400);
  });

  it("answers 415 for a body that is not sent as JSON", async () => {
    const reply = await ask(site.port, {
      method: "POST",
      path: "/api/events",
      headers: { "content-type": "text/plain" },
      body: JSON.stringify({ events: [event(1)] }),
    });
    expect(reply.status).toBe(415);
    expect(store.events()).toEqual([]);
  });

  it("refuses a body over 64 KiB, and stores nothing", async () => {
    const good = JSON.stringify({ events: [event(1)] });
    const reply = await post(
      "/api/events",
      good + " ".repeat(65537 - Buffer.byteLength(good)),
    );
    expect(reply.status).toBe(400);
    expect(reply.text()).toContain("too large");
    expect(store.events()).toEqual([]);
  });

  it("refuses a body over 64 KiB that is sent in pieces, with no length to go by", async () => {
    const piece = Buffer.alloc(16 * 1024, "x");
    const reply = await ask(site.port, {
      method: "POST",
      path: "/api/events",
      headers: { "content-type": "application/json" },
      chunks: [piece, piece, piece, piece, piece],
    });
    expect(reply.status).toBe(400);
    expect(reply.text()).toContain("too large");
  });

  it("takes a body of exactly 64 KiB", async () => {
    const good = JSON.stringify({ events: [event(1)] });
    const reply = await post(
      "/api/events",
      good + " ".repeat(65536 - Buffer.byteLength(good)),
    );
    expect(reply.status).toBe(200);
    expect(store.events()).toHaveLength(1);
  });

  it("refuses a request that comes from another origin, and takes its own", async () => {
    const other = await post(
      "/api/events",
      { events: [event(1)] },
      { origin: "http://evil.example" },
    );
    expect(other.status).toBe(400);
    expect(store.events()).toEqual([]);
    const own = await post(
      "/api/events",
      { events: [event(1)] },
      { origin: site.origin },
    );
    expect(own.status).toBe(200);
  });

  it("refuses a body whose hash is not the one it names", async () => {
    const reply = await post(
      "/api/events",
      { events: [event(1)] },
      { "x-amz-content-sha256": "0".repeat(64) },
    );
    expect(reply.status).toBe(400);
  });
});

describe("handleApi: faults", () => {
  it("gives the route's own 503 when the store says it is down, and writes it down", async () => {
    vi.spyOn(store, "putEvent").mockRejectedValue(new StoreError("down"));
    const reply = await post("/api/events", { events: [event(1)] });
    expect(reply.status).toBe(503);
    expect(faults).toHaveLength(1);
  });

  it("gives a plain 500 when the store throws what is no StoreError, shows nothing of it, and goes on", async () => {
    vi.spyOn(store, "listItems").mockRejectedValueOnce(new Error("secret"));
    const reply = await get("/api/items");
    expect(reply.status).toBe(500);
    expect(reply.text()).not.toContain("secret");
    expect(reply.json()).toEqual({
      error: "something went wrong here; try again in a moment",
    });
    expect(faults).toHaveLength(1);
    expect(faults[0]?.error).toBeInstanceOf(Error);
    expect((await get("/api/items")).status).toBe(200);
  });

  it("goes on after a client that hangs up in the middle of its body", async () => {
    const socket = connect(site.port, "127.0.0.1");
    await new Promise<void>((resolve) => {
      socket.once("connect", resolve);
    });
    socket.write(
      "POST /api/events HTTP/1.1\r\nHost: x\r\ncontent-type: application/json\r\n" +
        'content-length: 500\r\n\r\n{"events": [',
    );
    await new Promise<void>((resolve) => {
      socket.once("close", resolve);
      socket.destroy();
    });
    expect((await get("/api/items")).status).toBe(200);
    expect(store.events()).toEqual([]);
  });
});
