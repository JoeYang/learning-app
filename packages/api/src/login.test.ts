import { describe, expect, it } from "vitest";
import { addressOf } from "./login";

describe("addressOf", () => {
  it("reads the viewer's address without its port", () => {
    expect(
      addressOf({ "cloudfront-viewer-address": "203.0.113.7:46532" }),
    ).toBe("203.0.113.7");
  });

  it("reads an IPv6 address without its port", () => {
    expect(
      addressOf({ "cloudfront-viewer-address": "2001:db8::1:46532" }),
    ).toBe("2001:db8::1");
    expect(
      addressOf({ "cloudfront-viewer-address": "[2001:db8::1]:46532" }),
    ).toBe("2001:db8::1");
  });

  it("falls back to the last X-Forwarded-For entry, which CloudFront adds and a viewer cannot set", () => {
    expect(addressOf({ "x-forwarded-for": "10.0.0.1, 198.51.100.9" })).toBe(
      "198.51.100.9",
    );
    expect(addressOf({ "x-forwarded-for": " 198.51.100.9 " })).toBe(
      "198.51.100.9",
    );
  });

  it("prefers CloudFront's own header to X-Forwarded-For", () => {
    const headers = {
      "cloudfront-viewer-address": "203.0.113.7:46532",
      "x-forwarded-for": "198.51.100.9",
    };
    expect(addressOf(headers)).toBe("203.0.113.7");
  });

  it.each([
    ["has no headers", {}],
    ["has an empty X-Forwarded-For", { "x-forwarded-for": "" }],
    [
      "has a trailing comma in X-Forwarded-For",
      { "x-forwarded-for": "1.2.3.4," },
    ],
    [
      "has an X-Forwarded-For that is not an address",
      { "x-forwarded-for": "a b; drop table" },
    ],
    [
      "has a viewer address that is not an address",
      { "cloudfront-viewer-address": "evil/../x:1" },
    ],
    [
      "has a very long X-Forwarded-For",
      { "x-forwarded-for": "1".repeat(1000) },
    ],
  ])("answers unknown when the request %s", (_name, headers) => {
    expect(addressOf(headers)).toBe("unknown");
  });

  it("reads a bad viewer address as absent and goes on to X-Forwarded-For", () => {
    const headers = {
      "cloudfront-viewer-address": "no port here",
      "x-forwarded-for": "198.51.100.9",
    };
    expect(addressOf(headers)).toBe("198.51.100.9");
  });
});
