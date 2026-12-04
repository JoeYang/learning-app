import { describe, expect, it } from "vitest";
import {
  ERROR_KINDS,
  HOOK_TIMEOUT_MS,
  REQUEST_TIMEOUT_MS,
  SYNC_OVERLAP_MS,
  UPLOAD_TIMEOUT_MS,
  StudyError,
} from "./types";

describe("StudyError", () => {
  it("is an Error that carries its kind and its message", () => {
    const error = new StudyError("not-signed-in", "run npm run study-login");
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(StudyError);
    expect(error.kind).toBe("not-signed-in");
    expect(error.message).toBe("run npm run study-login");
    expect(error.name).toBe("StudyError");
  });

  it("keeps the status and the body of an answer, when it has them", () => {
    const error = new StudyError("conflict", "version 3", {
      status: 409,
      body: { version: 3 },
    });
    expect(error.status).toBe(409);
    expect(error.body).toEqual({ version: 3 });
  });

  it("has no status and no body when it is not an answer of the API", () => {
    const error = new StudyError("config", "no token");
    expect(error.status).toBeUndefined();
    expect(error.body).toBeUndefined();
  });

  it("lists every kind of error", () => {
    expect([...ERROR_KINDS]).toEqual([
      "config",
      "not-signed-in",
      "bad-token",
      "rate-limited",
      "conflict",
      "rejected",
      "not-found",
      "unavailable",
      "unexpected",
      "local-file",
      "check-failed",
    ]);
  });
});

describe("constants", () => {
  it("overlaps a sync with the last 15 minutes, to catch an event that was stored late", () => {
    expect(SYNC_OVERLAP_MS).toBe(15 * 60 * 1000);
  });

  it("gives a request 15 seconds, the hook 5, and an upload more than a request", () => {
    expect(REQUEST_TIMEOUT_MS).toBe(15_000);
    expect(HOOK_TIMEOUT_MS).toBe(5_000);
    expect(UPLOAD_TIMEOUT_MS).toBeGreaterThan(REQUEST_TIMEOUT_MS);
  });
});
