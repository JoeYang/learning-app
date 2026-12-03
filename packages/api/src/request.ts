import type { Answer, Request, Status } from "./types";

/** The largest body a POST may have, in bytes. */
export const maxBody = 64 * 1024;

/** A request that may go on, or the answer that refuses it. */
export type ReadResult =
  { readonly request: Request } | { readonly refusal: Answer };

const base64Text =
  /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const longestBase64 = Math.ceil(maxBody / 3) * 4;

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

function textEntries(value: unknown): [string, string][] {
  return Object.entries(recordOf(value)).flatMap(([name, text]) =>
    typeof text === "string" ? [[name.toLowerCase(), text]] : [],
  );
}

/** The bytes of the body. Nothing big is decoded before it is measured. */
function bytesOf(fields: Record<string, unknown>): Buffer {
  const body = typeof fields.body === "string" ? fields.body : "";
  if (fields.isBase64Encoded !== true) {
    if (Buffer.byteLength(body, "utf8") > maxBody) {
      throw new Refusal(400, "the request is too large");
    }
    return Buffer.from(body, "utf8");
  }
  if (body.length > longestBase64) {
    throw new Refusal(400, "the request is too large");
  }
  if (!base64Text.test(body)) {
    throw new Refusal(400, "the request body is not valid base64");
  }
  const bytes = Buffer.from(body, "base64");
  if (bytes.length > maxBody) {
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

/**
 * Reads a Lambda function URL event and applies the rules for a POST. A bad event
 * never throws: a missing part is read as empty.
 */
export function readRequest(event: unknown): ReadResult {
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
  };
  if (request.method !== "POST") {
    return { request };
  }
  try {
    const body = jsonObjectOf(bytesOf(fields));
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
