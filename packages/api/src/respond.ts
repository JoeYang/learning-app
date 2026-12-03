import { signedCookies } from "./cookies";
import { addressOf, login } from "./login";
import { readRequest } from "./request";
import type {
  Answer,
  LambdaUrlResponse,
  Settings,
  Status,
  Tries,
} from "./types";

/** What the gate needs to answer a request. */
export interface Deps {
  readonly settings: Settings;
  readonly tries: Tries;
  /** The time, as a function so that a test can set it. */
  readonly now?: (() => Date) | undefined;
}

/**
 * Every answer is JSON that is not cached and not sniffed. There is no CORS header: the
 * site's pages are on the same origin as the API, and no other site may call it.
 */
const headers = {
  "content-type": "application/json",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
} as const;

/** An answer that says only what went wrong. */
export function say(status: Status, error: string): Answer {
  return { status, body: { error } };
}

/** One answer as a Lambda function URL wants it. */
export function reply(
  answer: Answer,
  cookies: readonly string[] = [],
): LambdaUrlResponse {
  return {
    statusCode: answer.status,
    headers,
    body: JSON.stringify(answer.body),
    ...(cookies.length > 0 ? { cookies } : {}),
  };
}

/**
 * One Lambda function URL event in, its answer out. `/api/login` checks the passcode
 * and, when it is right, sets CloudFront's signed cookies. CloudFront lets only this
 * address and the login page through without those cookies.
 */
export async function respond(
  event: unknown,
  deps: Deps,
): Promise<LambdaUrlResponse> {
  const now = (deps.now ?? (() => new Date()))();
  const read = readRequest(event, `https://${deps.settings.domain}`);
  if ("refusal" in read) {
    return reply(read.refusal);
  }
  const { request } = read;
  if (request.path !== "/api/login") {
    return reply(say(404, "no such address"));
  }
  if (request.method !== "POST") {
    return reply(say(405, "this address takes POST only"));
  }
  const hash = deps.settings.passcodeHash;
  if (hash === null) {
    return reply(say(503, "no passcode has been set for this site yet"));
  }
  const answer = await login(
    request.body ?? {},
    addressOf(request.headers),
    hash,
    deps.tries,
    now,
  );
  return reply(
    answer,
    answer.status === 200 ? signedCookies(deps.settings, now) : [],
  );
}
