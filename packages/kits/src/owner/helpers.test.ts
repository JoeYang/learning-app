import { describe, expect, it } from "vitest";
import {
  errorText,
  faultText,
  inputError,
  parseJson,
  parseSetCookies,
} from "./helpers";

describe("parseSetCookies", () => {
  it("keeps the name=value part and drops the attributes", () => {
    expect(
      parseSetCookies(["a=1; Path=/; Secure; HttpOnly", "b=2; Max-Age=60"]),
    ).toEqual(["a=1", "b=2"]);
  });

  it("lets the later cookie of a name win", () => {
    expect(parseSetCookies(["a=1", "b=2", "a=3"])).toEqual(["a=3", "b=2"]);
  });

  it.each([
    ["a value with a space", "a=has space"],
    ["a value with a comma", "a=x,y"],
    ["a value with a quote", 'a="x"'],
    ["no name", "=value"],
    ["no equals sign", "novalue"],
    ["an empty value", "a="],
    ["a name with a space", "a b=1"],
    ["a new line in the value", "a=x\r\nSet-Cookie: b=1"],
  ])("ignores %s", (_name, header) => {
    expect(parseSetCookies([header])).toEqual([]);
  });

  it("answers nothing for no headers", () => {
    expect(parseSetCookies([])).toEqual([]);
  });
});

describe("parseJson", () => {
  it("parses JSON", () => {
    expect(parseJson('{"a":1}')).toEqual({ a: 1 });
  });

  it.each(["", "<html>", "{not json", "undefined"])(
    "answers undefined for %j",
    (text) => {
      expect(parseJson(text)).toBeUndefined();
    },
  );
});

describe("errorText", () => {
  const hide = (text: string) => text.replaceAll("SECRET-1", "[hidden]");

  it("answers the error text of an answer, with the secrets hidden", () => {
    expect(errorText({ error: "bad SECRET-1 here" }, hide)).toBe(
      "bad [hidden] here",
    );
  });

  it("puts the text on one line and cuts it at 300 characters", () => {
    expect(errorText({ error: "a\n  b\t\tc" }, hide)).toBe("a b c");
    const long = errorText({ error: "x".repeat(400) }, hide) ?? "";
    expect(long).toHaveLength(301);
    expect(long.endsWith("…")).toBe(true);
  });

  it.each([
    null,
    "text",
    5,
    {},
    { error: 5 },
    { error: "  " },
    { error: null },
  ])("answers undefined for %j", (json) => {
    expect(errorText(json, hide)).toBeUndefined();
  });
});

describe("faultText", () => {
  it.each(["TimeoutError", "AbortError"])("says a %s was slow", (name) => {
    const error = Object.assign(new Error("secret detail"), { name });
    expect(faultText(error, 30_000)).toBe(
      "the site did not answer within 30 seconds",
    );
  });

  it("says a short wait in milliseconds", () => {
    const error = Object.assign(new Error("x"), { name: "TimeoutError" });
    expect(faultText(error, 30)).toBe("the site did not answer within 30 ms");
  });

  it("names the system code of a fault, or of its cause", () => {
    const direct = Object.assign(new Error("x"), { code: "ECONNREFUSED" });
    const wrapped = new TypeError("fetch failed", {
      cause: { code: "ENOTFOUND" },
    });
    expect(faultText(direct, 1000)).toBe(
      "could not reach the site (ECONNREFUSED)",
    );
    expect(faultText(wrapped, 1000)).toBe(
      "could not reach the site (ENOTFOUND)",
    );
  });

  it("never repeats the message of the fault", () => {
    expect(faultText(new Error("token-SECRET in here"), 1000)).toBe(
      "could not reach the site (a network fault)",
    );
    expect(faultText("a string", 1000)).toBe(
      "could not reach the site (a network fault)",
    );
  });

  it("does not follow a chain of causes for ever", () => {
    const loop: { cause?: unknown } = {};
    loop.cause = loop;
    expect(faultText(loop, 1000)).toBe(
      "could not reach the site (a network fault)",
    );
  });
});

describe("inputError", () => {
  it("says a blank text is blank", () => {
    expect(inputError("  ", undefined).message).toBe(
      "nothing was sent: the text is blank.",
    );
  });

  it("says how long a text is, and how long the route takes", () => {
    expect(inputError("a".repeat(3001), undefined).message).toBe(
      "nothing was sent: the text is 3001 characters, and the route takes at most 3000.",
    );
  });

  it("lists the voices when the voice is wrong, with the text problem too", () => {
    const message = inputError("", "Bob").message;
    expect(message).toMatch(
      /the text is blank; the voice is not one of Olivia/,
    );
  });

  it("is a rejected request", () => {
    expect(inputError("", undefined).kind).toBe("rejected");
  });
});
