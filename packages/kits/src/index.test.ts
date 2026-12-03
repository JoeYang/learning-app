import { describe, expect, it } from "vitest";
import {
  bridgeClientScript,
  packageName,
  type CheckOptions,
  type CheckProblem,
  type CheckResult,
} from "./index";

describe("@joes-learning-app/kits", () => {
  it("names itself", () => {
    expect(packageName).toBe("@joes-learning-app/kits");
  });

  it("exports the types of a check", () => {
    const problem: CheckProblem = { check: "done", message: "never done" };
    const result: CheckResult = { ok: false, problems: [problem] };
    const options: CheckOptions = { maxBytes: 10, timeoutMs: 1000 };
    expect(result.problems).toEqual([problem]);
    expect(options.maxClicks).toBeUndefined();
  });

  it("exports the bridge client", () => {
    expect(bridgeClientScript()).toContain("window.study");
  });
});
