import { describe, expect, it, vi } from "vitest";
import { StoreError } from "../store";
import type { Answer } from "../types";
import { SpeechError, UploadError } from "./ports";
import { orOwnerUnavailable } from "./unavailable";

const ok: Answer = { status: 200, body: { ok: true } };

describe("orOwnerUnavailable", () => {
  it("gives the answer of a route that works, and logs nothing", async () => {
    const log = vi.fn();
    expect(await orOwnerUnavailable(() => Promise.resolve(ok), log)).toBe(ok);
    expect(log).not.toHaveBeenCalled();
  });

  it.each<[string, Error, string]>([
    [
      "the study store",
      new StoreError("the table did not answer: Error"),
      "study data",
    ],
    ["S3", new UploadError("S3 did not answer: Error"), "item files"],
    ["Polly", new SpeechError("Polly did not answer: Error"), "speech"],
  ])(
    "is a 503 that names %s and says nothing of the fault, and logs the fault once",
    async (_name, fault, words) => {
      const log = vi.fn();
      const answer = await orOwnerUnavailable(() => Promise.reject(fault), log);
      expect(answer.status).toBe(503);
      expect(JSON.stringify(answer.body)).toContain(words);
      expect(JSON.stringify(answer.body)).not.toContain("did not answer");
      expect(log).toHaveBeenCalledOnce();
      expect(log.mock.calls[0]?.[1]).toBe(fault);
    },
  );

  it("passes on a fault that is not one of theirs, to be a plain 500 up the line", async () => {
    const log = vi.fn();
    await expect(
      orOwnerUnavailable(() => Promise.reject(new RangeError("bug")), log),
    ).rejects.toThrow(RangeError);
    expect(log).not.toHaveBeenCalled();
  });
});
