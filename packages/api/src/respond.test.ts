import { createHash, generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { signedCookies } from "./cookies";
import { respond, type Deps } from "./respond";
import { MemoryTries } from "./testing/memory-tries";
import { quickHash } from "./testing/quick-hash";
import type { Settings } from "./types";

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
  const deps: Deps = { settings, tries, now: () => now, ...changes };
  return { tries, deps };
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
