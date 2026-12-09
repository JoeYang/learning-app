import { mkdir, mkdtemp, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { StoreError } from "@joes-learning-app/api";
import {
  progressIndexSchema,
  resetTopicAnswerSchema,
  topicsIndexSchema,
} from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ask, startServer, type TestServer } from "../testing/http";
import { createDevSite } from "./dev-site";
import { MemoryStore } from "./memory-store";

const PAGE = "<!doctype html><title>The deck</title>";

const deck = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  version: 1,
  title: `The item ${id}`,
  track: "Java",
  kind: "deck",
  minutes: 5,
  entry: "index.html",
  ...over,
});

const event = (n: number) => ({
  id: `8d6a3a8e-3f0e-4a47-9a53-0d6c1c2f1a0${String(n)}`,
  type: "done",
  item: "a-1",
  session: "0c7b7c0e-5b0d-4c6e-8c7e-5a5b5d5d5d01",
  at: "2026-12-07T09:00:00.000Z",
  data: {},
});

let root: string;
let content: string;
let lines: string[];
let store: MemoryStore;
let server: TestServer | undefined;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "dev-site-"));
  content = join(root, "content");
  lines = [];
  store = new MemoryStore();
  await mkdir(content);
});

afterEach(async () => {
  await server?.close();
  server = undefined;
  await rm(root, { recursive: true, force: true });
});

/** Writes an item folder: its manifest and its page. */
async function item(id: string, over: Record<string, unknown> = {}) {
  await mkdir(join(content, id), { recursive: true });
  await writeFile(
    join(content, id, "manifest.json"),
    JSON.stringify(deck(id, over)),
  );
  await writeFile(join(content, id, "index.html"), PAGE);
}

/** Starts the dev site over `content`. What it does not answer falls through, to a 200 that says so. */
async function start() {
  const site = createDevSite({
    contentDir: content,
    store,
    log: (line) => lines.push(line),
  });
  await site.seed();
  server = await startServer((req, res) => {
    site.middleware(req, res, () => {
      res.statusCode = 200;
      res.end("fell through");
    });
  });
  const { port } = server;
  return {
    get: (path: string, method = "GET") => ask(port, { method, path }),
    post: (path: string, body: unknown, headers: Record<string, string> = {}) =>
      ask(port, {
        method: "POST",
        path,
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
      }),
    origin: server.origin,
  };
}

const idsOf = (reply: { json(): unknown }) =>
  (reply.json() as { items: { manifest: { id: string } }[] }).items.map(
    (i) => i.manifest.id,
  );

describe("createDevSite: the index", () => {
  it("has the items of content/ from the start", async () => {
    await item("a-1");
    await item("b-1");
    const site = await start();
    expect(idsOf(await site.get("/api/items"))).toEqual(["a-1", "b-1"]);
  });

  it("reads content/ again on each GET /api/items, so that a new, changed or removed item shows after a reload", async () => {
    await item("a-1");
    const site = await start();
    await item("b-1");
    await item("a-1", { version: 2 });
    const reply = await site.get("/api/items");
    expect(idsOf(reply)).toEqual(["a-1", "b-1"]);
    expect(
      (reply.json() as { items: { manifest: { version: number } }[] }).items[0]
        ?.manifest.version,
    ).toBe(2);
    await rm(join(content, "a-1"), { recursive: true });
    expect(idsOf(await site.get("/api/items"))).toEqual(["b-1"]);
  });

  it("leaves out a bad manifest, with one line, and still lists the good items", async () => {
    await item("a-1");
    await mkdir(join(content, "bad-1"));
    await writeFile(join(content, "bad-1", "manifest.json"), "{ nope");
    const site = await start();
    expect(idsOf(await site.get("/api/items"))).toEqual(["a-1"]);
    expect(lines.filter((l) => l.includes('"bad-1"')).length).toBeGreaterThan(
      0,
    );
  });

  it("has an empty index when content/ is missing, and when it is empty", async () => {
    const empty = await start();
    expect(idsOf(await empty.get("/api/items"))).toEqual([]);
    await rm(content, { recursive: true });
    expect(idsOf(await empty.get("/api/items"))).toEqual([]);
    expect(lines).toEqual([]);
  });

  it("answers the feed at version 0, so that the app's own order shows", async () => {
    const site = await start();
    expect((await site.get("/api/feed")).json()).toMatchObject({
      version: 0,
      entries: [],
    });
  });
});

/** Writes `content/topics/<id>.json`: a phone topic of one phase that lists `items`. */
async function topic(id: string, ...items: string[]) {
  await mkdir(join(content, "topics"), { recursive: true });
  await writeFile(
    join(content, "topics", `${id}.json`),
    JSON.stringify({
      id,
      version: 1,
      title: `The topic ${id}`,
      summary: "What it is about.",
      screen: "phone",
      phases: [{ title: "First", items }],
    }),
  );
}

const topicIdsOf = (reply: { json(): unknown }) =>
  (reply.json() as { topics: { topic: { id: string } }[] }).topics.map(
    (t) => t.topic.id,
  );

describe("createDevSite: the topics and the progress", () => {
  it("answers GET /api/topics from content/topics, and GET /api/progress with nothing done", async () => {
    await item("a-1");
    await item("b-1");
    await topic("t-1", "a-1", "b-1");
    const site = await start();
    const topics = await site.get("/api/topics");
    expect(topics.status).toBe(200);
    expect(topicsIndexSchema.parse(topics.json()).topics).toEqual([
      {
        topic: expect.objectContaining({
          id: "t-1",
          phases: [{ title: "First", items: ["a-1", "b-1"] }],
        }) as unknown,
        publishedAt: expect.any(String) as unknown,
      },
    ]);
    const progress = await site.get("/api/progress");
    expect(progress.status).toBe(200);
    expect(progressIndexSchema.parse(progress.json())).toEqual({
      progress: [],
    });
  });

  it("counts a done sent to the dev site in GET /api/progress", async () => {
    await item("a-1");
    const site = await start();
    await site.post(
      "/api/events",
      { events: [event(1)] },
      { origin: site.origin },
    );
    const progress = progressIndexSchema.parse(
      (await site.get("/api/progress")).json(),
    );
    expect(progress.progress).toMatchObject([
      { item: "a-1", done: 1, resetAt: null },
    ]);
  });

  it("reads content/topics again on each GET /api/topics, so that a new or changed topic shows after a reload", async () => {
    await item("a-1");
    await item("b-1");
    const site = await start();
    expect(topicIdsOf(await site.get("/api/topics"))).toEqual([]);
    await topic("t-1", "a-1");
    await topic("t-2", "b-1");
    expect(topicIdsOf(await site.get("/api/topics"))).toEqual(["t-1", "t-2"]);
    await rm(join(content, "topics", "t-1.json"));
    expect(topicIdsOf(await site.get("/api/topics"))).toEqual(["t-2"]);
  });

  it("reads the items again with the topics, so that a topic of a new item shows", async () => {
    const site = await start();
    await item("a-1");
    await topic("t-1", "a-1");
    expect(topicIdsOf(await site.get("/api/topics"))).toEqual(["t-1"]);
  });

  it("leaves out a topic that lists an item content/ does not have, with a line at each read that says why", async () => {
    await item("a-1");
    await topic("t-1", "a-1", "gone-1");
    const site = await start();
    expect(topicIdsOf(await site.get("/api/topics"))).toEqual([]);
    expect(lines).toHaveLength(2);
    expect(new Set(lines)).toEqual(
      new Set([
        'skipped the topic file "t-1.json": it lists the item "gone-1", which is not an item of content/.',
      ]),
    );
  });

  it("gives the route's own 503 when the store cannot list the topics or the progress", async () => {
    const site = await start();
    vi.spyOn(store, "listTopics").mockRejectedValueOnce(new StoreError("down"));
    vi.spyOn(store, "listProgress").mockRejectedValueOnce(
      new StoreError("down"),
    );
    expect((await site.get("/api/topics")).status).toBe(503);
    expect((await site.get("/api/progress")).status).toBe(503);
    expect((await site.get("/api/topics")).status).toBe(200);
  });
});

describe("createDevSite: a topic reset", () => {
  /** A site with the topic t-1 of a-1 and b-1, and a done of a-1 sent to it. */
  async function withDone() {
    await item("a-1");
    await item("b-1");
    await topic("t-1", "a-1", "b-1");
    const site = await start();
    await site.post(
      "/api/events",
      { events: [event(1)] },
      { origin: site.origin },
    );
    return {
      ...site,
      reset: (body: unknown, origin = site.origin) =>
        site.post("/api/topics/reset", body, { origin }),
    };
  }

  it("answers the API's 200, and GET /api/progress counts after the reset", async () => {
    const site = await withDone();
    const reply = await site.reset({ id: "t-1" });
    expect(reply.status).toBe(200);
    const answer = resetTopicAnswerSchema.parse(reply.json());
    expect(answer).toMatchObject({ id: "t-1", items: ["a-1", "b-1"] });
    const progress = progressIndexSchema.parse(
      (await site.get("/api/progress")).json(),
    );
    expect(progress.progress).toEqual([
      { item: "a-1", done: 0, lastDoneAt: null, resetAt: answer.resetAt },
      { item: "b-1", done: 0, lastDoneAt: null, resetAt: answer.resetAt },
    ]);
    expect(store.events().map((e) => e.type)).toEqual([
      "done",
      "reset",
      "reset",
    ]);
  });

  it("reads content/topics again before a reset, so that a topic written since can be reset", async () => {
    const site = await withDone();
    await item("c-1");
    await topic("t-2", "c-1");
    const reply = await site.reset({ id: "t-2" });
    expect(reply.status).toBe(200);
    expect(reply.json()).toMatchObject({ items: ["c-1"] });
  });

  it("answers the API's 404 for a topic that is not live, and changes nothing", async () => {
    const site = await withDone();
    const reply = await site.reset({ id: "gone-1" });
    expect(reply.status).toBe(404);
    expect(reply.json()).toEqual({
      error: "there is no live topic gone-1; nothing was changed",
    });
    expect(store.events()).toHaveLength(1);
  });

  it("answers the API's 409 for a topic of more than 33 items, and changes nothing", async () => {
    const ids = Array.from({ length: 34 }, (_, i) => `i-${String(i)}`);
    for (const id of ids) await item(id);
    await topic("big-1", ...ids);
    const site = await start();
    const reply = await site.post(
      "/api/topics/reset",
      { id: "big-1" },
      { origin: site.origin },
    );
    expect(reply.status).toBe(409);
    expect(reply.json()).toEqual({
      error:
        "the topic big-1 has 34 items, and one reset can hold at most 33; nothing was changed",
    });
    expect(store.events()).toEqual([]);
  });

  it("refuses a bad body, and a POST from another origin, with the API's 400", async () => {
    const site = await withDone();
    expect((await site.reset({ id: "t-1", more: 1 })).status).toBe(400);
    expect(
      (await site.reset({ id: "t-1" }, "http://evil.example")).status,
    ).toBe(400);
    expect(store.events()).toHaveLength(1);
  });

  it("reads content/ for a reset only once the gate's rules and the body have passed", async () => {
    const site = await withDone();
    await topic("bad-1", "a-1", "gone-1");
    lines.length = 0;
    expect(
      (await site.reset({ id: "t-1" }, "http://evil.example")).status,
    ).toBe(400);
    expect((await site.reset({ nope: 1 })).status).toBe(400);
    const notJson = await site.post("/api/topics/reset", "x", {
      origin: site.origin,
      "content-type": "text/plain",
    });
    expect(notJson.status).toBe(415);
    expect(lines).toEqual([]);
    expect((await site.reset({ id: "t-1" })).status).toBe(200);
    expect(lines.some((l) => l.includes('"bad-1.json"'))).toBe(true);
  });

  it("gives the route's own 503 when the store fails, and writes nothing", async () => {
    const site = await withDone();
    vi.spyOn(store, "resetTopic").mockRejectedValueOnce(new StoreError("down"));
    expect((await site.reset({ id: "t-1" })).status).toBe(503);
    expect(store.events()).toHaveLength(1);
    expect((await site.reset({ id: "t-1" })).status).toBe(200);
  });
});

describe("createDevSite: the files", () => {
  it("serves the page of an item that is in the index, in its sandbox", async () => {
    await item("a-1");
    const site = await start();
    const reply = await site.get("/items/a-1/1/index.html");
    expect(reply.status).toBe(200);
    expect(reply.text()).toBe(PAGE);
    expect(reply.headers["content-security-policy"]).toBe(
      "sandbox allow-scripts",
    );
    expect(reply.headers["cache-control"]).toBe("no-store");
  });

  it("answers a HEAD with the headers and no body", async () => {
    await item("a-1");
    const site = await start();
    const reply = await site.get("/items/a-1/1/index.html", "HEAD");
    expect(reply.status).toBe(200);
    expect(reply.headers["content-length"]).toBe(String(PAGE.length));
    expect(reply.body.length).toBe(0);
  });

  it("answers 404 for a name that is not the manifest's, and 405 for a POST", async () => {
    await item("a-1");
    const site = await start();
    expect((await site.get("/items/a-1/2/index.html")).status).toBe(404);
    expect((await site.get("/items/a-1/1/../../x")).status).toBe(404);
    expect((await site.get("/items/a-1/1/%2e%2e")).status).toBe(404);
    expect((await site.get("/items/a-1/1/index%zz.html")).status).toBe(404);
    expect((await site.post("/items/a-1/1/index.html", {})).status).toBe(405);
  });

  it("answers 404 for an entry that was deleted after the index, and 500 for a folder in its place, and goes on", async () => {
    await item("a-1");
    await item("b-1");
    const site = await start();
    await site.get("/api/items");
    await unlink(join(content, "a-1", "index.html"));
    expect((await site.get("/items/a-1/1/index.html")).status).toBe(404);
    await unlink(join(content, "b-1", "index.html"));
    await mkdir(join(content, "b-1", "index.html"));
    const broken = await site.get("/items/b-1/1/index.html");
    expect(broken.status).toBe(500);
    expect(broken.text()).toContain("not a plain file");
    expect((await site.get("/api/items")).status).toBe(200);
  });
});

describe("createDevSite: the events", () => {
  it("stores the events of a batch, and keeps them in the store until the server stops", async () => {
    const site = await start();
    const reply = await site.post(
      "/api/events",
      { events: [event(1)] },
      { origin: site.origin },
    );
    expect(reply.status).toBe(200);
    expect(store.events().map((e) => e.id)).toEqual([event(1).id]);
  });

  it("refuses a POST that names another origin", async () => {
    const site = await start();
    const reply = await site.post(
      "/api/events",
      { events: [event(1)] },
      { origin: "http://evil.example" },
    );
    expect(reply.status).toBe(400);
    expect(store.events()).toEqual([]);
  });
});

describe("createDevSite: what is not its own", () => {
  it.each([
    "/",
    "/index.html",
    "/src/main.tsx",
    "/@vite/client",
    "/items",
    "/api-docs",
    "/apiary/items",
    "/login.html",
  ])("leaves %s to the next middleware", async (path) => {
    const site = await start();
    const reply = await site.get(path);
    expect(reply.text()).toBe("fell through");
  });

  it("never lets an address under /api/ or /items/ through, even one that is nothing", async () => {
    const site = await start();
    for (const path of ["/api/", "/api/x", "/api", "/items/", "/items/x"]) {
      expect((await site.get(path)).text()).not.toBe("fell through");
    }
  });
});

describe("createDevSite: faults", () => {
  it("gives the route's own 503 when the store says it is down", async () => {
    const site = await start();
    vi.spyOn(store, "listItems").mockRejectedValueOnce(new StoreError("down"));
    expect((await site.get("/api/items")).status).toBe(503);
    expect((await site.get("/api/items")).status).toBe(200);
  });

  it("gives a plain 500 when the store throws something else, writes it down, and goes on", async () => {
    await item("a-1");
    const site = await start();
    vi.spyOn(store, "listItems").mockRejectedValue(new Error("secret"));
    const api = await site.get("/api/items");
    expect(api.status).toBe(500);
    expect(api.text()).not.toContain("secret");
    const file = await site.get("/items/a-1/1/index.html");
    expect(file.status).toBe(500);
    expect(file.text()).not.toContain("secret");
    expect(lines.some((l) => l.includes("secret"))).toBe(true);
    vi.restoreAllMocks();
    expect((await site.get("/items/a-1/1/index.html")).status).toBe(200);
  });
});
