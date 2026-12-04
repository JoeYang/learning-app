import { describe, expect, it, vi } from "vitest";
import { StoreError } from "./store";
import { orUnavailable, unavailable } from "./unavailable";
import { statuses, type Answer } from "./types";

describe("orUnavailable", () => {
  it("gives the answer of the work when it works", async () => {
    const log = vi.fn();
    const answer: Answer = { status: 200, body: { ok: true } };
    expect(await orUnavailable(() => Promise.resolve(answer), log)).toBe(
      answer,
    );
    expect(log).not.toHaveBeenCalled();
  });

  it("answers 503 when the store fails, and says nothing of the fault", async () => {
    const log = vi.fn();
    const cause = new Error("not allowed on arn:aws:dynamodb:x");
    const answer = await orUnavailable(
      () =>
        Promise.reject(new StoreError("the table did not answer", { cause })),
      log,
    );
    expect(answer).toEqual(unavailable);
    expect(JSON.stringify(answer)).not.toContain("arn:");
    expect(JSON.stringify(answer)).not.toContain("the table");
  });

  it("logs the fault, so that it can be found", async () => {
    const log = vi.fn();
    const fault = new StoreError("the table did not answer");
    await orUnavailable(() => Promise.reject(fault), log);
    expect(log).toHaveBeenCalledExactlyOnceWith(
      "the study store failed",
      fault,
    );
  });

  it("lets any other fault through, so that it is a 500 and not a 503", async () => {
    const bug = new RangeError("a bug");
    await expect(
      orUnavailable(() => Promise.reject(bug), vi.fn()),
    ).rejects.toBe(bug);
  });

  it("lets a fault that is not an Error through", async () => {
    // A fault that is not an Error object is one of the cases under test.
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
    const work = () => Promise.reject("boom");
    await expect(orUnavailable(work, vi.fn())).rejects.toBe("boom");
  });
});

describe("unavailable", () => {
  it("is a 503 that is one of the listed statuses, with a message for the phone", () => {
    expect(unavailable.status).toBe(503);
    expect(statuses).toContain(unavailable.status);
    expect(typeof unavailable.body.error).toBe("string");
  });
});
