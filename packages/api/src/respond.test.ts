import { createHash, generateKeyPairSync } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { signedCookies } from "./cookies";
import { DynamoStore } from "./dynamo-store";
import { respond, type Deps } from "./respond";
import { createRoutes } from "./routes";
import { FakeDynamo } from "./testing/fake-dynamo";
import { MemoryTries } from "./testing/memory-tries";
import { sweepOwnerRoutes } from "./testing/owner-site";
import { quickHash } from "./testing/quick-hash";
import { answerInput } from "./testing/sample";
import { statuses, type Answer, type Request, type Settings } from "./types";

const site = "https://d111.cloudfront.net";
const now = new Date("2026-12-12T06:30:00Z");

// A key made for this run: no key is kept in the repo.
const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
const signingKey = rsa.privateKey.export({ type: "pkcs8", format: "pem" });

const settings: Settings = {
  domain: "d111.cloudfront.net",
  keyPairId: "K2ABC",
  signingKey,
  passcodeHash: quickHash("blue42"),
  ownerTokenHash: null,
};

interface Options {
  body?: unknown;
  /** The body as the text sent, instead of JSON made from `body`. */
  text?: string;
  /** The body as raw bytes, sent as base64, instead of text. */
  bytes?: Buffer;
  headers?: Record<string, string | undefined>;
  cookies?: string[];
  base64?: boolean;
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
      "x-forwarded-for": "10.9.9.9, 203.0.113.7",
      ...options.headers,
    },
    cookies: options.cookies ?? [],
    isBase64Encoded: options.base64 ?? options.bytes !== undefined,
    body:
      options.bytes?.toString("base64") ??
      (options.base64 ? Buffer.from(text).toString("base64") : text),
  };
}

function world(changes: Partial<Deps> = {}) {
  const tries = new MemoryTries();
  const log = vi.fn();
  const deps: Deps = { settings, tries, now: () => now, log, ...changes };
  return { tries, log, deps };
}

/** Routes that answer 200 to everything, and remember what they were asked. */
function routesThatAnswer(answer: Answer = { status: 200, body: { ok: 1 } }) {
  const seen: Request[] = [];
  const routes = (request: Request) => {
    seen.push(request);
    return Promise.resolve(answer);
  };
  return { routes, seen };
}

/** The cookies a browser sends back from a login made `days` ago. */
function cookiesFrom(days: number): string[] {
  const then = new Date(now.getTime() - days * 86_400_000);
  return signedCookies(settings, then).map(
    (cookie) => cookie.split(";")[0] ?? "",
  );
}

/** Sends one request and reads the answer. */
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
    cookies: out.cookies ?? [],
    headers: out.headers,
    out,
  };
}

const login = (
  deps: Deps,
  passcode: unknown = "blue42",
  options: Options = {},
) => send(deps, "POST", "/api/login", { body: { passcode }, ...options });

describe("the login", () => {
  it("lets the right passcode in with the four cookies, signed at the time of the request", async () => {
    const { deps } = world();
    const answer = await login(deps);
    expect([answer.status, answer.body]).toEqual([200, { ok: true }]);
    expect(answer.cookies).toEqual(signedCookies(settings, now));
    expect(answer.cookies.map((cookie) => cookie.split("=")[0])).toEqual([
      "CloudFront-Policy",
      "CloudFront-Signature",
      "CloudFront-Key-Pair-Id",
      "CloudFront-Hash-Algorithm",
    ]);
  });

  it("refuses a wrong passcode with no cookie, and counts it against the real address", async () => {
    const { deps, tries } = world();
    const answer = await login(deps, "nope42");
    expect(answer.status).toBe(401);
    expect(answer.cookies).toEqual([]);
    const keys = Object.keys(tries.used());
    expect(keys.some((key) => key.includes("203.0.113.7"))).toBe(true);
    expect(keys.some((key) => key.includes("10.9.9.9"))).toBe(false);
  });

  it("counts against the address that CloudFront names, when it names one", async () => {
    const { deps, tries } = world();
    const headers = { "cloudfront-viewer-address": "198.51.100.5:46532" };
    await login(deps, "nope42", { headers });
    expect(
      Object.keys(tries.used()).some((key) => key.includes("198.51.100.5")),
    ).toBe(true);
  });

  it("refuses a locked address even for the right passcode, with no cookie", async () => {
    const { deps } = world();
    for (let n = 0; n < 5; n++) {
      await login(deps, "nope42");
    }
    const answer = await login(deps);
    expect(answer.status).toBe(429);
    expect(answer.cookies).toEqual([]);
  });

  it("lets nobody in, and sets no cookie, when the counts cannot be reached", async () => {
    const { deps, tries } = world();
    tries.down = true;
    const answer = await login(deps);
    expect(answer.status).toBe(503);
    expect(answer.cookies).toEqual([]);
    expect(JSON.stringify(answer.body)).toContain("try again");
  });

  it("says that no passcode has been set, and counts nothing, before one is", async () => {
    const { deps, tries } = world({
      settings: { ...settings, passcodeHash: null },
    });
    const answer = await login(deps);
    expect(answer.status).toBe(503);
    expect(JSON.stringify(answer.body)).toContain("passcode");
    expect(answer.cookies).toEqual([]);
    expect(tries.calls).toEqual([]);
  });

  it("reads a body that arrives as base64", async () => {
    const { deps } = world();
    expect((await login(deps, "blue42", { base64: true })).status).toBe(200);
  });
});

describe("the login takes only a POST that is JSON from the site's own pages", () => {
  it.each(["GET", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"])(
    "answers a %s with a 405 and no cookie",
    async (method) => {
      const { deps, tries } = world();
      const answer = await send(deps, method, "/api/login");
      expect(answer.status).toBe(405);
      expect(answer.cookies).toEqual([]);
      expect(tries.calls).toEqual([]);
    },
  );

  it.each([
    ["an Origin that is another site", { origin: "https://evil.example" }, 400],
    ["an Origin of null, as a sandboxed frame sends", { origin: "null" }, 400],
    ["a content type that is text", { "content-type": "text/plain" }, 415],
    [
      "a content type that is a form",
      { "content-type": "application/x-www-form-urlencoded" },
      415,
    ],
    ["no content type", { "content-type": undefined }, 415],
    [
      "a body hash that is not the body's",
      { "x-amz-content-sha256": "0".repeat(64) },
      400,
    ],
  ])(
    "refuses a POST with %s, and sets no cookie",
    async (_name, headers, status) => {
      const { deps, tries } = world();
      const answer = await login(deps, "blue42", { headers });
      expect(answer.status).toBe(status);
      expect(answer.cookies).toEqual([]);
      expect(tries.calls).toEqual([]);
    },
  );

  it("takes a body hash that is the body's, as the login page sends it", async () => {
    const { deps } = world();
    const text = JSON.stringify({ passcode: "blue42" });
    const hash = createHash("sha256").update(text).digest("hex");
    const answer = await login(deps, "blue42", {
      headers: { "x-amz-content-sha256": hash },
    });
    expect(answer.status).toBe(200);
  });

  it.each([
    [
      "is over 64 KiB",
      { text: JSON.stringify({ passcode: "x".repeat(70_000) }) },
    ],
    ["is half a JSON text", { text: '{"passcode":' }],
    ["is a JSON list", { text: '["blue42"]' }],
    ["is empty", { text: "" }],
    ["is not UTF-8", { bytes: Buffer.from([0x7b, 0xff, 0xfe, 0x7d]) }],
    ["has no passcode", { body: {} }],
    ["has a passcode that is a number", { body: { passcode: 42 } }],
  ])(
    "refuses a body that %s with a 400, and counts nothing",
    async (_name, options) => {
      const { deps, tries } = world();
      const answer = await send(deps, "POST", "/api/login", options);
      expect(answer.status).toBe(400);
      expect(answer.cookies).toEqual([]);
      expect(tries.calls).toEqual([]);
    },
  );
});

describe("every answer", () => {
  it("is JSON that must not be cached or sniffed, and has no CORS header", async () => {
    const { deps, tries } = world();
    const answers = [
      await login(deps),
      await login(deps, "nope42"),
      await login(deps, 42),
      await send(deps, "GET", "/api/login"),
      await send(deps, "POST", "/api/login", {
        headers: { "content-type": "text/plain" },
      }),
      await send(deps, "GET", "/api/somewhere"),
    ];
    for (let n = 0; n < 5; n++) {
      await login(deps, "nope42");
    }
    answers.push(await login(deps));
    tries.down = true;
    answers.push(
      await login(deps, "blue42", {
        headers: { "cloudfront-viewer-address": "198.51.100.5:1" },
      }),
    );
    expect(new Set(answers.map((answer) => answer.status))).toEqual(
      new Set([200, 400, 401, 404, 405, 415, 429, 503]),
    );
    for (const answer of answers) {
      expect(answer.headers).toEqual({
        "content-type": "application/json",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      });
    }
  });
});

describe("every other address goes to the routes", () => {
  it("hands over the request the gate has read, and sends back the route's answer", async () => {
    const { routes, seen } = routesThatAnswer({
      status: 200,
      body: { parts: { T1: 3 } },
    });
    const { deps } = world({ routes });
    const answer = await send(deps, "GET", "/api/progress", {
      headers: { "X-Thing": "one" },
      cookies: ["a=1"],
    });
    expect([answer.status, answer.body]).toEqual([200, { parts: { T1: 3 } }]);
    expect(answer.cookies).toEqual([]);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({
      method: "GET",
      path: "/api/progress",
      cookies: ["a=1"],
    });
    expect(seen[0]?.headers["x-thing"]).toBe("one");
    expect(seen[0]?.body).toBeUndefined();
  });

  it("hands over the JSON object of a POST, also when it arrives as base64", async () => {
    const { routes, seen } = routesThatAnswer();
    const { deps } = world({ routes });
    const body = { id: "x", n: [1, 2] };
    await send(deps, "POST", "/api/part-done", { body });
    await send(deps, "POST", "/api/part-done", { body, base64: true });
    expect(seen.map((request) => request.body)).toEqual([body, body]);
  });

  it("answers 404 for any address, when there are no routes", async () => {
    const { deps } = world();
    for (const [method, path] of [
      ["GET", "/api/progress"],
      ["DELETE", "/api/progress"],
      ["GET", "/"],
      ["GET", ""],
      ["GET", "/api/login/"],
    ] as const) {
      const answer = await send(deps, method, path);
      expect([answer.status, method, path]).toEqual([404, method, path]);
    }
  });

  it("gives a route's refusal as it is, with no cookie, however old the cookies sent", async () => {
    const { routes } = routesThatAnswer({
      status: 400,
      body: { error: "no lesson X" },
    });
    const { deps } = world({ routes });
    const answer = await send(deps, "GET", "/api/x", {
      cookies: cookiesFrom(45),
    });
    expect([answer.status, answer.cookies]).toEqual([400, []]);
  });

  it.each([
    ["an Origin that is another site", { origin: "https://evil.example" }, 400],
    ["a content type that is text", { "content-type": "text/plain" }, 415],
    [
      "a body hash that is not the body's",
      { "x-amz-content-sha256": "0".repeat(64) },
      400,
    ],
  ])(
    "refuses a POST with %s before any route sees it",
    async (_name, headers, status) => {
      const { routes, seen } = routesThatAnswer();
      const { deps } = world({ routes });
      const answer = await send(deps, "POST", "/api/part-done", {
        body: { id: "x" },
        headers,
      });
      expect(answer.status).toBe(status);
      expect(answer.cookies).toEqual([]);
      expect(seen).toEqual([]);
    },
  );

  it("refuses a POST over 64 KiB, or that is not a JSON object, before any route sees it", async () => {
    const { routes, seen } = routesThatAnswer();
    const { deps } = world({ routes });
    const big = JSON.stringify({ note: "x".repeat(70_000) });
    for (const text of [big, "{half", "[1]", ""]) {
      expect(
        (await send(deps, "POST", "/api/part-done", { text })).status,
      ).toBe(400);
    }
    expect(seen).toEqual([]);
  });

  it("gives a route the query string of a GET", async () => {
    const { routes, seen } = routesThatAnswer();
    const { deps } = world({ routes });
    const out = await respond(
      {
        ...(event("GET", "/api/x") as object),
        queryStringParameters: { since: "2026-12-04T00:00:00Z" },
      },
      deps,
    );
    expect(out.statusCode).toBe(200);
    expect(seen[0]?.query).toEqual({ since: "2026-12-04T00:00:00Z" });
  });

  it("takes a body over 64 KiB for a path that has a larger cap, and still refuses it elsewhere", async () => {
    const { routes, seen } = routesThatAnswer();
    const { deps } = world({
      routes,
      bodyCaps: { "/api/big": 200 * 1024 },
    });
    const text = JSON.stringify({ note: "x".repeat(70_000) });
    expect((await send(deps, "POST", "/api/big", { text })).status).toBe(200);
    expect((await send(deps, "POST", "/api/small", { text })).status).toBe(400);
    expect(seen.map((request) => request.path)).toEqual(["/api/big"]);
    const huge = JSON.stringify({ note: "x".repeat(210_000) });
    expect((await send(deps, "POST", "/api/big", { text: huge })).status).toBe(
      400,
    );
  });
});

describe("cookies that are over 30 days old", () => {
  it("are renewed by an ordinary answer, with the same four cookies a login gives", async () => {
    const { routes } = routesThatAnswer();
    const { deps } = world({ routes });
    const answer = await send(deps, "GET", "/api/progress", {
      cookies: cookiesFrom(45),
    });
    expect(answer.cookies).toEqual(signedCookies(settings, now));
  });

  it.each([
    ["fresh", cookiesFrom(0)],
    ["29 days old", cookiesFrom(29)],
    ["not there", []],
    ["not readable", ["CloudFront-Policy=not base64 at all"]],
    ["not the policy", ["Other=1"]],
  ])("are not renewed when they are %s", async (_name, cookies) => {
    const { routes } = routesThatAnswer();
    const { deps } = world({ routes });
    const answer = await send(deps, "GET", "/api/progress", { cookies });
    expect(answer.cookies).toEqual([]);
  });

  it("are not renewed by a login that fails", async () => {
    const { deps } = world();
    const answer = await login(deps, "nope42", { cookies: cookiesFrom(45) });
    expect(answer.cookies).toEqual([]);
  });
});

describe("a fault inside", () => {
  const detail = "secret detail of the key";

  async function failing(
    deps: Deps,
    method: string,
    path: string,
    options: Options = {},
  ) {
    const answer = await send(deps, method, path, options);
    expect(answer.status).toBe(500);
    expect(answer.cookies).toEqual([]);
    expect(answer.out.body).not.toContain("secret");
    expect(answer.body).toEqual({
      error: "something went wrong here; try again in a moment",
    });
    return answer;
  }

  it("is a plain 500 with nothing of it shown, no cookie, and one log line", async () => {
    const fault = new RangeError(detail);
    const routes = () => Promise.reject(fault);
    const { deps, log } = world({ routes });
    await failing(deps, "GET", "/api/progress", { cookies: cookiesFrom(45) });
    expect(log).toHaveBeenCalledOnce();
    expect(log).toHaveBeenCalledWith("the request failed", fault);
  });

  it("is a plain 500 when a route throws something that is not an Error", async () => {
    // A fault that is not an Error object is the case under test.
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
    const routes = () => Promise.reject("boom");
    await failing(world({ routes }).deps, "GET", "/api/progress");
  });

  it("is a plain 500, with no cookie, when the cookies cannot be signed", async () => {
    const broken = { ...settings, signingKey: `not a key: ${detail}` };
    const { deps, log } = world({ settings: broken });
    await failing(deps, "POST", "/api/login", { body: { passcode: "blue42" } });
    expect(log).toHaveBeenCalledOnce();
  });

  it("is a plain 500 when the tries store fails in a way that is not its own", async () => {
    const { deps, tries } = world();
    tries.failWhen = () => {
      throw new RangeError(detail);
    };
    await failing(deps, "POST", "/api/login", { body: { passcode: "blue42" } });
  });

  it("is written to the console when no log is given, and not sent", async () => {
    const written = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    try {
      const routes = () => Promise.reject(new RangeError(detail));
      const { deps } = world({ routes, log: undefined });
      await failing(deps, "GET", "/api/progress");
      expect(written).toHaveBeenCalledOnce();
    } finally {
      written.mockRestore();
    }
  });

  it.each([
    ["a status that is not allowed, 403", { status: 403, body: {} }],
    ["a status that is not a number", { status: "200", body: {} }],
    ["no body", { status: 200 }],
    ["a body that is a list", { status: 200, body: [1] }],
    ["a body that is null", { status: 200, body: null }],
    ["nothing", undefined],
  ])("is a plain 500 when a route gives %s", async (_name, answer) => {
    const routes = () => Promise.resolve(answer as unknown as Answer);
    await failing(world({ routes }).deps, "GET", "/api/progress");
  });
});

describe("the API never answers 403, because the edge would swallow it", () => {
  /** The study routes (events, feed, items) on a fake table, which `change` may break first. */
  const study = (change: (table: FakeDynamo) => void = () => undefined) => {
    const table = new FakeDynamo("study-site");
    change(table);
    const quiet = () => undefined;
    return {
      routes: createRoutes({
        store: new DynamoStore(table, "study-site", quiet),
        now: () => now,
        log: quiet,
      }),
    };
  };
  const down = (table: FakeDynamo) => {
    table.failWith = new Error("connect ECONNREFUSED");
  };
  const damagedFeed = (table: FakeDynamo) => {
    table.rows.set("FEED|current", {
      pk: { S: "FEED" },
      sk: { S: "current" },
      version: { N: "1" },
      entries: { S: "{oops" },
    });
  };
  const batch = (...events: unknown[]) => ({ body: { events } });

  /** Every kind of refusal and fault the gate has, each as a request and the world it meets. */
  const cases: [string, unknown, Partial<Deps>?][] = [
    // Events that are not events.
    ["null", null],
    ["undefined", undefined],
    ["a number", 42],
    ["a string", "text"],
    ["a list", []],
    ["an empty object", {}],
    ["a path and nothing else", { rawPath: "/api/login" }],
    ["a method with no path", { requestContext: { http: { method: "POST" } } }],
    // Addresses and methods.
    ["an unknown address", event("GET", "/api/none")],
    ["the site's root", event("GET", "/")],
    ["a DELETE", event("DELETE", "/api/progress")],
    ["a GET on the login", event("GET", "/api/login")],
    ["an OPTIONS on the login", event("OPTIONS", "/api/login")],
    [
      "cookies that are garbage",
      event("GET", "/api/progress", { cookies: ["CloudFront-Policy=!!"] }),
    ],
    // A POST that the rules refuse.
    [
      "another origin",
      event("POST", "/api/login", {
        body: { passcode: "blue42" },
        headers: { origin: "https://evil.example" },
      }),
    ],
    [
      "an Origin of null",
      event("POST", "/api/login", {
        body: { passcode: "blue42" },
        headers: { origin: "null" },
      }),
    ],
    [
      "text, not JSON",
      event("POST", "/api/login", {
        body: { passcode: "blue42" },
        headers: { "content-type": "text/plain" },
      }),
    ],
    [
      "no content type",
      event("POST", "/api/login", {
        body: { passcode: "blue42" },
        headers: { "content-type": undefined },
      }),
    ],
    [
      "a wrong body hash",
      event("POST", "/api/login", {
        body: { passcode: "blue42" },
        headers: { "x-amz-content-sha256": "0".repeat(64) },
      }),
    ],
    ["half a JSON text", event("POST", "/api/login", { text: '{"passcode":' })],
    ["a JSON list", event("POST", "/api/login", { text: "[1]" })],
    [
      "a huge body",
      event("POST", "/api/login", { body: { passcode: "x".repeat(70_000) } }),
    ],
    [
      "bytes that are not UTF-8",
      event("POST", "/api/login", { bytes: Buffer.from([0xff, 0xfe]) }),
    ],
    ["no passcode", event("POST", "/api/login", { body: {} })],
    [
      "a passcode that is a number",
      event("POST", "/api/login", { body: { passcode: 7 } }),
    ],
    [
      "a route's POST from another origin",
      event("POST", "/api/part-done", {
        body: {},
        headers: { origin: "https://evil.example" },
      }),
    ],
    // The login itself.
    [
      "a wrong passcode",
      event("POST", "/api/login", { body: { passcode: "nope42" } }),
    ],
    [
      "the right passcode",
      event("POST", "/api/login", { body: { passcode: "blue42" } }),
    ],
    [
      "no passcode set",
      event("POST", "/api/login", { body: { passcode: "blue42" } }),
      { settings: { ...settings, passcodeHash: null } },
    ],
    // The study routes.
    [
      "a good batch of events",
      event("POST", "/api/events", batch(answerInput())),
      study(),
    ],
    [
      "a batch with a bad event",
      event("POST", "/api/events", batch(answerInput(), {})),
      study(),
    ],
    ["an empty batch", event("POST", "/api/events", batch()), study()],
    [
      "a batch from another origin",
      event("POST", "/api/events", {
        ...batch(answerInput()),
        headers: { origin: "https://evil.example" },
      }),
      study(),
    ],
    [
      "a batch that is not JSON",
      event("POST", "/api/events", {
        ...batch(answerInput()),
        headers: { "content-type": "text/plain" },
      }),
      study(),
    ],
    ["a GET on the events", event("GET", "/api/events"), study()],
    ["a POST on the feed", event("POST", "/api/feed", { body: {} }), study()],
    ["a PUT on the items", event("PUT", "/api/items"), study()],
    ["the feed", event("GET", "/api/feed"), study()],
    ["the items", event("GET", "/api/items"), study()],
    ["the progress", event("GET", "/api/progress"), study()],
    [
      "a reset of a topic that is not there",
      event("POST", "/api/topics/reset", { body: { id: "t-1" } }),
      study(),
    ],
    [
      "a reset with no id",
      event("POST", "/api/topics/reset", { body: {} }),
      study(),
    ],
    ["a GET on the reset", event("GET", "/api/topics/reset"), study()],
    [
      "a reset when the store is down",
      event("POST", "/api/topics/reset", { body: { id: "t-1" } }),
      study(down),
    ],
    [
      "the progress when the store is down",
      event("GET", "/api/progress"),
      study(down),
    ],
    [
      "a batch when the store is down",
      event("POST", "/api/events", batch(answerInput())),
      study(down),
    ],
    ["the feed when the store is down", event("GET", "/api/feed"), study(down)],
    [
      "the items when the store is down",
      event("GET", "/api/items"),
      study(down),
    ],
    ["a feed that is damaged", event("GET", "/api/feed"), study(damagedFeed)],
    // Faults.
    [
      "a route that throws",
      event("GET", "/api/progress"),
      { routes: () => Promise.reject(new RangeError("boom")) },
    ],
    [
      "a route that answers 403",
      event("GET", "/api/progress"),
      {
        routes: () =>
          Promise.resolve({ status: 403, body: {} } as unknown as Answer),
      },
    ],
    [
      "a key that cannot sign",
      event("POST", "/api/login", { body: { passcode: "blue42" } }),
      { settings: { ...settings, signingKey: "not a key" } },
    ],
  ];

  it("answers none of them with a 403, and every answer is one of the listed statuses", async () => {
    const seen = new Map<number, string[]>();
    const note = (status: number, label: string) => {
      seen.set(status, [...(seen.get(status) ?? []), label]);
    };
    for (const [label, request, changes] of cases) {
      const { deps } = world(changes);
      note((await respond(request, deps)).statusCode, label);
    }
    // A locked address and a full site, and a store that is down.
    const locked = world();
    for (let n = 0; n < 6; n++) {
      note(
        (await login(locked.deps, n < 5 ? "nope42" : "blue42")).status,
        "a locked address",
      );
    }
    const full = world();
    for (let n = 0; n < 21; n++) {
      const headers = { "x-forwarded-for": `198.51.100.${String(n)}` };
      note(
        (await login(full.deps, n < 20 ? "nope42" : "blue42", { headers }))
          .status,
        "a full site",
      );
    }
    const down = world();
    down.tries.down = true;
    note((await login(down.deps)).status, "a store that is down");
    const broken = world();
    broken.tries.failWhen = () => {
      throw new RangeError("a bug");
    };
    note(
      (await login(broken.deps)).status,
      "a store that fails in a way of its own",
    );
    // Every owner route, with every refusal and fault it has (testing/owner-site.ts).
    const owner = await sweepOwnerRoutes();
    for (const { label, status } of owner) {
      note(status, label);
    }
    expect(owner.length).toBeGreaterThan(150);

    expect(seen.has(403)).toBe(false);
    for (const status of seen.keys()) {
      expect(statuses).toContain(status);
    }
    // The sweep reached each refusal and fault, so that this is not an empty pass.
    expect([...seen.keys()].sort((a, b) => a - b)).toEqual([
      200, 400, 401, 404, 405, 409, 415, 429, 500, 503,
    ]);
  });
});
