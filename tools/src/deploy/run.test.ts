import { describe, expect, it } from "vitest";
import { CommandFailed, DeployError, tail } from "./run";

describe("CommandFailed", () => {
  it("says the command, the exit code and the end of stderr", () => {
    const error = new CommandFailed("aws", ["s3", "ls"], {
      stderr: "AccessDenied\n",
      code: 254,
    });
    expect(error.message).toBe("aws s3 ls failed (exit 254): AccessDenied");
    expect(error.stderr).toBe("AccessDenied\n");
    expect(error.code).toBe(254);
  });

  it("falls back to stdout when stderr is empty, as a test runner prints its failures", () => {
    const error = new CommandFailed("npm", ["test"], {
      stdout: "FAIL 2 tests",
      code: 1,
    });
    expect(error.message).toContain("FAIL 2 tests");
  });

  it("takes the message it is given, and has no code when it has none", () => {
    const error = new CommandFailed("aws", [], {}, "the program was not found");
    expect(error.message).toBe("the program was not found");
    expect(error.code).toBeNull();
  });

  it("is an Error, so that a caller can tell it from a fault of its own", () => {
    const error = new CommandFailed("aws", [], { code: 1 });
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("CommandFailed");
  });
});

describe("tail", () => {
  it("keeps a short text whole, without its blank ends", () => {
    expect(tail("  one line\n")).toBe("one line");
  });

  it("keeps only the end of a long text, where a program says why it stopped", () => {
    const shown = tail(`${"a".repeat(5000)}THE REASON`);
    expect(shown.endsWith("THE REASON")).toBe(true);
    expect(shown.length).toBeLessThan(1600);
    expect(shown.startsWith("…")).toBe(true);
  });
});

describe("DeployError", () => {
  it("names the step that stopped", () => {
    const error = new DeployError("terraform", "the plan failed");
    expect(error.step).toBe("terraform");
    expect(error.message).toBe("terraform: the plan failed");
    expect(error).toBeInstanceOf(Error);
  });
});
