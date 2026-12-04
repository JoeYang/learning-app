import { describe, expect, it } from "vitest";
import {
  errorForFault,
  errorForStatus,
  errorText,
  redactor,
} from "./client-errors";

const keep = (text: string): string => text;

describe("redactor", () => {
  it("hides each secret wherever it appears", () => {
    const redact = redactor(["tok-123456", "cookie-abcdef"]);
    expect(redact("a tok-123456 b cookie-abcdef c tok-123456")).toBe(
      "a [hidden] b [hidden] c [hidden]",
    );
  });

  it("ignores a secret that is too short to be one, so that it does not mangle the text", () => {
    expect(redactor(["a", ""])("a banana")).toBe("a banana");
  });

  it("changes nothing when there is no secret", () => {
    expect(redactor([])("plain")).toBe("plain");
  });
});

describe("errorText", () => {
  it("reads the error of an answer", () => {
    expect(errorText({ error: "no such item" }, keep)).toBe("no such item");
  });

  it.each([undefined, null, "text", 3, [], {}, { error: 4 }, { error: "" }])(
    "gives nothing for %j",
    (body) => {
      expect(errorText(body, keep)).toBeUndefined();
    },
  );

  it("puts the text on one line and cuts it at 300 characters", () => {
    const text = errorText({ error: `a\nb\r\n\tc ${"x".repeat(400)}` }, keep);
    expect(text?.startsWith("a b c xxx")).toBe(true);
    expect(text?.length).toBeLessThanOrEqual(301);
    expect(text?.endsWith("…")).toBe(true);
  });

  it("hides a secret that the site echoed", () => {
    expect(
      errorText({ error: "bad token tok-123456" }, redactor(["tok-123456"])),
    ).toBe("bad token [hidden]");
  });
});

describe("errorForStatus", () => {
  it.each([
    [401, "bad-token", "STUDY_OWNER_TOKEN"],
    [429, "rate-limited", "Wait"],
    [400, "rejected", "the API refused the request: x is wrong"],
    [404, "not-found", "x is wrong"],
    [409, "conflict", "x is wrong"],
    [403, "not-signed-in", "study-login"],
    [500, "unavailable", "500"],
    [503, "unavailable", "x is wrong"],
    [502, "unavailable", "502"],
    [405, "unexpected", "405"],
    [415, "unexpected", "415"],
    [418, "unexpected", "418"],
  ])("maps %i to %s and says %j", (status, kind, text) => {
    const error = errorForStatus(status, { error: "x is wrong" }, keep);
    expect(error.kind).toBe(kind);
    expect(error.message).toContain(text);
    expect(error.status).toBe(status);
  });

  it("keeps the body, so that a caller can read a version or a list of problems", () => {
    const body = { error: "old", version: 4 };
    expect(errorForStatus(409, body, keep).body).toEqual(body);
  });

  it("does not need a body", () => {
    expect(errorForStatus(400, undefined, keep).message).toContain("not valid");
    expect(errorForStatus(404, undefined, keep).message).toContain("no such");
  });

  it("tells a person where the new token comes from", () => {
    expect(errorForStatus(401, {}, keep).message).toContain(
      ".deploy/owner-token",
    );
    expect(errorForStatus(401, {}, keep).message).toContain("new-owner-token");
  });
});

/** An error as fetch throws it: a TypeError whose cause holds the system code. */
function fetchFailed(code: string, nested = false): TypeError {
  const system = Object.assign(new Error(`connect ${code} 127.0.0.1:1`), {
    code,
  });
  const cause = nested
    ? Object.assign(new AggregateError([system]), { code })
    : system;
  return new TypeError("fetch failed", { cause });
}

describe("errorForFault", () => {
  it.each([
    ["ECONNREFUSED", "refused the connection"],
    ["ENOTFOUND", "address could not be found"],
    ["EAI_AGAIN", "address could not be found"],
    ["ECONNRESET", "connection to the site broke"],
    ["UND_ERR_SOCKET", "connection to the site broke"],
    ["EPIPE", "connection to the site broke"],
    ["ETIMEDOUT", "did not answer"],
    ["UND_ERR_CONNECT_TIMEOUT", "did not answer"],
    ["CERT_HAS_EXPIRED", "certificate"],
    ["DEPTH_ZERO_SELF_SIGNED_CERT", "certificate"],
    ["EHOSTUNREACH", "could not reach the site"],
  ])("maps %s to unavailable: %s", (code, text) => {
    const error = errorForFault(fetchFailed(code), 15_000);
    expect(error.kind).toBe("unavailable");
    expect(error.message).toContain(text);
  });

  it("finds the code in a nested error", () => {
    expect(
      errorForFault(fetchFailed("ECONNREFUSED", true), 15_000).message,
    ).toContain("refused the connection");
  });

  it("says how long it waited when the time ran out", () => {
    const error = errorForFault(
      new DOMException("The operation timed out", "TimeoutError"),
      15_000,
    );
    expect(error.kind).toBe("unavailable");
    expect(error.message).toContain("15 seconds");
  });

  it("treats an abort like a timeout", () => {
    const error = errorForFault(
      new DOMException("aborted", "AbortError"),
      5000,
    );
    expect(error.kind).toBe("unavailable");
    expect(error.message).toContain("did not answer");
  });

  it("calls the answer that was cut short by its name", () => {
    const error = errorForFault(
      new TypeError("terminated", {
        cause: Object.assign(new Error("other side closed"), {
          code: "UND_ERR_SOCKET",
        }),
      }),
      15_000,
    );
    expect(error.kind).toBe("unavailable");
    expect(error.message).toContain("broke");
  });

  it("says unexpected, and never repeats the message, for an error it does not know", () => {
    const error = errorForFault(
      new TypeError(
        'Headers.append: "secret-value" is an invalid header value',
      ),
      15_000,
    );
    expect(error.kind).toBe("unexpected");
    expect(error.message).not.toContain("secret-value");
    expect(error.message).toContain("TypeError");
  });

  it("copes with a value that is not an error", () => {
    expect(errorForFault("boom", 15_000).kind).toBe("unexpected");
    expect(errorForFault(undefined, 15_000).kind).toBe("unexpected");
  });
});
