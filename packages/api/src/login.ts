import { passcodeLength, passcodeMatches } from "./passcode";
import { TriesError, type Answer, type Tries } from "./types";

/**
 * How many wrong tries are allowed. The cap for the whole site is what lets a short
 * passcode survive: however many addresses guess, the site allows `siteWide` wrong
 * tries an hour. A device that is already signed in is not affected by either.
 */
export const limits = {
  perAddress: 5,
  addressWindow: 15 * 60,
  siteWide: 20,
  siteWindow: 60 * 60,
} as const;

const address = /^[0-9A-Fa-f:.]{2,45}$/;

/**
 * The viewer's address as CloudFront gives it: its own header (address:port, IPv6
 * too), or else the last address in X-Forwarded-For, which is the one CloudFront adds
 * and a viewer cannot set. Anything that is not an address is "unknown", so that it
 * shares one count and cannot make a count of its own.
 */
export function addressOf(headers: Readonly<Record<string, string>>): string {
  const viewer = headers["cloudfront-viewer-address"];
  if (viewer?.includes(":") === true) {
    const cut = viewer.lastIndexOf(":");
    const host = viewer.slice(0, cut).replace(/^\[|\]$/g, "");
    if (address.test(host)) {
      return host;
    }
  }
  const last = headers["x-forwarded-for"]?.split(",").at(-1)?.trim() ?? "";
  return address.test(last) ? last : "unknown";
}

function say(status: Answer["status"], error: string): Answer {
  return { status, body: { error } };
}

/** Gives back every held try. Each is dropped from the list as it goes, so none is given back twice. */
export async function giveBack(tries: Tries, held: string[]): Promise<void> {
  for (let key = held.pop(); key !== undefined; key = held.pop()) {
    await tries.give(key);
  }
}

/**
 * One try at the passcode. A try is reserved for the address and then for the site
 * before the passcode is checked, each atomically under its cap, so tries that arrive
 * at once cannot go past a cap. A right passcode gives both back. A wrong one keeps
 * them. A store that fails lets nobody in.
 */
export async function login(
  body: Readonly<Record<string, unknown>>,
  from: string,
  storedHash: string,
  tries: Tries,
  now: Date,
): Promise<Answer> {
  const passcode = body.passcode;
  if (
    typeof passcode !== "string" ||
    Array.from(passcode).length > passcodeLength.longest
  ) {
    return say(400, "send the passcode as JSON");
  }
  const stamp = Math.floor(now.getTime() / 1000);
  const mine = Math.floor(stamp / limits.addressWindow);
  const everyone = Math.floor(stamp / limits.siteWindow);
  const reservations = [
    {
      key: `address#${from}#${String(mine)}`,
      cap: limits.perAddress,
      until: (mine + 1) * limits.addressWindow,
    },
    {
      key: `all#${String(everyone)}`,
      cap: limits.siteWide,
      until: (everyone + 1) * limits.siteWindow,
    },
  ];
  const held: string[] = [];
  try {
    for (const { key, cap, until } of reservations) {
      if (!(await tries.take(key, cap, until))) {
        await giveBack(tries, held);
        return say(429, "too many wrong tries; wait a while and try again");
      }
      held.push(key);
    }
    if (await passcodeMatches(passcode, storedHash)) {
      await giveBack(tries, held);
      return { status: 200, body: { ok: true } };
    }
    return say(401, "that is not the passcode");
  } catch (error) {
    // The store is failing, so this may fail too; the 503 already says so.
    await giveBack(tries, held).catch(() => undefined);
    if (error instanceof TriesError) {
      return say(
        503,
        "the login is not working just now; try again in a moment",
      );
    }
    throw error;
  }
}
