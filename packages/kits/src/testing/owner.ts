import { expect } from "vitest";
import { ownerClient, type OwnerClientOptions } from "../owner/client";
import { OwnerError } from "../owner/errors";
import type { FakeSite, Reply } from "./fake-site";

/** The address of the site in the tests. */
export const SITE = "https://d111111abcdef8.cloudfront.net";

/** A client of the fake site. `slept` collects the waits, so that a test can read them, and no test waits. */
export function makeClient(
  site: FakeSite,
  slept: number[],
  over: Partial<OwnerClientOptions> = {},
) {
  return ownerClient({
    siteUrl: SITE,
    passcode: site.passcode,
    token: site.token,
    fetch: site.fetch,
    sleep: (ms) => {
      slept.push(ms);
      return Promise.resolve();
    },
    ...over,
  });
}

/** The error that a call throws, so that a test can read its text. */
export async function failure(run: Promise<unknown>): Promise<OwnerError> {
  try {
    await run;
  } catch (error) {
    expect(error).toBeInstanceOf(OwnerError);
    return error as OwnerError;
  }
  throw new Error("the call did not fail");
}

/** What the gate answers to a person who is not signed in: its login page, as a 200. */
export const page: Reply = {
  status: 200,
  text: "<html><title>Sign in</title></html>",
};
