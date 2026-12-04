import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { maxBody, readRequest } from "./request";

const site = "https://d111.cloudfront.net";
const sha256 = (data: string | Buffer) =>
  createHash("sha256").update(data).digest("hex");

interface Options {
  method?: string;
  path?: string;
  headers?: Record<string, unknown>;
  cookies?: unknown;
  query?: unknown;
  body?: unknown;
  base64?: boolean;
}

/** A Lambda function URL event (payload format 2.0). */
function event(options: Options = {}): unknown {
  return {
    requestContext: { http: { method: options.method ?? "POST" } },
    rawPath: options.path ?? "/api/login",
    headers: { "content-type": "application/json", ...options.headers },
    cookies: options.cookies ?? [],
    ...(options.query === undefined
      ? {}
      : { queryStringParameters: options.query }),
    isBase64Encoded: options.base64 ?? false,
    body: options.body,
  };
}

function refusal(options: Options, caps?: Record<string, number>) {
  const result = readRequest(event(options), site, { bodyCaps: caps });
  if (!("refusal" in result)) {
    throw new Error("the request was not refused");
  }
  return result.refusal;
}

function accepted(options: Options, caps?: Record<string, number>) {
  const result = readRequest(event(options), site, { bodyCaps: caps });
  if (!("request" in result)) {
    throw new Error(`the request was refused: ${JSON.stringify(result)}`);
  }
  return result.request;
}

describe("reading the event", () => {
  it("reads the method, the path, the headers and the cookies", () => {
    const request = accepted({
      method: "GET",
      path: "/api/progress",
      headers: { "X-Thing": "one", Accept: "*/*" },
      cookies: ["a=1", "b=2"],
    });
    expect(request).toMatchObject({
      method: "GET",
      path: "/api/progress",
      cookies: ["a=1", "b=2"],
    });
    expect(request.headers["x-thing"]).toBe("one");
    expect(request.headers.accept).toBe("*/*");
  });

  it("gives a GET no body, however the event was shaped", () => {
    expect(accepted({ method: "GET", body: '{"a":1}' }).body).toBeUndefined();
  });

  it("drops a header or a cookie that is not text", () => {
    const request = accepted({
      method: "GET",
      headers: { good: "yes", bad: 7, worse: undefined },
      cookies: ["a=1", 2, null],
    });
    expect(request.headers.good).toBe("yes");
    expect(request.headers).not.toHaveProperty("bad");
    expect(request.headers).not.toHaveProperty("worse");
    expect(request.cookies).toEqual(["a=1"]);
  });

  it.each([null, undefined, 42, "text", [], {}])(
    "reads %j as a request for nothing, and does not throw",
    (value) => {
      const result = readRequest(value, site);
      expect(result).toEqual({
        request: {
          method: "",
          path: "",
          headers: {},
          cookies: [],
          query: {},
        },
      });
    },
  );

  it("reads a method in any case as the same method", () => {
    expect(accepted({ method: "post", body: "{}" }).method).toBe("POST");
  });
});

describe("the query string", () => {
  it("is read as text by name", () => {
    const query = { since: "2026-12-04T00:00:00Z", after: "a#b" };
    expect(accepted({ method: "GET", query }).query).toEqual(query);
  });

  it("is empty when the event has none", () => {
    expect(accepted({ method: "GET" }).query).toEqual({});
  });

  it("drops a value that is not text, and does not throw for a query that is not an object", () => {
    expect(
      accepted({ method: "GET", query: { good: "yes", bad: 7, worse: null } })
        .query,
    ).toEqual({ good: "yes" });
    for (const query of [null, 42, "since=1", ["a"]]) {
      expect(accepted({ method: "GET", query }).query).toEqual({});
    }
  });

  it("keeps a name such as __proto__ as an own property and never changes the prototype", () => {
    const query = JSON.parse('{"__proto__":"x","a":"1"}') as unknown;
    const read = accepted({ method: "GET", query }).query;
    expect(Object.getPrototypeOf(read)).toBe(Object.prototype);
    expect(Object.keys(read).sort()).toEqual(["__proto__", "a"]);
  });
});

describe("the cap on a body, which a route may raise", () => {
  const fill = (size: number) =>
    `{"a":"${"x".repeat(size - '{"a":""}'.length)}"}`;
  const cap = 300 * 1024;
  const path = "/api/owner/publish";
  const caps = { [path]: cap };

  it("lets the named route take a body of the raised size, and no larger", () => {
    expect(accepted({ path, body: fill(cap) }, caps).body).toBeDefined();
    expect(refusal({ path, body: fill(cap + 1) }, caps).status).toBe(400);
  });

  it("keeps 64 KiB for every other route", () => {
    expect(
      accepted({ path: "/api/events", body: fill(maxBody) }, caps).body,
    ).toBeDefined();
    expect(
      refusal({ path: "/api/events", body: fill(maxBody + 1) }, caps).status,
    ).toBe(400);
    expect(refusal({ body: fill(maxBody + 1) }, caps).status).toBe(400);
  });

  it("matches the whole path, not the start of it", () => {
    for (const other of [`${path}/confirm`, `${path}x`, `${path}/`]) {
      expect(
        refusal({ path: other, body: fill(maxBody + 1) }, caps).status,
      ).toBe(400);
    }
  });

  it("is judged on the decoded size when the body is base64, and a huge body is not decoded", () => {
    const encode = (text: string) => Buffer.from(text).toString("base64");
    expect(
      accepted({ path, body: encode(fill(cap)), base64: true }, caps).body,
    ).toBeDefined();
    expect(
      refusal({ path, body: encode(fill(cap + 1)), base64: true }, caps).status,
    ).toBe(400);
    const huge = refusal(
      { path, body: "A".repeat(8 * 1024 * 1024), base64: true },
      caps,
    );
    expect(huge.status).toBe(400);
    expect(JSON.stringify(huge.body)).toContain("too large");
  });

  it("does not need a cap to be given: the default is 64 KiB", () => {
    expect(refusal({ path, body: fill(maxBody + 1) }).status).toBe(400);
  });

  it("is measured in bytes", () => {
    const body = `{"a":"${"é".repeat(cap / 2)}"}`;
    expect(body.length).toBeLessThan(cap);
    expect(refusal({ path, body }, caps).status).toBe(400);
  });
});

describe("the body of a POST", () => {
  it("is a JSON object", () => {
    expect(accepted({ body: '{"passcode":"blue42"}' }).body).toEqual({
      passcode: "blue42",
    });
  });

  it("is decoded from base64 when the event says so", () => {
    const body = Buffer.from('{"passcode":"blue42 é"}').toString("base64");
    expect(accepted({ body, base64: true }).body).toEqual({
      passcode: "blue42 é",
    });
  });

  it.each([
    ["is missing", undefined],
    ["is empty", ""],
    ["is half a JSON text", '{"passcode":'],
    ["is not JSON", "passcode=blue42"],
    ["is a JSON array", "[1]"],
    ["is a JSON string", '"blue42"'],
    ["is a JSON number", "42"],
    ["is JSON null", "null"],
    ["is nested far too deeply", "[".repeat(30000)],
  ])("is refused with a 400 when it %s", (_name, body) => {
    expect(refusal({ body }).status).toBe(400);
  });

  it("is refused with a 400 when it is not base64 although the event says it is", () => {
    expect(refusal({ body: "not base64!", base64: true }).status).toBe(400);
  });

  it("is refused with a 400 when its bytes are not UTF-8", () => {
    const body = Buffer.from([0x7b, 0xff, 0xfe, 0x7d]).toString("base64");
    const answer = refusal({ body, base64: true });
    expect(answer.status).toBe(400);
    expect(JSON.stringify(answer.body)).toContain("text");
  });

  it("may be 64 KiB, and no larger", () => {
    const fill = (size: number) =>
      `{"a":"${"x".repeat(size - '{"a":""}'.length)}"}`;
    expect(Buffer.byteLength(fill(maxBody))).toBe(maxBody);
    expect(accepted({ body: fill(maxBody) }).body).toBeDefined();
    expect(refusal({ body: fill(maxBody + 1) }).status).toBe(400);
  });

  it("is measured in bytes, not in characters", () => {
    const body = `{"a":"${"é".repeat(maxBody / 2)}"}`;
    expect(body.length).toBeLessThan(maxBody);
    expect(refusal({ body }).status).toBe(400);
  });

  it("is refused without being decoded when it is huge", () => {
    const body = "A".repeat(8 * 1024 * 1024);
    const answer = refusal({ body, base64: true });
    expect(answer.status).toBe(400);
    expect(JSON.stringify(answer.body)).toContain("too large");
  });

  it("is judged on its decoded size when it is base64", () => {
    const small = `{"a":"${"x".repeat(maxBody - 20)}"}`;
    const big = `{"a":"${"x".repeat(maxBody)}"}`;
    const encode = (text: string) => Buffer.from(text).toString("base64");
    expect(accepted({ body: encode(small), base64: true }).body).toBeDefined();
    expect(refusal({ body: encode(big), base64: true }).status).toBe(400);
  });
});

describe("a POST must be JSON from the site's own pages", () => {
  const body = '{"passcode":"blue42"}';

  it.each([
    "application/json",
    "application/json; charset=utf-8",
    "Application/JSON",
    " application/json ;charset=UTF-8",
  ])("takes the content type %j", (type) => {
    const headers = { "content-type": type };
    expect(accepted({ headers, body }).body).toEqual({ passcode: "blue42" });
  });

  it.each([
    undefined,
    "",
    "text/plain",
    "application/x-www-form-urlencoded",
    "multipart/form-data; boundary=x",
    "application/jsonx",
    "application/json-patch+json",
    "text/html; application/json",
  ])("refuses the content type %j with a 415", (type) => {
    const answer = refusal({ headers: { "content-type": type }, body });
    expect(answer.status).toBe(415);
    expect(JSON.stringify(answer.body)).toContain("application/json");
  });

  it("takes an Origin that is the site's, and no Origin at all", () => {
    expect(accepted({ headers: { origin: site }, body }).body).toBeDefined();
    expect(accepted({ body }).body).toBeDefined();
  });

  it.each([
    "https://evil.example",
    "null",
    "",
    `${site}/`,
    "http://d111.cloudfront.net",
    "https://d111.cloudfront.net.evil.example",
    "https://D111.cloudfront.net",
  ])("refuses the Origin %j with a 400", (origin) => {
    const answer = refusal({ headers: { Origin: origin }, body });
    expect(answer.status).toBe(400);
    expect(JSON.stringify(answer.body)).toContain("origin");
  });

  it("reads a content type and an Origin whatever the case of the header names", () => {
    expect(
      refusal({ headers: { "Content-Type": "text/plain" }, body }).status,
    ).toBe(415);
    expect(
      refusal({ headers: { ORIGIN: "https://evil.example" }, body }).status,
    ).toBe(400);
  });

  it("checks the content type before the Origin", () => {
    const headers = {
      "content-type": "text/plain",
      origin: "https://evil.example",
    };
    expect(refusal({ headers, body }).status).toBe(415);
  });

  it("does not ask a GET for either", () => {
    const headers = {
      "content-type": undefined,
      origin: "https://evil.example",
    };
    expect(accepted({ method: "GET", headers }).method).toBe("GET");
  });
});

describe("the body hash that CloudFront's origin access needs", () => {
  const body = '{"passcode":"blue42 é"}';

  it("is not needed, but is checked when sent", () => {
    expect(accepted({ body }).body).toBeDefined();
    const headers = { "x-amz-content-sha256": sha256(body) };
    expect(accepted({ headers, body }).body).toBeDefined();
  });

  it("may be in capitals", () => {
    const headers = { "X-Amz-Content-Sha256": sha256(body).toUpperCase() };
    expect(accepted({ headers, body }).body).toBeDefined();
  });

  it.each([
    ["is another body's hash", sha256("{}")],
    ["is empty", ""],
    ["is not a hash", "UNSIGNED-PAYLOAD"],
    ["has a letter changed", `0${sha256(body).slice(1)}`],
    ["is cut short", sha256(body).slice(0, 63)],
  ])("refuses a hash that %s with a 400", (_name, hash) => {
    const answer = refusal({ headers: { "x-amz-content-sha256": hash }, body });
    expect(answer.status).toBe(400);
    expect(JSON.stringify(answer.body)).toContain("x-amz-content-sha256");
  });

  it("is the hash of the bytes, also when the event carries them as base64", () => {
    const encoded = Buffer.from(body).toString("base64");
    const good = { "x-amz-content-sha256": sha256(Buffer.from(body)) };
    const ofTheText = { "x-amz-content-sha256": sha256(encoded) };
    expect(
      accepted({ headers: good, body: encoded, base64: true }).body,
    ).toBeDefined();
    expect(
      refusal({ headers: ofTheText, body: encoded, base64: true }).status,
    ).toBe(400);
  });

  it("is not asked of a GET", () => {
    const headers = { "x-amz-content-sha256": sha256("something else") };
    expect(accepted({ method: "GET", headers }).method).toBe("GET");
  });
});
