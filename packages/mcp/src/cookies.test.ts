import { describe, expect, it } from "vitest";
import {
  cookieHeader,
  cookieNameSchema,
  cookieValueSchema,
  parseSetCookies,
} from "./cookies";

describe("parseSetCookies", () => {
  it("keeps the name and value of each CloudFront cookie, and drops the attributes", () => {
    expect(
      parseSetCookies([
        "CloudFront-Policy=abc; Path=/; Max-Age=34560000; Secure; HttpOnly; SameSite=Lax",
        "CloudFront-Signature=sig~-_; Path=/; Secure",
        "CloudFront-Key-Pair-Id=K2JCJMDEHXQW5F; Path=/",
        "CloudFront-Hash-Algorithm=SHA256; Path=/",
      ]),
    ).toEqual({
      "CloudFront-Policy": "abc",
      "CloudFront-Signature": "sig~-_",
      "CloudFront-Key-Pair-Id": "K2JCJMDEHXQW5F",
      "CloudFront-Hash-Algorithm": "SHA256",
    });
  });

  it("ignores every cookie that is not a CloudFront one", () => {
    expect(
      parseSetCookies(["tracking=1; Path=/", "CloudFront-Policy=a"]),
    ).toEqual({
      "CloudFront-Policy": "a",
    });
  });

  it("ignores an empty value, a missing value and a value that is not safe in a header", () => {
    expect(
      parseSetCookies([
        "CloudFront-Policy=; Path=/",
        "CloudFront-Signature",
        'CloudFront-Key-Pair-Id="quoted"',
        "CloudFront-Hash-Algorithm=SHA256",
      ]),
    ).toEqual({ "CloudFront-Hash-Algorithm": "SHA256" });
  });

  it("lets a later cookie of the same name win", () => {
    expect(
      parseSetCookies(["CloudFront-Policy=old", "CloudFront-Policy=new"]),
    ).toEqual({ "CloudFront-Policy": "new" });
  });

  it("answers nothing for no headers", () => {
    expect(parseSetCookies([])).toEqual({});
  });
});

describe("cookieHeader", () => {
  it("joins the cookies as a Cookie header does", () => {
    expect(
      cookieHeader({ "CloudFront-Policy": "a", "CloudFront-Signature": "b" }),
    ).toBe("CloudFront-Policy=a; CloudFront-Signature=b");
  });

  it("is empty for no cookies", () => {
    expect(cookieHeader({})).toBe("");
  });
});

describe("the cookie schemas", () => {
  it.each(["abc", "a-b_c~d=e", "K2JCJMDEHXQW5F"])(
    "accept the value %s",
    (v) => {
      expect(cookieValueSchema.safeParse(v).success).toBe(true);
    },
  );

  it.each(["", "a b", "a;b", 'a"b', "a,b", "a\\b", "a\r\nb", "é"])(
    "refuse the value %j",
    (v) => {
      expect(cookieValueSchema.safeParse(v).success).toBe(false);
    },
  );

  it("refuses a value of more than 4096 characters", () => {
    expect(cookieValueSchema.safeParse("a".repeat(4097)).success).toBe(false);
    expect(cookieValueSchema.safeParse("a".repeat(4096)).success).toBe(true);
  });

  it("accepts only the names that begin with CloudFront-", () => {
    expect(cookieNameSchema.safeParse("CloudFront-Policy").success).toBe(true);
    expect(cookieNameSchema.safeParse("session").success).toBe(false);
    expect(cookieNameSchema.safeParse("cloudfront-policy").success).toBe(false);
    expect(cookieNameSchema.safeParse("CloudFront-A=b").success).toBe(false);
  });
});
