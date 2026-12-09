import { createHash, generateKeyPairSync } from "node:crypto";
import { OWNER_TOKEN_HEADER, RESET_ITEMS_MAX } from "@joes-learning-app/schema";
import { PollySpeech } from "../owner/polly";
import { PUBLISH_BODY_MAX, PUBLISH_PATH } from "../owner/publish";
import { createOwnerRoutes } from "../owner/router";
import {
  PUBLISH_TOPIC_BODY_MAX,
  PUBLISH_TOPIC_PATH,
  RETIRE_TOPIC_PATH,
} from "../owner/topics";
import { OWNER_RESET_TOPIC_PATH } from "../reset";
import { respond, type Deps } from "../respond";
import { createRoutes } from "../routes";
import type { Settings } from "../types";
import { FakePolly } from "./fake-polly";
import { MemoryTries } from "./memory-tries";
import { publishWorld, putTopic } from "./owner-world";
import { quickHash } from "./quick-hash";
import { sampleEntry, sampleManifest, sampleQuiz, sampleTopic } from "./sample";

export const siteOrigin = "https://d111.cloudfront.net";

/** The owner token of the tests. Only its SHA-256 is stored, as on the site. */
export const ownerToken = "k3Zp-9LqX2vB7rTn_Wm4sYhD0aUeJcGf1oIiNx5bQ8E";
export const ownerHash = createHash("sha256").update(ownerToken).digest("hex");

// A key made for this run: no key is kept in the repo.
const signingKey = generateKeyPairSync("rsa", {
  modulusLength: 2048,
}).privateKey.export({ type: "pkcs8", format: "pem" });

/**
 * The whole API as the Lambda builds it, on fakes: the gate, the study routes and the
 * owner routes, with the table, S3 and Polly in memory. `deps` is what `respond` takes.
 */
export function ownerSite(options: { ownerTokenHash?: string | null } = {}) {
  const world = publishWorld();
  const polly = new FakePolly();
  const tries = new MemoryTries();
  const settings: Settings = {
    domain: "d111.cloudfront.net",
    keyPairId: "K2ABC",
    signingKey,
    passcodeHash: quickHash("blue42"),
    ownerTokenHash:
      options.ownerTokenHash === undefined ? ownerHash : options.ownerTokenHash,
  };
  const owner = createOwnerRoutes({
    ...world.deps,
    speech: new PollySpeech(polly, 25),
    settings: () => Promise.resolve(settings),
    tries,
  });
  const deps: Deps = {
    settings,
    tries,
    routes: createRoutes({
      store: world.study,
      now: world.deps.now,
      log: world.log,
      owner,
    }),
    bodyCaps: {
      [PUBLISH_PATH]: PUBLISH_BODY_MAX,
      [PUBLISH_TOPIC_PATH]: PUBLISH_TOPIC_BODY_MAX,
    },
    now: world.deps.now,
    log: world.log,
  };
  return { ...world, polly, tries, settings, deps };
}

export interface SiteRequest {
  readonly body?: unknown;
  /** The body as the text sent, instead of JSON made from `body`. */
  readonly text?: string;
  readonly headers?: Record<string, string | undefined>;
  /** The owner token to send: the right one by default, none for null. */
  readonly token?: string | null;
  readonly query?: Record<string, string>;
}

/** A Lambda function URL event for an owner route, as CloudFront would pass it on. */
export function siteEvent(
  method: string,
  path: string,
  options: SiteRequest = {},
): unknown {
  const token = options.token === undefined ? ownerToken : options.token;
  const text =
    options.text ??
    (options.body === undefined ? "" : JSON.stringify(options.body));
  return {
    requestContext: { http: { method } },
    rawPath: path,
    headers: {
      "content-type": "application/json",
      origin: siteOrigin,
      "x-forwarded-for": "203.0.113.7",
      ...(token === null ? {} : { [OWNER_TOKEN_HEADER]: token }),
      ...options.headers,
    },
    cookies: [],
    ...(options.query === undefined
      ? {}
      : { queryStringParameters: options.query }),
    isBase64Encoded: false,
    body: text,
  };
}

/** Sends one request through the gate and the routes, and reads the answer. */
export async function sendToSite(
  site: { deps: Deps },
  method: string,
  path: string,
  options: SiteRequest = {},
) {
  const out = await respond(siteEvent(method, path, options), site.deps);
  return {
    status: out.statusCode,
    body: JSON.parse(out.body) as Record<string, unknown>,
    headers: out.headers,
  };
}

/**
 * Every owner route met with every kind of refusal and fault it has, each in a world of
 * its own, and the status it answered: for the sweep that shows no answer is a 403, which
 * CloudFront would turn into the login page.
 */
export async function sweepOwnerRoutes(): Promise<
  { label: string; status: number }[]
> {
  const seen: { label: string; status: number }[] = [];
  const run = async (
    label: string,
    method: string,
    path: string,
    options: SiteRequest = {},
    prepare: (
      site: ReturnType<typeof ownerSite>,
    ) => void | Promise<void> = () => undefined,
    site = ownerSite(),
  ) => {
    await prepare(site);
    const out = await respond(siteEvent(method, path, options), site.deps);
    seen.push({ label: `${label}: ${method} ${path}`, status: out.statusCode });
  };
  const feed = { version: 0, entries: [] };
  const writes: [string, Record<string, unknown>][] = [
    ["/api/owner/feed", feed],
    ["/api/owner/publish", { manifest: sampleManifest({ id: "a-1" }) }],
    ["/api/owner/publish/confirm", { id: "a-1", version: 1 }],
    ["/api/owner/retire", { id: "a-1" }],
    ["/api/owner/speech", { text: "Ciao" }],
    [PUBLISH_TOPIC_PATH, { topic: sampleTopic() }],
    [RETIRE_TOPIC_PATH, { id: "java-patterns" }],
    [OWNER_RESET_TOPIC_PATH, { id: "java-patterns" }],
  ];
  const everything: [string, string, Record<string, unknown> | undefined][] = [
    ["GET", "/api/owner/results", undefined],
    ["GET", "/api/owner/feed", undefined],
    ["GET", "/api/owner/items", undefined],
    ["GET", "/api/owner/topics", undefined],
    ...writes.map(([path, body]): [string, string, Record<string, unknown>] => [
      "POST",
      path,
      body,
    ]),
  ];
  for (const [method, path, body] of everything) {
    const send = body === undefined ? {} : { body };
    const wrong = { ...send, token: "wrong" };
    await run("a right token", method, path, send);
    await run("no token", method, path, { ...send, token: null });
    await run("a wrong token", method, path, wrong);
    await run(
      "no owner token stored",
      method,
      path,
      send,
      undefined,
      ownerSite({ ownerTokenHash: null }),
    );
    await run("a store of counts that is down", method, path, wrong, (site) => {
      site.tries.down = true;
    });
    await run("the table down", method, path, send, (site) => {
      site.fake.failWith = new Error("connect ECONNREFUSED");
    });
    await run("S3 down", method, path, send, (site) => {
      site.s3.down = true;
    });
    await run("Polly down", method, path, send, (site) => {
      site.polly.goDown();
    });
    await run(
      "a method it does not take",
      method === "GET" ? "DELETE" : "GET",
      path,
      send,
    );
    // The sixth wrong token from one address is over the cap.
    const full = ownerSite();
    for (let n = 0; n < 6; n++) {
      await run("a full address", method, path, wrong, undefined, full);
    }
  }
  await run("an address that does not exist", "GET", "/api/owner/nope");
  await run(
    "an address that does not exist, with no token",
    "GET",
    "/api/owner/nope",
    { token: null },
  );
  for (const [path, body] of writes) {
    await run("a content type that is text", "POST", path, {
      body,
      headers: { "content-type": "text/plain" },
    });
    await run("another origin", "POST", path, {
      body,
      headers: { origin: "https://evil.example" },
    });
    await run("a body hash that is not the body's", "POST", path, {
      body,
      headers: { "x-amz-content-sha256": "0".repeat(64) },
    });
    await run("a body that is too large", "POST", path, {
      text: JSON.stringify({ note: "x".repeat(400_000) }),
    });
    await run("a body that is not JSON", "POST", path, { text: "{oops" });
    await run("an empty body", "POST", path, { body: {} });
  }
  await run(
    "a feed at an old version",
    "POST",
    "/api/owner/feed",
    { body: feed },
    async (site) => {
      await site.store.setFeed(0, [], "2026-12-01T00:00:00.000Z");
    },
  );
  await run(
    "a version that is not above the live one",
    "POST",
    "/api/owner/publish",
    { body: { manifest: sampleManifest({ id: "a-1", version: 1 }) } },
    async (site) => {
      await site.store.putLiveItem(
        sampleManifest({ id: "a-1", version: 1 }),
        "2026-12-01T00:00:00.000Z",
      );
    },
  );
  await run(
    "a topic version that is not above the stored one",
    "POST",
    PUBLISH_TOPIC_PATH,
    { body: { topic: sampleTopic() } },
    async (site) => {
      const at = "2026-12-01T00:00:00.000Z";
      await site.store.putLiveItem(sampleManifest(), at);
      await site.store.putLiveItem(sampleQuiz(), at);
      await putTopic(site.store, sampleTopic(), at);
    },
  );
  await run(
    "an item that a live topic lists",
    "POST",
    "/api/owner/retire",
    { body: { id: "java-observer-1" } },
    async (site) => {
      const at = "2026-12-01T00:00:00.000Z";
      await site.store.putLiveItem(sampleManifest(), at);
      await putTopic(site.store, sampleTopic(), at);
    },
  );
  await run("a topic that does not exist", "POST", RETIRE_TOPIC_PATH, {
    body: { id: "ghost-1" },
  });
  await run(
    "a reset of a topic that does not exist",
    "POST",
    OWNER_RESET_TOPIC_PATH,
    {
      body: { id: "ghost-1" },
    },
  );
  await run(
    "a reset of a topic too large for one transaction",
    "POST",
    OWNER_RESET_TOPIC_PATH,
    { body: { id: "big" } },
    async (site) => {
      const at = "2026-12-01T00:00:00.000Z";
      const items = Array.from(
        { length: RESET_ITEMS_MAX + 1 },
        (_, i) => `item-${String(i)}`,
      );
      await putTopic(
        site.store,
        sampleTopic({ id: "big", phases: [{ title: "All", items }] }),
        at,
      );
    },
  );
  await run("a topic that names a ghost", "POST", PUBLISH_TOPIC_PATH, {
    body: {
      topic: sampleTopic({ phases: [{ title: "Gone", items: ["ghost-1"] }] }),
    },
  });
  await run("an item that does not exist", "POST", "/api/owner/retire", {
    body: { id: "ghost-1" },
  });
  await run("a feed that names a ghost", "POST", "/api/owner/feed", {
    body: { version: 0, entries: [sampleEntry("ghost-1", 1)] },
  });
  await run(
    "a publish that was not made",
    "POST",
    "/api/owner/publish/confirm",
    { body: { id: "a-1", version: 1 } },
  );
  await run("speech that is too long", "POST", "/api/owner/speech", {
    body: { text: "x".repeat(3001) },
  });
  await run("a results query that is bad", "GET", "/api/owner/results", {
    query: { since: "yesterday" },
  });
  await run("an items query that is bad", "GET", "/api/owner/items", {
    query: { kind: "deck" },
  });
  return seen;
}
