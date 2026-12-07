import { promisify } from "node:util";
import { vi } from "vitest";

/**
 * Makes a named pipe (FIFO) at `path`, for a test that a reader must not hang on one.
 * Node has no call for it, so this runs `mkfifo`. It takes the real `execFile` on purpose:
 * vitest.setup.ts makes every function of node:child_process refuse, and `mkfifo` is the
 * one process the dev-site tests start. It touches nothing but `path`.
 */
export async function makeFifo(path: string): Promise<void> {
  const real =
    await vi.importActual<typeof import("node:child_process")>(
      "node:child_process",
    );
  await promisify(real.execFile)("mkfifo", [path]);
}
