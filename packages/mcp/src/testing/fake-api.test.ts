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

/** A request from a signed-in client, unless `cookie` says otherwise. */
function signedIn(path: string, cookie = cookieHeader(fake.cookies)) {
  return fetch(`${fake.url}${path}`, { headers: { cookie } });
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

  it("records every request, also the ones that it refuses", async () => {
    await fetch(`${fake.url}/api/owner/feed?x=1`);
    await signedIn("/api/owner/feed");
    expect(fake.requests.map((r) => [r.method, r.path])).toEqual([
      ["GET", "/api/owner/feed"],
      ["GET", "/api/owner/feed"],
    ]);
    expect(fake.requests[0]?.query).toEqual({ x: "1" });
    expect(fake.requestsTo("/api/owner/feed")).toHaveLength(2);
  });
});

describe("the edge", () => {
  it("answers a request with no cookies with the login page and a 403", async () => {
    const answer = await fetch(`${fake.url}/api/owner/feed`);
    expect(answer.status).toBe(403);
    expect(answer.headers.get("content-type")).toBe("text/html");
    expect(await answer.text()).toContain("<form>");
  });

  it("can show the login page with a 200 instead, as an edge may", async () => {
    await fake.stop();
    fake = await FakeApi.start({ edgeStatus: 200 });
    const answer = await fetch(`${fake.url}/api/owner/feed`);
    expect(answer.status).toBe(200);
    expect(answer.headers.get("content-type")).toBe("text/html");
  });

  it("answers a request with wrong cookies the same way", async () => {
    expect((await signedIn("/a", "CloudFront-Policy=wrong")).status).toBe(403);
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
