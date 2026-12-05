import { createHash } from "node:crypto";
import { OWNER_TOKEN_HEADER } from "@joes-learning-app/schema";
import { describe, expect, it } from "vitest";
import { mp3Info } from "../narration/mp3";
import { FakeSite } from "./fake-site";
import { secondsFor } from "./speaker";

const URL_BASE = "https://study.example.com";

/** A POST to the fake site, with the hash of the body as the real gate wants it. */
function post(
  site: FakeSite,
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
) {
  const text = JSON.stringify(body);
  return site.fetch(`${URL_BASE}${path}`, {
    method: "POST",
    body: text,
    headers: {
      "x-amz-content-sha256": createHash("sha256").update(text).digest("hex"),
      ...headers,
    },
  });
}

async function signIn(site: FakeSite): Promise<string> {
  const response = await post(site, "/api/login", {
    passcode: site.passcode,
  });
  return response.headers
    .getSetCookie()
    .map((c) => c.split(";", 1)[0])
    .join("; ");
}

describe("FakeSite", () => {
  it("logs in with the passcode and gives its cookies", async () => {
    const site = new FakeSite();
    const response = await post(site, "/api/login", {
      passcode: site.passcode,
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers.getSetCookie()).toEqual(site.cookies);
  });

  it("refuses a wrong passcode with a 401", async () => {
    const site = new FakeSite();
    const response = await post(site, "/api/login", { passcode: "nope" });
    expect(response.status).toBe(401);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("speaks with the cookies and the token, in sound that lasts as long as the text suggests", async () => {
    const site = new FakeSite();
    const cookie = await signIn(site);
    const text = "Hello there, this is a clip of some length.";
    const response = await post(
      site,
      "/api/owner/speech",
      { text },
      { cookie, [OWNER_TOKEN_HEADER]: site.token },
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { format: string; audio: string };
    expect(body.format).toBe("mp3");
    const sound = new Uint8Array(Buffer.from(body.audio, "base64"));
    expect(mp3Info(sound).seconds).toBeCloseTo(secondsFor(text), 1);
  });

  it("answers the login page to a request with no cookies, and a 401 to a wrong token", async () => {
    const site = new FakeSite();
    const cookie = await signIn(site);
    const noCookie = await post(
      site,
      "/api/owner/speech",
      { text: "Hi." },
      { [OWNER_TOKEN_HEADER]: site.token },
    );
    expect(noCookie.status).toBe(403);
    expect(noCookie.headers.get("content-type")).toBe("text/html");
    const wrongToken = await post(
      site,
      "/api/owner/speech",
      { text: "Hi." },
      { cookie, [OWNER_TOKEN_HEADER]: "wrong" },
    );
    expect(wrongToken.status).toBe(401);
  });

  it("refuses a body whose hash is wrong", async () => {
    const site = new FakeSite();
    const response = await site.fetch(`${URL_BASE}/api/login`, {
      method: "POST",
      body: "{}",
      headers: { "x-amz-content-sha256": "0".repeat(64) },
    });
    expect(response.status).toBe(403);
  });

  it("answers a 404 for any other address", async () => {
    const site = new FakeSite();
    const response = await post(site, "/api/owner/other", {});
    expect(response.status).toBe(404);
  });

  it("counts and keeps every request, and splits them into logins and speeches", async () => {
    const site = new FakeSite();
    const cookie = await signIn(site);
    await post(
      site,
      "/api/owner/speech",
      { text: "Hi." },
      { cookie, [OWNER_TOKEN_HEADER]: site.token },
    );
    expect(site.requests).toHaveLength(2);
    expect(site.logins).toHaveLength(1);
    expect(site.speeches).toHaveLength(1);
    expect(site.speeches[0]?.method).toBe("POST");
  });

  it("gives a queued reply to the next request, whatever it is", async () => {
    const site = new FakeSite();
    site.queue({ status: 503, json: { error: "down" } });
    const first = await post(site, "/api/login", { passcode: site.passcode });
    const second = await post(site, "/api/login", { passcode: site.passcode });
    expect(first.status).toBe(503);
    expect(second.status).toBe(200);
  });

  it("can fault, and can hang until the request's signal aborts it", async () => {
    const site = new FakeSite();
    site.queue({ fault: new TypeError("fetch failed") }, { hang: true });
    await expect(post(site, "/api/login", {})).rejects.toThrow("fetch failed");
    const slow = site.fetch(`${URL_BASE}/api/login`, {
      method: "POST",
      body: "{}",
      signal: AbortSignal.timeout(20),
    });
    await expect(slow).rejects.toThrow();
  });
});
