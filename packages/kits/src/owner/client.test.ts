import { beforeEach, describe, expect, it } from "vitest";
import { FakeSite } from "../testing/fake-site";
import { SITE, makeClient } from "../testing/owner";
import { type OwnerClientOptions } from "./client";
import { OwnerError } from "./errors";

let site: FakeSite;
let slept: number[];

beforeEach(() => {
  site = new FakeSite();
  slept = [];
});

const make = (over: Partial<OwnerClientOptions> = {}) =>
  makeClient(site, slept, over);

describe("ownerClient: the site address", () => {
  it.each([
    ["plain http", "http://study.example.com"],
    ["plain http on this machine", "http://127.0.0.1:3000"],
    ["ftp", "ftp://study.example.com"],
    ["a path", "https://study.example.com/app"],
    ["a query", "https://study.example.com/?a=1"],
    ["a fragment", "https://study.example.com/#a"],
    ["a user name and a password", "https://me:hunter2@study.example.com"],
    ["no address", ""],
    ["not an address", "study example"],
  ])("refuses %s", (_name, siteUrl) => {
    const error = (() => {
      try {
        make({ siteUrl });
      } catch (e) {
        return e as Error;
      }
      return undefined;
    })();
    expect(error).toBeInstanceOf(OwnerError);
    expect((error as OwnerError).kind).toBe("config");
    expect(error?.message).not.toContain("hunter2");
    expect(site.requests).toEqual([]);
  });

  it("accepts https, with or without a final slash and a port", async () => {
    for (const siteUrl of [SITE, `${SITE}/`, "https://localhost:8443"]) {
      await make({ siteUrl }).speech("Hello there.");
    }
    expect(site.speeches.map((r) => new URL(r.url).origin)).toEqual([
      SITE,
      SITE,
      "https://localhost:8443",
    ]);
  });

  it.each([
    ["passcode", { passcode: "" }],
    ["token", { token: "  " }],
  ])("refuses an empty %s", (_name, over) => {
    expect(() => make(over)).toThrow(OwnerError);
  });
});
