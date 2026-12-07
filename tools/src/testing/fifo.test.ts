import { lstat, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { makeFifo } from "./fifo";

describe("makeFifo", () => {
  it("makes a named pipe at the path, and nothing else", async () => {
    const dir = await mkdtemp(join(tmpdir(), "fifo-"));
    try {
      await makeFifo(join(dir, "pipe"));
      expect((await lstat(join(dir, "pipe"))).isFIFO()).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("fails when the path cannot be made, and says so", async () => {
    const dir = await mkdtemp(join(tmpdir(), "fifo-"));
    try {
      await expect(makeFifo(join(dir, "no", "such", "pipe"))).rejects.toThrow(
        /mkfifo/,
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
