import { describe, expect, it } from "vitest";
import { packageName, readRegularFile, resolveItemFolder } from "./index";

describe("@joes-learning-app/mcp", () => {
  it("names itself", () => {
    expect(packageName).toBe("@joes-learning-app/mcp");
  });

  it("exports the two readers that keep a read inside content/: no links followed, no pipes", () => {
    expect(typeof readRegularFile).toBe("function");
    expect(typeof resolveItemFolder).toBe("function");
  });
});
