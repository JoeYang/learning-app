import { createHash } from "node:crypto";
import { OWNER_TOKEN_HEADER } from "@joes-learning-app/schema";
import { beforeEach, describe, expect, it } from "vitest";
import { isMp3, mp3Info } from "../narration/mp3";
import { silentMp3 } from "../templates/silent-mp3";
import { FakeSite } from "../testing/fake-site";
import { SITE, failure, makeClient, page } from "../testing/owner";
import { secondsFor } from "../testing/speaker";
import { ownerSpeaker, type OwnerClientOptions } from "./client";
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

describe("ownerClient: login", () => {
  it("makes no request until something is spoken", () => {
    make();
    expect(site.requests).toEqual([]);
  });

  it("logs in on the first speech, with the passcode as JSON and the hash of the body", async () => {
    await make().speech("Hello there.");
    const [login] = site.logins;
    expect(login).toBeDefined();
    expect(login?.method).toBe("POST");
    expect(new URL(login?.url ?? "").pathname).toBe("/api/login");
    expect(JSON.parse(login?.body ?? "")).toEqual({ passcode: site.passcode });
    expect(login?.headers["content-type"]).toBe("application/json");
    expect(login?.headers["x-amz-content-sha256"]).toBe(
      createHash("sha256")
        .update(login?.body ?? "")
        .digest("hex"),
    );
    expect(login?.headers.origin).toBe(SITE);
  });

  it("does not send the owner token or a cookie with the login", async () => {
    await make().speech("Hello there.");
    const [login] = site.logins;
    expect(login?.headers[OWNER_TOKEN_HEADER]).toBeUndefined();
    expect(login?.headers.cookie).toBeUndefined();
  });

  it("logs in once, however many clips are spoken", async () => {
    const client = make();
    await client.speech("One.");
    await client.speech("Two.");
    await client.speech("Three.");
    expect(site.logins).toHaveLength(1);
    expect(site.speeches).toHaveLength(3);
  });

  it("logs in once when two clips are asked for at the same time", async () => {
    const client = make();
    await Promise.all([client.speech("One."), client.speech("Two.")]);
    expect(site.logins).toHaveLength(1);
    expect(site.speeches).toHaveLength(2);
  });

  it("keeps the name=value part of each Set-Cookie, and drops the attributes", async () => {
    site.cookies = [
      "a-cookie=value-one; Path=/; Secure; HttpOnly; SameSite=Lax",
      "b-cookie=value-two; Expires=Wed, 21 Oct 2026 07:28:00 GMT",
    ];
    await make().speech("Hello there.");
    expect(site.speeches[0]?.headers.cookie).toBe(
      "a-cookie=value-one; b-cookie=value-two",
    );
  });

  it("ignores a cookie that is not safe in a header", async () => {
    site.queue({
      json: { ok: true },
      cookies: ["good=fine-value", "bad=has space", "=novalue", "noequals"],
    });
    site.queue({
      json: { format: "mp3", audio: silentMp3(1).toString("base64") },
    });
    await make().speech("Hello there.");
    expect(site.speeches[0]?.headers.cookie).toBe("good=fine-value");
  });

  it("does not follow a redirect, and gives every request a timeout", async () => {
    await make().speech("Hello there.");
    for (const request of site.requests) {
      expect(request.redirect).toBe("manual");
      expect(request.signal).toBeInstanceOf(AbortSignal);
    }
  });

  it("stops at once on a wrong passcode (401), and says so plainly", async () => {
    const error = await failure(
      make({ passcode: "not-it-at-all" }).speech("Hi."),
    );
    expect(error.kind).toBe("refused");
    expect(error.message).toMatch(/passcode.*401/);
    expect(error.message).toContain("STUDY_PASSCODE");
    expect(site.logins).toHaveLength(1);
    expect(site.speeches).toHaveLength(0);
    expect(slept).toEqual([]);
  });

  it("stops at once when the site has locked the address (429)", async () => {
    site.queue({ status: 429, json: { error: "too many wrong tries" } });
    const error = await failure(make().speech("Hi."));
    expect(error.message).toMatch(/429/);
    expect(error.message).toMatch(/15 minutes/);
    expect(site.logins).toHaveLength(1);
    expect(slept).toEqual([]);
  });

  it("does not log in again after a refused login", async () => {
    const client = make({ passcode: "not-it-at-all" });
    await failure(client.speech("One."));
    const again = await failure(client.speech("Two."));
    expect(again.message).toMatch(/passcode.*401/);
    expect(site.logins).toHaveLength(1);
  });

  it("stops at once when the login answers with a web page", async () => {
    site.queue(page);
    const error = await failure(make().speech("Hi."));
    expect(error.message).toMatch(/not JSON/);
    expect(error.message).toContain("STUDY_SITE_URL");
    expect(site.requests).toHaveLength(1);
  });

  it("stops at once when the login gives no cookies", async () => {
    site.queue({ json: { ok: true } });
    const error = await failure(make().speech("Hi."));
    expect(error.message).toMatch(/no login cookies/);
    expect(site.speeches).toHaveLength(0);
  });

  it("tries a login again when the network fails, then goes on", async () => {
    site.queue({ fault: new TypeError("fetch failed") });
    await make().speech("Hi.");
    expect(site.logins).toHaveLength(2);
    expect(slept).toEqual([500]);
  });

  it("gives up on a login after 3 tries", async () => {
    site.queue(
      { status: 503, json: { error: "down" } },
      { status: 503, json: { error: "down" } },
      { status: 503, json: { error: "down" } },
    );
    const error = await failure(make().speech("Hi."));
    expect(error.kind).toBe("unavailable");
    expect(error.message).toMatch(/login/);
    expect(site.logins).toHaveLength(3);
    expect(site.speeches).toHaveLength(0);
  });
});

describe("ownerClient: the speech call", () => {
  it("posts the text and the voice with the cookies, the owner token and the hash of the body", async () => {
    await make().speech("Hello there.", "Joanna");
    const [speech] = site.speeches;
    expect(speech?.method).toBe("POST");
    expect(new URL(speech?.url ?? "").pathname).toBe("/api/owner/speech");
    expect(JSON.parse(speech?.body ?? "")).toEqual({
      text: "Hello there.",
      voice: "Joanna",
    });
    expect(speech?.headers[OWNER_TOKEN_HEADER]).toBe(site.token);
    expect(speech?.headers.cookie).toBe(
      "CloudFront-Policy=policy-value-1; CloudFront-Signature=signature-value-2",
    );
    expect(speech?.headers["content-type"]).toBe("application/json");
    expect(speech?.headers["x-amz-content-sha256"]).toBe(
      createHash("sha256")
        .update(speech?.body ?? "")
        .digest("hex"),
    );
  });

  it("leaves the voice out when none is named, so the route uses its default", async () => {
    await make().speech("Hello there.");
    expect(JSON.parse(site.speeches[0]?.body ?? "")).toEqual({
      text: "Hello there.",
    });
  });

  it("answers the decoded MP3 sound", async () => {
    const sound = await make().speech("Hello there, how are you today?");
    expect(isMp3(sound)).toBe(true);
    expect(mp3Info(sound).seconds).toBeCloseTo(
      secondsFor("Hello there, how are you today?"),
      1,
    );
  });

  it("sends text with quotes, new lines and non-English letters as it is", async () => {
    const text = 'He said "hi".\nCiao, è bello! — “quoted”';
    await make().speech(text);
    expect(
      (JSON.parse(site.speeches[0]?.body ?? "") as { text: string }).text,
    ).toBe(text);
  });
});

describe("ownerSpeaker", () => {
  it("is a Speaker that speaks through the client", async () => {
    const speaker = ownerSpeaker(make());
    const sound = await speaker.speak("Hello there.", "Matthew");
    expect(isMp3(sound)).toBe(true);
    expect(JSON.parse(site.speeches[0]?.body ?? "")).toEqual({
      text: "Hello there.",
      voice: "Matthew",
    });
  });
});
