import { createHash, generateKeyPairSync } from "node:crypto";
import { OWNER_TOKEN_HEADER } from "@joes-learning-app/schema";
import { PollySpeech } from "../owner/polly";
import { PUBLISH_BODY_MAX, PUBLISH_PATH } from "../owner/publish";
import { createOwnerRoutes } from "../owner/router";
import { respond, type Deps } from "../respond";
import { createRoutes } from "../routes";
import type { Settings } from "../types";
import { FakePolly } from "./fake-polly";
import { MemoryTries } from "./memory-tries";
import { publishWorld } from "./owner-world";
import { quickHash } from "./quick-hash";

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
    bodyCaps: { [PUBLISH_PATH]: PUBLISH_BODY_MAX },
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
