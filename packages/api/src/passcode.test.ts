import * as crypto from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { hashPasscode, passcodeMatches } from "./passcode";

// The real functions, watched: one test needs to know that scrypt was not asked for
// an absurd cost, and another that the comparison is the constant-time one.
vi.mock("node:crypto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:crypto")>();
  return {
    ...actual,
    scrypt: vi.fn(actual.scrypt),
    timingSafeEqual: vi.fn(actual.timingSafeEqual),
  };
});

/** A stored hash built here with node:crypto, in the format the docs describe. */
function stored(
  passcode: string,
  parts: {
    n?: string;
    r?: string;
    p?: string;
    salt?: Buffer;
    length?: number;
  } = {},
): string {
  const salt = parts.salt ?? Buffer.alloc(16, 7);
  const digest = crypto.scryptSync(passcode, salt, parts.length ?? 32, {
    N: 2 ** 14,
    r: 8,
    p: 1,
  });
  return [
    "scrypt",
    parts.n ?? "16384",
    parts.r ?? "8",
    parts.p ?? "1",
    salt.toString("base64"),
    digest.toString("base64"),
  ].join("$");
}

describe("hashPasscode", () => {
  let hash: string;

  beforeAll(async () => {
    hash = await hashPasscode("blue42");
  });

  it("keeps a salted scrypt hash and not the passcode", () => {
    const [name, n, r, p, salt, digest, ...more] = hash.split("$");
    expect([name, n, r, p]).toEqual(["scrypt", "16384", "8", "1"]);
    expect(more).toEqual([]);
    expect(Buffer.from(salt ?? "", "base64")).toHaveLength(16);
    expect(Buffer.from(digest ?? "", "base64")).toHaveLength(32);
    expect(hash).not.toContain("blue42");
  });

  it("uses a fresh salt each time, so the same passcode gives another hash", async () => {
    const again = await hashPasscode("blue42");
    expect(again).not.toBe(hash);
    await expect(passcodeMatches("blue42", again)).resolves.toBe(true);
  });

  it("writes the format that the docs describe", () => {
    const [, , , , salt, digest] = hash.split("$");
    const expected = crypto
      .scryptSync("blue42", Buffer.from(salt ?? "", "base64"), 32, {
        N: 2 ** 14,
        r: 8,
        p: 1,
      })
      .toString("base64");
    expect(digest).toBe(expected);
  });

  it.each([
    ["is empty", ""],
    ["has 5 characters", "12345"],
    ["has 201 characters", "a".repeat(201)],
    ["has 5 characters that are each a pair of UTF-16 units", "👍".repeat(5)],
  ])("refuses a passcode that %s", async (_name, passcode) => {
    await expect(hashPasscode(passcode)).rejects.toThrow(
      "a passcode must have 6 to 200 characters",
    );
  });

  it.each([
    ["6 characters", "abc123"],
    ["200 characters", "a".repeat(200)],
    ["200 characters that are each a pair of UTF-16 units", "👍".repeat(200)],
  ])("takes a passcode of %s", async (_name, passcode) => {
    const made = await hashPasscode(passcode);
    await expect(passcodeMatches(passcode, made)).resolves.toBe(true);
  });
});

describe("passcodeMatches", () => {
  const hash = stored("blue42");

  it("matches the passcode that made the hash, and only that one", async () => {
    await expect(passcodeMatches("blue42", hash)).resolves.toBe(true);
    for (const wrong of [
      "blue43",
      "Blue42",
      "blue42 ",
      " blue42",
      "",
      "blue4",
    ]) {
      await expect(passcodeMatches(wrong, hash)).resolves.toBe(false);
    }
  });

  it("matches a passcode that is not ASCII", async () => {
    const made = stored("pässwörd-🙂");
    await expect(passcodeMatches("pässwörd-🙂", made)).resolves.toBe(true);
    await expect(passcodeMatches("passwörd-🙂", made)).resolves.toBe(false);
  });

  it("compares the digests in constant time, also when they differ", async () => {
    const compare = vi.mocked(crypto.timingSafeEqual);
    compare.mockClear();
    await passcodeMatches("blue42", hash);
    await passcodeMatches("nope42", hash);
    expect(compare).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["is empty", ""],
    ["is only the name", "scrypt$"],
    ["names another function", "plain$blue42"],
    ["has a salt that is not base64", "scrypt$16384$8$1$not base64$x"],
    ["has no digest", "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA=="],
    ["has an empty salt and digest", "scrypt$16384$8$1$$"],
    ["has a part too many", `${stored("blue42")}$extra`],
    ["is not a string: null", null],
    ["is not a string: undefined", undefined],
    ["is not a string: a number", 42],
    ["is not a string: an object", { scrypt: "x" }],
    ["is not a string: an array", ["scrypt"]],
    ["has a cost that is not a power of two", stored("blue42", { n: "16383" })],
    ["has a cost of zero", stored("blue42", { n: "0" })],
    ["has a negative cost", stored("blue42", { n: "-16384" })],
    ["has a cost in exponent form", stored("blue42", { n: "1e4" })],
    ["has a cost with a decimal point", stored("blue42", { n: "16384.0" })],
    ["has a cost with a leading zero", stored("blue42", { n: "016384" })],
    ["has a block size of zero", stored("blue42", { r: "0" })],
    ["has a parallelism of zero", stored("blue42", { p: "0" })],
    ["has a digest as short as one byte", stored("blue42", { length: 1 })],
    [
      "has a salt as short as one byte",
      stored("blue42", { salt: Buffer.alloc(1) }),
    ],
    ["has a cost, a salt or a digest cut off", hash.slice(0, hash.length - 5)],
    ["is far too long", `scrypt$16384$8$1$${"A".repeat(100_000)}`],
  ])(
    "matches nothing when the stored hash %s, and does not throw",
    async (_name, bad) => {
      await expect(passcodeMatches("blue42", bad)).resolves.toBe(false);
    },
  );

  it.each([
    ["a cost of 2^30", { n: String(2 ** 30) }],
    ["a cost of 2^16", { n: String(2 ** 16) }],
    ["a block size of 1000000", { r: "1000000" }],
    ["a block size of 9", { r: "9" }],
    ["a parallelism of 1000000", { p: "1000000" }],
    ["a parallelism of 5", { p: "5" }],
  ])("does not spend CPU on a hash with %s", async (_name, parts) => {
    const spy = vi.mocked(crypto.scrypt);
    const before = spy.mock.calls.length;
    const started = performance.now();
    await expect(
      passcodeMatches("blue42", stored("blue42", parts)),
    ).resolves.toBe(false);
    expect(spy.mock.calls.length).toBe(before);
    expect(performance.now() - started).toBeLessThan(2000);
  });

  it("still takes the cost the hash was made with, within the bounds", async () => {
    const salt = Buffer.alloc(16, 3);
    const digest = crypto.scryptSync("blue42", salt, 32, {
      N: 2 ** 12,
      r: 8,
      p: 2,
    });
    const cheaper = [
      "scrypt",
      "4096",
      "8",
      "2",
      salt.toString("base64"),
      digest.toString("base64"),
    ].join("$");
    await expect(passcodeMatches("blue42", cheaper)).resolves.toBe(true);
  });
});
