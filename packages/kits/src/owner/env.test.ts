import { describe, expect, it } from "vitest";
import { checkSite, fromEnv } from "./env";
import { OwnerError } from "./errors";

const SITE = "https://d111111abcdef8.cloudfront.net";

describe("checkSite", () => {
  it.each([
    ["https://study.example.com", "https://study.example.com"],
    ["https://study.example.com/", "https://study.example.com"],
    ["https://study.example.com:8443", "https://study.example.com:8443"],
    ["HTTPS://Study.Example.com", "https://study.example.com"],
  ])("takes %s as the origin %s", (input, origin) => {
    expect(checkSite(input)).toBe(origin);
  });

  it.each([
    ["plain http", "http://study.example.com"],
    ["plain http on this machine", "http://127.0.0.1:3000"],
    ["ftp", "ftp://study.example.com"],
    ["a path", "https://study.example.com/app"],
    ["a query", "https://study.example.com/?a=1"],
    ["an empty query", "https://study.example.com/?"],
    ["a fragment", "https://study.example.com/#a"],
    ["a user name and a password", "https://me:hunter2@study.example.com"],
    ["nothing", ""],
    ["no address", "study example"],
  ])("refuses %s, and never repeats the address", (_name, input) => {
    let error: unknown;
    try {
      checkSite(input);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(OwnerError);
    expect((error as OwnerError).kind).toBe("config");
    expect((error as OwnerError).message).toContain("STUDY_SITE_URL");
    expect((error as OwnerError).message).not.toContain("hunter2");
  });
});

describe("fromEnv", () => {
  const all = {
    STUDY_SITE_URL: SITE,
    STUDY_PASSCODE: "a passcode",
    STUDY_OWNER_TOKEN: "a-token-value",
  };

  it("reads the three variables", () => {
    expect(fromEnv(all)).toEqual({
      siteUrl: SITE,
      passcode: "a passcode",
      token: "a-token-value",
    });
  });

  it("ignores the others", () => {
    expect(fromEnv({ ...all, PATH: "/usr/bin" })).toEqual(fromEnv(all));
  });

  it.each([
    ["one", ["STUDY_PASSCODE"]],
    ["two", ["STUDY_SITE_URL", "STUDY_OWNER_TOKEN"]],
    ["all", ["STUDY_SITE_URL", "STUDY_PASSCODE", "STUDY_OWNER_TOKEN"]],
  ])("names every variable that is missing (%s)", (_name, missing) => {
    const env = Object.fromEntries(
      Object.entries(all).filter(([name]) => !missing.includes(name)),
    );
    let error: unknown;
    try {
      fromEnv(env);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(OwnerError);
    expect((error as OwnerError).kind).toBe("config");
    for (const name of missing)
      expect((error as Error).message).toContain(name);
    for (const name of Object.keys(all).filter((n) => !missing.includes(n))) {
      expect((error as Error).message).not.toContain(name);
    }
  });

  it.each(["", "   "])("takes %j as missing", (blank) => {
    expect(() => fromEnv({ ...all, STUDY_PASSCODE: blank })).toThrow(
      /STUDY_PASSCODE/,
    );
  });

  it("never repeats a value in its message", () => {
    expect(() => fromEnv({ ...all, STUDY_OWNER_TOKEN: "" })).toThrow(
      OwnerError,
    );
    try {
      fromEnv({ ...all, STUDY_OWNER_TOKEN: "" });
    } catch (error) {
      expect((error as Error).message).not.toContain("a passcode");
    }
  });
});
