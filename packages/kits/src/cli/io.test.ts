import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { consoleIo, isMain } from "./io";

const argv = [...process.argv];
afterEach(() => {
  process.argv = [...argv];
  vi.restoreAllMocks();
});

describe("isMain", () => {
  it("is true for the file that node was started with", () => {
    process.argv[1] = "/some/folder/command.ts";
    expect(isMain(pathToFileURL("/some/folder/command.ts").href)).toBe(true);
  });

  it("is false for another file, such as a test that imports a command", () => {
    process.argv[1] = "/some/folder/vitest.mjs";
    expect(isMain(pathToFileURL("/some/folder/command.ts").href)).toBe(false);
  });

  it("is false when node was not started with a file", () => {
    process.argv.length = 1;
    expect(isMain(pathToFileURL("/some/folder/command.ts").href)).toBe(false);
  });
});

describe("consoleIo", () => {
  it("writes out to stdout and err to stderr", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    consoleIo.out("a line");
    consoleIo.err("a problem");
    expect(log).toHaveBeenCalledExactlyOnceWith("a line");
    expect(error).toHaveBeenCalledExactlyOnceWith("a problem");
  });
});
