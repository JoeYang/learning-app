import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { RESET_TIMEOUT_MS, createTopicReset } from "./reset";

type Handler = (url: string, init: RequestInit) => Response | Promise<Response>;

/** A fetch that records each call and answers with `handler`. */
function fakeFetch(handler: Handler) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchFn = ((url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    return Promise.resolve().then(() => handler(url, init));
  }) as unknown as typeof fetch;
  return { fetchFn, calls };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const ANSWER = {
  id: "patterns",
  items: ["observer-1", "strategy-1"],
  resetAt: "2026-12-10T09:00:00.000Z",
};

describe("createTopicReset", () => {
  it("posts the topic's id as JSON, with the login cookies and the hash of the body", async () => {
    const f = fakeFetch(() => json(ANSWER));
    await createTopicReset(f.fetchFn)("patterns");
    expect(f.calls).toHaveLength(1);
    const [{ url, init }] = f.calls as [{ url: string; init: RequestInit }];
    expect(url).toBe("/api/topics/reset");
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("same-origin");
    expect(init.body).toBe('{"id":"patterns"}');
    const headers = init.headers as Record<string, string>;
    expect(headers["content-type"]).toBe("application/json");
    expect(headers["x-amz-content-sha256"]).toBe(
      createHash("sha256").update('{"id":"patterns"}').digest("hex"),
    );
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("answers the reset on a 200 that fits the schema", async () => {
    const f = fakeFetch(() => json(ANSWER));
    expect(await createTopicReset(f.fetchFn)("patterns")).toEqual({
      ok: true,
      answer: ANSWER,
    });
  });

  it.each([
    [403, "signed-out"],
    [404, "not-found"],
    [409, "conflict"],
    [500, "unavailable"],
    [503, "unavailable"],
    [400, "status"],
    [415, "status"],
  ])("a %i is %s, with its status", async (status, kind) => {
    const f = fakeFetch(() => json({ error: "no" }, status));
    expect(await createTopicReset(f.fetchFn)("patterns")).toEqual({
      ok: false,
      kind,
      status,
    });
  });

  it("a fetch that fails with no answer is no connection (offline)", async () => {
    const f = fakeFetch(() => {
      throw new TypeError("Failed to fetch");
    });
    expect(await createTopicReset(f.fetchFn)("patterns")).toEqual({
      ok: false,
      kind: "offline",
    });
  });

  it("ends a request that takes too long, and says it was a timeout", async () => {
    const f = fakeFetch(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => {
            reject(init.signal?.reason as Error);
          });
        }),
    );
    expect(
      await createTopicReset(f.fetchFn, { timeoutMs: 5 })("patterns"),
    ).toEqual({ ok: false, kind: "timeout" });
    expect(RESET_TIMEOUT_MS).toBe(15_000);
  });

  it("a page of HTML in place of the answer is the login page: signed out", async () => {
    const f = fakeFetch(
      () =>
        new Response("<!doctype html><title>Sign in</title>", {
          status: 200,
          headers: { "content-type": "text/html" },
        }),
    );
    expect(await createTopicReset(f.fetchFn)("patterns")).toEqual({
      ok: false,
      kind: "signed-out",
    });
  });

  it.each([
    ["text that is not JSON", new Response("nope", { status: 200 })],
    ["JSON that does not fit the schema", json({ id: "patterns" })],
    ["the answer of another topic", json({ ...ANSWER, id: "other" })],
  ])("%s is invalid", async (_what, response) => {
    const f = fakeFetch(() => response);
    expect(await createTopicReset(f.fetchFn)("patterns")).toEqual({
      ok: false,
      kind: "invalid",
    });
  });

  it("never throws, whatever the fetch throws", async () => {
    const f = fakeFetch(() => {
      throw new Error("something odd");
    });
    expect(await createTopicReset(f.fetchFn)("patterns")).toEqual({
      ok: false,
      kind: "offline",
    });
  });
});
