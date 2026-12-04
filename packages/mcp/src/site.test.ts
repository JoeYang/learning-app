import { describe, expect, it } from "vitest";
import { checkSite, isLoopbackUrl } from "./site";
import { StudyError } from "./types";

describe("checkSite", () => {
  it.each([
    [
      "https://d111111abcdef8.cloudfront.net",
      "https://d111111abcdef8.cloudfront.net",
    ],
    [
      "https://d111111abcdef8.cloudfront.net/",
      "https://d111111abcdef8.cloudfront.net",
    ],
    ["HTTPS://Study.Example.com", "https://study.example.com"],
    ["https://study.example.com:8443", "https://study.example.com:8443"],
    ["http://127.0.0.1:3000", "http://127.0.0.1:3000"],
    ["http://localhost:3000/", "http://localhost:3000"],
    ["http://[::1]:3000", "http://[::1]:3000"],
    ["https://127.0.0.1:3000", "https://127.0.0.1:3000"],
  ])("accepts %s as %s", (input, origin) => {
    expect(checkSite(input)).toBe(origin);
  });

  it.each([
    ["http://study.example.com", "plain http away from this machine"],
    [
      "http://127.0.0.1.example.com",
      "a host that only starts like a loopback address",
    ],
    ["ftp://study.example.com", "another scheme"],
    ["https://study.example.com/app", "a path"],
    ["https://study.example.com/?a=1", "a query"],
    ["https://study.example.com?a=1", "a query with no slash"],
    ["https://study.example.com/#top", "a fragment"],
    ["https://study.example.com#", "an empty fragment"],
    ["https://user@study.example.com", "a user name"],
    ["https://user:pass@study.example.com", "a user name and a password"],
    ["study.example.com", "no scheme"],
    ["", "nothing"],
    ["not a url", "text"],
  ])("refuses %s: %s", (input) => {
    let error: unknown;
    try {
      checkSite(input);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(StudyError);
    expect((error as StudyError).kind).toBe("config");
  });

  it("does not repeat a password in its message", () => {
    let message = "";
    try {
      checkSite("https://user:hunter2@study.example.com");
    } catch (error) {
      message = error instanceof Error ? error.message : "";
    }
    expect(message).not.toBe("");
    expect(message).not.toContain("hunter2");
  });
});

describe("isLoopbackUrl", () => {
  it.each([
    "http://127.0.0.1:9000/bucket",
    "http://localhost/x",
    "http://[::1]:80/",
    "https://127.0.0.1/x",
  ])("is true for %s", (url) => {
    expect(isLoopbackUrl(url)).toBe(true);
  });

  it.each([
    "http://example.com/",
    "http://127.0.0.1.example.com/",
    "http://localhost.example.com/",
    "not a url",
    "",
  ])("is false for %s", (url) => {
    expect(isLoopbackUrl(url)).toBe(false);
  });
});
