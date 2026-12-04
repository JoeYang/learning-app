import { createHash } from "node:crypto";
import { OWNER_TOKEN_HEADER } from "@joes-learning-app/schema";
import type { ZodType } from "zod";
import { errorForFault, errorForStatus, redactor } from "./client-errors";
import { cookieHeader, parseSetCookies } from "./cookies";
import { checkSite } from "./site";
import { REQUEST_TIMEOUT_MS, StudyError, type OwnerClient } from "./types";

export interface ClientOptions {
  /** The site's address. It is checked: https, or http on this machine. */
  readonly site: string;
  /** The owner token, or null: then every call fails before a request is sent. */
  readonly token: string | null;
  /** The login cookies, by name. */
  readonly cookies: Readonly<Record<string, string>>;
  /**
   * Called with the CloudFront cookies of an answer that renews them. It is for the caller to
   * decide whether to save them: the start-of-session note leaves it out. A fault in it does
   * not fail the call.
   */
  readonly onCookies?: (
    cookies: Record<string, string>,
  ) => void | Promise<void>;
  /** The time one request may take. Default: `REQUEST_TIMEOUT_MS`. */
  readonly timeoutMs?: number;
  /** A signal that ends the request early, for a deadline of the whole caller. */
  readonly signal?: AbortSignal;
  /** `fetch`, unless a test gives its own. */
  readonly fetch?: typeof fetch;
}

/** What a tool says when there is no token: where it comes from, and what to do. */
export const NO_TOKEN_MESSAGE =
  'STUDY_OWNER_TOKEN is not set. Export it from the file the deploy wrote: STUDY_OWNER_TOKEN="$(cat .deploy/owner-token)", then start Claude Code again.';

/** True for an answer that is a web page, which is what the edge shows to a person who is signed out. */
const isHtml = (response: Response): boolean =>
  /\btext\/html\b/i.test(response.headers.get("content-type") ?? "");

/**
 * The client of the owner routes. It is the one place that sends the login cookies and the
 * owner token, and the one place that turns an answer or a fault into a result or a
 * `StudyError`. It never follows a redirect (a header that fetch would carry to another
 * address is a secret), and it checks every answer with the schema of the caller.
 */
export function createOwnerClient(options: ClientOptions): OwnerClient {
  const site = checkSite(options.site);
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const send = options.fetch ?? fetch;
  const redact = redactor([
    ...(options.token === null ? [] : [options.token]),
    ...Object.values(options.cookies),
  ]);

  async function request<T>(
    method: "GET" | "POST",
    path: string,
    schema: ZodType<T>,
    query: Readonly<Record<string, string>> | undefined,
    body: unknown,
  ): Promise<T> {
    if (options.token === null) {
      throw new StudyError("config", NO_TOKEN_MESSAGE);
    }
    if (!path.startsWith("/api/owner/")) {
      throw new StudyError(
        "unexpected",
        "this client only calls the owner routes of the API.",
      );
    }
    const url = new URL(path, site);
    for (const [name, value] of Object.entries(query ?? {})) {
      url.searchParams.set(name, value);
    }
    const headers: Record<string, string> = {
      accept: "application/json",
      cookie: cookieHeader(options.cookies),
      [OWNER_TOKEN_HEADER]: options.token,
    };
    let payload: Buffer | undefined;
    if (method === "POST") {
      payload = Buffer.from(JSON.stringify(body), "utf8");
      headers["content-type"] = "application/json";
      headers.origin = site;
      headers["x-amz-content-sha256"] = createHash("sha256")
        .update(payload)
        .digest("hex");
    }
    const signal = AbortSignal.timeout(timeoutMs);

    let response: Response;
    let text: string;
    try {
      response = await send(url, {
        method,
        headers,
        redirect: "manual",
        signal:
          options.signal === undefined
            ? signal
            : AbortSignal.any([signal, options.signal]),
        ...(payload === undefined ? {} : { body: payload }),
      });
      text = await response.text();
    } catch (error) {
      throw errorForFault(error, timeoutMs);
    }

    if (response.status >= 300 && response.status < 400) {
      throw new StudyError(
        "not-signed-in",
        "the site redirected the request, as it does to the login page. Run `npm run study-login` to sign in again.",
        { status: response.status },
      );
    }
    if (isHtml(response)) {
      throw new StudyError(
        "not-signed-in",
        `the site answered with a web page, which is its login page: the cookies are not accepted. Run \`npm run study-login\` to sign in again.`,
        { status: response.status },
      );
    }
    const json = parseJson(text);
    if (response.status !== 200) {
      throw errorForStatus(response.status, json, redact);
    }
    if (json === undefined) {
      throw new StudyError(
        "unexpected",
        "the site answered 200 with something that is not JSON.",
        { status: 200 },
      );
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const where = issue?.path.join(".") ?? "";
      throw new StudyError(
        "unexpected",
        `the answer of ${path} is not what the API documents (${where === "" ? "the answer" : where}: ${issue?.message ?? "is not valid"}).`,
        { status: 200 },
      );
    }
    const renewed = parseSetCookies(response.headers.getSetCookie());
    if (Object.keys(renewed).length > 0) {
      try {
        await options.onCookies?.(renewed);
      } catch {
        // Saving renewed cookies is for the caller to do and to report; the answer is good.
      }
    }
    return parsed.data;
  }

  return {
    get: (path, schema, query) =>
      request("GET", path, schema, query, undefined),
    post: (path, body, schema) =>
      request("POST", path, schema, undefined, body),
  };
}

/** The JSON of a body, or undefined when it is empty or is not JSON. */
function parseJson(text: string): unknown {
  if (text === "") {
    return undefined;
  }
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
