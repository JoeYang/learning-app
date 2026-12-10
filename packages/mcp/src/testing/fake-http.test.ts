import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  cookieSet,
  postRefusal,
  say,
  setCookies,
  type RecordedRequest,
} from "./fake-http";

const origin = "http://127.0.0.1:4000";

function post(
  body: string,
  headers: Record<string, string> = {},
  path = "/api/owner/retire",
): RecordedRequest {
  return {
    method: "POST",
    path,
    query: {},
    headers: {
      "content-type": "application/json",
      "x-amz-content-sha256": createHash("sha256").update(body).digest("hex"),
      ...headers,
    },
    body,
  };
}

describe("postRefusal", () => {
  it("lets a good POST through", () => {
    expect(postRefusal(post('{"a":1}'), origin)).toBeUndefined();
  });

  it("refuses a content type that is not JSON with a 415", () => {
    expect(
      postRefusal(post("{}", { "content-type": "text/plain" }), origin)?.status,
    ).toBe(415);
  });

  it("refuses an Origin that is not the site's with a 400, and takes none", () => {
    expect(
      postRefusal(post("{}", { origin: "https://evil.example" }), origin)
        ?.status,
    ).toBe(400);
    expect(postRefusal(post("{}", { origin }), origin)).toBeUndefined();
  });

  it("refuses a body hash that does not match with a 400", () => {
    expect(
      postRefusal(
        post("{}", { "x-amz-content-sha256": "0".repeat(64) }),
        origin,
      )?.status,
    ).toBe(400);
  });

  it.each(["not json", "[]", "3", "null", ""])(
    "refuses a body that is not a JSON object (%j)",
    (body) => {
      expect(postRefusal(post(body), origin)?.status).toBe(400);
    },
  );

  it("caps the body at 64 KiB, and at 257 KiB for a publish", () => {
    const big = JSON.stringify({ text: "x".repeat(70 * 1024) });
    expect(postRefusal(post(big), origin)?.status).toBe(400);
    expect(
      postRefusal(post(big, {}, "/api/owner/publish"), origin),
    ).toBeUndefined();
  });
});

describe("the cookie helpers", () => {
  it("make four cookies from a seed", () => {
    expect(Object.keys(cookieSet("a"))).toHaveLength(4);
    expect(cookieSet("a")).not.toEqual(cookieSet("b"));
  });

  it("write them as the gate does", () => {
    const headers = setCookies(cookieSet("a"));
    expect(headers).toHaveLength(4);
    expect(headers[0]).toBe(
      "CloudFront-Policy=policy_a; Path=/; Max-Age=34560000; Secure; HttpOnly; SameSite=Lax",
    );
  });

  it("say an error as the API does", () => {
    expect(say(409, "old version")).toEqual({
      status: 409,
      body: { error: "old version" },
    });
  });
});
