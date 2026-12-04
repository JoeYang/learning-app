import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import type { ClientOptions } from "./client";
import type { FakeApi } from "./testing/fake-api";
import { clientFor, failureOf, startEchoSite } from "./testing/harness";
import type { OwnerClient } from "./types";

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

describe("a fault", () => {
  it("is a refused connection when the site is down", async () => {
    await fake.stop();
    const error = await failureOf(client().get("/api/owner/echo", answer));
    expect(error.kind).toBe("unavailable");
    expect(error.message).toContain("refused the connection");
  });

  it("is a timeout when the site never answers, and the time that was given", async () => {
    fake.fail("/api/owner/echo", "hang");
    const error = await failureOf(
      client({ timeoutMs: 200 }).get("/api/owner/echo", answer),
    );
    expect(error.kind).toBe("unavailable");
    expect(error.message).toContain("did not answer");
  });

  it("ends when the caller's signal ends, whatever the time of a request", async () => {
    fake.fail("/api/owner/echo", "hang");
    const error = await failureOf(
      client({ timeoutMs: 60_000, signal: AbortSignal.timeout(150) }).get(
        "/api/owner/echo",
        answer,
      ),
    );
    expect(error.kind).toBe("unavailable");
  });

  it.each(["reset", "partial"] as const)(
    "is a broken connection for %s",
    async (reaction) => {
      fake.fail("/api/owner/echo", reaction);
      const error = await failureOf(client().get("/api/owner/echo", answer));
      expect(error.kind).toBe("unavailable");
    },
  );

  it.each([
    [401, "bad-token"],
    [429, "rate-limited"],
    [400, "rejected"],
    [404, "not-found"],
    [409, "conflict"],
    [503, "unavailable"],
    [500, "unavailable"],
  ] as const)(
    "is a %i answer: %s, with the status and the body kept",
    async (status, kind) => {
      fake.fail("/api/owner/echo", { status, body: { error: "the reason" } });
      const error = await failureOf(client().get("/api/owner/echo", answer));
      expect(error.kind).toBe(kind);
      expect(error.status).toBe(status);
      expect(error.body).toEqual({ error: "the reason" });
    },
  );

  it("is signed out when the edge shows the login page, as a 403 or as a 200", async () => {
    const as403 = await failureOf(
      client({ cookies: {} }).get("/api/owner/echo", answer),
    );
    expect(as403.kind).toBe("not-signed-in");
    fake.fail("/api/owner/echo", "html");
    const as200 = await failureOf(client().get("/api/owner/echo", answer));
    expect(as200.kind).toBe("not-signed-in");
    expect(as200.message).toContain("study-login");
  });

  it("is a wrong token for a 401 from the owner check", async () => {
    const error = await failureOf(
      client({ token: "not-the-token-0000" }).get("/api/owner/echo", answer),
    );
    expect(error.kind).toBe("bad-token");
  });

  it("never puts the token or a cookie in a message, even when the site echoes them", async () => {
    const messages: string[] = [];
    const cookieValue = fake.cookies["CloudFront-Policy"] ?? "";
    fake.fail("/api/owner/echo", {
      status: 400,
      body: { error: `bad ${fake.token} and ${cookieValue}` },
    });
    messages.push(
      (await failureOf(client().get("/api/owner/echo", answer))).message,
    );
    fake.heal();
    fake.fail("/api/owner/echo", "html");
    messages.push(
      (await failureOf(client().get("/api/owner/echo", answer))).message,
    );
    await fake.stop();
    messages.push(
      (await failureOf(client().get("/api/owner/echo", answer))).message,
    );
    for (const message of messages) {
      expect(message).not.toContain(fake.token);
      expect(message).not.toContain(cookieValue);
    }
    expect(messages[0]).toContain("[hidden]");
  });
});
