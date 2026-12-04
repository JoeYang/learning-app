import { needsRenewal, signedCookies } from "./cookies";
import { addressOf, login } from "./login";
import { readRequest } from "./request";
import {
  statuses,
  type Answer,
  type LambdaUrlResponse,
  type Routes,
  type Settings,
  type Status,
  type Tries,
} from "./types";

/** What the gate needs to answer a request. */
export interface Deps {
  readonly settings: Settings;
  readonly tries: Tries;
  /** What answers every address except /api/login. Without it, they are 404. */
  readonly routes?: Routes | undefined;
  /** A larger body cap, in bytes, for the POSTs to some exact paths. The others keep 64 KiB. */
  readonly bodyCaps?: Readonly<Record<string, number>> | undefined;
  /** The time, as a function so that a test can set it. */
  readonly now?: (() => Date) | undefined;
  /** Where a fault is written. It is never sent to the caller. */
  readonly log?: ((message: string, error: unknown) => void) | undefined;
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

const notFound: Routes = () => Promise.resolve(say(404, "no such address"));

/**
 * What a route gave back must be something the gate can send: a status from the list
 * (so never a 403, even from a route that was not type-checked) and a JSON object.
 */
function isAnswer(value: unknown): value is Answer {
  const { status, body } = (value ?? {}) as Partial<Record<string, unknown>>;
  return (
    (statuses as readonly unknown[]).includes(status) &&
    typeof body === "object" &&
    body !== null &&
    !Array.isArray(body)
  );
}

async function answerFor(
  event: unknown,
  deps: Deps,
): Promise<LambdaUrlResponse> {
  const now = (deps.now ?? (() => new Date()))();
  const read = readRequest(event, `https://${deps.settings.domain}`, {
    bodyCaps: deps.bodyCaps,
  });
  if ("refusal" in read) {
    return reply(read.refusal);
  }
  const { request } = read;
  if (request.path !== "/api/login") {
    const answer = await (deps.routes ?? notFound)(request);
    if (!isAnswer(answer)) {
      throw new Error("a route gave an answer that cannot be sent");
    }
    const renew = answer.status === 200 && needsRenewal(request.cookies, now);
    return reply(answer, renew ? signedCookies(deps.settings, now) : []);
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

function defaultLog(message: string, error: unknown): void {
  console.error(message, error);
}

/**
 * One Lambda function URL event in, its answer out. `/api/login` checks the passcode
 * and, when it is right, sets CloudFront's signed cookies. CloudFront lets only this
 * address and the login page through without those cookies. Every other address goes
 * to `deps.routes`, and a 200 from one of them renews cookies that are over 30 days
 * old. A fault is logged and answered with a plain 500 that shows nothing of it and
 * sets no cookie.
 */
export async function respond(
  event: unknown,
  deps: Deps,
): Promise<LambdaUrlResponse> {
  try {
    return await answerFor(event, deps);
  } catch (error) {
    (deps.log ?? defaultLog)("the request failed", error);
    return reply(say(500, "something went wrong here; try again in a moment"));
  }
}
