import { createHash } from "node:crypto";
import type { Answer, Request, Status } from "./types";

/** The largest body a POST may have, in bytes, unless its route has a cap of its own. */
export const maxBody = 64 * 1024;

/** A request that may go on, or the answer that refuses it. */
export type ReadResult =
  { readonly request: Request } | { readonly refusal: Answer };

/** What a caller may change in the rules for a POST. */
export interface ReadOptions {
  /**
   * A larger cap on the body, in bytes, for the POSTs to one exact path each. A path
   * that is not here keeps `maxBody`.
   */
  readonly bodyCaps?: Readonly<Record<string, number>> | undefined;
}

const base64Text =
  /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

/** A reason to refuse the request. It never leaves this file. */
class Refusal extends Error {
  constructor(
    readonly status: Status,
    message: string,
  ) {
    super(message);
  }
}

function recordOf(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** The entries of an object whose values are text. Header names are folded to lower case, query names are not. */
function textEntries(value: unknown, fold = true): [string, string][] {
  return Object.entries(recordOf(value)).flatMap(([name, text]) =>
    typeof text === "string" ? [[fold ? name.toLowerCase() : name, text]] : [],
  );
}

/** The bytes of the body, at most `cap`. Nothing big is decoded before it is measured. */
function bytesOf(fields: Record<string, unknown>, cap: number): Buffer {
  const body = typeof fields.body === "string" ? fields.body : "";
  if (fields.isBase64Encoded !== true) {
    if (Buffer.byteLength(body, "utf8") > cap) {
      throw new Refusal(400, "the request is too large");
    }
    return Buffer.from(body, "utf8");
  }
  if (body.length > Math.ceil(cap / 3) * 4) {
    throw new Refusal(400, "the request is too large");
  }
  if (!base64Text.test(body)) {
    throw new Refusal(400, "the request body is not valid base64");
  }
  const bytes = Buffer.from(body, "base64");
  if (bytes.length > cap) {
    throw new Refusal(400, "the request is too large");
  }
  return bytes;
}

function jsonObjectOf(bytes: Buffer): Record<string, unknown> {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Refusal(400, "the request body is not text in UTF-8");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Refusal(400, "the request is not JSON");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Refusal(400, "the request must be a JSON object");
  }
  return parsed as Record<string, unknown>;
}

/** A POST must be JSON, and an Origin it names must be the site's own. */
function checkSource(
  headers: Readonly<Record<string, string>>,
  siteOrigin: string,
): void {
  const type = headers["content-type"]?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json") {
    throw new Refusal(415, "send the request as application/json");
  }
  if (headers.origin !== undefined && headers.origin !== siteOrigin) {
    throw new Refusal(400, "this request came from another origin");
  }
}

/** CloudFront's origin access signs the body: when its hash is sent, it must be right. */
function checkBodyHash(
  headers: Readonly<Record<string, string>>,
  bytes: Buffer,
): void {
  const sent = headers["x-amz-content-sha256"];
  if (
    sent !== undefined &&
    sent.trim().toLowerCase() !==
      createHash("sha256").update(bytes).digest("hex")
  ) {
    throw new Refusal(400, "the body does not match its x-amz-content-sha256");
  }
}

/**
 * Reads a Lambda function URL event and applies the rules for a POST: JSON from the
 * site's own origin (`siteOrigin`, such as https://d111.cloudfront.net), a body of at
 * most 64 KiB (or the cap that `options` gives its path) that is a JSON object, and a
 * body hash that is right. A bad event never throws: a missing part is read as empty.
 */
export function readRequest(
  event: unknown,
  siteOrigin: string,
  options: ReadOptions = {},
): ReadResult {
  const fields = recordOf(event);
  const http = recordOf(recordOf(fields.requestContext).http);
  const cookies = fields.cookies;
  const request: Request = {
    method: typeof http.method === "string" ? http.method.toUpperCase() : "",
    path: typeof fields.rawPath === "string" ? fields.rawPath : "",
    headers: Object.fromEntries(textEntries(fields.headers)),
    cookies: Array.isArray(cookies)
      ? cookies.filter((cookie): cookie is string => typeof cookie === "string")
      : [],
    query: Object.fromEntries(textEntries(fields.queryStringParameters, false)),
  };
  if (request.method !== "POST") {
    return { request };
  }
  try {
    checkSource(request.headers, siteOrigin);
    const cap = Object.hasOwn(options.bodyCaps ?? {}, request.path)
      ? (options.bodyCaps?.[request.path] ?? maxBody)
      : maxBody;
    const bytes = bytesOf(fields, cap);
    checkBodyHash(request.headers, bytes);
    const body = jsonObjectOf(bytes);
    return { request: { ...request, body } };
  } catch (error) {
    if (error instanceof Refusal) {
      return {
        refusal: { status: error.status, body: { error: error.message } },
      };
    }
    throw error;
  }
}
