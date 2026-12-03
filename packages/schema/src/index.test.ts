import { describe, expect, it } from "vitest";
import { packageName } from "./index";

describe("@joes-learning-app/schema", () => {
  it("names itself", () => {
    expect(packageName).toBe("@joes-learning-app/schema");
  });
});
