import { beforeEach, describe, expect, it } from "vitest";
import { FakeSite, type Reply } from "../testing/fake-site";
import { failure, makeClient, page } from "../testing/owner";
import type { OwnerClientOptions } from "./client";

let site: FakeSite;
let slept: number[];

beforeEach(() => {
  site = new FakeSite();
  slept = [];
});

const make = (over: Partial<OwnerClientOptions> = {}) =>
  makeClient(site, slept, over);

describe("ownerClient: it retries a network fault, a timeout and a 500, 502, 503 or 504, 3 times in all", () => {
  it.each([500, 502, 503, 504])(
    "answers %s: tries again, then goes on",
    async (status) => {
      site.queue(
        { json: { ok: true }, cookies: site.cookies },
        { status, json: { error: "try later" } },
        { status, text: "<html>Bad gateway</html>" },
      );
      await make().speech("Hi.");
      expect(site.speeches).toHaveLength(3);
      expect(slept).toEqual([500, 1000]);
    },
  );

  it("waits longer after each try", async () => {
    site.queue(
      { json: { ok: true }, cookies: site.cookies },
      { fault: new TypeError("fetch failed") },
      { fault: new TypeError("fetch failed") },
    );
    await make().speech("Hi.");
    expect(slept).toEqual([500, 1000]);
  });

  it("gives up after 3 tries, and says how it failed", async () => {
    site.queue(
      { json: { ok: true }, cookies: site.cookies },
      { status: 503, json: { error: "down" } },
      { status: 503, json: { error: "down" } },
      { status: 503, json: { error: "down" } },
    );
    const error = await failure(make().speech("Hi."));
    expect(error.kind).toBe("unavailable");
    expect(error.message).toMatch(/3 tries/);
    expect(error.message).toMatch(/503/);
    expect(site.speeches).toHaveLength(3);
    expect(slept).toEqual([500, 1000]);
  });

  it.each([
    [
      "a refused connection",
      Object.assign(new TypeError("fetch failed"), {
        cause: { code: "ECONNREFUSED" },
      }),
      /refused the connection|ECONNREFUSED/,
    ],
    [
      "a reset",
      Object.assign(new TypeError("fetch failed"), {
        cause: { code: "ECONNRESET" },
      }),
      /ECONNRESET|broke/,
    ],
    [
      "no address",
      Object.assign(new TypeError("fetch failed"), {
        cause: { code: "ENOTFOUND" },
      }),
      /ENOTFOUND|address/,
    ],
    ["something odd", "just a string", /network|reach/i],
  ])("gives up on %s with a plain message", async (_name, fault, message) => {
    site.queue(
      { json: { ok: true }, cookies: site.cookies },
      { fault },
      { fault },
      { fault },
    );
    const error = await failure(make().speech("Hi."));
    expect(error.kind).toBe("unavailable");
    expect(error.message).toMatch(message);
    expect(site.speeches).toHaveLength(3);
  });

  it("stops a call that is too slow, and tries again", async () => {
    site.queue({ json: { ok: true }, cookies: site.cookies }, { hang: true });
    await make({ timeoutMs: 30 }).speech("Hi.");
    expect(site.speeches).toHaveLength(2);
  });

  it("gives up on a server that is always too slow", async () => {
    site.queue(
      { json: { ok: true }, cookies: site.cookies },
      { hang: true },
      { hang: true },
      { hang: true },
    );
    const error = await failure(make({ timeoutMs: 30 }).speech("Hi."));
    expect(error.kind).toBe("unavailable");
    expect(error.message).toMatch(/did not answer within/);
    expect(site.speeches).toHaveLength(3);
  });

  it("stops an answer whose body never ends", async () => {
    site.queue(
      { json: { ok: true }, cookies: site.cookies },
      { hangBody: true },
      { hangBody: true },
      { hangBody: true },
    );
    const error = await failure(make({ timeoutMs: 30 }).speech("Hi."));
    expect(error.kind).toBe("unavailable");
  });
});

describe("ownerClient: it stops at once, with a plain message, on", () => {
  const login: Reply = {
    json: { ok: true },
    cookies: ["a-cookie=a-value-1"],
  };
  const once = async (reply: Reply) => {
    site.queue(login, reply);
    const error = await failure(make().speech("Hi."));
    expect(site.speeches).toHaveLength(1);
    expect(slept).toEqual([]);
    return error;
  };

  it("a 400, with what the API says", async () => {
    const error = await once({
      status: 400,
      json: { error: "send the text" },
    });
    expect(error.kind).toBe("rejected");
    expect(error.message).toMatch(/400/);
    expect(error.message).toContain("send the text");
  });

  it("a 401, which is a wrong owner token", async () => {
    const error = await once({ status: 401, json: { error: "no" } });
    expect(error.kind).toBe("refused");
    expect(error.message).toContain("STUDY_OWNER_TOKEN");
  });

  it("a 404", async () => {
    const error = await once({
      status: 404,
      json: { error: "no such address" },
    });
    expect(error.message).toMatch(/404/);
  });

  it("a 429", async () => {
    const error = await once({ status: 429, json: { error: "slow down" } });
    expect(error.message).toMatch(/429/);
  });

  it("a 403 that is JSON", async () => {
    const error = await once({ status: 403, json: { error: "forbidden" } });
    expect(error.message).toMatch(/403/);
  });

  it("a 501, which is not a fault that comes back", async () => {
    const error = await once({ status: 501, json: { error: "no" } });
    expect(error.message).toMatch(/501/);
  });

  it("the login page of the gate, as a 200", async () => {
    const error = await once(page);
    expect(error.kind).toBe("refused");
    expect(error.message).toMatch(/not JSON/);
    expect(error.message).toContain("login");
  });

  it("the login page of the gate, as a 403", async () => {
    const error = await once({ ...page, status: 403 });
    expect(error.message).toMatch(/not JSON/);
  });

  it("a 200 with an empty body", async () => {
    const error = await once({ status: 200, text: "" });
    expect(error.message).toMatch(/not JSON/);
  });

  it("a redirect", async () => {
    const error = await once({ status: 302, text: "" });
    expect(error.message).toMatch(/redirect/);
  });

  it("a 200 that is JSON but is not an answer of the route", async () => {
    const error = await once({ json: { hello: "there" } });
    expect(error.kind).toBe("unexpected");
    expect(error.message).toMatch(/not what the API documents/);
  });

  it("a 200 with a format that is not mp3", async () => {
    const error = await once({ json: { format: "wav", audio: "AAAA" } });
    expect(error.kind).toBe("unexpected");
  });

  it("a 200 with audio that is not base64", async () => {
    const error = await once({
      json: { format: "mp3", audio: "not base64 !!!" },
    });
    expect(error.kind).toBe("unexpected");
    expect(error.message).toMatch(/audio/);
  });

  it("a 200 with audio that is not MP3 sound", async () => {
    const text = Buffer.from("<html>this is not sound</html>".repeat(100));
    const error = await once({
      json: { format: "mp3", audio: text.toString("base64") },
    });
    expect(error.kind).toBe("unexpected");
    expect(error.message).toMatch(/not MP3 sound/);
  });

  it("a 200 with no audio at all", async () => {
    const error = await once({ json: { format: "mp3", audio: "" } });
    expect(error.kind).toBe("unexpected");
  });
});
