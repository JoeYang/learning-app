import { describe, expect, it } from "vitest";
import {
  ITEM_KINDS,
  LIMITS,
  manifestSchema,
  questionSchema,
  slugId,
  utcTimestamp,
  uuid,
} from "./index";

describe("@joes-learning-app/schema", () => {
  it("exports the validators and the limits", () => {
    for (const schema of [
      manifestSchema,
      questionSchema,
      slugId,
      utcTimestamp,
      uuid,
    ]) {
      expect(typeof schema.safeParse).toBe("function");
    }
    expect(LIMITS.slug).toBe(64);
    expect(ITEM_KINDS).toEqual(["deck", "quiz", "listen", "html"]);
  });
});
