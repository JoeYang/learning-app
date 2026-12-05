import { SPEECH_MAX_CHARS, SPEECH_VOICES } from "@joes-learning-app/schema";
import { beforeEach, describe, expect, it } from "vitest";
import { FakeSite } from "../testing/fake-site";
import { failure, makeClient } from "../testing/owner";
import type { OwnerClientOptions } from "./client";

let site: FakeSite;
let slept: number[];

beforeEach(() => {
  site = new FakeSite();
  slept = [];
});

const make = (over: Partial<OwnerClientOptions> = {}) =>
  makeClient(site, slept, over);

describe("ownerClient: it checks its input first, and sends nothing when it is wrong", () => {
  it.each([
    ["longer than the cap", "a".repeat(SPEECH_MAX_CHARS + 1)],
    ["empty", ""],
    ["blank", "  \n "],
  ])("a text that is %s", async (_name, text) => {
    const error = await failure(make().speech(text));
    expect(error.kind).toBe("rejected");
    expect(site.requests).toEqual([]);
  });

  it("a text at the cap is accepted", async () => {
    await make().speech("a".repeat(SPEECH_MAX_CHARS));
    expect(site.speeches).toHaveLength(1);
  });

  it.each(["Bob", "olivia", "", "Joanna "])("the voice %j", async (voice) => {
    const error = await failure(make().speech("Hello.", voice));
    expect(error.message).toContain(SPEECH_VOICES.join(", "));
    expect(site.requests).toEqual([]);
  });

  it.each(SPEECH_VOICES)("accepts the voice %s", async (voice) => {
    await make().speech("Hello.", voice);
    expect(site.speeches).toHaveLength(1);
  });
});
