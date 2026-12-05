import { createHash } from "node:crypto";
import {
  OWNER_TOKEN_HEADER,
  speechAnswerSchema,
  speechInputSchema,
} from "@joes-learning-app/schema";
import { isMp3 } from "../narration/mp3";
import type { Speaker } from "../types";
import { OwnerError, fail } from "./errors";
import { checkSite, type OwnerEnv } from "./env";
import {
  SHORTEST_SECRET,
  errorText,
  faultText,
  inputError,
  parseJson,
  parseSetCookies,
} from "./helpers";

/** The time one request may take, in milliseconds. A clip at the text cap takes a few seconds. */
export const REQUEST_TIMEOUT_MS = 30_000;
/** How many times a call is tried in all, when the fault may pass. */
export const TRIES = 3;
/** The wait before the second try. Each wait after that is twice the one before. */
export const BACKOFF_MS = 500;

/** Answers that may pass when the call is made again: the site is failing, not refusing. */
const RETRY_STATUSES = new Set([500, 502, 503, 504]);

export interface OwnerClientOptions extends OwnerEnv {
  /** `fetch`, unless a test gives its own. */
  fetch?: typeof fetch;
  /** Waits that long, in milliseconds. A test gives one that does not wait. */
  sleep?: (ms: number) => Promise<void>;
  /** The time one request may take. Default: `REQUEST_TIMEOUT_MS`. */
  timeoutMs?: number;
}

export interface OwnerClient {
  /**
   * Turns text into MP3 sound: `POST /api/owner/speech`. The text and the voice are checked
   * first, with the schema of the route, and a call with a wrong one sends nothing. The
   * first call logs in, and the next calls use the same cookies. `voice` is left out of the
   * request when it is not named, so that the route uses its default.
   */
  speech(text: string, voice?: string): Promise<Uint8Array>;
}

/**
 * The client of the owner API, for the builders. It logs in with the passcode when the first
 * clip is asked for, and never before, so a build that has every clip in its cache makes no
 * request at all. Each call has a timeout. A network fault, a timeout and an answer of 500,
 * 502, 503 or 504 are tried again, up to 3 tries in all, with a longer wait each time.
 * Everything else stops at once with a plain message: a refusal (400, 401, 403, 404, 429), an
 * answer that is not JSON (the gate's login page), and an answer that is not what the route
 * documents. It never follows a redirect.
 */
export function ownerClient(options: OwnerClientOptions): OwnerClient {
  const site = checkSite(options.siteUrl);
  if (options.passcode.trim() === "") {
    throw new OwnerError("config", "the passcode is empty.");
  }
  if (options.token.trim() === "") {
    throw new OwnerError("config", "the owner token is empty.");
  }
  const send = options.fetch ?? fetch;
  const sleep =
    options.sleep ??
    ((ms: number) =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, ms);
      }));
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;

  const secrets: string[] = [options.passcode, options.token];
  /** Hides every secret in a text that came from the site. */
  const redact = (text: string): string =>
    secrets
      .filter((secret) => secret.length >= SHORTEST_SECRET)
      .reduce((result, secret) => result.replaceAll(secret, "[hidden]"), text);

  let loggedIn: Promise<string> | undefined;

  /** One POST, tried again while the fault may pass. Answers the reply that is not such a fault. */
  async function post(
    what: string,
    path: string,
    body: unknown,
    headers: Record<string, string>,
  ): Promise<Reply> {
    const payload = Buffer.from(JSON.stringify(body), "utf8");
    for (let attempt = 1; ; attempt++) {
      let why: string;
      try {
        const response = await send(new URL(path, site), {
          method: "POST",
          headers: {
            accept: "application/json",
            "content-type": "application/json",
            origin: site,
            "x-amz-content-sha256": createHash("sha256")
              .update(payload)
              .digest("hex"),
            ...headers,
          },
          body: payload,
          redirect: "manual",
          signal: AbortSignal.timeout(timeoutMs),
        });
        const text = await response.text();
        const reply: Reply = {
          status: response.status,
          json: parseJson(text),
          setCookies: response.headers.getSetCookie(),
        };
        if (!RETRY_STATUSES.has(reply.status)) return reply;
        why = `the site answered ${String(reply.status)}`;
      } catch (error) {
        why = faultText(error, timeoutMs);
      }
      if (attempt >= TRIES) {
        throw new OwnerError(
          "unavailable",
          `the ${what} failed after ${String(TRIES)} tries: ${why}. Try again in a moment.`,
        );
      }
      await sleep(BACKOFF_MS * 2 ** (attempt - 1));
    }
  }

  /** The reply, or an OwnerError for every answer that is not a success of the call. */
  function judge(what: string, reply: Reply): unknown {
    const { status, json } = reply;
    if (status >= 300 && status < 400) {
      throw new OwnerError(
        "refused",
        `the site redirected the ${what}, as it does to its login page, so it did not take the request. Check STUDY_SITE_URL, STUDY_PASSCODE and STUDY_OWNER_TOKEN.`,
      );
    }
    if (json === undefined) {
      throw new OwnerError(
        "refused",
        `the site answered the ${what} (${String(status)}) with something that is not JSON, as it does with its login page. Is STUDY_SITE_URL the address of the study site, and is the passcode right?`,
      );
    }
    if (status === 200) return json;
    const said = errorText(json, redact);
    const note = said === undefined ? "" : `: ${said}`;
    switch (status) {
      case 400:
        return fail(
          "rejected",
          `the API refused the ${what} (400)${note || ": the request is not valid"}.`,
        );
      case 401:
        return fail(
          "refused",
          what === "login"
            ? "the site refused the passcode (401). Check STUDY_PASSCODE."
            : "the API refused the owner token (401). Check STUDY_OWNER_TOKEN: the file the deploy wrote is .deploy/owner-token.",
        );
      case 403:
        return fail(
          "refused",
          `the site refused the ${what} (403)${note}. The login cookies are not accepted.`,
        );
      case 404:
        return fail(
          "unexpected",
          `the site has no such address (404)${note}. Is it an older deploy, or is STUDY_SITE_URL wrong?`,
        );
      case 429:
        return fail(
          "refused",
          what === "login"
            ? "too many wrong passcode tries (429). The site locks an address for 15 minutes after 5 wrong tries: wait, then try again, and check STUDY_PASSCODE."
            : "the site is limiting the calls (429). Wait a while, then try again.",
        );
      default:
        return fail(
          status >= 500 ? "unavailable" : "unexpected",
          `the site answered the ${what} with ${String(status)}, which is not expected${note}.`,
        );
    }
  }

  /** Logs in once. The cookies, as a `Cookie` header. A refusal is kept, so it is not tried again. */
  function login(): Promise<string> {
    loggedIn ??= (async () => {
      const reply = await post(
        "login",
        "/api/login",
        { passcode: options.passcode },
        {},
      );
      judge("login", reply);
      const cookies = parseSetCookies(reply.setCookies);
      if (cookies.length === 0) {
        throw new OwnerError(
          "refused",
          "the site gave no login cookies. Is STUDY_SITE_URL the address of the study site?",
        );
      }
      for (const cookie of cookies) {
        secrets.push(cookie.slice(cookie.indexOf("=") + 1));
      }
      return cookies.join("; ");
    })();
    return loggedIn;
  }

  return {
    async speech(text, voice) {
      const input = speechInputSchema.safeParse(
        voice === undefined ? { text } : { text, voice },
      );
      if (!input.success) throw inputError(text, voice);
      const cookie = await login();
      const reply = await post("speech call", "/api/owner/speech", input.data, {
        cookie,
        [OWNER_TOKEN_HEADER]: options.token,
      });
      const json = judge("speech call", reply);
      const answer = speechAnswerSchema.safeParse(json);
      if (!answer.success) {
        const issue = answer.error.issues[0];
        const where = issue?.path.join(".") ?? "";
        throw new OwnerError(
          "unexpected",
          `the answer of the speech route is not what the API documents (${where === "" ? "the answer" : where}: ${issue?.message ?? "is not valid"}).`,
        );
      }
      const audio = new Uint8Array(Buffer.from(answer.data.audio, "base64"));
      if (!isMp3(audio)) {
        throw new OwnerError(
          "unexpected",
          `the speech route sent ${String(audio.length)} bytes that are not MP3 sound.`,
        );
      }
      return audio;
    },
  };
}

/** A `Speaker` that speaks through the owner API. */
export function ownerSpeaker(client: OwnerClient): Speaker {
  return { speak: (text, voice) => client.speech(text, voice) };
}

interface Reply {
  status: number;
  /** The body as JSON, or undefined when it is empty or is not JSON. */
  json: unknown;
  setCookies: string[];
}
