import { describe, expect, it } from "vitest";
import { maxBody, readRequest } from "./request";

interface Options {
  method?: string;
  path?: string;
  headers?: Record<string, unknown>;
  cookies?: unknown;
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
    isBase64Encoded: options.base64 ?? false,
    body: options.body,
  };
}

function refusal(options: Options) {
  const result = readRequest(event(options));
  if (!("refusal" in result)) {
    throw new Error("the request was not refused");
  }
  return result.refusal;
}

function accepted(options: Options) {
  const result = readRequest(event(options));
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
      const result = readRequest(value);
      expect(result).toEqual({
        request: { method: "", path: "", headers: {}, cookies: [] },
      });
    },
  );

  it("reads a method in any case as the same method", () => {
    expect(accepted({ method: "post", body: "{}" }).method).toBe("POST");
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
