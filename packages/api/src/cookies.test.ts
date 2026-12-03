import {
  constants,
  generateKeyPairSync,
  verify,
  type KeyObject,
} from "node:crypto";
import { describe, expect, it } from "vitest";
import { needsRenewal, signedCookies } from "./cookies";

const now = new Date("2026-12-12T06:30:00Z");
const days = (count: number) => new Date(now.getTime() + count * 86_400_000);
const fourHundredDays = 400 * 24 * 3600;

// A key pair made for this run: no key is kept in the repo.
const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
const pkcs8 = pair.privateKey.export({
  type: "pkcs8",
  format: "pem",
});
const pkcs1 = pair.privateKey.export({
  type: "pkcs1",
  format: "pem",
});

const site = {
  domain: "d111.cloudfront.net",
  keyPairId: "K2ABC",
  signingKey: pkcs8,
};

/** CloudFront's base64 in a cookie: + / = are written - ~ _. */
function decode(text: string): Buffer {
  const standard = text
    .replaceAll("-", "+")
    .replaceAll("_", "=")
    .replaceAll("~", "/");
  return Buffer.from(standard, "base64");
}

function encode(data: string | Buffer): string {
  return Buffer.from(data)
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("=", "_")
    .replaceAll("/", "~");
}

function valueOf(cookies: readonly string[], name: string): string {
  const found = cookies.find((cookie) => cookie.startsWith(`${name}=`));
  return (found ?? "").split(";")[0]?.slice(name.length + 1) ?? "";
}

/** What a browser sends back: the name and value of each cookie, no attributes. */
const sentBack = (cookies: readonly string[]) =>
  cookies.map((cookie) => cookie.split(";")[0] ?? "");

function policyCookie(until: unknown): string {
  const policy = {
    Statement: [{ Condition: { DateLessThan: { "AWS:EpochTime": until } } }],
  };
  return `CloudFront-Policy=${encode(JSON.stringify(policy))}`;
}

describe("signedCookies", () => {
  const cookies = signedCookies(site, now);

  it("makes the four cookies CloudFront checks, in order", () => {
    expect(cookies.map((cookie) => cookie.split("=")[0])).toEqual([
      "CloudFront-Policy",
      "CloudFront-Signature",
      "CloudFront-Key-Pair-Id",
      "CloudFront-Hash-Algorithm",
    ]);
    expect(valueOf(cookies, "CloudFront-Key-Pair-Id")).toBe("K2ABC");
    expect(valueOf(cookies, "CloudFront-Hash-Algorithm")).toBe("SHA256");
  });

  it("has a policy for the whole site for 400 days, with no spaces", () => {
    const policy = decode(valueOf(cookies, "CloudFront-Policy")).toString(
      "utf8",
    );
    const until = Math.floor(now.getTime() / 1000) + fourHundredDays;
    expect(JSON.parse(policy)).toEqual({
      Statement: [
        {
          Resource: "https://d111.cloudfront.net/*",
          Condition: { DateLessThan: { "AWS:EpochTime": until } },
        },
      ],
    });
    expect(policy).not.toContain(" ");
  });

  it("signs the policy with RSA and SHA-256, so the public key verifies it", () => {
    const policy = decode(valueOf(cookies, "CloudFront-Policy"));
    const signature = decode(valueOf(cookies, "CloudFront-Signature"));
    const check = (data: Buffer, key: KeyObject = pair.publicKey) =>
      verify(
        "RSA-SHA256",
        data,
        { key, padding: constants.RSA_PKCS1_PADDING },
        signature,
      );
    expect(check(policy)).toBe(true);
    expect(check(Buffer.from(`${policy.toString()} `))).toBe(false);
    const other = generateKeyPairSync("rsa", { modulusLength: 2048 });
    expect(check(policy, other.publicKey)).toBe(false);
  });

  it("signs the same with a key in either PEM form", () => {
    const old = signedCookies({ ...site, signingKey: pkcs1 }, now);
    expect(valueOf(old, "CloudFront-Signature")).toBe(
      valueOf(cookies, "CloudFront-Signature"),
    );
  });

  it("writes every cookie for the whole site, for 400 days, and keeps it from scripts and other sites", () => {
    for (const cookie of cookies) {
      expect(cookie).toMatch(
        /; Path=\/; Max-Age=34560000; Secure; HttpOnly; SameSite=Lax$/,
      );
    }
  });

  it("writes the policy and the signature in CloudFront's base64, with none of + / =", () => {
    for (const name of ["CloudFront-Policy", "CloudFront-Signature"]) {
      expect(valueOf(cookies, name)).toMatch(/^[A-Za-z0-9\-_~]+$/);
    }
  });

  it("starts the 400 days at the time it is given", () => {
    const later = signedCookies(site, days(1));
    const read = (list: readonly string[]) =>
      JSON.parse(
        decode(valueOf(list, "CloudFront-Policy")).toString("utf8"),
      ) as {
        Statement: {
          Condition: { DateLessThan: { "AWS:EpochTime": number } };
        }[];
      };
    const first =
      read(cookies).Statement[0]?.Condition.DateLessThan["AWS:EpochTime"];
    const second =
      read(later).Statement[0]?.Condition.DateLessThan["AWS:EpochTime"];
    expect((second ?? 0) - (first ?? 0)).toBe(86_400);
  });

  it("puts a domain that has odd characters inside the JSON string and nowhere else", () => {
    const odd = signedCookies({ ...site, domain: 'a"b.example' }, now);
    const policy = decode(valueOf(odd, "CloudFront-Policy")).toString("utf8");
    expect(
      (JSON.parse(policy) as { Statement: { Resource: string }[] }).Statement[0]
        ?.Resource,
    ).toBe('https://a"b.example/*');
  });

  it.each([
    ["is not a key", "not a key"],
    ["is empty", ""],
    ["is half a key", pkcs8.slice(0, 100)],
  ])(
    "throws, and gives no cookie, when the signing key %s",
    (_name, signingKey) => {
      expect(() => signedCookies({ ...site, signingKey }, now)).toThrow();
    },
  );

  it("throws when the signing key is not an RSA key, and does not sign with another kind", () => {
    const elliptic = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const signingKey = elliptic.privateKey.export({
      type: "pkcs8",
      format: "pem",
    });
    expect(() => signedCookies({ ...site, signingKey }, now)).toThrow("RSA");
  });

  it("does not show the key in the error it throws", () => {
    const damaged = pkcs8.replace(/[A-Z]/, "!");
    try {
      signedCookies({ ...site, signingKey: damaged }, now);
      expect.unreachable("a damaged key must throw");
    } catch (error) {
      const body = pkcs8.split("\n")[1] ?? "";
      expect(String(error)).not.toContain(body);
    }
  });
});

describe("needsRenewal", () => {
  const sent = sentBack(signedCookies(site, now));

  it("is true only once more than 30 days of the cookie are used up", () => {
    expect(needsRenewal(sent, now)).toBe(false);
    expect(needsRenewal(sent, days(29))).toBe(false);
    expect(needsRenewal(sent, days(30))).toBe(false);
    expect(needsRenewal(sent, new Date(days(30).getTime() + 1000))).toBe(true);
    expect(needsRenewal(sent, days(31))).toBe(true);
  });

  it("is true for a cookie that has run out", () => {
    expect(needsRenewal(sent, days(500))).toBe(true);
  });

  it("is false for a cookie from the future", () => {
    expect(needsRenewal(sent, days(-5))).toBe(false);
  });

  it("finds the policy among other cookies", () => {
    expect(needsRenewal(["a=1", ...sent, "b=2"], days(31))).toBe(true);
  });

  it("reads a policy cookie that was sent with others in one header value", () => {
    expect(needsRenewal([`a=1; ${sent[0] ?? ""}; b=2`], days(31))).toBe(true);
  });

  it.each([
    ["no cookie at all", []],
    ["another cookie only", ["Other=1"]],
    ["a policy cookie with no value", ["CloudFront-Policy"]],
    ["an empty policy cookie", ["CloudFront-Policy="]],
    ["a policy that is not base64", ["CloudFront-Policy=not base64 at all"]],
    ["a policy of {}", ["CloudFront-Policy=e30_"]],
    ["a policy that is not JSON", [`CloudFront-Policy=${encode("{half")}`]],
    ["a policy that is a list", [`CloudFront-Policy=${encode("[1]")}`]],
    [
      "a policy with no statement",
      [`CloudFront-Policy=${encode('{"Statement":[]}')}`],
    ],
    [
      "a policy with a statement that is not an object",
      [`CloudFront-Policy=${encode('{"Statement":[7]}')}`],
    ],
    ["an end time that is text", [policyCookie("soon")]],
    ["an end time that is null", [policyCookie(null)]],
    [
      "an end time that is too big to be a number",
      [
        `CloudFront-Policy=${encode('{"Statement":[{"Condition":{"DateLessThan":{"AWS:EpochTime":1e999}}}]}')}`,
      ],
    ],
    [
      "a name in the wrong case",
      [sent[0]?.replace("CloudFront-Policy", "cloudfront-policy") ?? ""],
    ],
  ])(
    "is false for %s, and never a reason to issue cookies",
    (_name, cookies) => {
      expect(needsRenewal(cookies, days(31))).toBe(false);
    },
  );
});
