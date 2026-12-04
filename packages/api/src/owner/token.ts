import { createHash, timingSafeEqual } from "node:crypto";
import { OWNER_TOKEN_HEADER } from "@joes-learning-app/schema";
import { addressOf, giveBack, limits } from "../login";
import { say } from "../respond";
import {
  TriesError,
  type Answer,
  type Request,
  type Settings,
  type Tries,
} from "../types";
import type { Log } from "../unavailable";

/** What the owner token check needs. */
export interface OwnerGate {
  /** The gate's settings, as `settingsReader` gives them: kept for 300 seconds. */
  readonly settings: () => Promise<Settings>;
  readonly tries: Tries;
  /** The time, as a function so that a test can set it. */
  readonly now: () => Date;
  /** Where a refusal is written: one line, never the token nor its hash. */
  readonly log: Log;
}

const sha256Hex = /^[0-9a-f]{64}$/;

/** What a caller is told of a missing or wrong token: nothing about which. */
const refused = (): Answer => say(401, "the owner token is missing or wrong");

/** The SHA-256 of a text, as bytes. Whatever the length of the text, the digest has 32. */
function digestOf(text: string): Buffer {
  return createHash("sha256").update(text, "utf8").digest();
}

/**
 * Whether the token that was sent is the one whose SHA-256 is stored. The two digests
 * have the same length whatever was sent, and `timingSafeEqual` compares them without
 * stopping at the first byte that differs, so the time it takes says nothing of how
 * much of a guess was right.
 */
function isTheToken(sent: string, storedHash: string): boolean {
  return timingSafeEqual(digestOf(sent), Buffer.from(storedHash, "hex"));
}

/**
 * Checks the owner token of one `/api/owner/*` request, after the cookie gate has let
 * it in. Answers undefined when the token is right, and otherwise the answer that
 * refuses the request:
 *
 * - no hash is stored: 503, and nothing is counted, so that a site with no owner token
 *   has no owner routes;
 * - a missing or wrong token: a try is counted for the address and for the whole site,
 *   with the login's caps, and the answer is 401, or 429 once a cap is reached. It is
 *   never 403, which CloudFront would turn into the login page;
 * - the store of counts is down: 503.
 *
 * A right token is never counted and never locked out, so a flood of wrong tokens cannot
 * keep the owner out. Every refusal writes one line to the log with its reason, the
 * address and the path, and never the token, what was sent or a hash.
 */
export async function checkOwner(
  request: Request,
  gate: OwnerGate,
): Promise<Answer | undefined> {
  const from = addressOf(request.headers);
  // The path is the caller's text: one line, printable ASCII only, and not too long.
  const where = request.path.slice(0, 200).replace(/[^\x20-\x7e]/g, "?");
  const refuse = (reason: string, answer: Answer): Answer => {
    gate.log(
      `an owner request was refused (${reason}) from ${from} at ${where}`,
      undefined,
    );
    return answer;
  };
  const { ownerTokenHash } = await gate.settings();
  if (ownerTokenHash === null || !sha256Hex.test(ownerTokenHash)) {
    return refuse(
      "no owner token is set",
      say(503, "no owner token has been set for this site yet"),
    );
  }
  const sent = request.headers[OWNER_TOKEN_HEADER];
  if (sent !== undefined && isTheToken(sent, ownerTokenHash)) {
    return undefined;
  }
  const reason = sent === undefined ? "no token" : "wrong token";
  const stamp = Math.floor(gate.now().getTime() / 1000);
  const mine = Math.floor(stamp / limits.addressWindow);
  const everyone = Math.floor(stamp / limits.siteWindow);
  const reservations = [
    {
      key: `owner#address#${from}#${String(mine)}`,
      cap: limits.perAddress,
      until: (mine + 1) * limits.addressWindow,
    },
    {
      key: `owner#all#${String(everyone)}`,
      cap: limits.siteWide,
      until: (everyone + 1) * limits.siteWindow,
    },
  ];
  const held: string[] = [];
  try {
    for (const { key, cap, until } of reservations) {
      if (!(await gate.tries.take(key, cap, until))) {
        await giveBack(gate.tries, held);
        return refuse(
          `${reason}; too many wrong tokens`,
          say(429, "too many wrong owner tokens; wait a while and try again"),
        );
      }
      held.push(key);
    }
    return refuse(reason, refused());
  } catch (error) {
    // The store is failing, so this may fail too; the 503 already says so.
    await giveBack(gate.tries, held).catch(() => undefined);
    if (error instanceof TriesError) {
      return refuse(
        `${reason}; the counts cannot be reached`,
        say(
          503,
          "the owner check is not working just now; try again in a moment",
        ),
      );
    }
    throw error;
  }
}
