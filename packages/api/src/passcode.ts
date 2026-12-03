import {
  randomBytes,
  scrypt,
  timingSafeEqual,
  type ScryptOptions,
} from "node:crypto";

/**
 * The passcode is kept only as a salted scrypt hash, written as
 * `scrypt$N$r$p$<salt in base64>$<digest in base64>` (the format amanda-study uses).
 */
const cost = { N: 2 ** 14, r: 8, p: 1 } as const;
const saltLength = 16;
const digestLength = 32;

/** A passcode must have this many characters, at least and at most. */
export const passcodeLength = { shortest: 6, longest: 200 } as const;

/**
 * What a stored hash may ask scrypt to do. Anything outside this is not a hash this
 * code made, and is not run: a damaged value must not be able to burn the CPU.
 */
const bounds = {
  N: { min: 2 ** 10, max: 2 ** 15 },
  r: { min: 1, max: 8 },
  p: { min: 1, max: 4 },
  salt: { min: 8, max: 64 },
  digest: { min: 16, max: 64 },
  stored: 400,
} as const;
/** Room for the largest cost above (128 * N * r is 32 MiB). */
const maxmem = 64 * 1024 * 1024;

function derive(
  passcode: string,
  salt: Buffer,
  length: number,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(passcode, salt, length, options, (error, key) => {
      if (error) {
        reject(error);
      } else {
        resolve(key);
      }
    });
  });
}

/** What is stored in place of the passcode. Refuses one too short to survive guessing. */
export async function hashPasscode(passcode: string): Promise<string> {
  const { shortest, longest } = passcodeLength;
  const characters = Array.from(passcode).length;
  if (characters < shortest || characters > longest) {
    throw new RangeError(
      `a passcode must have ${String(shortest)} to ${String(longest)} characters`,
    );
  }
  const salt = randomBytes(saltLength);
  const digest = await derive(passcode, salt, digestLength, { ...cost });
  return [
    "scrypt",
    String(cost.N),
    String(cost.r),
    String(cost.p),
    salt.toString("base64"),
    digest.toString("base64"),
  ].join("$");
}

interface Parsed {
  readonly N: number;
  readonly r: number;
  readonly p: number;
  readonly salt: Buffer;
  readonly digest: Buffer;
}

function wholeNumber(text: string | undefined, min: number, max: number) {
  if (text === undefined || !/^[1-9][0-9]{0,9}$/.test(text)) {
    return null;
  }
  const value = Number(text);
  return value >= min && value <= max ? value : null;
}

/** Strict base64 of a length that is allowed, or null. */
function bytesOf(text: string | undefined, min: number, max: number) {
  if (text === undefined) {
    return null;
  }
  const bytes = Buffer.from(text, "base64");
  const exact = bytes.toString("base64") === text;
  return exact && bytes.length >= min && bytes.length <= max ? bytes : null;
}

function parse(stored: unknown): Parsed | null {
  if (typeof stored !== "string" || stored.length > bounds.stored) {
    return null;
  }
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") {
    return null;
  }
  const N = wholeNumber(parts[1], bounds.N.min, bounds.N.max);
  const r = wholeNumber(parts[2], bounds.r.min, bounds.r.max);
  const p = wholeNumber(parts[3], bounds.p.min, bounds.p.max);
  const salt = bytesOf(parts[4], bounds.salt.min, bounds.salt.max);
  const digest = bytesOf(parts[5], bounds.digest.min, bounds.digest.max);
  if (
    N === null ||
    r === null ||
    p === null ||
    salt === null ||
    digest === null
  ) {
    return null;
  }
  // scrypt takes a cost that is a power of two.
  return (N & (N - 1)) === 0 ? { N, r, p, salt, digest } : null;
}

/**
 * Whether the passcode made this stored hash. A damaged or absurd stored value matches
 * nothing, and never throws. The digests are compared in constant time.
 */
export async function passcodeMatches(
  passcode: string,
  stored: unknown,
): Promise<boolean> {
  const hash = parse(stored);
  if (hash === null) {
    return false;
  }
  try {
    const { N, r, p, salt, digest } = hash;
    const got = await derive(passcode, salt, digest.length, {
      N,
      r,
      p,
      maxmem,
    });
    return timingSafeEqual(got, digest);
  } catch {
    return false;
  }
}
