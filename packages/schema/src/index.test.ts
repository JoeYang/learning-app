import { describe, expect, it } from "vitest";
import { LIMITS, slugId, utcTimestamp, uuid } from "./index";

describe("@joes-learning-app/schema", () => {
  it("exports the shared validators and the limits", () => {
    for (const schema of [slugId, utcTimestamp, uuid]) {
      expect(typeof schema.safeParse).toBe("function");
    }
    expect(LIMITS.slug).toBe(64);
  });
});
