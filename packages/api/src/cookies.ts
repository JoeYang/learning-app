import { constants, createPrivateKey, sign } from "node:crypto";
import type { Settings } from "./types";

/*
 * CloudFront's signed cookies, for a device that gave the right passcode.
 *
 * CloudFront itself checks them on every page, file and API call, and none of our code
 * runs for a request without them. The policy says which URLs they are good for and
 * until when. It is signed with the site's private key (RSA, PKCS#1 v1.5, SHA-256), and
 * CloudFront holds the public key.
 */

/** Browsers keep a cookie for at most 400 days. */
export const cookieLifetime = 400 * 24 * 3600;
/** A cookie this old is replaced on the next ordinary answer, so a device in use never runs out. */
export const renewAfter = 30 * 24 * 3600;

/** CloudFront's base64 in a cookie: + / = are written - ~ _. */
function encode(data: Buffer): string {
  return data
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("=", "_")
    .replaceAll("/", "~");
}

function decode(text: string): Buffer | null {
  if (!/^[A-Za-z0-9\-_~]+$/.test(text)) {
    return null;
  }
  return Buffer.from(
    text.replaceAll("-", "+").replaceAll("_", "=").replaceAll("~", "/"),
    "base64",
  );
}

/** The Set-Cookie values that let a browser in for 400 days from `now`. */
export function signedCookies(
  site: Pick<Settings, "domain" | "keyPairId" | "signingKey">,
  now: Date,
): string[] {
  const key = createPrivateKey(site.signingKey);
  if (key.asymmetricKeyType !== "rsa") {
    throw new Error("the signing key is not an RSA key");
  }
  const until = Math.floor(now.getTime() / 1000) + cookieLifetime;
  const policy = Buffer.from(
    JSON.stringify({
      Statement: [
        {
          Resource: `https://${site.domain}/*`,
          Condition: { DateLessThan: { "AWS:EpochTime": until } },
        },
      ],
    }),
  );
  const signature = sign("RSA-SHA256", policy, {
    key,
    padding: constants.RSA_PKCS1_PADDING,
  });
  const values = [
    ["CloudFront-Policy", encode(policy)],
    ["CloudFront-Signature", encode(signature)],
    ["CloudFront-Key-Pair-Id", site.keyPairId],
    ["CloudFront-Hash-Algorithm", "SHA256"],
  ] as const;
  return values.map(
    ([name, value]) =>
      `${name}=${value}; Path=/; Max-Age=${String(cookieLifetime)}; Secure; HttpOnly; SameSite=Lax`,
  );
}

function endOf(policyCookie: string): number | null {
  const bytes = decode(policyCookie);
  if (bytes === null) {
    return null;
  }
  try {
    const policy = JSON.parse(bytes.toString("utf8")) as {
      Statement?: { Condition?: { DateLessThan?: Record<string, unknown> } }[];
    };
    const until =
      policy.Statement?.[0]?.Condition?.DateLessThan?.["AWS:EpochTime"];
    return typeof until === "number" && Number.isFinite(until) ? until : null;
  } catch {
    return null;
  }
}

/**
 * Whether the policy cookie the browser sent is more than 30 days old. CloudFront has
 * already checked that it is genuine, so one that cannot be read here is left alone.
 */
export function needsRenewal(sent: readonly string[], now: Date): boolean {
  const pairs = sent.flatMap((header) => header.split(";"));
  for (const pair of pairs) {
    const [name, ...rest] = pair.trim().split("=");
    if (name === "CloudFront-Policy") {
      const until = endOf(rest.join("="));
      return (
        until !== null &&
        until - Math.floor(now.getTime() / 1000) < cookieLifetime - renewAfter
      );
    }
  }
  return false;
}
