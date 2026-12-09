import { createHash, generateKeyPairSync } from "node:crypto";
import {
  MAX_BATCH_EVENTS,
  eventBatchAnswerSchema,
  feedSchema,
  itemsIndexSchema,
  progressIndexSchema,
  resetTopicAnswerSchema,
  topicsIndexSchema,
} from "@joes-learning-app/schema";
import { describe, expect, it, vi } from "vitest";
import { DynamoStore } from "./dynamo-store";
import { respond, type Deps } from "./respond";
import { createRoutes } from "./routes";
import { FakeDynamo } from "./testing/fake-dynamo";
import { MemoryTries } from "./testing/memory-tries";
import { quickHash } from "./testing/quick-hash";
import {
  answerInput,
  sampleEntry,
  sampleManifest,
  sampleTopic,
} from "./testing/sample";
import { statuses, type Request, type Settings } from "./types";

const table = "study-site";
const site = "https://d111.cloudfront.net";
const now = new Date("2026-12-12T06:30:00Z");

// A key made for this run: no key is kept in the repo.
const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
const settings: Settings = {
  domain: "d111.cloudfront.net",
  keyPairId: "K2ABC",
  signingKey: rsa.privateKey.export({ type: "pkcs8", format: "pem" }),
  passcodeHash: quickHash("blue42"),
  ownerTokenHash: null,
};

function setup() {
  const fake = new FakeDynamo(table);
  const log = vi.fn();
  const store = new DynamoStore(fake, table, log);
  const deps: Deps = {
    settings,
    tries: new MemoryTries(),
    routes: createRoutes({ store, now: () => now, log }),
    now: () => now,
    log,
  };
  return { fake, log, deps };
}

interface Options {
  body?: unknown;
  text?: string;
  headers?: Record<string, string | undefined>;
}

/** A Lambda function URL event, as CloudFront would pass it on. */
function event(method: string, path: string, options: Options = {}): unknown {
  const text =
    options.text ??
    (options.body === undefined ? "" : JSON.stringify(options.body));
  return {
    requestContext: { http: { method } },
    rawPath: path,
    headers: {
      "content-type": "application/json",
      origin: site,
      "x-forwarded-for": "203.0.113.7",
      ...options.headers,
    },
    cookies: [],
    isBase64Encoded: false,
    body: text,
  };
}

async function send(
  deps: Deps,
  method: string,
  path: string,
  options: Options = {},
) {
  const out = await respond(event(method, path, options), deps);
  return {
    status: out.statusCode,
    body: JSON.parse(out.body) as Record<string, unknown>,
    headers: out.headers,
  };
}

const eventRows = (fake: FakeDynamo) =>
  [...fake.rows.keys()].filter((key) => key.startsWith("EVENT|"));

describe("the routes, end to end through the gate", () => {
  it("POST /api/events stores the batch and answers what was stored", async () => {
    const { fake, deps } = setup();
    const events = [answerInput(), answerInput()];
    const answer = await send(deps, "POST", "/api/events", {
      body: { events },
    });
    expect(answer.status).toBe(200);
    expect(eventBatchAnswerSchema.parse(answer.body)).toEqual({
      stored: events.map((e) => e.id),
      refused: [],
    });
    expect(eventRows(fake)).toHaveLength(2);
  });

  it("POST /api/events stores each event once when the same batch is sent twice at once", async () => {
    const { fake, deps } = setup();
    const events = Array.from({ length: 8 }, () => answerInput());
    const [one, two] = await Promise.all([
      send(deps, "POST", "/api/events", { body: { events } }),
      send(deps, "POST", "/api/events", { body: { events } }),
    ]);
    expect([one.status, two.status]).toEqual([200, 200]);
    expect(one.body).toEqual(two.body);
    expect(eventRows(fake)).toHaveLength(8);
  });

  it("GET /api/feed answers the feed, version 0 before one is set", async () => {
    const { fake, deps } = setup();
    const empty = await send(deps, "GET", "/api/feed");
    expect(feedSchema.parse(empty.body)).toEqual({
      version: 0,
      entries: [],
      lastFetchedAt: "2026-12-12T06:30:00.000Z",
    });
    fake.rows.set("FEED|current", {
      pk: { S: "FEED" },
      sk: { S: "current" },
      version: { N: "9" },
      entries: { S: JSON.stringify([sampleEntry("a-1", 1)]) },
    });
    const set = await send(deps, "GET", "/api/feed");
    expect(feedSchema.parse(set.body).version).toBe(9);
  });

  it("GET /api/items answers the published items", async () => {
    const { fake, deps } = setup();
    fake.rows.set("ITEM|a-1", {
      pk: { S: "ITEM" },
      sk: { S: "a-1" },
      manifest: { S: JSON.stringify(sampleManifest({ id: "a-1" })) },
      publishedAt: { S: "2026-12-04T08:00:00.000Z" },
    });
    const answer = await send(deps, "GET", "/api/items");
    expect(itemsIndexSchema.parse(answer.body).items).toHaveLength(1);
  });

  it("GET /api/topics answers the live topics", async () => {
    const { fake, deps } = setup();
    fake.rows.set("TOPIC|t-1", {
      pk: { S: "TOPIC" },
      sk: { S: "t-1" },
      topic: { S: JSON.stringify(sampleTopic({ id: "t-1" })) },
      publishedAt: { S: "2026-12-04T08:00:00.000Z" },
    });
    const answer = await send(deps, "GET", "/api/topics");
    expect(answer.status).toBe(200);
    expect(topicsIndexSchema.parse(answer.body).topics).toHaveLength(1);
  });

  it("GET /api/progress answers the progress of each item", async () => {
    const { fake, deps } = setup();
    fake.rows.set("PROGRESS|a-1", {
      pk: { S: "PROGRESS" },
      sk: { S: "a-1" },
      doneCount: { N: "1" },
      lastDoneAt: { S: "2026-12-04T08:00:00.000Z" },
    });
    const answer = await send(deps, "GET", "/api/progress");
    expect(answer.status).toBe(200);
    expect(progressIndexSchema.parse(answer.body).progress).toEqual([
      {
        item: "a-1",
        done: 1,
        lastDoneAt: "2026-12-04T08:00:00.000Z",
        resetAt: null,
      },
    ]);
  });

  it("POST /api/topics/reset resets a live topic, through the gate's rules for a POST", async () => {
    const { fake, deps } = setup();
    fake.rows.set("TOPIC|t-1", {
      pk: { S: "TOPIC" },
      sk: { S: "t-1" },
      topic: { S: JSON.stringify(sampleTopic({ id: "t-1" })) },
      publishedAt: { S: "2026-12-04T08:00:00.000Z" },
    });
    const answer = await send(deps, "POST", "/api/topics/reset", {
      body: { id: "t-1" },
    });
    expect(answer.status).toBe(200);
    expect(resetTopicAnswerSchema.parse(answer.body)).toEqual({
      id: "t-1",
      items: sampleTopic().phases.flatMap((phase) => phase.items),
      resetAt: now.toISOString(),
    });
    const progress = await send(deps, "GET", "/api/progress");
    expect(progressIndexSchema.parse(progress.body).progress).toHaveLength(2);
  });

  it.each([
    ["a content type that is text", { "content-type": "text/plain" }, 415],
    ["another origin", { origin: "https://evil.example" }, 400],
  ])(
    "POST /api/topics/reset with %s is refused by the gate, and nothing is read or written",
    async (_name, headers, status) => {
      const { fake, deps } = setup();
      const answer = await send(deps, "POST", "/api/topics/reset", {
        body: { id: "t-1" },
        headers,
      });
      expect(answer.status).toBe(status);
      expect(fake.sent).toEqual([]);
    },
  );

  it("gives every answer the gate's headers: JSON, not cached, not sniffed", async () => {
    const { deps } = setup();
    for (const [method, path] of [
      ["GET", "/api/feed"],
      ["GET", "/api/items"],
      ["GET", "/api/topics"],
      ["GET", "/api/progress"],
      ["GET", "/api/events"],
      ["GET", "/api/none"],
    ] as const) {
      expect((await send(deps, method, path)).headers).toEqual({
        "content-type": "application/json",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      });
    }
  });
});

describe("the routes: other methods and other addresses", () => {
  it.each([
    ["/api/events", "GET", "POST"],
    ["/api/events", "PUT", "POST"],
    ["/api/events", "DELETE", "POST"],
    ["/api/feed", "POST", "GET"],
    ["/api/feed", "DELETE", "GET"],
    ["/api/items", "POST", "GET"],
    ["/api/items", "PUT", "GET"],
    ["/api/items", "HEAD", "GET"],
    ["/api/items", "OPTIONS", "GET"],
    ["/api/topics", "POST", "GET"],
    ["/api/topics", "DELETE", "GET"],
    ["/api/progress", "POST", "GET"],
    ["/api/progress", "PUT", "GET"],
    ["/api/topics/reset", "GET", "POST"],
    ["/api/topics/reset", "DELETE", "POST"],
  ])(
    "answers 405 for %s with %s, and says which method it takes",
    async (path, method, takes) => {
      const { fake, deps } = setup();
      const answer = await send(deps, method, path, { body: { events: [] } });
      expect(answer.status).toBe(405);
      expect(String(answer.body.error)).toContain(takes);
      expect(fake.sent).toEqual([]);
    },
  );

  it.each([
    "/api/none",
    "/",
    "/api",
    "/api/events/",
    "/api/Events",
    "/api/feed/1",
    "/api/items/a-1",
    "/api/topics/t-1",
    "/api/Topics",
    "/api/progress/a-1",
    "/api/topics/reset/t-1",
    "/api/topic/reset",
    "/api/events/../login",
  ])("keeps the gate's 404 for %s", async (path) => {
    const { fake, deps } = setup();
    const answer = await send(deps, "GET", path);
    expect([answer.status, answer.body]).toEqual([
      404,
      { error: "no such address" },
    ]);
    expect(fake.sent).toEqual([]);
  });

  it("answers 404 for a POST to an address that is not a route", async () => {
    const { deps } = setup();
    expect((await send(deps, "POST", "/api/none", { body: {} })).status).toBe(
      404,
    );
  });
});

describe("the routes: the addresses of the owner", () => {
  /** Routes that answer 200 to what is sent to them, and remember the paths. */
  function withOwner() {
    const seen: string[] = [];
    const owner = (request: Request) => {
      seen.push(request.path);
      return Promise.resolve({ status: 200 as const, body: { owner: true } });
    };
    const { fake } = setup();
    const store = new DynamoStore(fake, table, vi.fn());
    const routes = createRoutes({ store, now: () => now, owner });
    return { seen, routes, fake };
  }

  const request = (path: string, method = "GET"): Request => ({
    method,
    path,
    headers: {},
    cookies: [],
    query: {},
  });

  it("sends every address under /api/owner/ to the owner routes, whatever the method", async () => {
    const { seen, routes } = withOwner();
    for (const path of [
      "/api/owner/feed",
      "/api/owner/",
      "/api/owner/nope",
      "/api/owner/publish/confirm",
    ]) {
      expect((await routes(request(path))).body).toEqual({ owner: true });
      expect((await routes(request(path, "POST"))).body).toEqual({
        owner: true,
      });
    }
    expect(seen).toHaveLength(8);
  });

  it("keeps every other address for the study routes, and a lookalike is a 404 that the owner never sees", async () => {
    const { seen, routes } = withOwner();
    for (const path of [
      "/api/owner",
      "/api/ownerx",
      "/api/Owner/feed",
      "/api/feed",
    ]) {
      await routes(request(path));
    }
    expect(seen).toEqual([]);
    expect((await routes(request("/api/owner"))).status).toBe(404);
    expect((await routes(request("/api/feed"))).status).toBe(200);
  });

  it("answers 404 for an owner address when there are no owner routes, and touches nothing", async () => {
    const { fake, deps } = setup();
    for (const method of ["GET", "POST"]) {
      const answer = await send(deps, method, "/api/owner/feed", { body: {} });
      expect([answer.status, answer.body]).toEqual([
        404,
        { error: "no such address" },
      ]);
    }
    expect(fake.sent).toEqual([]);
  });
});

describe("POST /api/events keeps the gate's rules for a POST", () => {
  const good = () => ({ events: [answerInput()] });

  it.each([
    [
      "a content type that is not JSON",
      { headers: { "content-type": "text/plain" } },
      415,
    ],
    ["no content type", { headers: { "content-type": undefined } }, 415],
    ["another origin", { headers: { origin: "https://evil.example" } }, 400],
    [
      "a body hash that does not match",
      { headers: { "x-amz-content-sha256": "0".repeat(64) } },
      400,
    ],
    ["text that is not JSON", { text: "{oops" }, 400],
    ["a JSON list", { text: "[1]" }, 400],
  ])("refuses %s and stores nothing", async (_name, options, status) => {
    const { fake, deps } = setup();
    const answer = await send(deps, "POST", "/api/events", {
      body: good(),
      ...options,
    });
    expect(answer.status).toBe(status);
    expect(fake.sent).toEqual([]);
    expect(fake.rows.size).toBe(0);
  });

  it("takes a body hash that matches", async () => {
    const { fake, deps } = setup();
    const text = JSON.stringify(good());
    const answer = await send(deps, "POST", "/api/events", {
      text,
      headers: {
        "x-amz-content-sha256": createHash("sha256").update(text).digest("hex"),
      },
    });
    expect(answer.status).toBe(200);
    expect(eventRows(fake)).toHaveLength(1);
  });

  it("refuses a body over 64 KiB and stores nothing", async () => {
    const { fake, deps } = setup();
    const events = Array.from({ length: 80 }, () =>
      answerInput({ item: "x".repeat(1000) }),
    );
    const text = JSON.stringify({ events });
    expect(Buffer.byteLength(text)).toBeGreaterThan(64 * 1024);
    const answer = await send(deps, "POST", "/api/events", { text });
    expect(answer.status).toBe(400);
    expect(fake.sent).toEqual([]);
  });

  it("takes a full batch of the largest events, which fits in 64 KiB", async () => {
    const { fake, deps } = setup();
    const largest = () =>
      answerInput({
        item: "i".repeat(64),
        data: {
          q: "q".repeat(64),
          choice: 5,
          correct: false,
          firstTry: false,
          step: "warmup",
        },
      });
    const events = Array.from({ length: MAX_BATCH_EVENTS }, largest);
    const text = JSON.stringify({ events });
    expect(Buffer.byteLength(text)).toBeLessThan(64 * 1024);
    const answer = await send(deps, "POST", "/api/events", { text });
    expect(answer.status).toBe(200);
    expect(eventRows(fake)).toHaveLength(MAX_BATCH_EVENTS);
  });

  it("refuses a batch of over 100 events, even when it fits in 64 KiB, and stores nothing", async () => {
    const { fake, deps } = setup();
    const events = Array.from({ length: MAX_BATCH_EVENTS + 1 }, () => ({
      id: 1,
    }));
    const text = JSON.stringify({ events });
    expect(Buffer.byteLength(text)).toBeLessThan(64 * 1024);
    const answer = await send(deps, "POST", "/api/events", { text });
    expect(answer.status).toBe(400);
    expect(fake.rows.size).toBe(0);
  });
});

describe("the routes when the store fails", () => {
  const down = Object.assign(new Error("connect ECONNREFUSED"), {
    code: "ECONNREFUSED",
  });

  it.each([
    ["POST", "/api/events", { body: { events: [answerInput()] } }],
    ["GET", "/api/feed", {}],
    ["GET", "/api/items", {}],
    ["GET", "/api/topics", {}],
    ["GET", "/api/progress", {}],
    ["POST", "/api/topics/reset", { body: { id: "t-1" } }],
  ])("answers a 503, not a 500, for %s %s", async (method, path, options) => {
    const { fake, deps, log } = setup();
    fake.failWith = down;
    const answer = await send(deps, method, path, options);
    expect(answer.status).toBe(503);
    expect(JSON.stringify(answer.body)).not.toContain("ECONNREFUSED");
    expect(log).toHaveBeenCalledWith(
      "the study store failed",
      expect.anything(),
    );
  });

  it("answers a plain 500, which shows nothing, for a feed that is damaged", async () => {
    const { fake, deps, log } = setup();
    fake.rows.set("FEED|current", {
      pk: { S: "FEED" },
      sk: { S: "current" },
      version: { N: "2" },
      entries: { S: "secret-text{" },
    });
    const answer = await send(deps, "GET", "/api/feed");
    expect(answer.status).toBe(500);
    expect(JSON.stringify(answer.body)).not.toContain("secret-text");
    expect(log).toHaveBeenCalledOnce();
  });

  it("does not answer 403 for any request it can get, and every answer is a listed status", async () => {
    const seen = new Set<number>();
    for (const [method, path, options, fault] of [
      ["POST", "/api/events", { body: { events: [answerInput()] } }, false],
      ["POST", "/api/events", { body: { events: [] } }, false],
      ["POST", "/api/events", { body: { events: [answerInput()] } }, true],
      ["GET", "/api/events", {}, false],
      ["GET", "/api/feed", {}, false],
      ["GET", "/api/feed", {}, true],
      ["POST", "/api/feed", { body: {} }, false],
      ["GET", "/api/items", {}, false],
      ["GET", "/api/items", {}, true],
      ["DELETE", "/api/items", {}, false],
      ["GET", "/api/topics", {}, false],
      ["GET", "/api/topics", {}, true],
      ["POST", "/api/topics", { body: {} }, false],
      ["GET", "/api/progress", {}, false],
      ["GET", "/api/progress", {}, true],
      ["POST", "/api/progress", { body: {} }, false],
      ["POST", "/api/topics/reset", { body: { id: "t-1" } }, false],
      ["POST", "/api/topics/reset", { body: { id: "t-1" } }, true],
      ["POST", "/api/topics/reset", { body: {} }, false],
      ["GET", "/api/topics/reset", {}, false],
      ["GET", "/api/none", {}, false],
    ] as const) {
      const { fake, deps } = setup();
      if (fault) {
        fake.failWith = down;
      }
      seen.add((await send(deps, method, path, options)).status);
    }
    expect(seen.has(403)).toBe(false);
    for (const status of seen) {
      expect(statuses).toContain(status);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([200, 400, 404, 405, 503]);
  });
});
