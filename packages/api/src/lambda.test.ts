import { createHash, generateKeyPairSync } from "node:crypto";
import type {
  GetParametersCommand,
  GetParametersCommandOutput,
} from "@aws-sdk/client-ssm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createHandler, handler } from "./lambda";
import { FakeDynamo } from "./testing/fake-dynamo";
import { FakePolly } from "./testing/fake-polly";
import { FakeS3 } from "./testing/fake-s3";
import { quickHash } from "./testing/quick-hash";
import { answerInput } from "./testing/sample";
import type { Answer, Request } from "./types";

const site = "https://d111.cloudfront.net";
const now = new Date("2026-12-12T06:30:00Z");
const env = {
  TABLE: "study-site",
  BUCKET: "study-bucket",
  PARAMETER_PREFIX: "/study-site",
};

// Made for this run: only the SHA-256 of the owner token is stored.
const ownerToken = "owner-token-for-the-lambda-test";
const ownerHash = createHash("sha256").update(ownerToken).digest("hex");

// A key made for this run: no key is kept in the repo.
const pem = generateKeyPairSync("rsa", {
  modulusLength: 2048,
}).privateKey.export({
  type: "pkcs8",
  format: "pem",
});

/** Parameter Store, as far as the gate uses it. */
class FakeStore {
  readonly values = new Map<string, string>([
    ["/study-site/passcode-hash", quickHash("blue42")],
    ["/study-site/owner-token-hash", ownerHash],
    ["/study-site/signing-key", pem],
    [
      "/study-site/site",
      JSON.stringify({ domain: "d111.cloudfront.net", keyPairId: "K2ABC" }),
    ],
  ]);
  readonly calls: GetParametersCommand["input"][] = [];
  failWith: Error | undefined;

  send(command: GetParametersCommand): Promise<GetParametersCommandOutput> {
    this.calls.push(command.input);
    if (this.failWith) {
      return Promise.reject(this.failWith);
    }
    const names = command.input.Names ?? [];
    return Promise.resolve({
      $metadata: {},
      Parameters: names
        .filter((name) => this.values.has(name))
        .map((name) => ({ Name: name, Value: this.values.get(name) })),
      InvalidParameters: names.filter((name) => !this.values.has(name)),
    });
  }
}

/** What the owner routes use beside the table: S3 in memory, a signer that signs nothing real, and Polly in memory. */
function awsFakes() {
  const s3 = new FakeS3("study-bucket");
  const polly = new FakePolly();
  const presign = vi.fn(() =>
    Promise.resolve({
      url: "https://study-bucket.s3.ap-southeast-2.amazonaws.com/",
      fields: {
        key: "set-by-the-test",
        Policy: Buffer.from(
          JSON.stringify({
            expiration: "2026-12-12T06:40:00Z",
            conditions: [],
          }),
        ).toString("base64"),
      },
    }),
  );
  return { s3, polly, presign };
}

function setup(options: { env?: Record<string, string | undefined> } = {}) {
  const dynamo = new FakeDynamo("study-site");
  const ssm = new FakeStore();
  const log = vi.fn();
  const fakes = awsFakes();
  const makeClients = vi.fn(() => ({ dynamo, ssm, ...fakes }));
  const handle = createHandler({
    env: options.env ?? env,
    clients: makeClients,
    now: () => now,
    log,
  });
  return { dynamo, ssm, log, makeClients, handle, ...fakes };
}

/** A Lambda function URL event, as CloudFront would pass it on. */
function event(method: string, path: string, body?: unknown) {
  return {
    requestContext: { http: { method } },
    rawPath: path,
    headers: {
      "content-type": "application/json",
      origin: site,
      "x-forwarded-for": "203.0.113.7",
    },
    cookies: [],
    isBase64Encoded: false,
    body: body === undefined ? "" : JSON.stringify(body),
  };
}

const logIn = (passcode: string) => event("POST", "/api/login", { passcode });

const notReady = { error: "the site is not ready; try again in a moment" };

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("the handler", () => {
  it("lets the right passcode in, through the whole stack, with the four cookies", async () => {
    const { handle, dynamo, ssm } = setup();
    const out = await handle(logIn("blue42"));
    expect(out.statusCode).toBe(200);
    expect(JSON.parse(out.body)).toEqual({ ok: true });
    expect(out.cookies).toHaveLength(4);
    expect(
      dynamo.calls.every((update) => update.TableName === "study-site"),
    ).toBe(true);
    expect(dynamo.calls.length).toBeGreaterThan(0);
    expect(ssm.calls[0]?.Names).toContain("/study-site/signing-key");
  });

  it("refuses a wrong passcode with a 401 and no cookie", async () => {
    const { handle } = setup();
    const out = await handle(logIn("nope42"));
    expect(out.statusCode).toBe(401);
    expect(out.cookies).toBeUndefined();
  });

  it("makes its clients once, and reads the settings once, for many requests", async () => {
    const { handle, makeClients, ssm } = setup();
    for (let n = 0; n < 5; n++) {
      await handle(logIn("blue42"));
    }
    expect(makeClients).toHaveBeenCalledOnce();
    expect(ssm.calls).toHaveLength(1);
  });

  it("sends other addresses to the routes it was given", async () => {
    const seen: Request[] = [];
    const routes = (request: Request): Promise<Answer> => {
      seen.push(request);
      return Promise.resolve({ status: 200, body: { here: true } });
    };
    const { dynamo, ssm, log, s3, polly, presign } = setup();
    const handle = createHandler({
      env,
      clients: () => ({ dynamo, ssm, s3, polly, presign }),
      routes,
      now: () => now,
      log,
    });
    const out = await handle(event("GET", "/api/progress"));
    expect([out.statusCode, JSON.parse(out.body)]).toEqual([
      200,
      { here: true },
    ]);
    expect(seen[0]?.path).toBe("/api/progress");
  });

  it("answers 404 for an address that is none of the study routes", async () => {
    const { handle } = setup();
    expect((await handle(event("GET", "/api/progress"))).statusCode).toBe(404);
  });

  it("serves the study routes on the table, with no routes given", async () => {
    const { handle, dynamo } = setup();
    const sent = answerInput();
    const stored = await handle(
      event("POST", "/api/events", { events: [sent] }),
    );
    expect([stored.statusCode, JSON.parse(stored.body)]).toEqual([
      200,
      { stored: [sent.id], refused: [] },
    ]);
    expect(
      [...dynamo.rows.keys()].filter((key) => key.startsWith("EVENT|")),
    ).toHaveLength(1);
    const feed = await handle(event("GET", "/api/feed"));
    expect(JSON.parse(feed.body)).toMatchObject({ version: 0, entries: [] });
    const items = await handle(event("GET", "/api/items"));
    expect([items.statusCode, JSON.parse(items.body)]).toEqual([
      200,
      { items: [] },
    ]);
  });

  it("stores the received time from its own clock", async () => {
    const { handle, dynamo } = setup();
    await handle(event("POST", "/api/events", { events: [answerInput()] }));
    const row = [...dynamo.rows.values()].find((r) => r.pk?.S === "EVENT");
    expect(JSON.parse(row?.event?.S ?? "null")).toMatchObject({
      received: now.toISOString(),
    });
  });

  it("answers a 503 from a study route when the table is down, and logs the fault", async () => {
    const { handle, dynamo, log } = setup();
    dynamo.failWith = Object.assign(new Error("connect ECONNREFUSED"), {
      code: "ECONNREFUSED",
    });
    const out = await handle(event("GET", "/api/items"));
    expect(out.statusCode).toBe(503);
    expect(out.body).not.toContain("ECONNREFUSED");
    expect(log).toHaveBeenCalledWith(
      "the study store failed",
      expect.anything(),
    );
  });

  it("keeps the same table and the same clients for the gate and the study routes", async () => {
    const { handle, dynamo, makeClients } = setup();
    await handle(logIn("blue42"));
    await handle(event("GET", "/api/feed"));
    expect(makeClients).toHaveBeenCalledOnce();
    expect(dynamo.sent).toContain("UpdateItemCommand");
    expect(dynamo.sent).toContain("PutItemCommand");
  });

  it("answers a fault of a route with a 500, not a 503", async () => {
    const { dynamo, ssm, log, s3, polly, presign } = setup();
    const handle = createHandler({
      env,
      clients: () => ({ dynamo, ssm, s3, polly, presign }),
      routes: () => Promise.reject(new RangeError("boom")),
      now: () => now,
      log,
    });
    const out = await handle(event("GET", "/api/progress"));
    expect(out.statusCode).toBe(500);
    expect(out.body).not.toContain("boom");
  });

  it("answers 503 when the table is down, and lets nobody in", async () => {
    const { handle, dynamo } = setup();
    dynamo.failWith = Object.assign(new Error("connect ECONNREFUSED"), {
      code: "ECONNREFUSED",
    });
    const out = await handle(logIn("blue42"));
    expect(out.statusCode).toBe(503);
    expect(out.cookies).toBeUndefined();
  });
});

describe("the handler when it is not ready", () => {
  it.each([
    ["TABLE is missing", { BUCKET: "b", PARAMETER_PREFIX: "/study-site" }],
    [
      "TABLE is empty",
      { TABLE: "", BUCKET: "b", PARAMETER_PREFIX: "/study-site" },
    ],
    [
      "BUCKET is missing",
      { TABLE: "study-site", PARAMETER_PREFIX: "/study-site" },
    ],
    [
      "BUCKET is empty",
      { TABLE: "study-site", BUCKET: "", PARAMETER_PREFIX: "/study-site" },
    ],
    ["PARAMETER_PREFIX is missing", { TABLE: "study-site", BUCKET: "b" }],
    [
      "PARAMETER_PREFIX is empty",
      { TABLE: "study-site", BUCKET: "b", PARAMETER_PREFIX: "" },
    ],
    [
      "PARAMETER_PREFIX is not a path",
      { TABLE: "study-site", BUCKET: "b", PARAMETER_PREFIX: "study site" },
    ],
    ["all are missing", {}],
  ])("answers 503 when %s", async (_name, variables) => {
    const { handle, log } = setup({ env: variables });
    const out = await handle(logIn("blue42"));
    expect(out.statusCode).toBe(503);
    expect(JSON.parse(out.body)).toEqual(notReady);
    expect(out.cookies).toBeUndefined();
    expect(log).toHaveBeenCalledOnce();
  });

  it("makes no client when a variable is missing", async () => {
    const { handle, makeClients } = setup({ env: { TABLE: "study-site" } });
    await handle(logIn("blue42"));
    expect(makeClients).not.toHaveBeenCalled();
  });

  it("answers 503 for every kind of request, not only the login", async () => {
    const { handle } = setup({ env: {} });
    for (const request of [
      event("GET", "/api/progress"),
      event("GET", "/api/login"),
      {},
      null,
    ]) {
      expect((await handle(request)).statusCode).toBe(503);
    }
  });

  it("answers 503, with the same headers as any answer, when Parameter Store cannot be read", async () => {
    const { handle, ssm, log } = setup();
    ssm.failWith = Object.assign(new Error("not allowed on arn:aws:ssm:x"), {
      name: "AccessDeniedException",
    });
    const out = await handle(logIn("blue42"));
    expect(out.statusCode).toBe(503);
    expect(JSON.parse(out.body)).toEqual(notReady);
    expect(out.body).not.toContain("arn:");
    expect(out.headers).toEqual({
      "content-type": "application/json",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    });
    expect(log).toHaveBeenCalledWith(
      "the settings could not be read",
      ssm.failWith,
    );
  });

  it("answers 503 when the settings are not valid", async () => {
    const { handle, ssm } = setup();
    ssm.values.set("/study-site/signing-key", "not a key");
    expect((await handle(logIn("blue42"))).statusCode).toBe(503);
  });

  it("never keeps a failure: the next request asks again, and works once Parameter Store does", async () => {
    const { handle, ssm } = setup();
    ssm.failWith = new Error("down");
    expect((await handle(logIn("blue42"))).statusCode).toBe(503);
    ssm.failWith = undefined;
    expect((await handle(logIn("blue42"))).statusCode).toBe(200);
    expect(ssm.calls).toHaveLength(2);
  });

  it("reads the environment of the process by default, and is a 503 there when it is bare", async () => {
    vi.stubEnv("TABLE", "");
    vi.stubEnv("BUCKET", "");
    vi.stubEnv("PARAMETER_PREFIX", "");
    const written = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const out = await handler(logIn("blue42"));
    expect([out.statusCode, JSON.parse(out.body)]).toEqual([503, notReady]);
    expect(written).toHaveBeenCalledOnce();
  });
});

/** The text of an error answer. */
const errorOf = (body: string): string =>
  (JSON.parse(body) as { error: string }).error;

describe("the handler: the owner routes", () => {
  /** A request for an owner route, with the owner token unless it is given another. */
  function owner(
    method: string,
    path: string,
    options: { token?: string | null; body?: unknown; text?: string } = {},
  ) {
    const token = options.token === undefined ? ownerToken : options.token;
    const plain = event(method, path, options.body);
    return {
      ...plain,
      headers: {
        ...plain.headers,
        ...(token === null ? {} : { "x-owner-token": token }),
      },
      ...(options.text === undefined ? {} : { body: options.text }),
    };
  }

  const manifest = {
    id: "a-1",
    version: 1,
    title: "The Observer pattern",
    track: "Java design patterns",
    kind: "deck",
    minutes: 10,
    entry: "index.html",
  };

  it("serves GET /api/owner/feed to the right token, with the same clients as the gate", async () => {
    const { handle, makeClients } = setup();
    const out = await handle(owner("GET", "/api/owner/feed"));
    expect(out.statusCode).toBe(200);
    expect(JSON.parse(out.body)).toEqual({
      version: 0,
      entries: [],
      lastFetchedAt: null,
    });
    await handle(logIn("blue42"));
    expect(makeClients).toHaveBeenCalledOnce();
  });

  it("refuses a missing or a wrong token with a 401 that is never a 403, and counts it", async () => {
    const { handle, dynamo } = setup();
    for (const token of [null, "wrong"]) {
      const out = await handle(owner("GET", "/api/owner/feed", { token }));
      expect(out.statusCode).toBe(401);
      expect(out.body).not.toContain(ownerToken);
    }
    const counted = [...dynamo.rows.keys()].filter((key) =>
      key.startsWith("TRY|owner#"),
    );
    expect(counted.length).toBe(2);
  });

  it("counts exactly 5 of 30 wrong tokens that arrive at once from one address, and the rest are a 429", async () => {
    const { handle } = setup();
    const outs = await Promise.all(
      Array.from({ length: 30 }, () =>
        handle(owner("GET", "/api/owner/items", { token: "wrong" })),
      ),
    );
    const statuses = outs.map((out) => out.statusCode);
    expect(statuses.filter((status) => status === 401)).toHaveLength(5);
    expect(statuses.filter((status) => status === 429)).toHaveLength(25);
    expect((await handle(owner("GET", "/api/owner/items"))).statusCode).toBe(
      200,
    );
  });

  it("sends the feed's token check before an address that does not exist: a 401, then a 404", async () => {
    const { handle } = setup();
    expect(
      (await handle(owner("GET", "/api/owner/nope", { token: null })))
        .statusCode,
    ).toBe(401);
    expect((await handle(owner("GET", "/api/owner/nope"))).statusCode).toBe(
      404,
    );
  });

  it("publishes to the bucket that BUCKET names, with a form for exactly the entry file", async () => {
    const { handle, s3, presign } = setup();
    const out = await handle(
      owner("POST", "/api/owner/publish", { body: { manifest } }),
    );
    expect(out.statusCode).toBe(200);
    expect([...s3.objects.keys()]).toEqual(["items/a-1/1/manifest.json"]);
    expect(presign).toHaveBeenCalledWith(
      expect.objectContaining({
        Bucket: "study-bucket",
        Key: "items/a-1/1/index.html",
        Expires: 600,
      }),
    );
  });

  it("speaks through Polly, in the first voice by default", async () => {
    const { handle, polly } = setup();
    const out = await handle(
      owner("POST", "/api/owner/speech", { body: { text: "Ciao." } }),
    );
    expect(out.statusCode).toBe(200);
    expect(JSON.parse(out.body)).toMatchObject({ format: "mp3" });
    expect(polly.calls[0]).toMatchObject({
      VoiceId: "Olivia",
      Engine: "neural",
    });
  });

  it("takes a body over 64 KiB for publish alone: any other route refuses it at the gate", async () => {
    const { handle } = setup();
    const big = JSON.stringify({ note: "x".repeat(100_000) });
    const publish = await handle(
      owner("POST", "/api/owner/publish", { text: big }),
    );
    expect(publish.statusCode).toBe(400);
    expect(errorOf(publish.body)).not.toContain("too large");
    for (const path of [
      "/api/owner/retire",
      "/api/owner/feed",
      "/api/owner/publish/confirm",
    ]) {
      const out = await handle(owner("POST", path, { text: big }));
      expect([out.statusCode, errorOf(out.body)]).toEqual([
        400,
        "the request is too large",
      ]);
    }
    const huge = JSON.stringify({ note: "x".repeat(300_000) });
    const refused = await handle(
      owner("POST", "/api/owner/publish", { text: huge }),
    );
    expect(errorOf(refused.body)).toBe("the request is too large");
  });

  it("is a 503 for every owner route when no owner token is set, and the login still works", async () => {
    const { handle, ssm, log } = setup();
    ssm.values.delete("/study-site/owner-token-hash");
    const out = await handle(owner("GET", "/api/owner/feed"));
    expect(out.statusCode).toBe(503);
    expect(out.body).toContain("owner token");
    expect((await handle(logIn("blue42"))).statusCode).toBe(200);
    expect((await handle(event("GET", "/api/feed"))).statusCode).toBe(200);
    expect(log).toHaveBeenCalled();
  });

  it("is a 503 for the owner and fine for the login when the stored hash is damaged, and logs it without the value", async () => {
    const { handle, ssm, log } = setup();
    ssm.values.set("/study-site/owner-token-hash", "not a hash at all");
    expect((await handle(owner("GET", "/api/owner/feed"))).statusCode).toBe(
      503,
    );
    expect((await handle(logIn("blue42"))).statusCode).toBe(200);
    const written = JSON.stringify(log.mock.calls, (_key, value) =>
      value instanceof Error ? value.message : (value as unknown),
    );
    expect(written).toContain("owner-token-hash");
    expect(written).not.toContain("not a hash at all");
  });

  it("takes a new owner token within 5 minutes of its being stored, and the old one works until then", async () => {
    let clock = now;
    const dynamo = new FakeDynamo("study-site");
    const ssm = new FakeStore();
    const log = vi.fn();
    const handle = createHandler({
      env,
      clients: () => ({ dynamo, ssm, ...awsFakes() }),
      now: () => clock,
      log,
    });
    expect((await handle(owner("GET", "/api/owner/feed"))).statusCode).toBe(
      200,
    );
    const next = "the-new-owner-token";
    ssm.values.set(
      "/study-site/owner-token-hash",
      createHash("sha256").update(next).digest("hex"),
    );
    clock = new Date(now.getTime() + 299_000);
    expect((await handle(owner("GET", "/api/owner/feed"))).statusCode).toBe(
      200,
    );
    expect(
      (await handle(owner("GET", "/api/owner/feed", { token: next })))
        .statusCode,
    ).toBe(401);
    clock = new Date(now.getTime() + 301_000);
    expect(
      (await handle(owner("GET", "/api/owner/feed", { token: next })))
        .statusCode,
    ).toBe(200);
    expect((await handle(owner("GET", "/api/owner/feed"))).statusCode).toBe(
      401,
    );
  });

  it("is a 503 from an owner route when S3 or Polly is down, and the others still work", async () => {
    const { handle, s3, polly } = setup();
    s3.down = true;
    polly.goDown();
    const publish = await handle(
      owner("POST", "/api/owner/publish", { body: { manifest } }),
    );
    expect(publish.statusCode).toBe(503);
    expect(publish.body).toContain("item files");
    const speech = await handle(
      owner("POST", "/api/owner/speech", { body: { text: "Ciao." } }),
    );
    expect(speech.statusCode).toBe(503);
    expect(speech.body).toContain("speech");
    expect((await handle(owner("GET", "/api/owner/feed"))).statusCode).toBe(
      200,
    );
  });

  it("writes one line for a refused token with no fault after it, and never the token", async () => {
    const { handle, log } = setup();
    await handle(
      owner("GET", "/api/owner/feed", { token: "a-wrong-token-text" }),
    );
    const call = log.mock.calls.find((c) => String(c[0]).includes("refused"));
    expect(call?.[1]).toBeUndefined();
    expect(JSON.stringify(log.mock.calls)).not.toContain("a-wrong-token-text");
  });
});
