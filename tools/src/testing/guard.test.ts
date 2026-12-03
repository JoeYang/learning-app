import childProcess from "node:child_process";
import { execFile, spawn, spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { takeViolations } from "./guard";

// These tests prove that vitest.setup.ts is in force. Each one makes the call that the
// guard refuses, and then takes the note of it, so that the test itself can still pass.

describe("the guard in vitest.setup.ts", () => {
  it("makes starting a child process throw", () => {
    expect(() => spawnSync("true")).toThrow(/child_process\.spawnSync/);
    expect(() => spawn("true")).toThrow(/child_process\.spawn/);
    expect(() => execFile("true")).toThrow(/child_process\.execFile/);
    expect(takeViolations()).toHaveLength(3);
  });

  it("covers the default export too", () => {
    expect(() => childProcess.execFileSync("true")).toThrow(
      /child_process\.execFileSync/,
    );
    expect(takeViolations()).toHaveLength(1);
  });

  it("makes a network call throw", () => {
    expect(() => fetch("https://example.invalid/")).toThrow(/fetch/);
    expect(takeViolations()).toHaveLength(1);
  });

  it("says in the error what to do", () => {
    expect(() => fetch("https://example.invalid/")).toThrow(/fake/);
    takeViolations();
  });

  it("starts each test with no note, and draining takes the notes away", () => {
    expect(takeViolations()).toEqual([]);
    expect(() => spawn("true")).toThrow();
    expect(takeViolations()).toHaveLength(1);
    expect(takeViolations()).toEqual([]);
  });
});

describe("a violation that the code under test swallows", () => {
  it("is still held against the test (checked by the afterEach in the setup file)", () => {
    // Code that catches every error, as the smoke check does, hides the throw.
    try {
      void fetch("https://example.invalid/");
    } catch {
      // swallowed
    }
    expect(takeViolations()).toEqual([expect.stringContaining("fetch")]);
  });
});
