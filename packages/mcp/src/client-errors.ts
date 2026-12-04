import { StudyError } from "./types";

/*
 * What goes wrong with a request, as an error that says what to do. A message is made from
 * what this code knows (a status, a system code), and from the API's own `error` text, which
 * is for a person to read. It is never made from an error's own message: that is where a
 * header value or an address could be repeated.
 */

/** A secret shorter than this is not hidden: it could not be a token or a cookie, and it would mangle text. */
const SHORTEST_SECRET = 6;

/** Makes a function that replaces each secret in a text with `[hidden]`. */
export function redactor(secrets: readonly string[]): (text: string) => string {
  const hidden = secrets.filter((secret) => secret.length >= SHORTEST_SECRET);
  return (text) =>
    hidden.reduce(
      (result, secret) => result.replaceAll(secret, "[hidden]"),
      text,
    );
}

const MOST_TEXT = 300;

/** The `error` text of an answer, on one line and cut at 300 characters; undefined when it has none. */
export function errorText(
  body: unknown,
  redact: (text: string) => string,
): string | undefined {
  if (typeof body !== "object" || body === null || !("error" in body)) {
    return undefined;
  }
  const raw = body.error;
  if (typeof raw !== "string") {
    return undefined;
  }
  const line = redact(raw).replace(/\s+/g, " ").trim();
  if (line === "") {
    return undefined;
  }
  return line.length > MOST_TEXT ? `${line.slice(0, MOST_TEXT)}…` : line;
}

/** The error for an answer that is not a success. `body` is the JSON of the answer, if it had any. */
export function errorForStatus(
  status: number,
  body: unknown,
  redact: (text: string) => string,
): StudyError {
  const text = errorText(body, redact);
  const detail = { status, body };
  switch (status) {
    case 401:
      return new StudyError(
        "bad-token",
        "the API refused the owner token. Export STUDY_OWNER_TOKEN again from .deploy/owner-token, or make a new token with `npm run deploy -- new-owner-token --profile deploy` and export that.",
        detail,
      );
    case 403:
      return new StudyError(
        "not-signed-in",
        "the site refused the login cookies. Run `npm run study-login` to sign in again.",
        detail,
      );
    case 429:
      return new StudyError(
        "rate-limited",
        "too many wrong tries (429). Wait 15 minutes, then try again. A right token is never locked out, so check STUDY_OWNER_TOKEN.",
        detail,
      );
    case 400:
      return new StudyError(
        "rejected",
        `the API refused the request: ${text ?? "the request is not valid"}`,
        detail,
      );
    case 404:
      return new StudyError("not-found", text ?? "no such address", detail);
    case 409:
      return new StudyError(
        "conflict",
        `the API refused the change: ${text ?? "the stored state does not allow it"}`,
        detail,
      );
    case 500:
      return new StudyError(
        "unavailable",
        "something went wrong at the site (500). Try again in a moment.",
        detail,
      );
    case 503:
      return new StudyError(
        "unavailable",
        `the site could not be used just now (503): ${text ?? "try again in a moment"}`,
        detail,
      );
    default:
      return status >= 500
        ? new StudyError(
            "unavailable",
            `the site failed (${String(status)}). Try again in a moment.`,
            detail,
          )
        : new StudyError(
            "unexpected",
            `the site answered ${String(status)}, which this client does not expect.`,
            detail,
          );
  }
}

/** The system code of an error: its own, or the one of its cause, or of the first error inside a group. */
function systemCode(error: unknown, depth = 0): string | undefined {
  if (typeof error !== "object" || error === null || depth > 3) {
    return undefined;
  }
  if ("code" in error && typeof error.code === "string") {
    return error.code;
  }
  if ("cause" in error) {
    return systemCode(error.cause, depth + 1);
  }
  if ("errors" in error && Array.isArray(error.errors)) {
    return systemCode(error.errors[0] as unknown, depth + 1);
  }
  return undefined;
}

const BROKEN = new Set([
  "ECONNRESET",
  "EPIPE",
  "UND_ERR_SOCKET",
  "UND_ERR_CLOSED",
  "UND_ERR_ABORTED",
]);
const SLOW = new Set(["ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT"]);
const NO_ADDRESS = new Set(["ENOTFOUND", "EAI_AGAIN"]);

/**
 * The error for a request that got no answer: the site is down, slow, cut off or at an address
 * that does not exist. `timeoutMs` is how long the request was given.
 */
export function errorForFault(error: unknown, timeoutMs: number): StudyError {
  const name = error instanceof Error ? error.name : "";
  const code = systemCode(error);
  const slow = (): StudyError =>
    new StudyError(
      "unavailable",
      `the site did not answer within ${String(Math.round(timeoutMs / 1000))} seconds. Try again in a moment.`,
    );
  if (name === "TimeoutError" || name === "AbortError") {
    return slow();
  }
  if (code !== undefined) {
    if (SLOW.has(code)) {
      return slow();
    }
    if (code === "ECONNREFUSED") {
      return new StudyError(
        "unavailable",
        "the site refused the connection: it is down, or the site in the session is wrong. Try again in a moment.",
      );
    }
    if (NO_ADDRESS.has(code)) {
      return new StudyError(
        "unavailable",
        "the site's address could not be found: there is no network, or the site in the session is wrong.",
      );
    }
    if (BROKEN.has(code)) {
      return new StudyError(
        "unavailable",
        "the connection to the site broke before the answer was whole. Try again in a moment.",
      );
    }
    if (/CERT|SSL|TLS/.test(code)) {
      return new StudyError(
        "unavailable",
        `the site's certificate was refused (${code}). Nothing was sent.`,
      );
    }
  }
  if (
    error instanceof TypeError &&
    (error.message === "fetch failed" || error.message === "terminated")
  ) {
    return new StudyError(
      "unavailable",
      `could not reach the site${code === undefined ? "" : ` (${code})`}. Try again in a moment.`,
    );
  }
  return new StudyError(
    "unexpected",
    `the request failed before the site answered (${name === "" ? "unknown error" : name}).`,
  );
}
