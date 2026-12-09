import { createHash } from "node:crypto";
import type {
  IncomingHttpHeaders,
  IncomingMessage,
  ServerResponse,
} from "node:http";
import { MANIFEST_MAX_BYTES, TOPIC_MAX_BYTES } from "@joes-learning-app/schema";

/** The pieces of the fake site that do not hold state: the answers, the faults and the POST rules. */

/** A request, as a route sees it. */
export interface RecordedRequest {
  readonly method: string;
  readonly path: string;
  readonly query: Readonly<Record<string, string>>;
  readonly headers: IncomingHttpHeaders;
  /** The body as text. */
  readonly body: string;
}

/** What a route answers: a status and a JSON body. */
export interface Answer {
  readonly status: number;
  readonly body: unknown;
  readonly headers?: Readonly<Record<string, string | string[]>>;
}

/** How a fault is acted out, in place of a real answer. */
export type Reaction =
  | Answer
  /** The request is taken and never answered. */
  | "hang"
  /** The connection is cut before any answer. */
  | "reset"
  /** An answer that starts and is cut short. */
  | "partial"
  /** A 200 whose JSON is broken. */
  | "malformed"
  /** A 200 with a page of HTML, as the edge shows to a person who is signed out. */
  | "html";

export const LOGIN_PAGE =
  "<!doctype html><html><head><title>Sign in</title></head><body><form>passcode</form></body></html>";

const COOKIE_NAMES = [
  "CloudFront-Policy",
  "CloudFront-Signature",
  "CloudFront-Key-Pair-Id",
  "CloudFront-Hash-Algorithm",
] as const;

/** The cookies that let a request through the edge. */
export const REQUIRED_COOKIES = COOKIE_NAMES.slice(0, 3);

/** Four cookies that look like the gate's, with values made from `seed`. */
export function cookieSet(seed: string): Record<string, string> {
  return {
    "CloudFront-Policy": `policy_${seed}`,
    "CloudFront-Signature": `signature~${seed}-`,
    "CloudFront-Key-Pair-Id": `KEY${seed.toUpperCase()}`,
    "CloudFront-Hash-Algorithm": "SHA256",
  };
}

/** The `Set-Cookie` values that give these cookies, with the attributes the gate sets. */
export function setCookies(cookies: Record<string, string>): string[] {
  return COOKIE_NAMES.map(
    (name) =>
      `${name}=${cookies[name] ?? ""}; Path=/; Max-Age=34560000; Secure; HttpOnly; SameSite=Lax`,
  );
}

/** The answer of a route that refuses: `{"error": "<text>"}`. */
export function say(status: number, error: string): Answer {
  return { status, body: { error } };
}

/** The rules that every POST must pass, as gate.md lists them. Undefined when it passes. */
export function postRefusal(
  request: RecordedRequest,
  origin: string,
): Answer | undefined {
  if (!/^application\/json\b/.test(request.headers["content-type"] ?? "")) {
    return say(415, "send the request as application/json");
  }
  const sentOrigin = request.headers.origin;
  if (sentOrigin !== undefined && sentOrigin !== origin) {
    return say(400, "the origin is not this site's own");
  }
  const cap =
    request.path === "/api/owner/publish"
      ? MANIFEST_MAX_BYTES + 1024
      : request.path === "/api/owner/topics/publish"
        ? TOPIC_MAX_BYTES + 1024
        : 64 * 1024;
  if (Buffer.byteLength(request.body) > cap) {
    return say(400, "the body is too big");
  }
  const sent = request.headers["x-amz-content-sha256"];
  if (
    sent !== undefined &&
    sent !== createHash("sha256").update(request.body).digest("hex")
  ) {
    return say(400, "x-amz-content-sha256 does not match the body");
  }
  try {
    const value: unknown = JSON.parse(request.body);
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return say(400, "the body must be a JSON object");
    }
  } catch {
    return say(400, "the body must be a JSON object");
  }
  return undefined;
}

/** Writes an answer as JSON, with the headers that every answer of the site has. */
export function send(res: ServerResponse, answer: Answer): void {
  res.writeHead(answer.status, {
    "content-type": "application/json",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    ...answer.headers,
  });
  res.end(JSON.stringify(answer.body));
}

/** Acts out a fault on a request. */
export function act(
  reaction: Reaction,
  req: IncomingMessage,
  res: ServerResponse,
): void {
  if (reaction === "hang") {
    return;
  }
  if (reaction === "reset") {
    req.socket.destroy();
    return;
  }
  if (reaction === "partial") {
    res.writeHead(200, {
      "content-type": "application/json",
      "content-length": "500",
    });
    res.write('{"events": [');
    setTimeout(() => {
      req.socket.destroy();
    }, 10);
    return;
  }
  if (reaction === "malformed") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end('{"events": [');
    return;
  }
  if (reaction === "html") {
    res.writeHead(200, { "content-type": "text/html" });
    res.end(LOGIN_PAGE);
    return;
  }
  send(res, reaction);
}
