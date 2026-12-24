import { Script } from "node:vm";
import { describe, expect, it } from "vitest";
import { LAB_SHELL_HEAD, LAB_SHELL_TAIL } from "../src/course/lab-shell";
import { LAB_SCRIPT } from "../src/financial-analysts/lab-script";

describe("the shell of a lab's script", () => {
  it("is two pieces of text that the analysts lab is built from", () => {
    expect(LAB_SHELL_HEAD.length).toBeGreaterThan(0);
    expect(LAB_SHELL_TAIL.length).toBeGreaterThan(0);
    expect(LAB_SCRIPT.startsWith(LAB_SHELL_HEAD)).toBe(true);
    expect(LAB_SCRIPT.endsWith(LAB_SHELL_TAIL)).toBe(true);
  });

  it("knows nothing of one lab's tools before them", () => {
    expect(LAB_SHELL_HEAD).not.toMatch(/s[1-5]-/);
    expect(LAB_SHELL_HEAD).not.toMatch(/slider/i);
  });

  it("parses as JavaScript around an empty tools part", () => {
    // A Script is parsed when it is made, and is never run here.
    expect(() => new Script(LAB_SHELL_HEAD + LAB_SHELL_TAIL)).not.toThrow();
  });
});
