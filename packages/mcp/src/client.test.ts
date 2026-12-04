import { createHash } from "node:crypto";
import { OWNER_TOKEN_HEADER } from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import type { FakeApi } from "./testing/fake-api";
import { clientFor, failureOf, startEchoSite } from "./testing/harness";
import { StudyError, type OwnerClient } from "./types";
import type { ClientOptions } from "./client";

let fake: FakeApi;
beforeEach(async () => {
  fake = await startEchoSite();
});
afterEach(async () => {
  await fake.close();
});

const answer = z.object({ ok: z.boolean() });

const client = (options: Partial<ClientOptions> = {}): OwnerClient =>
  clientFor(fake, options);

describe("what a request carries", () => {
  it("sends the cookies, the owner token and nothing that was not asked for, on a GET", async () => {
    await client().get("/api/owner/echo", answer);
    const sent = fake.requests[0];
    expect(sent?.method).toBe("GET");
    expect(sent?.headers.cookie).toBe(
      Object.entries(fake.cookies)
        .map(([name, value]) => `${name}=${value}`)
        .join("; "),
    );
    expect(sent?.headers[OWNER_TOKEN_HEADER]).toBe(fake.token);
    expect(sent?.headers["x-amz-content-sha256"]).toBeUndefined();
    expect(sent?.headers["content-type"]).toBeUndefined();
  });

  it("sends the query of a GET, escaped", async () => {
    await client().get("/api/owner/echo", answer, {
      since: "2026-12-04T09:00:00.000Z",
      track: "Java & more=1",
    });
    expect(fake.requests[0]?.query).toEqual({
      since: "2026-12-04T09:00:00.000Z",
      track: "Java & more=1",
    });
  });

  it("sends the JSON, its type, the site as Origin and the hex SHA-256 of the exact body, on a POST", async () => {
    await client().post("/api/owner/echo", { text: "héllo ☃", n: 1 }, answer);
    const sent = fake.requests[0];
    expect(sent?.method).toBe("POST");
    expect(sent?.headers["content-type"]).toBe("application/json");
    expect(sent?.headers.origin).toBe(fake.url);
    expect(sent?.headers[OWNER_TOKEN_HEADER]).toBe(fake.token);
    expect(sent?.body).toBe('{"text":"héllo ☃","n":1}');
    expect(sent?.headers["x-amz-content-sha256"]).toBe(
      createHash("sha256")
        .update(Buffer.from(sent?.body ?? ""))
        .digest("hex"),
    );
  });

  it("fails before any request when there is no token", async () => {
    const error = await failureOf(
      client({ token: null }).get("/api/owner/echo", answer),
    );
    expect(error.kind).toBe("config");
    expect(error.message).toContain("STUDY_OWNER_TOKEN");
    expect(fake.requests).toEqual([]);
    expect(
      (
        await failureOf(
          client({ token: null }).post("/api/owner/echo", {}, answer),
        )
      ).kind,
    ).toBe("config");
  });

  it("refuses a site that is not allowed, and a path that is not an owner route", async () => {
    expect(() => client({ site: "http://example.com" })).toThrow(StudyError);
    const error = await failureOf(client().get("//evil.example/x", answer));
    expect(error.kind).toBe("unexpected");
    expect(fake.requests).toEqual([]);
  });

  it("does not follow a redirect, so that the token cannot go to another address", async () => {
    fake.fail("/api/owner/echo", {
      status: 302,
      body: "",
      headers: { location: fake.uploads.url },
    });
    const error = await failureOf(client().get("/api/owner/echo", answer));
    expect(error.kind).toBe("not-signed-in");
    expect(fake.uploads.received).toEqual([]);
  });
});

describe("a good answer", () => {
  it("is returned as the schema parses it", async () => {
    expect(await client().get("/api/owner/echo", answer)).toEqual({ ok: true });
  });

  it("is refused when it does not fit the schema, with the place that does not", async () => {
    const error = await failureOf(
      client().get("/api/owner/echo", z.object({ ok: z.string() })),
    );
    expect(error.kind).toBe("unexpected");
    expect(error.message).toContain("/api/owner/echo");
    expect(error.message).toContain("ok");
  });

  it("is refused when it is JSON that is broken", async () => {
    fake.fail("/api/owner/echo", "malformed");
    const error = await failureOf(client().get("/api/owner/echo", answer));
    expect(error.kind).toBe("unexpected");
    expect(error.message).toContain("not JSON");
  });
});

describe("renewed cookies", () => {
  it("are passed to onCookies, by name", async () => {
    fake.renewCookies = true;
    const seen: Record<string, string>[] = [];
    await client({
      onCookies: (cookies) => {
        seen.push(cookies);
      },
    }).get("/api/owner/echo", answer);
    expect(seen).toHaveLength(1);
    expect(Object.keys(seen[0] ?? {}).sort()).toEqual([
      "CloudFront-Hash-Algorithm",
      "CloudFront-Key-Pair-Id",
      "CloudFront-Policy",
      "CloudFront-Signature",
    ]);
  });

  it("are not passed when the answer renews none, or is not a success", async () => {
    let calls = 0;
    const onCookies = (): void => {
      calls += 1;
    };
    await client({ onCookies }).get("/api/owner/echo", answer);
    fake.renewCookies = true;
    fake.fail("/api/owner/echo", { status: 503, body: {} });
    await failureOf(client({ onCookies }).get("/api/owner/echo", answer));
    expect(calls).toBe(0);
  });

  it("do not fail the call when onCookies fails", async () => {
    fake.renewCookies = true;
    const result = await client({
      onCookies: () => {
        throw new Error("disk full");
      },
    }).get("/api/owner/echo", answer);
    expect(result).toEqual({ ok: true });
  });
});
