import {
  resetTopicAnswerSchema,
  type ResetTopicAnswer,
} from "@joes-learning-app/schema";

/** How long a reset may take. A tunnel can stall a request; this ends it. */
export const RESET_TIMEOUT_MS = 15_000;

/**
 * Why a reset did not work (docs/api.md, `POST /api/topics/reset`). `offline`: no answer came
 * (no network, or the request failed before an answer); `timeout`: none came in time;
 * `signed-out`: a 403, or the login page in place of the answer; `not-found`: a 404, no live
 * topic of that id; `conflict`: a 409, too many items or the topic kept changing; `unavailable`:
 * a 5xx; `status`: any other status; `invalid`: a 200 whose body is not the answer of this topic.
 */
export type ResetFailure =
  | "offline"
  | "timeout"
  | "signed-out"
  | "not-found"
  | "conflict"
  | "unavailable"
  | "status"
  | "invalid";

/** What a reset came to. It never throws. */
export type ResetResult =
  | { readonly ok: true; readonly answer: ResetTopicAnswer }
  | {
      readonly ok: false;
      readonly kind: ResetFailure;
      /** The HTTP status, when an answer with a status that is not 200 came. */
      readonly status?: number;
    };

/** Resets a topic on the server, by its id. */
export type ResetTopic = (id: string) => Promise<ResetResult>;

const encoder = new TextEncoder();

const hex = (bytes: ArrayBuffer): string =>
  [...new Uint8Array(bytes)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

const isAbort = (error: unknown) =>
  error instanceof DOMException &&
  (error.name === "AbortError" || error.name === "TimeoutError");

const fail = (kind: ResetFailure, status?: number): ResetResult =>
  status === undefined ? { ok: false, kind } : { ok: false, kind, status };

/** The failure of a status that is not 200. */
function failureOf(status: number): ResetResult {
  if (status === 403) return fail("signed-out", status);
  if (status === 404) return fail("not-found", status);
  if (status === 409) return fail("conflict", status);
  if (status >= 500) return fail("unavailable", status);
  return fail("status", status);
}

/**
 * Resets a topic with `POST /api/topics/reset` (`{"id": <topic>}`): what Discard on Home calls.
 * The request is JSON with the hash of its body in `x-amz-content-sha256` (the gate asks for it
 * on every POST) and the login cookies, and it ends after `RESET_TIMEOUT_MS`. `fetchFn` is a
 * parameter so that a test can give it a fake. It never throws: every failure is a `ResetResult`.
 */
export function createTopicReset(
  fetchFn: typeof fetch,
  options: { timeoutMs?: number } = {},
): ResetTopic {
  const timeoutMs = options.timeoutMs ?? RESET_TIMEOUT_MS;
  return async (id) => {
    let response: Response;
    try {
      const body = JSON.stringify({ id });
      const digest = await crypto.subtle.digest(
        "SHA-256",
        encoder.encode(body),
      );
      response = await fetchFn("/api/topics/reset", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "content-type": "application/json",
          "x-amz-content-sha256": hex(digest),
        },
        body,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      return fail(isAbort(error) ? "timeout" : "offline");
    }
    if (response.status !== 200) {
      await response.body?.cancel().catch(() => undefined);
      return failureOf(response.status);
    }
    const type = response.headers.get("content-type") ?? "";
    let json: unknown;
    try {
      json = await response.json();
    } catch (error) {
      if (isAbort(error)) return fail("timeout");
      if (error instanceof TypeError) return fail("offline");
      // A page of HTML in place of the answer is the login page.
      return fail(type.includes("text/html") ? "signed-out" : "invalid");
    }
    const parsed = resetTopicAnswerSchema.safeParse(json);
    return parsed.success && parsed.data.id === id
      ? { ok: true, answer: parsed.data }
      : fail("invalid");
  };
}
