import { createRoutes } from "@joes-learning-app/api";
import { manifestSchema } from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ask, startServer, type TestServer } from "../testing/http";
import { handleApi } from "./api-route";
import { MemoryStore } from "./memory-store";

let store: MemoryStore;
let site: TestServer;

beforeEach(async () => {
  store = new MemoryStore();
  const log = () => undefined;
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
