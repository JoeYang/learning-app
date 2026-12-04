import { describe, expect, it } from "vitest";
import {
  type Answer,
  type LambdaUrlResponse,
  type Status,
  TriesError,
  statuses,
} from "./types";

describe("Status", () => {
  it("lists every status the API may answer with", () => {
    expect([...statuses]).toEqual([
      200, 400, 401, 404, 405, 409, 415, 429, 500, 503,
    ]);
  });

  it("does not list 403, because CloudFront turns a 403 into the login page", () => {
    expect(statuses).not.toContain(403);
    // @ts-expect-error 403 is not a Status: this line must fail to type-check.
    const status: Status = 403;
    expect(status).toBe(403);
  });

  it("keeps 403 out of an answer and out of a Lambda response", () => {
    // @ts-expect-error an Answer cannot carry a 403.
    const answer: Answer = { status: 403, body: {} };
    const response: LambdaUrlResponse = {
      // @ts-expect-error a Lambda response cannot carry a 403.
      statusCode: 403,
      headers: {},
      body: "{}",
    };
    expect(answer.status).toBe(response.statusCode);
  });

  it("accepts every listed status in an answer", () => {
    for (const status of statuses) {
      const answer: Answer = { status, body: { error: "x" } };
      expect(answer.status).toBe(status);
    }
  });
});

describe("TriesError", () => {
  it("is an Error with its own name, so a store fault can be told from any other", () => {
    const error = new TriesError("the table did not answer");
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("TriesError");
    expect(error.message).toBe("the table did not answer");
  });

  it("keeps the fault that caused it", () => {
    const cause = new Error("connection refused");
    expect(new TriesError("down", { cause }).cause).toBe(cause);
  });
});
