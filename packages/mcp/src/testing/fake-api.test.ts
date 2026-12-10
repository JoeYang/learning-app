import { createHash } from "node:crypto";
import { OWNER_TOKEN_HEADER } from "@joes-learning-app/schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeApi } from "./fake-api";
import { say } from "./fake-http";

let fake: FakeApi;
beforeEach(async () => {
  fake = await FakeApi.start();
});
afterEach(async () => {
  await fake.stop();
});

const cookieHeader = (cookies: Record<string, string>): string =>
  Object.entries(cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");

/** A request from the owner, unless `cookie` says otherwise. */
function signedIn(path: string, cookie?: string) {
  return owner(path, cookie === undefined ? {} : { headers: { cookie } });
}

const hashOf = (body: string): string =>
  createHash("sha256").update(body).digest("hex");

/** A request as the owner makes it: cookies, token and, for a POST, the body hash. */
function owner(
  path: string,
  {
    method = "GET",
    body,
    headers = {},
  }: {
    method?: string;
    body?: string;
    headers?: Record<string, string | undefined>;
  } = {},
): Promise<Response> {
  const all: Record<string, string | undefined> = {
    cookie: cookieHeader(fake.cookies),
    [OWNER_TOKEN_HEADER]: fake.token,
    ...(method === "POST"
      ? {
          "content-type": "application/json",
          "x-amz-content-sha256": hashOf(body ?? ""),
        }
      : {}),
    ...headers,
  };
  const sent = Object.fromEntries(
    Object.entries(all).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  );
  return fetch(`${fake.url}${path}`, {
    method,
    headers: sent,
    ...(body === undefined ? {} : { body }),
  });
}

function login(passcode: string, headers: Record<string, string> = {}) {
  const body = JSON.stringify({ passcode });
  return fetch(`${fake.url}/api/login`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-amz-content-sha256": hashOf(body),
      ...headers,
    },
    body,
  });
}

describe("the server", () => {
  it("listens on 127.0.0.1 on a port of its own", () => {
    expect(fake.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  });

  it("refuses connections once stopped, and answers again after a restart on the same port", async () => {
    fake.routes.push(() => ({ status: 200, body: {} }));
    const url = fake.url;
    await fake.stop();
    await expect(fetch(`${url}/a`)).rejects.toThrow();
    await fake.restart();
    expect(fake.url).toBe(url);
    expect((await signedIn("/a")).status).toBe(200);
  });

  it("keeps no socket for a next request, so that a test never sends on the old socket of a port that was freed", async () => {
    const answer = await fetch(`${fake.url}/api/owner/items`);
    expect(answer.headers.get("connection")).toBe("close");
    const edge = await signedIn("/api/owner/items");
    expect(edge.headers.get("connection")).toBe("close");
  });

  it("records every request, also the ones that it refuses", async () => {
    await fetch(`${fake.url}/api/owner/items?x=1`);
    await signedIn("/api/owner/items");
    expect(fake.requests.map((r) => [r.method, r.path])).toEqual([
      ["GET", "/api/owner/items"],
      ["GET", "/api/owner/items"],
    ]);
    expect(fake.requests[0]?.query).toEqual({ x: "1" });
    expect(fake.requestsTo("/api/owner/items")).toHaveLength(2);
  });
});

describe("the edge", () => {
  it("answers a request with no cookies with the login page and a 403", async () => {
    const answer = await fetch(`${fake.url}/api/owner/items`);
    expect(answer.status).toBe(403);
    expect(answer.headers.get("content-type")).toBe("text/html");
    expect(await answer.text()).toContain("<form>");
  });

  it("can show the login page with a 200 instead, as an edge may", async () => {
    await fake.stop();
    fake = await FakeApi.start({ edgeStatus: 200 });
    const answer = await fetch(`${fake.url}/api/owner/items`);
    expect(answer.status).toBe(200);
    expect(answer.headers.get("content-type")).toBe("text/html");
  });

  it("answers a request with wrong cookies the same way", async () => {
    expect((await signedIn("/a", "CloudFront-Policy=wrong")).status).toBe(403);
  });

  it("shows the login page to a POST that has no body hash, as the Lambda URL does", async () => {
    const answer = await owner("/api/owner/retire", {
      method: "POST",
      body: "{}",
      headers: { "x-amz-content-sha256": undefined },
    });
    expect(answer.status).toBe(403);
    expect(await answer.text()).toContain("<form>");
  });

  it("answers 404 to an address that no route knows, for a signed-in client", async () => {
    expect((await signedIn("/api/owner/nothing")).status).toBe(404);
  });

  it("gives the request to the first route that answers it", async () => {
    fake.routes.push(() => undefined);
    fake.routes.push((request) =>
      request.path === "/api/owner/hello"
        ? { status: 200, body: { hello: true } }
        : undefined,
    );
    fake.routes.push(() => say(500, "never reached for /hello"));
    expect(await (await signedIn("/api/owner/hello")).json()).toEqual({
      hello: true,
    });
  });
});

describe("the faults", () => {
  beforeEach(() => {
    fake.routes.push(() => ({ status: 200, body: { fine: true } }));
  });

  it("answers a status and a body that were set for a path", async () => {
    fake.fail("/api/owner/a", { status: 503, body: { error: "down" } });
    expect((await signedIn("/api/owner/a")).status).toBe(503);
    expect((await signedIn("/api/owner/b")).status).toBe(200);
  });

  it("matches a pattern", async () => {
    fake.fail(/^\/api\/owner\/x/, { status: 429, body: { error: "slow" } });
    expect((await signedIn("/api/owner/xyz")).status).toBe(429);
  });

  it("lets the first requests through with `skip`, and stops after `times`", async () => {
    fake.fail("/api/owner/a", { status: 503, body: {} }, { skip: 1, times: 2 });
    const statuses: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      statuses.push((await signedIn("/api/owner/a")).status);
    }
    expect(statuses).toEqual([200, 503, 503, 200, 200]);
  });

  it("is removed by heal", async () => {
    fake.fail("/api/owner/a", { status: 503, body: {} });
    fake.heal();
    expect((await signedIn("/api/owner/a")).status).toBe(200);
  });

  it("cuts the connection with `reset`", async () => {
    fake.fail("/api/owner/a", "reset");
    await expect(signedIn("/api/owner/a")).rejects.toThrow();
  });

  it("never answers with `hang`", async () => {
    fake.fail("/api/owner/a", "hang");
    await expect(
      fetch(`${fake.url}/api/owner/a`, { signal: AbortSignal.timeout(150) }),
    ).rejects.toThrow(/timeout|abort/i);
  });

  it("starts an answer and cuts it short with `partial`", async () => {
    fake.fail("/api/owner/a", "partial");
    const answer = await signedIn("/api/owner/a");
    expect(answer.status).toBe(200);
    await expect(answer.text()).rejects.toThrow();
  });

  it("answers 200 with broken JSON for `malformed`", async () => {
    fake.fail("/api/owner/a", "malformed");
    const answer = await signedIn("/api/owner/a");
    expect(answer.status).toBe(200);
    await expect(answer.json()).rejects.toThrow();
  });

  it("answers 200 with a page of HTML for `html`", async () => {
    fake.fail("/api/owner/a", "html");
    const answer = await signedIn("/api/owner/a");
    expect(answer.status).toBe(200);
    expect(answer.headers.get("content-type")).toBe("text/html");
  });

  it("acts before the gate: a fault answers a request that has no cookies", async () => {
    fake.fail("/api/owner/a", { status: 503, body: {} });
    expect((await fetch(`${fake.url}/api/owner/a`)).status).toBe(503);
  });
});

describe("the login", () => {
  it("gives four cookies for the right passcode", async () => {
    const answer = await login(fake.passcode);
    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ ok: true });
    const names = answer.headers
      .getSetCookie()
      .map((cookie) => cookie.split("=")[0]);
    expect(names).toEqual([
      "CloudFront-Policy",
      "CloudFront-Signature",
      "CloudFront-Key-Pair-Id",
      "CloudFront-Hash-Algorithm",
    ]);
  });

  it("answers 401 to a wrong passcode and gives no cookie", async () => {
    const answer = await login("wrong");
    expect(answer.status).toBe(401);
    expect(answer.headers.getSetCookie()).toEqual([]);
  });

  it("answers 429 from the sixth wrong try, even to the right passcode", async () => {
    for (let i = 0; i < 5; i += 1) {
      expect((await login("wrong")).status).toBe(401);
    }
    expect((await login("wrong")).status).toBe(429);
    expect((await login(fake.passcode)).status).toBe(429);
  });

  it("applies the rules of a POST: content type, origin and body hash", async () => {
    expect(
      (await login(fake.passcode, { "content-type": "text/plain" })).status,
    ).toBe(415);
    expect(
      (await login(fake.passcode, { origin: "https://other.example" })).status,
    ).toBe(400);
    expect(
      (await login(fake.passcode, { "x-amz-content-sha256": "0".repeat(64) }))
        .status,
    ).toBe(400);
    expect((await login(fake.passcode, { origin: fake.url })).status).toBe(200);
  });

  it("answers 405 to a GET and 400 to a body with no passcode", async () => {
    expect((await fetch(`${fake.url}/api/login`)).status).toBe(405);
    const body = "{}";
    const answer = await fetch(`${fake.url}/api/login`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-amz-content-sha256": hashOf(body),
      },
      body,
    });
    expect(answer.status).toBe(400);
  });
});

describe("the owner token and the rules of a POST", () => {
  it("answers 401 to a missing or wrong token", async () => {
    const without = await owner("/api/owner/items", {
      headers: { [OWNER_TOKEN_HEADER]: undefined },
    });
    const wrong = await owner("/api/owner/items", {
      headers: { [OWNER_TOKEN_HEADER]: "wrong" },
    });
    expect([without.status, wrong.status]).toEqual([401, 401]);
  });

  it("applies the rules of a POST after the token", async () => {
    const post = (headers: Record<string, string>) =>
      owner("/api/owner/retire", { method: "POST", body: "{}", headers });
    expect((await post({ "content-type": "text/plain" })).status).toBe(415);
    expect((await post({ origin: "https://other.example" })).status).toBe(400);
    expect(
      (await post({ "x-amz-content-sha256": "0".repeat(64) })).status,
    ).toBe(400);
  });
});

describe("renewed cookies", () => {
  beforeEach(() => {
    fake.routes.push(() => ({ status: 200, body: {} }));
  });

  it("sends a new set with a 200 answer when asked, and accepts the new and the old set", async () => {
    fake.renewCookies = true;
    const answer = await owner("/api/owner/a");
    const renewed = Object.fromEntries(
      answer.headers.getSetCookie().map((cookie) => {
        const pair = cookie.split(";")[0] ?? "";
        return [
          pair.slice(0, pair.indexOf("=")),
          pair.slice(pair.indexOf("=") + 1),
        ];
      }),
    );
    expect(renewed["CloudFront-Policy"]).toBeDefined();
    expect(renewed["CloudFront-Policy"]).not.toBe(
      fake.cookies["CloudFront-Policy"],
    );
    fake.renewCookies = false;
    const withNew = await owner("/api/owner/a", {
      headers: { cookie: cookieHeader(renewed) },
    });
    expect(withNew.status).toBe(200);
    expect((await owner("/api/owner/a")).status).toBe(200);
  });

  it("sends no cookie with an answer that is not a 200", async () => {
    fake.renewCookies = true;
    fake.fail("/api/owner/a", { status: 503, body: {} });
    expect((await owner("/api/owner/a")).headers.getSetCookie()).toEqual([]);
  });
});
