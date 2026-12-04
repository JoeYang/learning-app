import { createOwnerClient, type ClientOptions } from "../client";
import { StudyError, type OwnerClient } from "../types";
import { FakeApi } from "./fake-api";

/** Helpers for tests that call the client or a tool against the fake site. */

/** The error that a promise ends with; the test fails when it does not end with a `StudyError`. */
export async function failureOf(
  promise: Promise<unknown>,
): Promise<StudyError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof StudyError) {
      return error;
    }
    throw error;
  }
  throw new Error("expected a StudyError, but nothing was thrown");
}

/** A client of the fake site, with its token and cookies, and a short timeout. */
export function clientFor(
  fake: FakeApi,
  options: Partial<ClientOptions> = {},
): OwnerClient {
  return createOwnerClient({
    site: fake.url,
    token: fake.token,
    cookies: fake.cookies,
    timeoutMs: 1000,
    ...options,
  });
}

/** A fake site with one route, `/api/owner/echo`, that answers `{"ok": true}`, and an upload form. */
export async function startEchoSite(): Promise<FakeApi> {
  const fake = await FakeApi.start({ uploads: true });
  fake.routes.unshift((request) =>
    request.path.startsWith("/api/owner/echo")
      ? { status: 200, body: { ok: true } }
      : undefined,
  );
  return fake;
}
