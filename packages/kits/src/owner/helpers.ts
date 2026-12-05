import { SPEECH_MAX_CHARS, SPEECH_VOICES } from "@joes-learning-app/schema";
import { OwnerError } from "./errors";

/** The longest text of the API's own `error` that a message repeats. */
const MOST_TEXT = 300;
/** A secret shorter than this is not hidden: it could not be a token or a cookie, and it would mangle text. */
export const SHORTEST_SECRET = 6;
/** What RFC 6265 allows in a cookie value: no space, quote, comma, semicolon or backslash. */
const COOKIE_VALUE = /^[\x21\x23-\x2b\x2d-\x3a\x3c-\x5b\x5d-\x7e]+$/;
const COOKIE_NAME = /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/;

/** The `name=value` of each cookie that is safe to send back; the attributes are dropped. */
export function parseSetCookies(headers: readonly string[]): string[] {
  const cookies = new Map<string, string>();
  for (const header of headers) {
    const pair = header.split(";", 1)[0] ?? "";
    const at = pair.indexOf("=");
    if (at < 1) continue;
    const name = pair.slice(0, at).trim();
    const value = pair.slice(at + 1).trim();
    if (COOKIE_NAME.test(name) && COOKIE_VALUE.test(value)) {
      cookies.set(name, value);
    }
  }
  return [...cookies].map(([name, value]) => `${name}=${value}`);
}

/** The refusal of a call whose text or voice the route would not take. */
export function inputError(
  text: string,
  voice: string | undefined,
): OwnerError {
  const reasons: string[] = [];
  if (text.trim() === "") {
    reasons.push("the text is blank");
  } else if (text.length > SPEECH_MAX_CHARS) {
    reasons.push(
      `the text is ${String(text.length)} characters, and the route takes at most ${String(SPEECH_MAX_CHARS)}`,
    );
  }
  if (
    voice !== undefined &&
    !(SPEECH_VOICES as readonly string[]).includes(voice)
  ) {
    reasons.push(`the voice is not one of ${SPEECH_VOICES.join(", ")}`);
  }
  if (reasons.length === 0) reasons.push("the text or the voice is not valid");
  return new OwnerError("rejected", `nothing was sent: ${reasons.join("; ")}.`);
}

export function parseJson(text: string): unknown {
  if (text === "") return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** The API's own `error` text, on one line, cut at 300 characters, with the secrets hidden. */
export function errorText(
  json: unknown,
  redact: (text: string) => string,
): string | undefined {
  if (typeof json !== "object" || json === null || !("error" in json)) {
    return undefined;
  }
  const raw = json.error;
  if (typeof raw !== "string") return undefined;
  const line = redact(raw).replace(/\s+/g, " ").trim();
  if (line === "") return undefined;
  return line.length > MOST_TEXT ? `${line.slice(0, MOST_TEXT)}…` : line;
}

/** The system code of an error: its own, or the one of its cause. */
function systemCode(error: unknown, depth = 0): string | undefined {
  if (typeof error !== "object" || error === null || depth > 3)
    return undefined;
  if ("code" in error && typeof error.code === "string") return error.code;
  if ("cause" in error) return systemCode(error.cause, depth + 1);
  return undefined;
}

/** What a request that got no answer says of itself. Never an error's own message. */
export function faultText(error: unknown, timeoutMs: number): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "TimeoutError" || name === "AbortError") {
    const time =
      timeoutMs >= 1000
        ? `${String(Math.round(timeoutMs / 1000))} seconds`
        : `${String(timeoutMs)} ms`;
    return `the site did not answer within ${time}`;
  }
  const code = systemCode(error);
  return code === undefined
    ? "could not reach the site (a network fault)"
    : `could not reach the site (${code})`;
}
